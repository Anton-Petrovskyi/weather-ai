// Activity thresholds: the numbers a scorer compares forecast hours against.
// Per-user overrides (from feedback or settings) are merged onto activity defaults.

export interface Thresholds {
  /** Maximum acceptable probability of rain, 0–1. */
  maxRainProb: number
  minTempC: number
  maxWindMph: number
  needsDaylight: boolean
}

export type ThresholdOverrides = Partial<Thresholds>

export function mergeThresholds(_defaults: Thresholds, _overrides: ThresholdOverrides): Thresholds {
  throw new Error('Not implemented: mergeThresholds')
}
