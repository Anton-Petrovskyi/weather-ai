// "Is this a regular thing?" after an activity question. Records the question (activity, place
// ids, the local time it was about), asks core/routines/suggest-routine.ts whether to offer,
// and if so adds the offer card to the reply: soft (a footer that opens the card) the first
// time, strong (the card open, "You've asked about …") when asked on two days. Nothing is
// saved here: the card's Watch it does that (routine-offer-actions.ts).
import {
  ROUTINE_OFFER_TEXT,
  renderAddPlaceFirst,
  renderAskedAbout,
} from '@/core/answer/routine-templates'
import { type Intent, OTHER_ACTIVITY } from '@/core/intent/schema'
import type { KnownPlace } from '@/core/places/types'
import { minutesOfDay } from '@/core/routines/clock-time'
import { questionTimeOf } from '@/core/routines/question-time'
import { scheduleOfRule } from '@/core/routines/routine-change'
import { DEFAULT_RIDE_MIN } from '@/core/routines/routine-from-draft'
import {
  type AskedQuestion,
  type CoveringRoutine,
  type RoutineSuggestion,
  suggestRoutine,
} from '@/core/routines/suggest-routine'
import { localDateOf, toIsoString } from '@/core/time/local-time'
import { type ResolvedTime, resolveTimeRef } from '@/core/time/resolve'
import { sentenceNameOf } from './activity-names'
import type { Conversation } from './conversation'
import type { Grounding } from './ground'
import type { ReplyDraft } from './reply-draft'
import type { ChatActivity, ChatDeps, ChatRoutine, NewActivityDraft, RoutineOffer } from './types'

/** A one-place activity (a swim, the school run) lasts this long unless the user says. */
const DEFAULT_ACTIVITY_MIN = 60
/** Commutes asked about from this hour on are the ride home; before it, the ride to work. */
const HOMEWARD_FROM = '15:00'
/** Activities that are usually the commute when no place is named. */
const COMMUTE_ACTIVITY_IDS: readonly string[] = ['cycling', 'umbrella']

interface OfferPlaces {
  startPlaceId: string | null
  endPlaceId: string | null
}

/** What the question was about, as far as an offer needs. */
interface AskedAbout {
  activity: ChatActivity
  intent: Intent
  time: ResolvedTime
  places: OfferPlaces
  /** The user's words for a place we don't know yet ("school"). */
  unknownPlaceRef: string | null
}

/** The reply with the offer card added, or unchanged when no offer is due. */
export function withRoutineOffer(
  deps: ChatDeps,
  conversation: Conversation,
  intent: Intent,
  grounding: Grounding,
  draft: ReplyDraft,
): ReplyDraft {
  const asked = askedAbout(conversation, intent, grounding, draft)
  if (asked === null) return draft
  const question = askedQuestion(asked, conversation)
  const suggestion = suggestRoutine({
    question,
    earlier: deps.repo.activityQuestions(conversation.userId),
    routines: conversation.context.routines.map(coveringRoutine),
    dismissals: deps.repo.offerDismissals(conversation.userId),
    now: toIsoString(conversation.now),
    commuteLike: isCommuteLike(asked, conversation.context.places),
    durationMin: asked.activity.scorer === 'route' ? DEFAULT_RIDE_MIN : DEFAULT_ACTIVITY_MIN,
  })
  const offered = { ...question, offered: suggestion !== null }
  deps.repo.recordActivityQuestion(conversation.userId, offered, toIsoString(conversation.now))
  if (suggestion === null) return draft
  const offer = routineOffer(asked, suggestion)
  const decision = `${draft.details.decision}+offer_routine:${suggestion.strength}`
  const action = { type: 'suggest_routine', status: 'pending', offer } as const
  return { ...draft, action, details: { ...draft.details, decision } }
}

/** Only an answered (or place-unknown) activity question that isn't about a notified trip. */
function askedAbout(
  conversation: Conversation,
  intent: Intent,
  grounding: Grounding,
  draft: ReplyDraft,
): AskedAbout | null {
  if (intent.kind !== 'activity_check' || intent.activity === null) return null
  if (intent.activity === OTHER_ACTIVITY && intent.activityText === null) return null
  if (grounding.status === 'ready' && draft.kind === 'answer' && grounding.trip === null) {
    const places = answeredPlaces(grounding, conversation.context.places)
    return {
      activity: grounding.activity,
      time: grounding.time,
      intent,
      places,
      unknownPlaceRef: null,
    }
  }
  if (grounding.status !== 'needs_place' || grounding.unknownRef === null) return null
  const time = resolveTimeRef(intent.timeRef, toIsoString(conversation.now))
  if (time === null) return null
  const places = { startPlaceId: null, endPlaceId: null }
  return {
    activity: grounding.activity,
    intent,
    time,
    places,
    unknownPlaceRef: grounding.unknownRef,
  }
}

function askedQuestion(asked: AskedAbout, conversation: Conversation): AskedQuestion {
  return {
    ...questionTimeOf(asked.time),
    ...asked.places,
    activityKey: activityKeyOf(asked.intent),
    askedOn: localDateOf(conversation.now),
    offered: false,
  }
}

/**
 * Where a routine for this question would go. A commute activity with no place named is the
 * ride to work in the morning and home in the afternoon; "cycle home" rides work → home;
 * anything else stays at the place asked about.
 */
function answeredPlaces(
  grounding: Extract<Grounding, { status: 'ready' }>,
  places: readonly KnownPlace[],
): OfferPlaces {
  const home = places.find((place) => place.kind === 'home')
  const work = places.find((place) => place.kind === 'work')
  const here = { startPlaceId: grounding.place.id, endPlaceId: null }
  if (home === undefined || work === undefined) return here
  const isCommute = COMMUTE_ACTIVITY_IDS.includes(grounding.activity.id)
  const toWork = { startPlaceId: home.id, endPlaceId: work.id }
  const toHome = { startPlaceId: work.id, endPlaceId: home.id }
  if (isCommute && !grounding.placeNamed) {
    const homeward =
      minutesOfDay(questionTimeOf(grounding.time).targetTime) >= minutesOfDay(HOMEWARD_FROM)
    return homeward ? toHome : toWork
  }
  if (grounding.activity.scorer !== 'route') return here
  if (grounding.place.id === home.id) return toHome
  return grounding.place.id === work.id ? toWork : here
}

function isCommuteLike(asked: AskedAbout, places: readonly KnownPlace[]): boolean {
  if (COMMUTE_ACTIVITY_IDS.includes(asked.activity.id)) return true
  const { startPlaceId, endPlaceId } = asked.places
  const kindOf = (id: string | null) => places.find((place) => place.id === id)?.kind
  const ends = [kindOf(startPlaceId), kindOf(endPlaceId)]
  return ends.includes('home') && ends.includes('work')
}

/** "cycling", or "other:school pickup" for an activity the user hasn't saved. */
export function activityKeyOf(intent: Intent): string {
  if (intent.activity !== OTHER_ACTIVITY) return intent.activity ?? ''
  return `${OTHER_ACTIVITY}:${(intent.activityText ?? '').toLowerCase()}`
}

function coveringRoutine(routine: ChatRoutine): CoveringRoutine {
  const schedule = scheduleOfRule(routine.rrule, routine.durationMin)
  return { activityId: routine.activityId, days: schedule.days, time: schedule.time }
}

function routineOffer(asked: AskedAbout, suggestion: RoutineSuggestion): RoutineOffer {
  const newActivity = newActivityOf(asked.intent)
  const activityName = newActivity?.name ?? sentenceNameOf(asked.activity)
  const isStrong = suggestion.strength === 'strong'
  const header = isStrong
    ? renderAskedAbout(activityName, suggestion.time, suggestion.askedDays)
    : null
  return {
    strength: suggestion.strength,
    activityKey: suggestion.activityKey,
    activityId: newActivity === null ? asked.activity.id : null,
    activityName,
    newActivity,
    invitation: isStrong ? null : ROUTINE_OFFER_TEXT,
    header,
    days: suggestion.days,
    time: suggestion.time,
    durationMin: suggestion.durationMin,
    startPlaceId: suggestion.startPlaceId,
    endPlaceId: suggestion.endPlaceId,
    placeHint: asked.unknownPlaceRef === null ? null : renderAddPlaceFirst(asked.unknownPlaceRef),
  }
}

/** "school pickup" → a new "School pickup" with the LLM's conditions (or generic defaults). */
function newActivityOf(intent: Intent): NewActivityDraft | null {
  if (intent.activity !== OTHER_ACTIVITY || intent.activityText === null) return null
  const name = intent.activityText.charAt(0).toUpperCase() + intent.activityText.slice(1)
  return { name, conditions: intent.customConditions }
}
