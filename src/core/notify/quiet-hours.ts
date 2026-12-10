// Quiet hours: a local "HH:mm" window in which no proactive notification is sent.
// The window may wrap midnight (22:00–07:00). `start` is inclusive, `end` exclusive,
// and start === end means an empty window (never quiet).
import type { DateTime } from 'luxon'
import type { QuietHours } from './types'

const CLOCK_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/
const MINUTES_PER_HOUR = 60

/** `localNow` must already be in the user's zone (Europe/London). */
export function isInQuietHours(localNow: DateTime, quietHours: QuietHours | null): boolean {
  if (!quietHours) return false
  const nowMinute = localNow.hour * MINUTES_PER_HOUR + localNow.minute
  const start = parseClockTime(quietHours.start)
  const end = parseClockTime(quietHours.end)
  if (start === end) return false
  if (start < end) return nowMinute >= start && nowMinute < end
  return nowMinute >= start || nowMinute < end
}

/** "HH:mm" → minutes since local midnight. */
function parseClockTime(clockTime: string): number {
  const match = CLOCK_TIME.exec(clockTime)
  if (!match) throw new Error(`quietHours: expected HH:mm, got '${clockTime}'`)
  return Number(match[1]) * MINUTES_PER_HOUR + Number(match[2])
}
