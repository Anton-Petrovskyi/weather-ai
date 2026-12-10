// The time- and preference-based rules of shouldNotify: relevant, actionable, allowed.
// Each returns why it skips (a code and a short reason for the debug trace) or null when the
// rule passes.
// The history-based rules (material, new) live in hysteresis.ts.
import type { DateTime } from 'luxon'
import { toZonedDateTime } from '../time/local-time'
import type { NotificationKind } from './dedup-key'
import { isInQuietHours } from './quiet-hours'
import type { NotifyContext, SkipReason } from './types'

/** Relevant: an active watch, an occurrence still ahead, fresh hourly forecast data. */
export function whyNotRelevant(context: NotifyContext): SkipReason {
  const { watch, latest, prefs } = context
  if (!watch.active) return { code: 'inactive', reason: 'watch is not active' }
  if (minutesUntilStart(context) <= 0) {
    return { code: 'started', reason: 'occurrence has already started' }
  }
  const forecastAge = Math.round(minutesSince(context.now, latest.forecastIssuedAt))
  if (forecastAge > prefs.maxForecastAgeMin) {
    const reason = `forecast is stale: ${forecastAge} min old (max ${prefs.maxForecastAgeMin})`
    return { code: 'stale_forecast', reason }
  }
  // Daily data has no reliable hours, so it never triggers a proactive alert.
  if (latest.score.horizon !== 'hourly') {
    return { code: 'not_hourly', reason: `${latest.score.horizon} forecast only` }
  }
  return null
}

/** Actionable: far enough ahead to act on, close enough to be worth saying now. */
export function whyNotActionable(context: NotifyContext): SkipReason {
  const { minLeadMin, maxLeadMin } = context.prefs
  const leadMinutes = minutesUntilStart(context)
  const shownLead = Math.round(leadMinutes)
  if (leadMinutes < minLeadMin) {
    return { code: 'too_late', reason: `too late: ${shownLead} min to go (min ${minLeadMin})` }
  }
  if (leadMinutes > maxLeadMin) {
    return { code: 'too_early', reason: `too early: ${shownLead} min to go (max ${maxLeadMin})` }
  }
  return null
}

/**
 * Allowed: outside quiet hours and, for a new warning, under the daily cap. Updates and
 * all-clears are exempt from the cap: they correct a warning the user already acted on,
 * and holding them back would leave the user with the wrong picture.
 */
export function whyNotAllowed(context: NotifyContext, kind: NotificationKind): SkipReason {
  const { prefs, history } = context
  if (isInQuietHours(context.now, prefs.quietHours)) {
    return { code: 'quiet_hours', reason: 'quiet hours' }
  }
  if (!countsTowardDailyCap(kind)) return null
  if (history.warningsSentToday >= prefs.dailyCap) {
    return { code: 'daily_cap', reason: `daily cap of ${prefs.dailyCap} warnings reached` }
  }
  return null
}

function countsTowardDailyCap(kind: NotificationKind): boolean {
  return kind === 'warn'
}

function minutesUntilStart(context: NotifyContext): number {
  return -minutesSince(context.now, context.watch.occurrenceStart)
}

function minutesSince(now: DateTime, isoTime: string): number {
  return now.diff(toZonedDateTime(isoTime), 'minutes').minutes
}
