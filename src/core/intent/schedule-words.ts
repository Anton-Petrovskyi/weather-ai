// Reads the schedule words of a message for the keyword fallback: day lists ("weekdays",
// "Tuesdays and Thursdays", "Mon–Fri", "only on Wednesdays"), a clock time ("at 8:15",
// "3:15pm", "at 6") and an amount of time ("1h", "45 mins", "half an hour"). Deterministic and
// small on purpose: anything it can't read is null, and the LLM path covers the rest.
import { WEEKDAYS, type Weekday } from './schema'

const MINUTES_PER_HOUR = 60
const HALF_HOUR_MIN = 30
const NOON_HOUR = 12
/** Bare hours up to this are pm, like core/time: "at 6" is 18:00, "at 7" is 07:00. */
const LATEST_PM_GUESS_HOUR = 6
const WORKING_DAYS: readonly Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri']
const WEEKEND_DAYS: readonly Weekday[] = ['sat', 'sun']

/** One day's spellings, full and short: "tue", "tues", "tuesday". */
const DAY_SPELLINGS: Record<Weekday, RegExp> = {
  mon: /^mon(?:day)?s?$/,
  tue: /^tue(?:s|sday)?s?$/,
  wed: /^wed(?:nesday)?s?$/,
  thu: /^thu(?:r|rs|rsday)?s?$/,
  fri: /^fri(?:day)?s?$/,
  sat: /^sat(?:urday)?s?$/,
  sun: /^sun(?:day)?s?$/,
}

const DAY_TOKEN = '(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*'
const LIST_SEPARATOR = String.raw`\s*(?:,|&|\band\b|\bor\b)\s*`
const DAY_LIST = `${DAY_TOKEN}(?:${LIST_SEPARATOR}${DAY_TOKEN})*`
/** "Mon–Fri", "monday to friday". */
const DAY_RANGE_SOURCE = String.raw`(${DAY_TOKEN})\s*(?:-|–|\bto\b|\bthrough\b)\s*(${DAY_TOKEN})\b`
const DAY_RANGE = new RegExp(String.raw`\b${DAY_RANGE_SOURCE}`)
const DAY_RANGE_AT_START = new RegExp(`^${DAY_RANGE_SOURCE}`)
const EVERY_DAY = /\b(?:every\s*day|daily|each day)\b/
const EVERY_WORKING_DAY = /\b(?:weekdays|every weekday|each weekday|working days)\b/
const EVERY_WEEKEND = /\b(?:weekends|every weekend)\b/
const EVERY_DAY_LIST = new RegExp(String.raw`\b(?:every|each)\s+(${DAY_LIST})`)
/** "tuesdays and thursdays": a plural full day name says it repeats. */
const PLURAL_DAY_LIST = new RegExp(
  String.raw`\b((?:mon|tues|wednes|thurs|fri|satur|sun)days(?:${LIST_SEPARATOR}${DAY_TOKEN})*)`,
)

/** "at 8:15", "8:15", "3:15pm", "at 6", "6pm": a bare "15" or "1h" is not a time. */
const CLOCK_TIME = /(\bat\s+)?\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?\b/g

const AMOUNT_OF_TIME = String.raw`(\d+|an?|one|half an?)\s*(h|hrs?|hours?|mins?|minutes?)\b`

/** Days the message says repeat ("weekdays", "every Tuesday", "Mon–Fri"); null if none. */
export function recurringDays(lowerText: string): Weekday[] | null {
  if (EVERY_DAY.test(lowerText)) return [...WEEKDAYS]
  if (EVERY_WORKING_DAY.test(lowerText)) return [...WORKING_DAYS]
  if (EVERY_WEEKEND.test(lowerText)) return [...WEEKEND_DAYS]
  const range = dayRange(lowerText, DAY_RANGE)
  if (range !== null) return range
  const listed = EVERY_DAY_LIST.exec(lowerText)?.[1] ?? PLURAL_DAY_LIST.exec(lowerText)?.[1]
  return listed === undefined ? null : nonEmpty(daysIn(listed))
}

/** The days named right after `lead` ("only on", "on"): a list, a range or "weekdays". */
export function daysAfter(lowerText: string, lead: string): Weekday[] | null {
  const match = new RegExp(String.raw`\b${lead}\s+(.+)$`).exec(lowerText)
  if (match?.[1] === undefined) return null
  const rest = match[1]
  if (/^(?:weekdays|working days)\b/.test(rest)) return [...WORKING_DAYS]
  if (/^weekends?\b/.test(rest)) return [...WEEKEND_DAYS]
  const range = dayRange(rest, DAY_RANGE_AT_START)
  if (range !== null) return range
  const list = new RegExp(`^(${DAY_LIST})`).exec(rest)?.[1]
  return list === undefined ? null : nonEmpty(daysIn(list))
}

/** The first clock time as 24h "HH:mm"; null when there is none. */
export function clockTimeIn(lowerText: string): string | null {
  for (const match of lowerText.matchAll(CLOCK_TIME)) {
    const [, atWord, hourText, minuteText, meridiem] = match
    const isTime = atWord !== undefined || minuteText !== undefined || meridiem !== undefined
    if (!isTime || hourText === undefined) continue
    const time = toClockTime(hourText, minuteText, meridiem)
    if (time !== null) return time
  }
  return null
}

/** Minutes in "1h", "45 mins", "an hour", "half an hour" right before `after`; null if none. */
export function minutesBefore(lowerText: string, after: string): number | null {
  const match = new RegExp(String.raw`\b${AMOUNT_OF_TIME}\s+${after}\b`).exec(lowerText)
  return match === null ? null : minutesOf(match[1], match[2])
}

/** Minutes in "takes 1 hour", "takes about 25 mins"; null when it says no length. */
export function takesMinutes(lowerText: string): number | null {
  const pattern = new RegExp(
    String.raw`\btakes?\s+(?:about\s+|around\s+|roughly\s+)?${AMOUNT_OF_TIME}`,
  )
  const match = pattern.exec(lowerText)
  return match === null ? null : minutesOf(match[1], match[2])
}

function dayRange(text: string, pattern: RegExp): Weekday[] | null {
  const match = pattern.exec(text)
  const first = weekdayOf(match?.[1] ?? '')
  const last = weekdayOf(match?.[2] ?? '')
  if (first === null || last === null) return null
  const firstIndex = WEEKDAYS.indexOf(first)
  const lastIndex = WEEKDAYS.indexOf(last)
  if (lastIndex < firstIndex) return null
  return WEEKDAYS.slice(firstIndex, lastIndex + 1)
}

function daysIn(list: string): Weekday[] {
  const tokens = list.split(/[\s,&]+/).filter((token) => token !== 'and' && token !== 'or')
  const days = tokens.map(weekdayOf).filter((day) => day !== null)
  return WEEKDAYS.filter((day) => days.includes(day))
}

function weekdayOf(token: string): Weekday | null {
  return WEEKDAYS.find((day) => DAY_SPELLINGS[day].test(token)) ?? null
}

function nonEmpty(days: Weekday[]): Weekday[] | null {
  return days.length === 0 ? null : days
}

function toClockTime(
  hourText: string,
  minuteText: string | undefined,
  meridiem: string | undefined,
): string | null {
  const hour = hourOf(Number(hourText), meridiem, hourText.startsWith('0'))
  const minute = Number(minuteText ?? '0')
  if (hour > 23) return null
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** "3pm" → 15, "12am" → 0, "at 6" → 18, "07:30" stays 7 (a leading zero is 24-hour). */
function hourOf(hour: number, meridiem: string | undefined, hasLeadingZero: boolean): number {
  if (meridiem === 'pm') return hour < NOON_HOUR ? hour + NOON_HOUR : hour
  if (meridiem === 'am') return hour === NOON_HOUR ? 0 : hour
  const guessPm = !hasLeadingZero && hour >= 1 && hour <= LATEST_PM_GUESS_HOUR
  return guessPm ? hour + NOON_HOUR : hour
}

function minutesOf(amount: string | undefined, unit: string | undefined): number | null {
  if (amount === undefined || unit === undefined) return null
  const isHours = unit.startsWith('h')
  if (amount.startsWith('half')) return isHours ? HALF_HOUR_MIN : null
  const count = /^\d+$/.test(amount) ? Number(amount) : 1
  return isHours ? count * MINUTES_PER_HOUR : count
}
