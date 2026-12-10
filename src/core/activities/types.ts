// Shared scorer result type. Every scorer returns a verdict plus machine-readable reason codes;
// templates (not the LLM) turn those codes into words.
import type { ForecastHour } from '../weather/types'

export type Verdict = 'good' | 'marginal' | 'bad'

export interface ScoreResult {
  verdict: Verdict
  /** 0 = terrible, 1 = perfect. */
  score: number
  /** Reason codes, e.g. 'rain_likely', 'too_windy', 'dark'. */
  reasons: string[]
  /** The hour that drove the verdict, if any. */
  worstHour?: ForecastHour | undefined
}
