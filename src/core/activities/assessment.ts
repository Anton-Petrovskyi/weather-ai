// Summarises the weather in the hours (or days) a scorer looks at: rain risk, hard-limit
// violations and every number a template may cite. Scorers turn this into a verdict.
import { maxOf, minOf, roundTo, sumOf } from '../lib/numbers'
import { isoFromMillis, toMillis } from '../time/local-time'
import type { Horizon, TimeSpan } from '../time/types'
import type { ForecastDay, ForecastHour } from '../weather/types'
import { daysViolations, hoursViolations } from './conditions'
import {
  dailyRainRisk,
  HEAVY_RAIN_MM,
  hourlyRainRisk,
  isDrizzleOnlyDays,
  isDrizzleOnlyHours,
  isHeavyRainDay,
  isRainyHour,
  type RainyHourRule,
} from './rain'
import { daysInWindow, hoursInWindow, spanOfDays, spanOfHours } from './scoring-helpers'
import type { Thresholds } from './thresholds'
import type { ReasonCode, ScoreInput } from './types'

const RAIN_MM_DECIMALS = 1

export interface Assessment {
  /** The hours (or whole days) actually assessed. */
  window: TimeSpan
  risk: number
  hasHeavyRain: boolean
  isDrizzleOnly: boolean
  violations: ReasonCode[]
  numbers: Record<string, number>
  /** Hourly only: when the first rainy hour (by the scorer's rule) begins, within the window. */
  rainStartsAt?: string | undefined
}

/** How a single-location scorer looks at the window's hours. */
export interface HourlyOptions {
  /** Picks the hours that matter from those overlapping the window (default: all of them). */
  selectHours?: (hours: ForecastHour[]) => ForecastHour[]
  /** Which hours count as rainy for rainStartsAt (default: the shared verdict rule). */
  isRainy?: RainyHourRule
}

/** Expects at least one hour. `requested` is the window the user asked about. */
export function assessHours(
  hours: readonly ForecastHour[],
  thresholds: Thresholds,
  requested: TimeSpan,
  isRainy: RainyHourRule = isRainyHour,
): Assessment {
  const risk = hourlyRainRisk(hours, thresholds)
  const rainyHours = hours.filter((hour) => isRainy(hour, thresholds))
  return {
    window: spanOfHours(hours),
    risk,
    hasHeavyRain: maxOf(hours, (hour) => hour.rainMm) >= HEAVY_RAIN_MM,
    isDrizzleOnly: isDrizzleOnlyHours(hours, thresholds),
    violations: hoursViolations(hours, thresholds),
    numbers: hourlyNumbers(hours, risk),
    rainStartsAt: rainStartTime(rainyHours, requested.start),
  }
}

/** Expects at least one day. */
export function assessDays(days: readonly ForecastDay[], thresholds: Thresholds): Assessment {
  const risk = dailyRainRisk(days, thresholds)
  return {
    window: spanOfDays(days),
    risk,
    hasHeavyRain: days.some(isHeavyRainDay),
    isDrizzleOnly: isDrizzleOnlyDays(days, thresholds),
    violations: daysViolations(days, thresholds),
    numbers: dailyNumbers(days, risk),
  }
}

/** Single-location scorers: assess the window's (selected) hours, or its days. */
export function assessWindow(
  input: ScoreInput,
  horizon: Exclude<Horizon, 'beyond'>,
  options: HourlyOptions = {},
): Assessment {
  if (horizon === 'daily') {
    return assessDays(daysInWindow(input.forecast.days, input.window), input.thresholds)
  }
  const overlapping = hoursInWindow(input.forecast.hours, input.window)
  const hours = options.selectHours?.(overlapping) ?? overlapping
  return assessHours(hours, input.thresholds, input.window, options.isRainy)
}

/**
 * The first rainy hour's start, but never before the window starts: rain in the 17:00 hour
 * for a 17:45 ride is already falling when the user sets off, so it "starts" at 17:45.
 */
function rainStartTime(
  rainyHours: readonly ForecastHour[],
  windowStart: string,
): string | undefined {
  const firstRainyHour = rainyHours[0]
  if (firstRainyHour === undefined) return undefined
  return isoFromMillis(Math.max(toMillis(firstRainyHour.time), toMillis(windowStart)))
}

function hourlyNumbers(hours: readonly ForecastHour[], rainRisk: number): Record<string, number> {
  return {
    rainRisk,
    maxRainProb: maxOf(hours, (hour) => hour.rainProb),
    totalRainMm: roundTo(
      sumOf(hours, (hour) => hour.rainMm),
      RAIN_MM_DECIMALS,
    ),
    peakRainMm: maxOf(hours, (hour) => hour.rainMm),
    minTempC: minOf(hours, (hour) => hour.tempC),
    maxTempC: maxOf(hours, (hour) => hour.tempC),
    maxWindMph: maxOf(hours, (hour) => hour.windMph),
    maxGustMph: maxOf(hours, (hour) => hour.gustMph),
  }
}

function dailyNumbers(days: readonly ForecastDay[], rainRisk: number): Record<string, number> {
  return {
    rainRisk,
    maxRainProb: maxOf(days, (day) => day.rainProb),
    totalRainMm: roundTo(
      sumOf(days, (day) => day.rainMm),
      RAIN_MM_DECIMALS,
    ),
    minTempC: minOf(days, (day) => day.minTempC),
    maxTempC: maxOf(days, (day) => day.maxTempC),
    maxWindMph: maxOf(days, (day) => day.maxWindMph),
    maxGustMph: maxOf(days, (day) => day.maxGustMph),
  }
}
