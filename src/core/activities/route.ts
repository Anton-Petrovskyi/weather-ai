// Route scorer for commutes (e.g. cycling Clapham -> Shoreditch). The ride window is
// [departAt, departAt + duration]. Both places' forecasts are merged into one worst-case series
// (worst-case.ts) and judged like a single place: rides are short, and the wetter or windier
// end is what soaks you, so there is no point interpolating between the two.
import { coarserHorizon, horizonFor } from '../time/horizon'
import { spanOf, toZonedDateTime } from '../time/local-time'
import type { Horizon, TimeSpan } from '../time/types'
import type { Forecast, ForecastDay, ForecastHour } from '../weather/types'
import { assessDays, assessHours } from './assessment'
import { beyondForecastResult, scoreContext, scoreWindow } from './results'
import { daysInWindow, hoursInWindow } from './scoring-helpers'
import type { Thresholds } from './thresholds'
import type { ScoreResult } from './types'
import { worstCaseDays, worstCaseHours } from './worst-case'

export interface RouteInput {
  activityId: string
  startForecast: Forecast
  endForecast: Forecast
  /** Departure time, ISO 8601 with offset. */
  departAt: string
  durationMin: number
  thresholds: Thresholds
  /** Current time from the injected Clock, ISO 8601. */
  now: string
}

export function scoreRoute(input: RouteInput): ScoreResult {
  const ride = rideWindow(input.departAt, input.durationMin)
  const horizon = rideHorizon(input, ride)
  if (horizon === 'beyond') return beyondForecastResult(input.activityId, ride)

  const assessment =
    horizon === 'hourly'
      ? assessHours(rideHours(input, ride), input.thresholds, ride)
      : assessDays(rideDays(input, ride), input.thresholds)
  return scoreWindow(scoreContext(input, horizon), assessment, input.thresholds)
}

export function rideWindow(departAt: string, durationMin: number): TimeSpan {
  const start = toZonedDateTime(departAt)
  return spanOf(start, start.plus({ minutes: durationMin }))
}

/** Exact hours only if both ends have them. */
function rideHorizon(input: RouteInput, ride: TimeSpan): Horizon {
  return coarserHorizon(horizonFor(ride, input.startForecast), horizonFor(ride, input.endForecast))
}

function rideHours(input: RouteInput, ride: TimeSpan): ForecastHour[] {
  return worstCaseHours(
    hoursInWindow(input.startForecast.hours, ride),
    hoursInWindow(input.endForecast.hours, ride),
  )
}

function rideDays(input: RouteInput, ride: TimeSpan): ForecastDay[] {
  return worstCaseDays(
    daysInWindow(input.startForecast.days, ride),
    daysInWindow(input.endForecast.days, ride),
  )
}
