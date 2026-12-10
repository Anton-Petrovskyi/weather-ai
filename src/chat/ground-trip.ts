// Conversation context from the latest notification. A follow-up such as "what if I leave at
// 16:30?" or "show the hourly forecast" names no place and no other activity, and either no
// time or a departure time: it is about the routine the notification warned about. It gets
// that routine's activity, start place and route, and the occurrence's departure (moved to the
// time asked). Code only: the notification's text never reaches the LLM.
import type { Intent } from '@/core/intent/schema'
import type { KnownPlace } from '@/core/places/types'
import { departureOn } from '@/core/routines/routine-rule'
import { toIsoString } from '@/core/time/local-time'
import type { ResolvedTime } from '@/core/time/resolve'
import { resolveTripTime } from '@/core/time/trip-time'
import type { Conversation } from './conversation'
import type { ChatActivity, RecentNotification } from './types'

/** The routine's trip a follow-up is about: where it goes and for how long. */
export interface GroundedTrip {
  start: KnownPlace
  /** Same as `start` for a routine that stays in one place. */
  end: KnownPlace
  durationMin: number
}

export interface TripFollowUp {
  activity: ChatActivity
  time: ResolvedTime
  trip: GroundedTrip
}

/** The routine occurrence the latest notification was about, as a follow-up needs it. */
export interface NotifiedRoutine {
  routineId: string
  activity: ChatActivity
  trip: GroundedTrip
  /** The occurrence's planned departure, ISO 8601. */
  departAt: string
}

/** Null when there is no notification in context or the question is about something else. */
export function tripFollowUp(conversation: Conversation, intent: Intent): TripFollowUp | null {
  const routine = notifiedRoutine(conversation, intent)
  if (routine === null) return null
  const departure = { departAt: routine.departAt, durationMin: routine.trip.durationMin }
  const time = resolveTripTime(intent.timeRef, departure, toIsoString(conversation.now))
  return time === null ? null : { activity: routine.activity, time, trip: routine.trip }
}

/** Null when there is no notification in context or the question is about something else. */
export function notifiedRoutine(
  conversation: Conversation,
  intent: Intent,
): NotifiedRoutine | null {
  const { notification, context } = conversation
  if (notification === null || !isAboutTheRoutine(intent, notification)) return null
  const activity = context.activities.find((candidate) => candidate.id === notification.activityId)
  const trip = tripOf(notification, context.places)
  if (activity === undefined || trip === null) return null
  const departAt = departureOn(notification.rrule, notification.occurrenceDate)
  return { routineId: notification.routineId, activity, trip, departAt }
}

/** No place named, and no activity or the routine's own: "what if I leave earlier?". */
function isAboutTheRoutine(intent: Intent, notification: RecentNotification): boolean {
  if (intent.placeRef !== null) return false
  return intent.activity === null || intent.activity === notification.activityId
}

function tripOf(
  notification: RecentNotification,
  places: readonly KnownPlace[],
): GroundedTrip | null {
  const start = places.find((place) => place.id === notification.startPlaceId)
  const endPlaceId = notification.endPlaceId ?? notification.startPlaceId
  const end = places.find((place) => place.id === endPlaceId)
  if (start === undefined || end === undefined) return null
  return { start, end, durationMin: notification.durationMin }
}
