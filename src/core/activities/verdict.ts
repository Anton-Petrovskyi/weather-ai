// The shared verdict rule. Rain risk above the activity's limit makes it "marginal"; more
// than MARGINAL_BAND above, or any hard violation (cold, wind, gusts, dark), makes it "bad".
// Risk exactly at the limit is still fine: maxRainProb is the maximum *acceptable* chance.
import type { ReasonCode, Verdict } from './types'

export const MARGINAL_BAND = 0.2

/** How much the rain matters for this activity, before other conditions are considered. */
export type RainLevel = 'likely' | 'possible' | 'none'

export function rainLevelFor(risk: number, maxRainProb: number): RainLevel {
  if (risk > maxRainProb + MARGINAL_BAND) return 'likely'
  if (risk > maxRainProb) return 'possible'
  return 'none'
}

export function verdictFor(rainLevel: RainLevel, violations: readonly ReasonCode[]): Verdict {
  if (violations.length > 0 || rainLevel === 'likely') return 'bad'
  if (rainLevel === 'possible') return 'marginal'
  return 'good'
}

export function rainReasons(
  rainLevel: RainLevel,
  hasHeavyRain: boolean,
  isDrizzleOnly: boolean,
): ReasonCode[] {
  const heavy: ReasonCode[] = hasHeavyRain ? ['heavy_rain'] : []
  if (rainLevel === 'likely') return ['rain_likely', ...heavy]
  if (rainLevel === 'possible') return ['rain_possible', ...heavy]
  if (isDrizzleOnly) return ['drizzle_only']
  return ['dry']
}

/** Most important first: what rules the activity out, then softer notes. */
const REASON_PRIORITY: readonly ReasonCode[] = [
  'beyond_forecast',
  'no_good_window',
  'rain_likely',
  'heavy_rain',
  'too_windy',
  'too_gusty',
  'too_cold',
  'dark',
  'rain_possible',
  'drizzle_only',
  'dry',
]

export function sortReasons(reasons: readonly ReasonCode[]): ReasonCode[] {
  return [...reasons].sort(
    (first, second) => REASON_PRIORITY.indexOf(first) - REASON_PRIORITY.indexOf(second),
  )
}
