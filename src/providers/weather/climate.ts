// Rough climate numbers behind the mock baseline: London monthly normals (approximately the
// Met Office 1991–2020 averages) plus per-region adjustments. Plausible, not accurate.
import type { RegionId } from './regions'

export interface TemperatureRange {
  minC: number
  maxC: number
}

export interface RegionClimate {
  /** Added to London's nightly minimum (the sea keeps Brighton's nights milder). */
  nightOffsetC: number
  /** Added to London's daily maximum. */
  dayOffsetC: number
  meanWindMph: number
  /** Ceiling for the baseline hourly rain probability; scenarios add real rain. */
  maxBaselineRainProb: number
}

/** January..December. */
const LONDON_MONTHLY_NORMALS: readonly TemperatureRange[] = [
  { minC: 2.5, maxC: 8.5 },
  { minC: 2.5, maxC: 9.0 },
  { minC: 4.0, maxC: 12.0 },
  { minC: 5.5, maxC: 15.0 },
  { minC: 8.5, maxC: 18.5 },
  { minC: 11.5, maxC: 21.5 },
  { minC: 13.5, maxC: 24.0 },
  { minC: 13.5, maxC: 23.5 },
  { minC: 11.0, maxC: 20.5 },
  { minC: 8.5, maxC: 16.0 },
  { minC: 5.0, maxC: 11.5 },
  { minC: 3.0, maxC: 9.0 },
]

/** Baseline rain stays light so a plain day never triggers alerts ("silence on a dry day"). */
export const BASELINE_RAIN_PROB_CAP = 0.25

export const REGION_CLIMATES: Readonly<Record<RegionId, RegionClimate>> = {
  london: { nightOffsetC: 0, dayOffsetC: 0, meanWindMph: 8, maxBaselineRainProb: 0.18 },
  brighton: { nightOffsetC: 1.5, dayOffsetC: -1, meanWindMph: 11, maxBaselineRainProb: 0.18 },
  manchester: { nightOffsetC: -1, dayOffsetC: -1, meanWindMph: 9, maxBaselineRainProb: 0.25 },
  edinburgh: { nightOffsetC: -3, dayOffsetC: -3, meanWindMph: 12, maxBaselineRainProb: 0.22 },
}

/** Typical daily min/max for a region in a month (1 = January). */
export function monthlyNormal(regionId: RegionId, month: number): TemperatureRange {
  const london = LONDON_MONTHLY_NORMALS[month - 1]
  if (london === undefined) throw new Error(`Invalid month: ${month}`)
  const climate = REGION_CLIMATES[regionId]
  return { minC: london.minC + climate.nightOffsetC, maxC: london.maxC + climate.dayOffsetC }
}
