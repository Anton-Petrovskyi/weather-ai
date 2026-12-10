// Maps a preference statement ("I don't mind drizzle when I cycle") to threshold overrides
// for one activity, and describes the change back to the user in one sentence.
// Tolerant preferences never make an activity stricter, and "rain_averse" never loosens it.

import { mergeThresholds, type ThresholdOverrides, type Thresholds } from '../activities/thresholds'
import type { Preference } from '../intent/schema'
import { roundTo } from '../lib/numbers'

/** Drizzle tolerance (mm/h) for "I don't mind drizzle". */
export const DRIZZLE_OK_MIN_RAIN_MM = 0.5
/** Light-rain tolerance (mm/h) for "a bit of rain is fine". */
export const LIGHT_RAIN_OK_MIN_RAIN_MM = 1.0
export const LIGHT_RAIN_OK_EXTRA_RAIN_PROB = 0.2
/** "I hate getting wet": count even the lightest drizzle and accept a smaller chance. */
export const RAIN_AVERSE_MIN_RAIN_MM = 0.05
export const RAIN_AVERSE_LESS_RAIN_PROB = 0.15
export const COLD_OK_EXTRA_DEGREES_C = 5
export const WIND_OK_EXTRA_MPH = 10

/** Probabilities are kept to 2 decimals so 0.4 − 0.15 is 0.25, not 0.25000000000000006. */
const PROBABILITY_DECIMALS = 2

/** Only the thresholds the preference changes, clamped to the shared bounds. */
export function overridesForPreference(
  preference: Preference,
  current: Thresholds,
): ThresholdOverrides {
  const raw = rawOverrides(preference, current)
  const clamped = mergeThresholds(current, raw)
  const changedKeys = Object.keys(raw) as (keyof Thresholds)[]
  return Object.fromEntries(changedKeys.map((key) => [key, clamped[key]])) as ThresholdOverrides
}

function rawOverrides(preference: Preference, current: Thresholds): ThresholdOverrides {
  switch (preference) {
    case 'drizzle_ok':
      return { minRainMm: Math.max(current.minRainMm, DRIZZLE_OK_MIN_RAIN_MM) }
    case 'light_rain_ok':
      return {
        maxRainProb: probability(current.maxRainProb + LIGHT_RAIN_OK_EXTRA_RAIN_PROB),
        minRainMm: Math.max(current.minRainMm, LIGHT_RAIN_OK_MIN_RAIN_MM),
      }
    case 'rain_averse':
      return {
        maxRainProb: probability(current.maxRainProb - RAIN_AVERSE_LESS_RAIN_PROB),
        minRainMm: Math.min(current.minRainMm, RAIN_AVERSE_MIN_RAIN_MM),
      }
    case 'cold_ok':
      return { minTempC: current.minTempC - COLD_OK_EXTRA_DEGREES_C }
    case 'wind_ok':
      return { maxWindMph: current.maxWindMph + WIND_OK_EXTRA_MPH }
  }
}

function probability(value: number): number {
  return roundTo(value, PROBABILITY_DECIMALS)
}
