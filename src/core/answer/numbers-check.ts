// Guard for LLM rephrasing: a friendlier wording of a template answer may drop or reorder facts,
// but must never introduce a number or time the template did not contain.
// Times ("17:40", "6pm") are compared as 24h "HH:mm"; every other number by value.
// Pure: used by src/chat/llm/rephrase.ts to decide whether to keep the rephrase.

const TIME_24H = /\b([01]?\d|2[0-3]):([0-5]\d)\b/g
const TIME_12H = /\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/gi
/** A sign only counts at a word start, so "10-12" and "mon-fri" are not negatives. */
const PLAIN_NUMBER = /(?<![\w.])[-−]?\d+(?:\.\d+)?/g
const NOON_HOUR = 12

function toClock(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** A TIME_12H match (hour, optional minutes, am/pm) as 24h "HH:mm". */
function twelveHourToClock(match: RegExpMatchArray): string {
  const hour = Number(match[1]) % NOON_HOUR
  const isAfternoon = match[3]?.toLowerCase() === 'pm'
  return toClock(isAfternoon ? hour + NOON_HOUR : hour, Number(match[2] ?? 0))
}

/** Every time in the text as "HH:mm": "17:40", "8:15" → "08:15", "6pm" → "18:00". */
export function timesInText(text: string): string[] {
  const twelveHour = [...text.matchAll(TIME_12H)].map(twelveHourToClock)
  // 12h times are removed first so "7:30pm" is not also read as 07:30.
  const rest = text.replace(TIME_12H, ' ')
  const clock = [...rest.matchAll(TIME_24H)].map((m) => toClock(Number(m[1]), Number(m[2])))
  return [...twelveHour, ...clock]
}

function withoutTimes(text: string): string {
  return text.replace(TIME_12H, ' ').replace(TIME_24H, ' ')
}

/** Every number that is not part of a time: "80%" → 80, "14°C" → 14, "3.2 mm" → 3.2, "-2" → -2. */
export function numbersInText(text: string): number[] {
  const matches = withoutTimes(text).match(PLAIN_NUMBER) ?? []
  return matches.map((match) => Number(match.replace('−', '-')))
}

/** Numbers and times as comparable strings ("80", "3.2", "t17:40"). */
function factsInText(text: string): Set<string> {
  const numbers = numbersInText(text).map((value) => String(value))
  const times = timesInText(text).map((time) => `t${time}`)
  return new Set([...numbers, ...times])
}

/**
 * True when every number and time in the rephrase also appears in the template. Dropping or
 * reordering numbers is fine; inventing one is not.
 */
export function rephraseIsFaithful(rephrased: string, templateText: string): boolean {
  if (rephrased.trim() === '') return false
  const permitted = factsInText(templateText)
  return [...factsInText(rephrased)].every((fact) => permitted.has(fact))
}
