// Rain judgement with the user's drizzle tolerance: hours (or days) with less rain than
// `minRainMm` per hour don't count, so "I don't mind drizzle" really lowers the risk.
import type { ForecastDay, ForecastHour } from '../weather/types'
import type { Thresholds } from './thresholds'

/** Peak rain at or above this (mm/h) is "heavy". */
export const HEAVY_RAIN_MM = 2.0
/**
 * Daily points only give a day total. We assume a wet day's rain falls in about four hours,
 * so a day counts as rainy when its total reaches minRainMm × 4 (and heavy at 2.0 × 4 mm).
 */
export const ASSUMED_WET_HOURS_PER_DAY = 4

export function isCountedRainHour(hour: ForecastHour, thresholds: Thresholds): boolean {
  return hour.rainMm >= thresholds.minRainMm
}

/** Highest rain probability among hours whose rain counts; 0 if none do. */
export function hourlyRainRisk(hours: readonly ForecastHour[], thresholds: Thresholds): number {
  const counted = hours.filter((hour) => isCountedRainHour(hour, thresholds))
  return Math.max(0, ...counted.map((hour) => hour.rainProb))
}

/** Rain was likely but every wet hour stays under the drizzle tolerance. */
export function isDrizzleOnlyHours(
  hours: readonly ForecastHour[],
  thresholds: Thresholds,
): boolean {
  if (hours.some((hour) => isCountedRainHour(hour, thresholds))) return false
  return hours.some((hour) => hour.rainMm > 0 && hour.rainProb > thresholds.maxRainProb)
}

/** Decides whether one hour counts as "rain" for an activity (the scorer's own rule). */
export type RainyHourRule = (hour: ForecastHour, thresholds: Thresholds) => boolean

/**
 * The shared verdict rule (verdict.ts) for one hour: rain that counts, with a chance above the
 * maximum acceptable one. A chance exactly at the limit is still fine.
 */
export function isRainyHour(hour: ForecastHour, thresholds: Thresholds): boolean {
  return isCountedRainHour(hour, thresholds) && hour.rainProb > thresholds.maxRainProb
}

export function isCountedRainDay(day: ForecastDay, thresholds: Thresholds): boolean {
  return day.rainMm >= thresholds.minRainMm * ASSUMED_WET_HOURS_PER_DAY
}

export function dailyRainRisk(days: readonly ForecastDay[], thresholds: Thresholds): number {
  const counted = days.filter((day) => isCountedRainDay(day, thresholds))
  return Math.max(0, ...counted.map((day) => day.rainProb))
}

export function isDrizzleOnlyDays(days: readonly ForecastDay[], thresholds: Thresholds): boolean {
  if (days.some((day) => isCountedRainDay(day, thresholds))) return false
  return days.some((day) => day.rainMm > 0 && day.rainProb > thresholds.maxRainProb)
}

export function isHeavyRainDay(day: ForecastDay): boolean {
  return day.rainMm >= HEAVY_RAIN_MM * ASSUMED_WET_HOURS_PER_DAY
}
