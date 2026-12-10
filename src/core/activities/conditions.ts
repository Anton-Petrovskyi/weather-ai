// Hard limits other than rain: too cold, too windy, too gusty, dark. Any one of them makes
// an activity a "bad" idea regardless of rain.
import type { ForecastDay, ForecastHour } from '../weather/types'
import type { Thresholds } from './thresholds'
import type { ReasonCode } from './types'

/** Gusts are tolerated up to 1.5 × the sustained wind limit before they count. */
export const GUST_FACTOR = 1.5

export function hourViolations(hour: ForecastHour, thresholds: Thresholds): ReasonCode[] {
  const violations: ReasonCode[] = []
  if (hour.tempC < thresholds.minTempC) violations.push('too_cold')
  if (hour.windMph > thresholds.maxWindMph) violations.push('too_windy')
  if (hour.gustMph > maxGustMph(thresholds)) violations.push('too_gusty')
  if (thresholds.needsDaylight && !hour.isDaylight) violations.push('dark')
  return violations
}

export function hoursViolations(
  hours: readonly ForecastHour[],
  thresholds: Thresholds,
): ReasonCode[] {
  return unique(hours.flatMap((hour) => hourViolations(hour, thresholds)))
}

/**
 * A day is too cold only if even its warmest point is below the limit: daily points can't
 * say when the user goes out. Darkness can't be judged from a day, so it is never flagged.
 */
export function dayViolations(day: ForecastDay, thresholds: Thresholds): ReasonCode[] {
  const violations: ReasonCode[] = []
  if (day.maxTempC < thresholds.minTempC) violations.push('too_cold')
  if (day.maxWindMph > thresholds.maxWindMph) violations.push('too_windy')
  if (day.maxGustMph > maxGustMph(thresholds)) violations.push('too_gusty')
  return violations
}

export function daysViolations(days: readonly ForecastDay[], thresholds: Thresholds): ReasonCode[] {
  return unique(days.flatMap((day) => dayViolations(day, thresholds)))
}

function maxGustMph(thresholds: Thresholds): number {
  return thresholds.maxWindMph * GUST_FACTOR
}

function unique(reasons: readonly ReasonCode[]): ReasonCode[] {
  return [...new Set(reasons)]
}
