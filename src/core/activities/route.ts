// Route scorer for commutes (e.g. cycling Clapham -> Shoreditch): samples forecast hours along
// the time window, interpolating between the start and end place's regional forecasts.
import type { ForecastHour } from '../weather/types'
import type { Thresholds } from './thresholds'
import type { ScoreResult } from './types'

export interface RouteInput {
  /** Forecast hours at the start place, covering the trip window. */
  startHours: readonly ForecastHour[]
  /** Forecast hours at the end place, covering the trip window. */
  endHours: readonly ForecastHour[]
  /** Trip window, ISO 8601 with offset. */
  departAt: string
  durationMin: number
}

export function scoreRoute(_input: RouteInput, _thresholds: Thresholds): ScoreResult {
  throw new Error('Not implemented: scoreRoute')
}
