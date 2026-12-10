// Activity thresholds: the numbers a scorer compares forecast hours against.
// Per-user overrides (user_activity_settings: from "I don't mind drizzle" or repeated
// "Not needed" feedback) are merged onto the activity defaults, then clamped to the same
// bounds the Intent schema allows for customConditions, so no source can produce nonsense.

export interface Thresholds {
  /** Maximum acceptable probability of rain, 0–1. */
  maxRainProb: number
  /** Drizzle tolerance: hours with less rain than this (mm/h) don't count as rain. */
  minRainMm: number
  minTempC: number
  maxWindMph: number
  needsDaylight: boolean
}

export type ThresholdOverrides = Partial<Thresholds>

interface Bounds {
  min: number
  max: number
}

/** Also the bounds of CustomConditionsSchema (core/intent/schema.ts); minRainMm only has a floor. */
export const THRESHOLD_BOUNDS = {
  maxRainProb: { min: 0, max: 1 },
  minRainMm: { min: 0, max: Number.POSITIVE_INFINITY },
  minTempC: { min: -10, max: 35 },
  maxWindMph: { min: 0, max: 60 },
} as const satisfies Record<string, Bounds>

/** Overrides win; `undefined` values are ignored (they never erase a default). */
export function mergeThresholds(defaults: Thresholds, overrides: ThresholdOverrides): Thresholds {
  return clampThresholds({ ...defaults, ...withoutUndefined(overrides) })
}

function withoutUndefined(overrides: ThresholdOverrides): ThresholdOverrides {
  const defined = Object.entries(overrides).filter(([, value]) => value !== undefined)
  return Object.fromEntries(defined) as ThresholdOverrides
}

function clampThresholds(thresholds: Thresholds): Thresholds {
  return {
    maxRainProb: clamp(thresholds.maxRainProb, THRESHOLD_BOUNDS.maxRainProb),
    minRainMm: clamp(thresholds.minRainMm, THRESHOLD_BOUNDS.minRainMm),
    minTempC: clamp(thresholds.minTempC, THRESHOLD_BOUNDS.minTempC),
    maxWindMph: clamp(thresholds.maxWindMph, THRESHOLD_BOUNDS.maxWindMph),
    needsDaylight: thresholds.needsDaylight,
  }
}

function clamp(value: number, bounds: Bounds): number {
  return Math.min(bounds.max, Math.max(bounds.min, value))
}
