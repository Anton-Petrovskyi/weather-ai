// Builds the ScoreResult every scorer returns, from an Assessment plus how much the rain
// matters (RainLevel). Also the fixed result for windows beyond the forecast.
import { confidenceFor } from '../time/horizon'
import type { Horizon, TimeSpan } from '../time/types'
import type { Assessment } from './assessment'
import type { Thresholds } from './thresholds'
import type { ScoreResult } from './types'
import { type RainLevel, rainLevelFor, rainReasons, sortReasons, verdictFor } from './verdict'

export interface ScoreContext {
  activityId: string
  horizon: Exclude<Horizon, 'beyond'>
  /** Current time from the injected Clock. */
  now: string
}

export function scoreContext(
  input: { activityId: string; now: string },
  horizon: Exclude<Horizon, 'beyond'>,
): ScoreContext {
  return { activityId: input.activityId, horizon, now: input.now }
}

/** Every scorer's last step: judge the assessment by the shared verdict rule (verdict.ts). */
export function scoreWindow(
  context: ScoreContext,
  assessment: Assessment,
  thresholds: Thresholds,
): ScoreResult {
  return buildScoreResult(
    context,
    assessment,
    rainLevelFor(assessment.risk, thresholds.maxRainProb),
  )
}

/** The result for a rain level the scorer worked out itself (e.g. the umbrella's own rule). */
export function buildScoreResult(
  context: ScoreContext,
  assessment: Assessment,
  rainLevel: RainLevel,
): ScoreResult {
  const rain = rainReasons(rainLevel, assessment.hasHeavyRain, assessment.isDrizzleOnly)
  return {
    activityId: context.activityId,
    verdict: verdictFor(rainLevel, assessment.violations),
    confidence: confidenceFor(context.horizon, context.now, assessment.window.start),
    horizon: context.horizon,
    window: assessment.window,
    risk: assessment.risk,
    reasons: sortReasons([...rain, ...assessment.violations]),
    numbers: assessment.numbers,
    times: notableTimes(context.horizon, assessment, rainLevel),
  }
}

/**
 * Too far ahead for any forecast. The verdict is a placeholder ('marginal', risk 0):
 * callers must check `horizon` first and answer "can't forecast that far" instead.
 */
export function beyondForecastResult(activityId: string, window: TimeSpan): ScoreResult {
  return {
    activityId,
    verdict: 'marginal',
    confidence: 'low',
    horizon: 'beyond',
    window,
    risk: 0,
    reasons: ['beyond_forecast'],
    numbers: {},
    times: {},
  }
}

/** Exact times only for hourly answers, and only when the rain actually matters. */
function notableTimes(
  horizon: Exclude<Horizon, 'beyond'>,
  assessment: Assessment,
  rainLevel: RainLevel,
): Record<string, string> {
  if (horizon !== 'hourly' || rainLevel === 'none') return {}
  if (assessment.rainStartsAt === undefined) return {}
  return { rainStartsAt: assessment.rainStartsAt }
}
