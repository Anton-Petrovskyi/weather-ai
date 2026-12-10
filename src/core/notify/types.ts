// Types and tuning constants for the proactive-notification decision (shouldNotify).
// They live here so the rule modules can share them without importing should-notify.ts,
// which re-exports everything; callers keep importing from './should-notify'.
import type { DateTime } from 'luxon'
import type { ScoreResult } from '../activities/types'
import type { NotificationKind } from './dedup-key'

/** Default risk at or above which we warn (users can raise it via feedback). */
export const WARN_AT = 0.6
/** After a warning, risk below this triggers an all-clear. */
export const ALL_CLEAR_BELOW = 0.3
/** At most this many 'update' notifications per routine occurrence (anti flip-flop). */
export const MAX_UPDATES_PER_OCCURRENCE = 1
/** An update is worth sending if the rain start moved by at least this many minutes... */
export const RAIN_START_SHIFT_MIN = 30
/** ...or the risk moved by at least this much since the last warning/update. */
export const RISK_CHANGE = 0.2

export type NotifyRule = 'relevant' | 'material' | 'new' | 'actionable' | 'allowed'

/** One upcoming occurrence of a user's routine that the engine is watching. */
export interface Watch {
  userId: string
  routineId: string
  activityId: string
  active: boolean
  /** ISO 8601 with offset: when the user sets off. Its London date is part of the dedup key. */
  occurrenceStart: string
}

/** What the latest forecast says about this occurrence (from a scorer). */
export interface LatestScore {
  /** ISO 8601: issue time of the forecast the score was computed from. */
  forecastIssuedAt: string
  score: ScoreResult
}

export interface SentNotification {
  kind: NotificationKind
  /** ISO 8601. */
  createdAt: string
  /** The risk value the notification was based on. */
  risk: number
  /** rainStartsAt (ISO) the notification mentioned, if any. */
  rainStartsAt?: string | undefined
}

export interface NotifyHistory {
  /** Notifications already sent for this exact occurrence, oldest first. */
  forOccurrence: readonly SentNotification[]
  /**
   * 'warn' notifications sent to this user today (local date), any routine. Only warnings
   * count toward the daily cap: updates and all-clears correct an earlier warning.
   */
  warningsSentToday: number
}

/** Local "HH:mm" window; `end` is exclusive and may be earlier than `start` (wraps midnight). */
export interface QuietHours {
  start: string
  end: string
}

export interface NotifyPrefs {
  /** The user's warn level for this activity, default WARN_AT. */
  warnAt: number
  /** Local "HH:mm" quiet hours, may wrap midnight; null = none. */
  quietHours: QuietHours | null
  /** Max 'warn' notifications per local day; corrections (update, all_clear) are exempt. */
  dailyCap: number
  minLeadMin: number
  maxLeadMin: number
  /** Forecasts older than this are stale: no alerts on stale data. */
  maxForecastAgeMin: number
}

export const DEFAULT_NOTIFY_PREFS: NotifyPrefs = {
  warnAt: WARN_AT,
  quietHours: { start: '22:00', end: '07:00' },
  dailyCap: 2,
  minLeadMin: 20,
  /** An hour ahead is still actionable, and the forecast is less likely to flip again. */
  maxLeadMin: 60,
  maxForecastAgeMin: 180,
}

/**
 * Why a rule skipped, per rule: relevant (inactive … not_hourly), material (below_warn_level …
 * all_clear_sent), new (already_sent … no_material_change), actionable (too_late, too_early),
 * allowed (quiet_hours, daily_cap). Lets callers explain a skip (explain-effect.ts) without
 * parsing the reason text.
 */
export type SkipCode =
  | 'inactive'
  | 'started'
  | 'stale_forecast'
  | 'not_hourly'
  | 'below_warn_level'
  | 'in_hysteresis_band'
  | 'all_clear_sent'
  | 'already_sent'
  | 'update_limit'
  | 'no_material_change'
  | 'too_late'
  | 'too_early'
  | 'quiet_hours'
  | 'daily_cap'

/** A rule's skip: its code and a short human-readable reason (for the debug trace). */
export interface RuleSkip {
  code: SkipCode
  reason: string
}

export type NotifyDecision =
  | { action: 'send'; kind: NotificationKind; dedupKey: string; reason: string }
  | { action: 'skip'; failedRule: NotifyRule; code: SkipCode; reason: string }

/** Everything the rules look at, with `now` already parsed into Europe/London time. */
export interface NotifyContext {
  watch: Watch
  latest: LatestScore
  history: NotifyHistory
  prefs: NotifyPrefs
  now: DateTime
}

/** A rule's verdict: why it skips, or null when the rule passes. */
export type SkipReason = RuleSkip | null
