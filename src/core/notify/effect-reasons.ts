// The one human reason a routine occurrence stays quiet, built from shouldNotify's skip code and
// the score's numbers (never by re-checking the rules): "0 mm/h means no rain falls (needs ≥ 0.2
// mm/h)", "rain 33% is below your 60% alert level", "daily cap of 2 warnings reached".
import type { Thresholds } from '../activities/thresholds'
import type { ScoreResult } from '../activities/types'
import { ALL_CLEAR_BELOW, type NotifyDecision, type NotifyPrefs } from './types'

export type QuietCode =
  | 'not_affected'
  | 'paused'
  | 'too_late'
  | 'no_counted_rain'
  | 'below_alert_level'
  | 'already_warned'
  | 'daily_cap'
  | 'update_limit'
  | 'quiet_hours'
  | 'other'

export interface QuietReason {
  code: QuietCode
  reason: string
}

type SkipDecision = Extract<NotifyDecision, { action: 'skip' }>

interface ReasonContext {
  latest: { score: ScoreResult }
  prefs: NotifyPrefs
  thresholds: Thresholds
}

const PERCENT = 100

export function quietReasonForSkip(decision: SkipDecision, context: ReasonContext): QuietReason {
  switch (decision.code) {
    case 'below_warn_level':
      return noCountedRain(context) ?? belowAlertLevel(context, '')
    case 'all_clear_sent':
      return belowAlertLevel(context, 'all-clear sent; ')
    case 'in_hysteresis_band':
      return { code: 'already_warned', reason: stillInBand(context) }
    case 'already_sent':
    case 'no_material_change':
      return {
        code: 'already_warned',
        reason: 'already warned; nothing changed enough for an update',
      }
    case 'update_limit':
      return { code: 'update_limit', reason: 'the one update for this occurrence was already sent' }
    case 'daily_cap':
      return {
        code: 'daily_cap',
        reason: `daily cap of ${context.prefs.dailyCap} warnings reached`,
      }
    case 'quiet_hours':
      return { code: 'quiet_hours', reason: 'quiet hours' }
    default:
      return { code: 'other', reason: decision.reason }
  }
}

/** "rain 33% is below your 60% alert level" */
function belowAlertLevel(context: ReasonContext, prefix: string): QuietReason {
  const risk = percent(context.latest.score.risk)
  const reason = `${prefix}rain ${risk}% is below your ${percent(context.prefs.warnAt)}% alert level`
  return { code: 'below_alert_level', reason }
}

/** After a warning, risk between the all-clear and the alert level changes nothing. */
function stillInBand(context: ReasonContext): string {
  const risk = percent(context.latest.score.risk)
  return `already warned; rain ${risk}% is not below the ${percent(ALL_CLEAR_BELOW)}% all-clear level`
}

/**
 * Rain with a chance but under the drizzle tolerance counts as no rain at all (risk 0): say so,
 * or a "0 mm/h" event looks like it should alert. Null when that is not why the risk is low.
 */
function noCountedRain(context: ReasonContext): QuietReason | null {
  const { score } = context.latest
  const hasRainChance = (score.numbers.maxRainProb ?? 0) > 0
  if (score.risk > 0 || !hasRainChance) return null
  const peakMm = score.numbers.peakRainMm ?? 0
  const needs = `needs ≥ ${context.thresholds.minRainMm} mm/h`
  const reason =
    peakMm === 0
      ? `0 mm/h means no rain falls (${needs})`
      : `${peakMm} mm/h is too light to count as rain (${needs})`
  return { code: 'no_counted_rain', reason }
}

/** 0.33 → 33: the exact figure the user typed, not the 10% steps of the chat answers. */
function percent(probability: number): number {
  return Math.round(probability * PERCENT)
}
