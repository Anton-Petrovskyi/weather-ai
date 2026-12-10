// Best-window finder: for an activity with a flexible time (e.g. beach on Saturday),
// slide a window of `durationHours` across the forecast and return the best-scoring slot.
import type { ForecastHour } from '../weather/types'
import type { Thresholds } from './thresholds'
import type { ScoreResult } from './types'

export interface BestWindowResult extends ScoreResult {
  /** Start of the best window (ISO 8601), or null if no hour qualified. */
  windowStart: string | null
  windowEnd: string | null
}

export function findBestWindow(
  _hours: readonly ForecastHour[],
  _durationHours: number,
  _thresholds: Thresholds,
): BestWindowResult {
  throw new Error('Not implemented: findBestWindow')
}
