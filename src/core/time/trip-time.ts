// The time of a follow-up about one trip, e.g. after a notification about the 17:00 ride home:
// no time means the trip as planned, "earlier" / "later" move the departure by TRIP_SHIFT_MIN,
// and a clock time ("at 16:30") is the new departure. Anything else ("tomorrow", "Saturday
// afternoon") is not about this trip: null, so the caller resolves it the usual way. Pure.
import type { DateTime } from 'luxon'
import { dayLabel } from './days'
import { spanOf, toZonedDateTime } from './local-time'
import { type ResolvedTime, resolveTimeRef } from './resolve'

/** How far "earlier" or "later" moves the departure. */
export const TRIP_SHIFT_MIN = 30

/** "earlier", "a bit later", "a little earlier". */
const SHIFT_PATTERN = /^(?:a (?:bit|little) )?(earlier|later)$/

export interface Trip {
  /** Planned departure, ISO 8601. */
  departAt: string
  durationMin: number
}

export function resolveTripTime(
  timeRef: string | null,
  trip: Trip,
  now: string,
): ResolvedTime | null {
  const text = (timeRef ?? '').trim().toLowerCase()
  if (text === '') return tripWindow(toZonedDateTime(trip.departAt), trip, now, '')
  const shift = SHIFT_PATTERN.exec(text)?.[1]
  if (shift === 'earlier') return shiftedTrip(trip, -TRIP_SHIFT_MIN, now)
  if (shift === 'later') return shiftedTrip(trip, TRIP_SHIFT_MIN, now)
  const resolved = resolveTimeRef(timeRef, now)
  if (resolved?.granularity !== 'hour') return null
  return tripWindow(toZonedDateTime(resolved.window.start), trip, now, '')
}

/** Never earlier than now: a departure in the past is no help. */
function shiftedTrip(trip: Trip, minutes: number, now: string): ResolvedTime {
  const shifted = toZonedDateTime(trip.departAt).plus({ minutes })
  const departAt = notBefore(shifted, toZonedDateTime(now))
  const note = ` (${Math.abs(minutes)} min ${minutes < 0 ? 'earlier' : 'later'})`
  return tripWindow(departAt, trip, now, note)
}

/** Departure to arrival, labelled like a clock time: "today at 16:30 (30 min earlier)". */
function tripWindow(start: DateTime, trip: Trip, now: string, note: string): ResolvedTime {
  const nowLocal = toZonedDateTime(now)
  const label = `${dayLabel(start.startOf('day'), nowLocal)} at ${start.toFormat('HH:mm')}${note}`
  const window = spanOf(start, start.plus({ minutes: trip.durationMin }))
  return { window, label, granularity: 'hour' }
}

function notBefore(time: DateTime, earliest: DateTime): DateTime {
  if (time < earliest) return earliest
  return time
}
