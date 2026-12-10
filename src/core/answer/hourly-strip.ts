// View model for the hourly strip under a chat answer: one cell per forecast hour in the
// assessed window, with an icon and the same rounded figures the text uses. Hours that fail
// the activity's thresholds (counted rain, cold, wind, dark) are highlighted: they drove the
// verdict. Daily-horizon windows (days 3–7) have no hourly points, so the strip is empty.
// A best-time answer's strip also marks the hours of the slot it picked (`chosen`).
import { isGoodHour } from '../activities/best-window'
import { hoursInWindow } from '../activities/scoring-helpers'
import type { Thresholds } from '../activities/thresholds'
import { spanOf, startOfHour, toZonedDateTime } from '../time/local-time'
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
  /** Best-time answers only: the hour is part of the slot the answer picked. */
  chosen?: boolean
}

export const MAX_STRIP_HOURS = 12
/** A trip's strip starts up to this many hours before departure (not before the current hour)… */
const TRIP_STRIP_HOURS_BEFORE = 2
/** …and ends this long after arrival, so leaving earlier or later can be read off it. */
const TRIP_STRIP_HOURS_AFTER = 1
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
): StripHour[] {
  const hours = hoursInWindow(forecastHours, window).slice(0, MAX_STRIP_HOURS)
  return hours.map((hour) => stripHour(hour, thresholds))
}

/**
 * The strip under a best-time answer: the searched hours (the last MAX_STRIP_HOURS of them up to
 * the slot's end, if the search is longer), with the slot's hours marked.
 */
export function buildBestTimeStrip(
  forecastHours: readonly ForecastHour[],
  searched: TimeSpan,
  slot: TimeSpan,
  thresholds: Thresholds,
): StripHour[] {
  const latestStart = toZonedDateTime(slot.end).minus({ hours: MAX_STRIP_HOURS })
  const searchStart = startOfHour(toZonedDateTime(searched.start))
  const start = latestStart > searchStart ? startOfHour(latestStart) : searchStart
  const window = spanOf(start, toZonedDateTime(searched.end))
  const hours = hoursInWindow(forecastHours, window).slice(0, MAX_STRIP_HOURS)
  const slotHours = hoursInWindow(hours, slot)
  return hours.map((hour) => ({ ...stripHour(hour, thresholds), chosen: slotHours.includes(hour) }))
}

function stripHour(hour: ForecastHour, thresholds: Thresholds): StripHour {
  return {
    time: clockTime(hour.time),
    icon: iconFor(hour),
    rainPct: roundedPercent(hour.rainProb),
    tempC: Math.round(hour.tempC),
    windMph: Math.round(hour.windMph),
    highlight: !isGoodHour(hour, thresholds),
  }
}

/**
 * The strip for a follow-up about one trip ("show the hourly forecast" after a notification):
 * the hours around it rather than only the ride's, so the user sees when to go instead.
 */
export function tripStripWindow(trip: TimeSpan, now: string): TimeSpan {
  const departure = toZonedDateTime(trip.start)
  const earliest = startOfHour(departure.minus({ hours: TRIP_STRIP_HOURS_BEFORE }))
  const currentHour = startOfHour(toZonedDateTime(now))
  const start = currentHour > earliest && currentHour < departure ? currentHour : earliest
  const end = toZonedDateTime(trip.end).plus({ hours: TRIP_STRIP_HOURS_AFTER })
  return spanOf(start, end)
}

function iconFor(hour: ForecastHour): StripIcon {
  const isWet = hour.rainMm > 0 && hour.rainProb >= WET_ICON_MIN_PROB
  if (isWet) return hour.rainMm >= RAIN_ICON_MIN_MM ? 'rain' : 'drizzle'
  if (!hour.isDaylight) return 'moon'
  return hour.rainProb >= CLOUD_ICON_MIN_PROB ? 'cloud' : 'sun'
}
