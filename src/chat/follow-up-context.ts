// What a follow-up is read against: the alert the user just got (src/chat/ground-trip.ts) or the
// routine offer the assistant just made (offer-context.ts). The LLM gets one label line for an
// alert: the activity's name, the routine's start time and the day, nothing else (no place, no
// address, no alert text, no forecast numbers). The keyword fallback gets the activity id.
import type { AlertContext } from '@/core/intent/prompt'
import { departureOn } from '@/core/routines/routine-rule'
import { dayLabel } from '@/core/time/days'
import { startOfLocalDate, toZonedDateTime } from '@/core/time/local-time'
import { inlineNameOf } from './activity-names'
import type { Conversation } from './conversation'
import { pendingOffer } from './offer-context'

/** "a rain alert for their soccer at 09:00 today"; null with no alert in context. */
export function alertContextOf(conversation: Conversation): AlertContext | null {
  const { notification, context } = conversation
  if (notification === null) return null
  const activity = context.activities.find((known) => known.id === notification.activityId)
  if (activity === undefined) return null
  const departure = toZonedDateTime(departureOn(notification.rrule, notification.occurrenceDate))
  return {
    kind: notification.kind === 'all_clear' ? 'all_clear' : 'rain',
    activityName: inlineNameOf(activity),
    time: departure.toFormat('HH:mm'),
    day: dayLabel(startOfLocalDate(notification.occurrenceDate), conversation.now),
  }
}

/** The activity a bare follow-up ("when's best?") is about: the latest offer's, else the alert's. */
export function contextActivityId(conversation: Conversation): string | null {
  const offered = pendingOffer(conversation)?.activityId ?? null
  return offered ?? conversation.notification?.activityId ?? null
}
