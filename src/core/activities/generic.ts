// Generic scorer for custom ("other") activities, e.g. "picnic" or "dog walk": checks the
// window's hours against the user's conditions with the shared verdict rule.
import type { CustomConditions } from '../intent/schema'
import { horizonFor } from '../time/horizon'
import type { ForecastHour } from '../weather/types'
import { assessWindow } from './assessment'
import { beyondForecastResult, scoreContext, scoreWindow } from './results'
import { isDaySizedWindow, keepHoursOrAll } from './scoring-helpers'
import { mergeThresholds, type ThresholdOverrides, type Thresholds } from './thresholds'
import type { ScoreInput, ScoreResult } from './types'

/** A sensible outdoor activity when the user gave no conditions of their own. */
export const GENERIC_DEFAULTS: Thresholds = {
  maxRainProb: 0.3,
  minRainMm: 0.2,
  minTempC: 5,
  maxWindMph: 25,
  needsDaylight: false,
}

/**
 * Thresholds for an "other" activity: the Intent's customConditions over GENERIC_DEFAULTS.
 * The LLM sends every field (null when the user didn't say), so null means "use the default".
 */
export function genericThresholds(conditions: CustomConditions | null): Thresholds {
  if (conditions === null) return GENERIC_DEFAULTS
  return mergeThresholds(GENERIC_DEFAULTS, overridesFrom(conditions))
}

function overridesFrom(conditions: CustomConditions): ThresholdOverrides {
  return {
    maxRainProb: conditions.maxRainProb ?? undefined,
    minTempC: conditions.minTempC ?? undefined,
    maxWindMph: conditions.maxWindMph ?? undefined,
    needsDaylight: conditions.needsDaylight ?? undefined,
  }
}

export function scoreGeneric(input: ScoreInput): ScoreResult {
  const horizon = horizonFor(input.window, input.forecast)
  if (horizon === 'beyond') return beyondForecastResult(input.activityId, input.window)

  const assessment = assessWindow(input, horizon, {
    selectHours: (hours) => relevantHours(hours, input),
  })
  return scoreWindow(scoreContext(input, horizon), assessment, input.thresholds)
}

/**
 * A daylight activity asked about for a whole day is judged on that day's daylight hours,
 * otherwise every winter day would be "dark". Short windows keep all their hours.
 */
function relevantHours(hours: ForecastHour[], input: ScoreInput): ForecastHour[] {
  if (!input.thresholds.needsDaylight || !isDaySizedWindow(input.window)) return hours
  return keepHoursOrAll(hours, (hour) => hour.isDaylight)
}
