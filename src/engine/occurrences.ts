// Steps 1–2 of a tick: which routine occurrences are due (departing within the look-ahead
// window) and what the latest forecast says about each (both ends of the route, as issued
// at `now`, scored with the user's merged thresholds).
import type { DateTime } from 'luxon'
import { scoreRoute } from '@/core/activities/route'
import type { Thresholds } from '@/core/activities/thresholds'
import { DEFAULT_NOTIFY_PREFS, type LatestScore } from '@/core/notify/should-notify'
import { nextOccurrences } from '@/core/routines/routine-rule'
import { localDateOf, toIsoString, toMillis } from '@/core/time/local-time'
import type { WeatherProvider } from '@/providers/weather/weather-provider'
import type { PlacePoint, WatchedRoutine } from './types'

/** Matches shouldNotify's max lead (60 min): nothing further ahead could alert yet. */
export const LOOK_AHEAD_MIN = DEFAULT_NOTIFY_PREFS.maxLeadMin

export interface DueOccurrence {
  routine: WatchedRoutine
  /** Departure, ISO 8601. */
  departAt: string
  /** The occurrence's London date, YYYY-MM-DD (part of the dedup key). */
  occurrenceDate: string
}

/** Occurrences departing in [now, now + LOOK_AHEAD_MIN]; the end is inclusive like max lead. */
export function findDueOccurrences(
  routines: readonly WatchedRoutine[],
  now: DateTime,
): DueOccurrence[] {
  const from = toIsoString(now)
  const to = toIsoString(now.plus({ minutes: LOOK_AHEAD_MIN, milliseconds: 1 }))
  return routines.flatMap((routine) => occurrencesOf(routine, from, to))
}

/** Occurrences in [from, to), as due occurrences. */
export function occurrencesOf(routine: WatchedRoutine, from: string, to: string): DueOccurrence[] {
  return nextOccurrences(routine.rrule, from, to).map((departAt) => ({
    routine,
    departAt,
    occurrenceDate: localDateOf(departAt),
  }))
}

export async function assessOccurrence(
  weather: WeatherProvider,
  due: DueOccurrence,
  thresholds: Thresholds,
  now: DateTime,
): Promise<LatestScore> {
  const [startForecast, endForecast] = await Promise.all([
    weather.getForecast(forecastRequest(due.routine.start, now)),
    weather.getForecast(forecastRequest(due.routine.end, now)),
  ])
  const score = scoreRoute({
    activityId: due.routine.activityId,
    startForecast,
    endForecast,
    departAt: due.departAt,
    durationMin: due.routine.durationMin,
    thresholds,
    now: toIsoString(now),
  })
  return { forecastIssuedAt: olderOf(startForecast.issuedAt, endForecast.issuedAt), score }
}

function forecastRequest(place: PlacePoint, asOf: DateTime) {
  return { lat: place.lat, lon: place.lon, asOf }
}

/** The older issue time: the score is only as fresh as its stalest input. */
function olderOf(first: string, second: string): string {
  return toMillis(first) <= toMillis(second) ? first : second
}
