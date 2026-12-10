// Named stretches of the local day ("morning", "tonight", the waking day) and the words
// that refer to them. Hours are Europe/London wall-clock; `endHour` is exclusive.

export interface HourRange {
  startHour: number
  endHour: number
}

/** "today" / "tomorrow" with no time: the hours people are up and about. */
export const WAKING_DAY: HourRange = { startHour: 7, endHour: 22 }

/** A named day ("Saturday", "15 December", weekend days): daytime plans end a bit earlier. */
export const NAMED_DAY: HourRange = { startHour: 7, endHour: 21 }

export const DAY_PARTS = {
  morning: { startHour: 7, endHour: 12 },
  afternoon: { startHour: 12, endHour: 18 },
  evening: { startHour: 18, endHour: 22 },
  tonight: { startHour: 18, endHour: 23 },
} as const satisfies Record<string, HourRange>

export type DayPart = keyof typeof DAY_PARTS

/** Day parts whose bare clock times are pm: "this evening at 7" means 19:00. */
export const AFTERNOON_OR_LATER: readonly DayPart[] = ['afternoon', 'evening', 'tonight']

// Order matters only for readability; a time reference names at most one day part.
const DAY_PART_PATTERNS: ReadonlyArray<readonly [DayPart, RegExp]> = [
  ['morning', /\b(?:this |in the )?morning\b/],
  ['afternoon', /\b(?:this |in the )?afternoon\b/],
  ['evening', /\b(?:this |in the )?evening\b/],
  ['tonight', /\b(?:at )?(?:to)?night\b/],
]

export const WEEKEND_PATTERN = /\b(?:this |the )?weekend\b/

/** Words that place a time today for sure; a bare "morning" or "at 9" does not. */
const NAMES_TODAY_PATTERN = /\b(?:this (?:morning|afternoon|evening)|tonight|today)\b/

/** "this morning at 9", "tonight at 7", "today at 09:00": the user means today's, not the next. */
export function namesToday(text: string): boolean {
  return NAMES_TODAY_PATTERN.test(text)
}

export interface DayPartMatch {
  dayPart: DayPart | null
  /** The text with the day-part words removed, for the date parser. */
  rest: string
}

export function extractDayPart(text: string): DayPartMatch {
  for (const [dayPart, pattern] of DAY_PART_PATTERNS) {
    if (pattern.test(text)) return { dayPart, rest: collapseSpaces(text.replace(pattern, ' ')) }
  }
  return { dayPart: null, rest: text }
}

function collapseSpaces(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}
