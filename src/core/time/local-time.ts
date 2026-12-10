// Europe/London time helpers: the one place that knows the zone, so every module reads and
// writes times the same way: ISO 8601 strings with offset at the edges, London DateTimes
// inside. The POC is London-only, so no helper takes a zone. Never reads the system clock.
import { DateTime } from 'luxon'
import type { TimeSpan } from './types'

export const LONDON_ZONE = 'Europe/London'
export const HOUR_MS = 60 * 60 * 1000

/** Parses an ISO string with offset (keeping its instant) into London time. Throws on bad input. */
export function toZonedDateTime(iso: string): DateTime {
  const parsed = DateTime.fromISO(iso, { setZone: true }).setZone(LONDON_ZONE)
  if (!parsed.isValid) throw new Error(`Invalid ISO time: '${iso}'`)
  return parsed
}

/**
 * Parses London wall-clock time without an offset, e.g. "2027-06-15T17:00" (a bare date gives
 * its midnight). Returns an invalid DateTime for bad input: check `isValid` where it matters.
 */
export function parseLocalDateTime(text: string): DateTime {
  return DateTime.fromISO(text, { zone: LONDON_ZONE })
}

/** ISO 8601 in London time, with offset and no milliseconds: "2027-06-15T17:00:00+01:00". */
export function toIsoString(dateTime: DateTime): string {
  const iso = dateTime.setZone(LONDON_ZONE).toISO({ suppressMilliseconds: true })
  if (iso === null) throw new Error(`Cannot format invalid DateTime: ${dateTime.invalidReason}`)
  return iso
}

export function toMillis(iso: string): number {
  return toZonedDateTime(iso).toMillis()
}

export function isoFromMillis(millis: number): string {
  return toIsoString(DateTime.fromMillis(millis))
}

export function spanOf(start: DateTime, end: DateTime): TimeSpan {
  return { start: toIsoString(start), end: toIsoString(end) }
}

/** The given local hour (wall clock) on `day`'s calendar date; DST-safe. */
export function atLocalHour(day: DateTime, hour: number, minute = 0): DateTime {
  return day.startOf('day').set({ hour, minute })
}

/** Local calendar date (YYYY-MM-DD) of an ISO instant or a DateTime. */
export function localDateOf(time: string | DateTime): string {
  const local = typeof time === 'string' ? toZonedDateTime(time) : time.setZone(LONDON_ZONE)
  return local.toFormat('yyyy-MM-dd')
}

/** Local wall-clock hour (0–23) of an ISO instant. */
export function localHourOf(iso: string): number {
  return toZonedDateTime(iso).hour
}

/** Local midnight at the start of a YYYY-MM-DD date. */
export function startOfLocalDate(date: string): DateTime {
  const parsed = parseLocalDateTime(date).startOf('day')
  if (!parsed.isValid) throw new Error(`Invalid local date: ${date}`)
  return parsed
}

/** Local midnight at the start of the London date that contains `time`. */
export function startOfLocalDay(time: DateTime): DateTime {
  return time.setZone(LONDON_ZONE).startOf('day')
}

/** Floors to the hour in absolute time (safe on the repeated autumn hour), shown in London. */
export function startOfHour(time: DateTime): DateTime {
  return time.toUTC().startOf('hour').setZone(LONDON_ZONE)
}
