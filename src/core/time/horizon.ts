// Decides which forecast resolution can answer a window (hourly, daily or beyond the forecast)
// and how confident the answer is. Scorers check this first: only hourly answers may name
// exact times, and "beyond" answers carry no weather verdict at all.

import type { Forecast, ForecastHour } from '../weather/types'
import { HOUR_MS, localDateOf, toMillis } from './local-time'
import type { Confidence, Horizon, TimeSpan } from './types'

/** Hourly answers for windows starting within this many hours are "high" confidence. */
export const HIGH_CONFIDENCE_MAX_HOURS_AHEAD = 24

export function horizonFor(window: TimeSpan, forecast: Forecast): Horizon {
  if (isWithinHours(window, forecast.hours)) return 'hourly'
  const startDate = localDateOf(window.start)
  if (forecast.days.some((day) => day.date === startDate)) return 'daily'
  return 'beyond'
}

/** The coarser of two horizons, e.g. for a route that uses two places' forecasts. */
export function coarserHorizon(first: Horizon, second: Horizon): Horizon {
  const order: readonly Horizon[] = ['hourly', 'daily', 'beyond']
  return order.indexOf(first) >= order.indexOf(second) ? first : second
}

export function confidenceFor(horizon: Horizon, now: string, windowStart: string): Confidence {
  if (horizon !== 'hourly') return 'low'
  const hoursAhead = (toMillis(windowStart) - toMillis(now)) / HOUR_MS
  return hoursAhead <= HIGH_CONFIDENCE_MAX_HOURS_AHEAD ? 'high' : 'medium'
}

function isWithinHours(window: TimeSpan, hours: readonly ForecastHour[]): boolean {
  const firstHour = hours[0]
  const lastHour = hours[hours.length - 1]
  if (firstHour === undefined || lastHour === undefined) return false
  const coveredStart = toMillis(firstHour.time)
  const coveredEnd = toMillis(lastHour.time) + HOUR_MS
  return toMillis(window.start) >= coveredStart && toMillis(window.end) <= coveredEnd
}
