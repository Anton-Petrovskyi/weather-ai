// Decides whether a scored routine occurrence deserves a proactive notification.
// Five rules, all must pass: relevant (routine active, occurrence in look-ahead),
// material (score crosses WARN_AT / ALL_CLEAR_BELOW), new (no prior notification with this
// dedup key), actionable (enough lead time to change plans), allowed (update budget, quiet hours).
import type { ScoreResult } from '../activities/types'
import type { NotificationKind } from './dedup-key'

/** Badness (1 - score) at or above which we warn. */
export const WARN_AT = 0.6
/** After a warning, badness below this triggers an all-clear. */
export const ALL_CLEAR_BELOW = 0.3
/** At most this many 'update' notifications per routine occurrence (anti flip-flop). */
export const MAX_UPDATES_PER_OCCURRENCE = 1

export type NotifyRule = 'relevant' | 'material' | 'new' | 'actionable' | 'allowed'

export interface PriorNotification {
  kind: NotificationKind
  /** ISO 8601 creation time. */
  createdAt: string
}

export interface ShouldNotifyInput {
  routineActive: boolean
  /** ISO 8601 start of the occurrence and the current time (from the Clock). */
  occurrenceStart: string
  now: string
  lookAheadHours: number
  /** Minimum lead time for a warning to be actionable. */
  minLeadMinutes: number
  score: ScoreResult
  /** Notifications already sent for this routine occurrence, oldest first. */
  prior: readonly PriorNotification[]
}

export type NotifyDecision =
  | { action: 'send'; kind: NotificationKind; reason: string }
  | { action: 'skip'; failedRule: NotifyRule; reason: string }

export function shouldNotify(_input: ShouldNotifyInput): NotifyDecision {
  throw new Error('Not implemented: shouldNotify')
}
