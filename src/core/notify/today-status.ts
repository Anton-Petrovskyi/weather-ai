// Today's view of one routine occurrence for the demo panel: where it stands (watching, heads-up
// sent, all clear, done) and a one-line outlook from the latest score. Pure: `now` is passed in.
import type { ScoreResult } from '../activities/types'
import { clockTime, roundedPercent } from '../answer/format'
import { toMillis } from '../time/local-time'
import type { NotificationKind } from './dedup-key'
import { rainStartAfterDeparture, tripReference } from './templates'
import { ALL_CLEAR_BELOW } from './types'

export type OccurrenceStatus = 'watching' | 'heads_up_sent' | 'all_clear' | 'done'

export interface OccurrenceStatusInput {
  /** Departure, ISO 8601. */
  departAt: string
  now: string
  /** Kind of the last notification sent for this occurrence, if any. */
  lastSentKind: NotificationKind | null
}

export function occurrenceStatus(input: OccurrenceStatusInput): OccurrenceStatus {
  if (toMillis(input.now) >= toMillis(input.departAt)) return 'done'
  if (input.lastSentKind === 'all_clear') return 'all_clear'
  if (input.lastSentKind !== null) return 'heads_up_sent'
  return 'watching'
}

/**
 * "Rain likely during the ride (~90%)" or "… during your swim (~90%)" (falling as you set off),
 * "Rain from 18:15 (~70%)", "Rain possible (~40%)", "Looks dry (~20%)" or just "Looks dry" when
 * it rounds to 0%. `activityName` names a custom activity's trip ("Swimming" → "your swim").
 */
export function describeOutlook(
  score: ScoreResult,
  departAt: string,
  activityName: string,
): string {
  const percent = roundedPercent(score.risk)
  const chance = `(~${percent}%)`
  const startsAt = rainStartAfterDeparture(score, departAt)
  if (startsAt !== null) return `Rain from ${clockTime(startsAt)} ${chance}`
  if (score.times.rainStartsAt) {
    return `Rain likely during ${tripReference(score.activityId, activityName)} ${chance}`
  }
  if (score.risk >= ALL_CLEAR_BELOW) return `Rain possible ${chance}`
  return percent === 0 ? 'Looks dry' : `Looks dry ${chance}`
}

/** "Set off at 17:45" */
export function describeDeparted(departAt: string): string {
  return `Set off at ${clockTime(departAt)}`
}
