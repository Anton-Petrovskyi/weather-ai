// Resolves a free-text time reference ("tomorrow", "Saturday afternoon", "at 6") into a concrete
// local window. Pure: `now` comes from the injected Clock. Our own rules cover day parts,
// weekends and UK habits; chrono-node (en.GB date order) parses dates and clock times.
// Returns null when nothing can be understood, so the caller can ask the user to clarify.
import * as chrono from 'chrono-node'
import type { DateTime } from 'luxon'
import {
  AFTERNOON_OR_LATER,
  DAY_PARTS,
  type DayPart,
  extractDayPart,
  type HourRange,
  NAMED_DAY,
  namesToday,
  WAKING_DAY,
  WEEKEND_PATTERN,
} from './day-parts'
import {
  dayLabel,
  daysUntilWeekday,
  LUXON_SATURDAY,
  LUXON_SUNDAY,
  namedDay,
  type ResolvedDay,
  resolveDay,
} from './days'
import { atLocalHour, spanOf, toZonedDateTime } from './local-time'
import { normaliseTimeRef } from './normalise'
import type { TimeSpan } from './types'

export type TimeGranularity = 'hour' | 'part_of_day' | 'day' | 'days'

export interface ResolvedTime {
  window: TimeSpan
  /** Human label for templates, e.g. "tomorrow", "Saturday afternoon", "today at 18:00". */
  label: string
  granularity: TimeGranularity
}

/** No time given: look at the next 12 hours. */
export const DEFAULT_LOOKAHEAD_HOURS = 12
/** Explicit clock times ("at 6", "18:00") get a one-hour window. */
export const EXPLICIT_TIME_WINDOW_HOURS = 1

const NOON_HOUR = 12
const HOURS_TO_PM = 12
/** On a given day, bare hours up to this are pm: "Saturday at 3" is 15:00, "at 7" is 07:00. */
const LATEST_PM_GUESS_HOUR = 6
/** "07:30" with a leading zero is a 24-hour clock time, never pm. */
const LEADING_ZERO_CLOCK_TIME = /\b0\d:[0-5]\d\b/

export function resolveTimeRef(timeRef: string | null, now: string): ResolvedTime | null {
  const nowLocal = toZonedDateTime(now)
  const text = normaliseTimeRef(timeRef)
  if (text === '') return nextHoursWindow(nowLocal)
  if (WEEKEND_PATTERN.test(text)) return weekendWindow(nowLocal)

  const { dayPart, rest } = extractDayPart(text)
  const parsed = parseDateText(rest, nowLocal)
  if (parsed === null && dayPart === null) return null

  const day = resolveDay(text, parsed, nowLocal)
  if (parsed?.start.isCertain('hour')) {
    const isTodays = namesToday(text) && (day === null || day.kind === 'today')
    if (isTodays) return todaysClockTimeWindow(parsed, dayPart, nowLocal)
    return explicitTimeWindow(parsed, day, dayPart, nowLocal)
  }
  if (dayPart !== null) return dayPartWindow(dayPart, day, nowLocal)
  if (day === null) return null
  return wholeDayWindow(day, nowLocal)
}

function parseDateText(text: string, now: DateTime): chrono.ParsedResult | null {
  if (text === '') return null
  // The reference carries London's offset so chrono's "today" is London's today, whatever
  // timezone the machine runs in. We read its components, never its Date object.
  const reference = { instant: now.toJSDate(), timezone: now.offset }
  const results = chrono.en.GB.parse(text, reference, { forwardDate: true })
  return results[0] ?? null
}

// ---- windows ----------------------------------------------------------------------------

function nextHoursWindow(now: DateTime): ResolvedTime {
  const end = now.plus({ hours: DEFAULT_LOOKAHEAD_HOURS })
  return { window: spanOf(now, end), label: 'the next 12 hours', granularity: 'day' }
}

function weekendWindow(now: DateTime): ResolvedTime {
  const saturday = weekendSaturday(now)
  const start = atLocalHour(saturday, NAMED_DAY.startHour)
  const end = atLocalHour(saturday.plus({ days: 1 }), NAMED_DAY.endHour)
  return { window: spanOf(laterOf(start, now), end), label: 'this weekend', granularity: 'days' }
}

/** The Saturday of the weekend still to come (or under way, until Sunday's day ends). */
function weekendSaturday(now: DateTime): DateTime {
  const today = now.startOf('day')
  if (now.weekday === LUXON_SATURDAY) return today
  const sundayEnd = atLocalHour(today, NAMED_DAY.endHour)
  if (now.weekday === LUXON_SUNDAY && now < sundayEnd) return today.minus({ days: 1 })
  return today.plus({ days: daysUntilWeekday(now.weekday, LUXON_SATURDAY) })
}

function wholeDayWindow(day: ResolvedDay, now: DateTime): ResolvedTime {
  const hours = day.kind === 'named' ? NAMED_DAY : WAKING_DAY
  const window = hourRangeOn(day.date, hours, now)
  return { window, label: day.label, granularity: 'day' }
}

function dayPartWindow(dayPart: DayPart, day: ResolvedDay | null, now: DateTime): ResolvedTime {
  const hours = DAY_PARTS[dayPart]
  const resolvedDay = day ?? upcomingDayFor(hours, now)
  const window = hourRangeOn(resolvedDay.date, hours, now)
  return { window, label: dayPartLabel(dayPart, resolvedDay.label), granularity: 'part_of_day' }
}

/** Without a day, "afternoon" means today's, unless today's is already over. */
function upcomingDayFor(hours: HourRange, now: DateTime): ResolvedDay {
  const today = now.startOf('day')
  const isOver = now >= atLocalHour(today, hours.endHour)
  return namedDay(isOver ? today.plus({ days: 1 }) : today, now)
}

function dayPartLabel(dayPart: DayPart, dayLabelText: string): string {
  if (dayLabelText === 'today') return dayPart === 'tonight' ? 'tonight' : `this ${dayPart}`
  return dayPart === 'tonight' ? `${dayLabelText} night` : `${dayLabelText} ${dayPart}`
}

/**
 * The hour range on `date`, starting no earlier than now while it is under way.
 * A range already over is returned as-is; if it ends before an hour from now (e.g. "today"
 * asked at 23:00) it is stretched to the next hour so there is something to look at.
 */
function hourRangeOn(date: DateTime, hours: HourRange, now: DateTime): TimeSpan {
  const start = atLocalHour(date, hours.startHour)
  const end = atLocalHour(date, hours.endHour)
  if (end <= now && date.hasSame(now, 'day')) {
    return spanOf(now, now.plus({ hours: EXPLICIT_TIME_WINDOW_HOURS }))
  }
  if (end <= now) return spanOf(start, end)
  return spanOf(laterOf(start, now), end)
}

// ---- explicit clock times ---------------------------------------------------------------

function explicitTimeWindow(
  parsed: chrono.ParsedResult,
  day: ResolvedDay | null,
  dayPart: DayPart | null,
  now: DateTime,
): ResolvedTime {
  const start =
    day === null ? nextOccurrence(parsed, dayPart, now) : timeOnDay(parsed, day, dayPart)
  return clockTimeWindow(start, day?.label ?? dayLabel(start.startOf('day'), now))
}

/** One hour from `start`, labelled "today at 18:00" (plus an optional note in brackets). */
function clockTimeWindow(start: DateTime, dayLabelText: string, note = ''): ResolvedTime {
  const end = start.plus({ hours: EXPLICIT_TIME_WINDOW_HOURS })
  const label = `${dayLabelText} at ${start.toFormat('HH:mm')}${note}`
  return { window: spanOf(start, end), label, granularity: 'hour' }
}

/**
 * A clock time the user placed today ("this morning at 9", "tonight at 7", "today at 09:00").
 * Still ahead: that time. Passed while the named part of the day (or the waking day, for
 * "today") is still under way: the rest of it, since the user asked about today. All over: the
 * same time tomorrow. The label says which, so the answer reads naturally.
 */
function todaysClockTimeWindow(
  parsed: chrono.ParsedResult,
  dayPart: DayPart | null,
  now: DateTime,
): ResolvedTime {
  const today = now.startOf('day')
  const start = todaysSlot(parsed, dayPart, now)
  if (start >= now.startOf('hour')) return clockTimeWindow(start, 'today')
  const stretch = namedStretch(dayPart)
  const passedNote = `(${start.toFormat('HH:mm')} has passed)`
  if (atLocalHour(today, stretch.hours.endHour) > now) {
    return {
      window: hourRangeOn(today, stretch.hours, now),
      label: `the rest of ${stretch.phrase} ${passedNote}`,
      granularity: dayPart === null ? 'day' : 'part_of_day',
    }
  }
  return clockTimeWindow(start.plus({ days: 1 }), 'tomorrow', ` (${stretch.phrase} has passed)`)
}

/**
 * Today's slot for the time. A day part fixes am/pm ("this evening at 7" is 19:00); with just
 * "today", an hour that could be either ("today at 9") is the one still ahead, if any.
 */
function todaysSlot(parsed: chrono.ParsedResult, dayPart: DayPart | null, now: DateTime): DateTime {
  const today = now.startOf('day')
  const hour = hourOnDay(parsed, dayPart)
  const slot = atLocalHour(today, hour, minuteOf(parsed))
  if (dayPart !== null || !isAmbiguousHour(parsed, hour)) return slot
  const pmSlot = atLocalHour(today, hour + HOURS_TO_PM, minuteOf(parsed))
  return slot >= now.startOf('hour') ? slot : pmSlot
}

/** The stretch of today the user named: a day part, or the waking day for a plain "today". */
function namedStretch(dayPart: DayPart | null): { hours: HourRange; phrase: string } {
  if (dayPart === null) return { hours: WAKING_DAY, phrase: 'today' }
  return { hours: DAY_PARTS[dayPart], phrase: dayPartLabel(dayPart, 'today') }
}

function timeOnDay(
  parsed: chrono.ParsedResult,
  day: ResolvedDay,
  dayPart: DayPart | null,
): DateTime {
  return atLocalHour(day.date, hourOnDay(parsed, dayPart), minuteOf(parsed))
}

/**
 * No day given: the first upcoming slot. A bare hour with no day part ("at 6") could be am or
 * pm, so after 06:00 it means 18:00 today; once both have passed, 06:00 tomorrow. A time
 * earlier in the current hour still counts: that forecast hour is under way.
 */
function nextOccurrence(
  parsed: chrono.ParsedResult,
  dayPart: DayPart | null,
  now: DateTime,
): DateTime {
  const hour = clockHour(parsed, dayPart)
  const minute = minuteOf(parsed)
  const today = now.startOf('day')
  const todayCandidates = [atLocalHour(today, hour, minute)]
  if (dayPart === null && isAmbiguousHour(parsed, hour)) {
    todayCandidates.push(atLocalHour(today, hour + HOURS_TO_PM, minute))
  }
  const hasNotPassed = (start: DateTime) => start >= now.startOf('hour')
  return todayCandidates.find(hasNotPassed) ?? atLocalHour(today.plus({ days: 1 }), hour, minute)
}

/** chrono's hour, moved to pm when the day part says so ("this evening at 7" → 19). */
function clockHour(parsed: chrono.ParsedResult, dayPart: DayPart | null): number {
  const hour = parsed.start.get('hour') ?? 0
  const pmByContext = dayPart !== null && AFTERNOON_OR_LATER.includes(dayPart)
  if (pmByContext && isAmbiguousHour(parsed, hour)) return hour + HOURS_TO_PM
  return hour
}

/**
 * On a given day there is no "next occurrence" to pick, so guess like a person would: plans
 * happen in waking hours, so a bare hour up to LATEST_PM_GUESS_HOUR is pm.
 */
function hourOnDay(parsed: chrono.ParsedResult, dayPart: DayPart | null): number {
  const hour = clockHour(parsed, dayPart)
  const isEarlyBareHour = hour <= LATEST_PM_GUESS_HOUR && isAmbiguousHour(parsed, hour)
  return dayPart === null && isEarlyBareHour ? hour + HOURS_TO_PM : hour
}

/** "at 6" or "7:30" could be am or pm; "6pm", "19:30" and "07:30" cannot. */
function isAmbiguousHour(parsed: chrono.ParsedResult, hour: number): boolean {
  if (parsed.start.isCertain('meridiem')) return false
  if (LEADING_ZERO_CLOCK_TIME.test(parsed.text)) return false
  return hour > 0 && hour < NOON_HOUR
}

function minuteOf(parsed: chrono.ParsedResult): number {
  return parsed.start.get('minute') ?? 0
}

function laterOf(first: DateTime, second: DateTime): DateTime {
  return first > second ? first : second
}
