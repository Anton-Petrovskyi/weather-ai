// Built-in activity ids and their default thresholds.
// Custom activities are per-user rows in the db; these ids are always available.
import type { Thresholds } from './thresholds'

export const BUILT_IN_ACTIVITY_IDS = ['umbrella', 'cycling', 'beach'] as const

export type BuiltInActivityId = (typeof BUILT_IN_ACTIVITY_IDS)[number]

export type ScorerKind = 'umbrella' | 'route' | 'best_window' | 'generic'

export const BUILT_IN_ACTIVITIES: Record<
  BuiltInActivityId,
  { name: string; scorer: ScorerKind; defaults: Thresholds }
> = {
  umbrella: {
    name: 'Umbrella',
    scorer: 'umbrella',
    defaults: {
      maxRainProb: 0.4,
      minRainMm: 0.1,
      minTempC: -10,
      maxWindMph: 60,
      needsDaylight: false,
    },
  },
  cycling: {
    name: 'Cycling commute',
    scorer: 'route',
    defaults: {
      maxRainProb: 0.3,
      minRainMm: 0.2,
      minTempC: 2,
      maxWindMph: 20,
      needsDaylight: false,
    },
  },
  beach: {
    name: 'Beach',
    scorer: 'best_window',
    defaults: {
      maxRainProb: 0.2,
      minRainMm: 0.1,
      minTempC: 17,
      maxWindMph: 15,
      needsDaylight: true,
    },
  },
}
