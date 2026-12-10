// Works out which local calendar day a time reference means: "tomorrow" (with the
// night-owl rule), "today", a weekday (with the same-day cutoff) or a date chrono parsed.
// Also the human label for that day ("today", "tomorrow", "Saturday", "Saturday 26 December").
import type * as chrono from 'chrono-node'
import type { DateTime } from 'luxon'

/** Before 04:00 "tomorrow" still means the coming daytime: the user hasn't slept yet. */
export const NIGHT_OWL_CUTOFF_HOUR = 4
/** A weekday name said on that same weekday means today until 18:00, then next week. */
export const SAME_WEEKDAY_CUTOFF_HOUR = 18

export const LUXON_SATURDAY = 6
export const LUXON_SUNDAY = 7
const DAYS_IN_WEEK = 7

export type DayKind = 'today' | 'tomorrow' | 'named'

export interface ResolvedDay {
  /** Start of the local calendar day. */
  date: DateTime
  kind: DayKind
  label: string
}

export function resolveDay(
  text: string,
  parsed: chrono.ParsedResult | null,
  now: DateTime,
): ResolvedDay | null {
  if (/\btomorrow\b/.test(text)) return tomorrow(now)
  if (/\btoday\b/.test(text)) return { date: now.startOf('day'), kind: 'today', label: 'today' }
  if (parsed === null) return null
  if (isWeekdayOnly(parsed, text)) return namedDay(weekdayDate(parsed, text, now), now)
  if (parsed.start.isCertain('day')) return namedDay(dateFromComponents(parsed, now), now)
  return null
}

function tomorrow(now: DateTime): ResolvedDay {
  const isNightOwl = now.hour < NIGHT_OWL_CUTOFF_HOUR
  const date = now.startOf('day').plus({ days: isNightOwl ? 0 : 1 })
  return { date, kind: 'tomorrow', label: 'tomorrow' }
}

export function namedDay(date: DateTime, now: DateTime): ResolvedDay {
  return { date, kind: 'named', label: dayLabel(date, now) }
}

/** "Saturday" or "next Saturday" (not "Saturday 12th", not "last Saturday"): our own rules. */
function isWeekdayOnly(parsed: chrono.ParsedResult, text: string): boolean {
  const start = parsed.start
  return start.isCertain('weekday') && !start.isCertain('day') && !/\blast\b/.test(text)
}

/**
 * "Saturday" is the coming one, or today until SAME_WEEKDAY_CUTOFF_HOUR.
 * "next Saturday" is ambiguous in UK usage ("this coming" or "the week after"); we take the
 * simplest reading: the first Saturday after today. The answer's label names the day.
 */
function weekdayDate(parsed: chrono.ParsedResult, text: string, now: DateTime): DateTime {
  const weekday = luxonWeekdayOf(parsed)
  const today = now.startOf('day')
  const saysNext = /\bnext\b/.test(text)
  const isStillToday = weekday === now.weekday && now.hour < SAME_WEEKDAY_CUTOFF_HOUR
  if (isStillToday && !saysNext) return today
  return today.plus({ days: daysUntilWeekday(now.weekday, weekday) })
}

/** chrono counts Sunday as 0, Luxon as 7. */
function luxonWeekdayOf(parsed: chrono.ParsedResult): number {
  const chronoWeekday = parsed.start.get('weekday') ?? 0
  return chronoWeekday === 0 ? LUXON_SUNDAY : chronoWeekday
}

/** Days from one Luxon weekday to the next `toWeekday`: 1–7, never 0 (that is next week). */
export function daysUntilWeekday(fromWeekday: number, toWeekday: number): number {
  const daysAhead = (toWeekday - fromWeekday + DAYS_IN_WEEK) % DAYS_IN_WEEK
  return daysAhead === 0 ? DAYS_IN_WEEK : daysAhead
}

function dateFromComponents(parsed: chrono.ParsedResult, now: DateTime): DateTime {
  return now.startOf('day').set({
    year: parsed.start.get('year') ?? now.year,
    month: parsed.start.get('month') ?? now.month,
    day: parsed.start.get('day') ?? now.day,
  })
}

/** "today", "tomorrow", "Saturday" (within a week) or "Saturday 26 December". */
export function dayLabel(date: DateTime, now: DateTime): string {
  const daysAhead = Math.round(date.diff(now.startOf('day'), 'days').days)
  if (daysAhead === 0) return 'today'
  if (daysAhead === 1) return 'tomorrow'
  if (daysAhead > 1 && daysAhead < DAYS_IN_WEEK) return date.toFormat('cccc')
  return date.toFormat('cccc d LLLL')
}
