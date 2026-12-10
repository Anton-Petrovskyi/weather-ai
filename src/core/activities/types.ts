// Shared scorer contract. Every scorer returns a verdict plus machine-readable reason codes and
// the numbers behind them; templates (not the LLM) turn those into words, and the optional LLM
// rephrase is checked against `numbers` so it can never invent a figure.
import type { Confidence, Horizon, TimeSpan } from '../time/types'
import type { Forecast } from '../weather/types'
import type { Thresholds } from './thresholds'

export type Verdict = 'good' | 'marginal' | 'bad'

export type ReasonCode =
  | 'dry'
  | 'rain_likely'
  | 'rain_possible'
  | 'heavy_rain'
  | 'drizzle_only'
  | 'too_windy'
  | 'too_gusty'
  | 'too_cold'
  | 'dark'
  | 'no_good_window'
  | 'beyond_forecast'

export interface ScoreResult {
  activityId: string
  verdict: Verdict
  confidence: Confidence
  horizon: Horizon
  /** The window that was assessed (for hourly: the hours used; for daily: the day). */
  window: TimeSpan
  /** Best-window scorer only: the best run of good hours, if any. */
  bestWindow?: TimeSpan | undefined
  /**
   * Probability 0–1 that rain spoils the activity in the window (rain below the user's
   * drizzle tolerance does not count). shouldNotify's hysteresis works on this value.
   */
  risk: number
  /** Most important first. */
  reasons: ReasonCode[]
  /**
   * Every number a template or LLM rephrase may mention, e.g. { rainRisk: 0.8, totalRainMm: 3.2,
   * maxGustMph: 31, minTempC: 14 }. Percentages are stored as 0–1. Quote `rainRisk` (= `risk`)
   * as "the chance of rain": `maxRainProb` is the raw highest probability of any hour, including
   * drizzle the user doesn't mind, so it can be high while the verdict is "dry".
   */
  numbers: Record<string, number>
  /** Notable times (ISO 8601), e.g. { rainStartsAt: '...' }. Hourly horizon only. */
  times: Record<string, string>
}

/** Common input for single-location scorers (umbrella, best-window, generic). */
export interface ScoreInput {
  activityId: string
  forecast: Forecast
  /** The resolved time window to assess. */
  window: TimeSpan
  thresholds: Thresholds
  /** Current time from the injected Clock, ISO 8601. */
  now: string
}
