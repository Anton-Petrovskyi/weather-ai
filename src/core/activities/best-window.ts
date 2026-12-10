// Best-window scorer for flexible activities (e.g. beach on Saturday): finds the longest run
// of consecutive good hours in the window (ties go to the earliest). Good if the run lasts at
// least MIN_GOOD_HOURS, marginal if only shorter runs exist, bad if no hour is good.
import { horizonFor } from '../time/horizon'
import type { ForecastHour } from '../weather/types'
import { assessHours, assessWindow } from './assessment'
import { hourViolations } from './conditions'
import { isRainyHour } from './rain'
import { beyondForecastResult, type ScoreContext, scoreContext, scoreWindow } from './results'
import { hoursInWindow, spanOfHours } from './scoring-helpers'
import type { Thresholds } from './thresholds'
import type { ScoreInput, ScoreResult } from './types'
import { sortReasons } from './verdict'

export const MIN_GOOD_HOURS = 2

export function scoreBestWindow(input: ScoreInput): ScoreResult {
  const horizon = horizonFor(input.window, input.forecast)
  if (horizon === 'beyond') return beyondForecastResult(input.activityId, input.window)
  const context = scoreContext(input, horizon)
  if (horizon === 'daily') {
    return scoreWindow(context, assessWindow(input, horizon), input.thresholds)
  }

  const hours = hoursInWindow(input.forecast.hours, input.window)
  const bestRun = longestGoodRun(hours, input.thresholds)
  // A window shorter than MIN_GOOD_HOURS is fully good when all of it is good.
  const requiredHours = Math.min(MIN_GOOD_HOURS, hours.length)
  if (bestRun.length >= requiredHours) return goodRunResult(context, input, bestRun)
  return noFullRunResult(context, input, hours, bestRun)
}

export function isGoodHour(hour: ForecastHour, thresholds: Thresholds): boolean {
  return !isRainyHour(hour, thresholds) && hourViolations(hour, thresholds).length === 0
}

/** Longest run of consecutive good hours; the earliest wins a tie. Empty if none. */
export function longestGoodRun(
  hours: readonly ForecastHour[],
  thresholds: Thresholds,
): ForecastHour[] {
  let bestRun: ForecastHour[] = []
  let currentRun: ForecastHour[] = []
  for (const hour of hours) {
    currentRun = isGoodHour(hour, thresholds) ? [...currentRun, hour] : []
    if (currentRun.length > bestRun.length) bestRun = currentRun
  }
  return bestRun
}

/** Judged on the best run itself: that is what the user is advised to do. */
function goodRunResult(
  context: ScoreContext,
  input: ScoreInput,
  bestRun: ForecastHour[],
): ScoreResult {
  const assessment = assessHours(bestRun, input.thresholds, input.window)
  const result = scoreWindow(context, assessment, input.thresholds)
  return withBestWindow(result, bestRun)
}

/** Judged on the whole window, to explain why no long-enough good run exists. */
function noFullRunResult(
  context: ScoreContext,
  input: ScoreInput,
  hours: ForecastHour[],
  bestRun: ForecastHour[],
): ScoreResult {
  const assessment = assessHours(hours, input.thresholds, input.window)
  const result = scoreWindow(context, assessment, input.thresholds)
  if (bestRun.length > 0) return withBestWindow({ ...result, verdict: 'marginal' }, bestRun)
  const reasons = sortReasons(['no_good_window', ...result.reasons])
  return { ...result, verdict: 'bad', reasons, bestWindow: undefined }
}

function withBestWindow(result: ScoreResult, bestRun: ForecastHour[]): ScoreResult {
  return {
    ...result,
    bestWindow: spanOfHours(bestRun),
    numbers: { ...result.numbers, bestWindowHours: bestRun.length },
  }
}
