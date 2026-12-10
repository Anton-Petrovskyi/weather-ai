// Step 2 of a weather question: turn the Intent's words into things code can score: which
// activity, which known place ("home", "Brighton", "SW4") and which time window ("tomorrow",
// "at 6"). Returns what is still missing instead, so the chat can ask, or "beyond" when the
// window is further ahead than the forecast reaches. Right after a notification, a follow-up
// with no place or other activity is about that routine's trip (ground-trip.ts).
import { genericThresholds } from '@/core/activities/generic'
import { FORECAST_DAYS } from '@/core/answer/answer-templates'
import { type Intent, OTHER_ACTIVITY } from '@/core/intent/schema'
import { resolvePlace } from '@/core/places/resolve-place'
import type { KnownPlace, PostcodeMap } from '@/core/places/types'
import { localDateOf, toIsoString } from '@/core/time/local-time'
import { type ResolvedTime, resolveTimeRef } from '@/core/time/resolve'
import type { Conversation } from './conversation'
import { type GroundedTrip, type TripFollowUp, tripFollowUp } from './ground-trip'
import type { ChatActivity, PendingClarification } from './types'

/**
 * No activity named ("what's the weather like tomorrow?"): the umbrella scorer doubles as a
 * general rain outlook. Simple, and rain is what UK users mostly mean.
 */
const GENERAL_OUTLOOK_ACTIVITY_ID = 'umbrella'

export interface ReadyGrounding {
  status: 'ready'
  activity: ChatActivity
  place: KnownPlace
  time: ResolvedTime
  /** False when no place was given and it defaulted (home, for most activities). */
  placeNamed: boolean
  /** True when the user didn't pick a place after being asked and we took the first one. */
  assumedPlace: boolean
  /** Set for a follow-up about a notification's routine: its route and length. */
  trip: GroundedTrip | null
}

interface NeedsPlace {
  status: 'needs_place'
  activity: ChatActivity
  candidates: KnownPlace[]
  /** The user's words when they named a place we don't know; null when it was ambiguous. */
  unknownRef: string | null
}

export type Grounding =
  | ReadyGrounding
  | NeedsPlace
  | { status: 'needs_time' }
  | { status: 'beyond'; activity: ChatActivity; time: ResolvedTime }

/** What grounding reads: the turn's user and "now", plus the postcode map from ChatDeps. */
export interface GroundingScope {
  conversation: Conversation
  postcodes: PostcodeMap
}

/**
 * `answered`: the question this request already answered. Each request is asked about once,
 * so after an answer every remaining gap is filled with a default instead of asking again.
 */
export function ground(
  scope: GroundingScope,
  intent: Intent,
  answered: PendingClarification | null,
): Grounding {
  const grounding = groundIntent(scope, intent)
  if (answered === null) return grounding
  switch (grounding.status) {
    case 'needs_time':
      return assumeDefaultTime(scope, intent)
    case 'needs_place':
      return assumeFirstCandidate(scope, intent, grounding)
    default:
      return grounding
  }
}

function groundIntent(scope: GroundingScope, intent: Intent): Grounding {
  const { conversation } = scope
  const followUp = tripFollowUp(conversation, intent)
  if (followUp !== null) return groundFollowUp(followUp, conversation)
  const activity = activityFor(intent, conversation.context.activities)
  const time = resolveTimeRef(intent.timeRef, toIsoString(conversation.now))
  if (time === null) return { status: 'needs_time' }
  if (isBeyondForecast(time, conversation)) return { status: 'beyond', activity, time }
  return groundPlace(scope, intent, activity, time)
}

function groundPlace(
  scope: GroundingScope,
  intent: Intent,
  activity: ChatActivity,
  time: ResolvedTime,
): Grounding {
  const { places } = scope.conversation.context
  const resolution = resolvePlace({
    placeRef: intent.placeRef,
    activityId: activity.id,
    places,
    postcodes: scope.postcodes,
  })
  switch (resolution.status) {
    case 'resolved':
      return {
        status: 'ready',
        activity,
        place: resolution.place,
        time,
        placeNamed: resolution.matchedBy !== 'default',
        assumedPlace: false,
        trip: null,
      }
    case 'ambiguous':
      return {
        status: 'needs_place',
        activity,
        candidates: resolution.candidates,
        unknownRef: null,
      }
    case 'unknown':
      return { status: 'needs_place', activity, candidates: places, unknownRef: resolution.ref }
  }
}

/** The routine's trip, from its start place (the route goes with it, for the ride scorer). */
function groundFollowUp(followUp: TripFollowUp, conversation: Conversation): Grounding {
  const { activity, time, trip } = followUp
  if (isBeyondForecast(time, conversation)) return { status: 'beyond', activity, time }
  return {
    status: 'ready',
    activity,
    place: trip.start,
    time,
    placeNamed: true,
    assumedPlace: false,
    trip,
  }
}

/** The forecast covers today and the following FORECAST_DAYS - 1 days. */
function isBeyondForecast(time: ResolvedTime, conversation: Conversation): boolean {
  const lastForecastDate = localDateOf(conversation.now.plus({ days: FORECAST_DAYS - 1 }))
  return localDateOf(time.window.start) > lastForecastDate
}

/** Still no usable time after asking: a null timeRef means "the next 12 hours" (core/time). */
function assumeDefaultTime(scope: GroundingScope, intent: Intent): Grounding {
  const withDefaultTime: Intent = { ...intent, timeRef: null }
  const grounding = groundIntent(scope, withDefaultTime)
  if (grounding.status !== 'needs_place') return grounding
  return assumeFirstCandidate(scope, withDefaultTime, grounding)
}

/** Takes the first place this grounding offered (home first, or the first beach). */
function assumeFirstCandidate(
  scope: GroundingScope,
  intent: Intent,
  grounding: NeedsPlace,
): Grounding {
  const firstCandidate = grounding.candidates[0]
  if (firstCandidate === undefined) return grounding
  const assumed = groundIntent(scope, { ...intent, placeRef: firstCandidate.label })
  return assumed.status === 'ready' ? { ...assumed, assumedPlace: true } : assumed
}

function activityFor(intent: Intent, activities: readonly ChatActivity[]): ChatActivity {
  if (intent.activity === OTHER_ACTIVITY) return adHocActivity(intent)
  const wanted = intent.activity ?? GENERAL_OUTLOOK_ACTIVITY_ID
  const activity =
    activities.find((candidate) => candidate.id === wanted) ??
    activities.find((candidate) => candidate.id === GENERAL_OUTLOOK_ACTIVITY_ID)
  if (activity === undefined) throw new Error('The built-in umbrella activity is missing')
  return activity
}

/** An "other" activity the user hasn't saved: the generic scorer with the LLM's conditions. */
function adHocActivity(intent: Intent): ChatActivity {
  return {
    id: OTHER_ACTIVITY,
    name: intent.activityText ?? 'that',
    scorer: 'generic',
    defaults: genericThresholds(intent.customConditions),
    builtIn: false,
    keywords: [],
  }
}
