// Hysteresis for one routine occurrence: the "material" and "new" rules of shouldNotify.
// Warn at risk >= warnAt; after a warning, all-clear below ALL_CLEAR_BELOW; in between is a
// dead band where we stay silent. Once an all-clear went out, only the single allowed update
// may re-warn ("rain is back"), so a flip-flopping forecast ends in silence, not a ping-pong.
import type { ScoreResult } from '../activities/types'
import { toZonedDateTime } from '../time/local-time'
import type { NotificationKind } from './dedup-key'
import {
  ALL_CLEAR_BELOW,
  MAX_UPDATES_PER_OCCURRENCE,
  type NotifyContext,
  RAIN_START_SHIFT_MIN,
  RISK_CHANGE,
  type RuleSkip,
  type SentNotification,
  type SkipReason,
} from './types'

/** Binary floats: 0.7 - 0.5 is 0.19999…, which should still count as a 0.2 change. */
const FLOAT_TOLERANCE = 1e-9

export type CandidateKind = { kind: NotificationKind } | { skip: RuleSkip }

/** Material rule: which kind of notification the current risk calls for, if any. */
export function pickCandidateKind(context: NotifyContext): CandidateKind {
  const risk = context.latest.score.risk
  const warnAt = context.prefs.warnAt
  const lastSent = context.history.forOccurrence.at(-1)
  if (!lastSent) return pickFirstKind(risk, warnAt)
  if (lastSent.kind === 'all_clear') return pickAfterAllClear(risk, warnAt)
  return pickAfterWarning(risk, warnAt)
}

function pickFirstKind(risk: number, warnAt: number): CandidateKind {
  if (risk >= warnAt) return { kind: 'warn' }
  return {
    skip: { code: 'below_warn_level', reason: `risk ${risk} is below the warn level ${warnAt}` },
  }
}

function pickAfterWarning(risk: number, warnAt: number): CandidateKind {
  if (risk < ALL_CLEAR_BELOW) return { kind: 'all_clear' }
  if (risk >= warnAt) return { kind: 'update' }
  const reason = `risk ${risk} is in the hysteresis band [${ALL_CLEAR_BELOW}, ${warnAt})`
  return { skip: { code: 'in_hysteresis_band', reason } }
}

function pickAfterAllClear(risk: number, warnAt: number): CandidateKind {
  if (risk >= warnAt) return { kind: 'update' }
  const reason = `all-clear already sent and risk ${risk} is below the warn level`
  return { skip: { code: 'all_clear_sent', reason } }
}

/** New rule: would this notification tell the user something they haven't heard yet? */
export function whyNotNew(context: NotifyContext, kind: NotificationKind): SkipReason {
  const sent = context.history.forOccurrence
  if (kind === 'update') return whyUpdateIsNotNew(sent, context.latest.score)
  if (sent.some((notification) => notification.kind === kind)) {
    return { code: 'already_sent', reason: `${kind} already sent for this occurrence` }
  }
  return null
}

function whyUpdateIsNotNew(sent: readonly SentNotification[], score: ScoreResult): SkipReason {
  const updatesSent = sent.filter((notification) => notification.kind === 'update').length
  if (updatesSent >= MAX_UPDATES_PER_OCCURRENCE) {
    return { code: 'update_limit', reason: 'update limit reached for this occurrence' }
  }
  const lastSent = sent.at(-1)
  // Risk back at warn level after an all-clear is itself the news ("rain is back").
  if (!lastSent || lastSent.kind === 'all_clear') return null
  if (hasChangedMaterially(lastSent, score)) return null
  return { code: 'no_material_change', reason: 'nothing changed materially since the last warning' }
}

function hasChangedMaterially(lastWarning: SentNotification, score: ScoreResult): boolean {
  const riskShift = Math.abs(score.risk - lastWarning.risk)
  if (riskShift >= RISK_CHANGE - FLOAT_TOLERANCE) return true
  return hasRainStartMoved(lastWarning.rainStartsAt, score.times.rainStartsAt)
}

/** Only a known start time that moved counts; a start appearing or vanishing alone does not. */
function hasRainStartMoved(previous: string | undefined, current: string | undefined): boolean {
  if (!previous || !current) return false
  const shift = toZonedDateTime(current).diff(toZonedDateTime(previous), 'minutes')
  return Math.abs(shift.minutes) >= RAIN_START_SHIFT_MIN
}
