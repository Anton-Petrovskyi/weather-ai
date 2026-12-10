// When the engine could send a heads-up for an occurrence: the first engine tick inside the
// actionable window [departure − maxLead, departure − minLead] that is not in quiet hours.
// The engine ticks at `now` (every weather change in the demo ticks at once) and then on every
// quarter hour. Pure: `now` is passed in.
import type { DateTime } from 'luxon'
import { isoFromMillis, toIsoString, toZonedDateTime } from '../time/local-time'
import { isInQuietHours } from './quiet-hours'
import type { NotifyPrefs } from './types'

/** The engine ticks every 15 minutes (on the quarter hours). */
export const TICK_STEP_MIN = 15
const TICK_STEP_MS = TICK_STEP_MIN * 60 * 1000

type AlertTimingPrefs = Pick<NotifyPrefs, 'minLeadMin' | 'maxLeadMin' | 'quietHours'>

/** ISO 8601 of the first tick that may alert, or null when none is left (too late, all quiet). */
export function alertTickFor(
  departAt: string,
  now: string,
  prefs: AlertTimingPrefs,
): string | null {
  const depart = toZonedDateTime(departAt)
  const opens = depart.minus({ minutes: prefs.maxLeadMin })
  const closes = depart.minus({ minutes: prefs.minLeadMin })
  const tick = candidateTicks(toZonedDateTime(now), opens, closes).find(
    (candidate) => !isInQuietHours(candidate, prefs.quietHours),
  )
  return tick === undefined ? null : toIsoString(tick)
}

/** `now` if it is inside the window, then every quarter hour after `now` inside it. */
function candidateTicks(now: DateTime, opens: DateTime, closes: DateTime): DateTime[] {
  const ticks = now >= opens && now <= closes ? [now] : []
  const firstStep = Math.max(stepAfter(now.toMillis()), stepAtOrAfter(opens.toMillis()))
  for (let step = firstStep; step * TICK_STEP_MS <= closes.toMillis(); step += 1) {
    ticks.push(toZonedDateTime(isoFromMillis(step * TICK_STEP_MS)))
  }
  return ticks
}

function stepAfter(millis: number): number {
  return Math.floor(millis / TICK_STEP_MS) + 1
}

function stepAtOrAfter(millis: number): number {
  return Math.ceil(millis / TICK_STEP_MS)
}
