// Umbrella scorer: will it rain while the user is out during the window?
// Here verdict 'bad' means "take an umbrella", 'marginal' "maybe pack a small one".
// Only rain matters: cold or wind never make an umbrella more necessary.
import { horizonFor } from '../time/horizon'
import type { TimeSpan } from '../time/types'
import type { ForecastHour } from '../weather/types'
import { assessWindow } from './assessment'
import { isCountedRainHour } from './rain'
import { beyondForecastResult, buildScoreResult, scoreContext } from './results'
import { isDaySizedWindow, isWakingHour, keepHoursOrAll } from './scoring-helpers'
import type { Thresholds } from './thresholds'
import type { ScoreInput, ScoreResult } from './types'
import { MARGINAL_BAND, type RainLevel } from './verdict'

export function scoreUmbrella(input: ScoreInput): ScoreResult {
  const horizon = horizonFor(input.window, input.forecast)
  if (horizon === 'beyond') return beyondForecastResult(input.activityId, input.window)

  const assessed = assessWindow(input, horizon, {
    selectHours: (hours) => wakingHoursOf(hours, input.window),
    isRainy: needsUmbrellaInHour,
  })
  const rainOnly = { ...assessed, violations: [] }
  const rainLevel = umbrellaRainLevel(rainOnly.risk, input.thresholds.maxRainProb)
  return buildScoreResult(scoreContext(input, horizon), rainOnly, rainLevel)
}

/**
 * Unlike other activities, maxRainProb is the point where the umbrella is needed, so the
 * limit itself already counts ("take one at 40%"). Within MARGINAL_BAND below it: maybe.
 */
export function umbrellaRainLevel(risk: number, maxRainProb: number): RainLevel {
  if (risk >= maxRainProb) return 'likely'
  if (risk > 0 && risk >= maxRainProb - MARGINAL_BAND) return 'possible'
  return 'none'
}

/** The same rule for one hour, so rainStartsAt agrees with the verdict. */
function needsUmbrellaInHour(hour: ForecastHour, thresholds: Thresholds): boolean {
  return isCountedRainHour(hour, thresholds) && hour.rainProb >= thresholds.maxRainProb
}

/** Nobody carries an umbrella at 3am: day-sized windows only look at 07:00–22:00. */
function wakingHoursOf(hours: ForecastHour[], window: TimeSpan): ForecastHour[] {
  if (!isDaySizedWindow(window)) return hours
  return keepHoursOrAll(hours, isWakingHour)
}
