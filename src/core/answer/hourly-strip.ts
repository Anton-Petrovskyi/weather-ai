// View model for the hourly strip under a chat answer: one cell per forecast hour in the
// assessed window, with an icon and the same rounded figures the text uses. Hours that fail
// the activity's thresholds (counted rain, cold, wind, dark) are highlighted: they drove the
// verdict. Daily-horizon windows (days 3–7) have no hourly points, so the strip is empty.
import { isGoodHour } from '../activities/best-window'
import { hoursInWindow } from '../activities/scoring-helpers'
import type { Thresholds } from '../activities/thresholds'
import type { TimeSpan } from '../time/types'
import type { ForecastHour } from '../weather/types'
import { clockTime, roundedPercent } from './format'

export type StripIcon = 'sun' | 'cloud' | 'drizzle' | 'rain' | 'moon'

export interface StripHour {
  /** Local "HH:mm". */
  time: string
  icon: StripIcon
  rainPct: number
  tempC: number
  windMph: number
  highlight: boolean
}

export const MAX_STRIP_HOURS = 12
/** Below this chance, wet hours still get a dry icon. */
const WET_ICON_MIN_PROB = 0.4
/** At or above this (mm/h), a wet hour is "rain" rather than "drizzle". */
const RAIN_ICON_MIN_MM = 0.5
/** No cloud data in the forecast: a modest chance of rain stands in for "cloudy". */
const CLOUD_ICON_MIN_PROB = 0.2

export function buildHourlyStrip(
  forecastHours: readonly ForecastHour[],
  window: TimeSpan,
  thresholds: Thresholds,
  maxHours = MAX_STRIP_HOURS,
): StripHour[] {
  const hours = hoursInWindow(forecastHours, window).slice(0, maxHours)
  return hours.map((hour) => ({
    time: clockTime(hour.time),
    icon: iconFor(hour),
    rainPct: roundedPercent(hour.rainProb),
    tempC: Math.round(hour.tempC),
    windMph: Math.round(hour.windMph),
    highlight: !isGoodHour(hour, thresholds),
  }))
}

function iconFor(hour: ForecastHour): StripIcon {
  const isWet = hour.rainMm > 0 && hour.rainProb >= WET_ICON_MIN_PROB
  if (isWet) return hour.rainMm >= RAIN_ICON_MIN_MM ? 'rain' : 'drizzle'
  if (!hour.isDaylight) return 'moon'
  return hour.rainProb >= CLOUD_ICON_MIN_PROB ? 'cloud' : 'sun'
}
