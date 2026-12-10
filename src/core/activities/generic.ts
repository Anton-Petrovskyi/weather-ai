// Generic scorer for custom ("other") activities: checks every hour in the window
// against the user's thresholds and reports the worst violation.
import type { ForecastHour } from '../weather/types'
import type { Thresholds } from './thresholds'
import type { ScoreResult } from './types'

export function scoreGeneric(
  _hours: readonly ForecastHour[],
  _thresholds: Thresholds,
): ScoreResult {
  throw new Error('Not implemented: scoreGeneric')
}
