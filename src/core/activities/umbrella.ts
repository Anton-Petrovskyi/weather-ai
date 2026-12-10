// Umbrella scorer: will it rain while the user is out during the window?
// Pure: takes forecast hours already sliced to the window plus thresholds.
import type { ForecastHour } from '../weather/types'
import type { Thresholds } from './thresholds'
import type { ScoreResult } from './types'

export function scoreUmbrella(
  _hours: readonly ForecastHour[],
  _thresholds: Thresholds,
): ScoreResult {
  throw new Error('Not implemented: scoreUmbrella')
}
