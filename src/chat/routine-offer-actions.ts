// Answers on the "Want me to keep an eye on it?" card. Watch it saves the routine as the user
// left the card's fields (and the new custom activity with it, for "School pickup"), in one
// transaction, then re-checks. Not now snoozes offers for that activity for a week; "Don't ask
// about cycling" stops them for good. The server validated the fields' shape; this checks the
// places are the user's own or public ones.

import { genericThresholds } from '@/core/activities/generic'
import { NOTHING_TO_ANSWER_REPLY } from '@/core/answer/reply-templates'
import {
  renderOfferNever,
  renderOfferSnoozed,
  renderWatching,
} from '@/core/answer/routine-templates'
import type { Weekday } from '@/core/intent/schema'
import type { KnownPlace } from '@/core/places/types'
import { describeWhen, ruleOfSchedule } from '@/core/routines/routine-change'
import { routeLabel } from '@/core/routines/routine-label'
import { SNOOZE_DAYS } from '@/core/routines/suggest-routine'
import { toIsoString } from '@/core/time/local-time'
import type { ActionChoice } from '@/lib/action-choices'
import { customActivityId } from './custom-activity-id'
import { saveReply } from './history'
import type { CardOutcome } from './routine-change-actions'
import type {
  ChatDeps,
  ChatReply,
  NewAssistantMessage,
  NewCustomActivity,
  NewRoutine,
  PendingAction,
  RoutineOffer,
} from './types'

type OfferAction = Extract<PendingAction, { type: 'suggest_routine' }>

export const UNKNOWN_PLACE_REPLY = 'Pick one of your places (or a public one) first.'
const WATCH_IT_TEXT = 'Watch it'

/** The card's fields as the user left them. */
export interface WatchedOffer {
  userId: string
  messageId: string
  days: Weekday[]
  /** "HH:mm" on a quarter hour. */
  time: string
  durationMin: number
  startPlaceId: string
  endPlaceId: string | null
}

/** Not now / Don't ask. Watch it has its own call (it carries the edited fields). */
export function answerOfferCard(
  deps: ChatDeps,
  userId: string,
  messageId: string,
  action: OfferAction,
  choice: ActionChoice,
): CardOutcome {
  const { activityKey, activityName } = action.offer
  if (choice === 'accept') return { text: NOTHING_TO_ANSWER_REPLY, routinesChanged: false }
  const never = choice === 'alternative'
  const until = never ? null : toIsoString(deps.clock.now().plus({ days: SNOOZE_DAYS }))
  const dismissal = { userId, activityKey, kind: never ? 'never' : 'snooze', until } as const
  deps.repo.acceptAction(
    messageId,
    { type: 'dismiss_offer', dismissal },
    never ? 'alternative' : 'declined',
  )
  const text = never ? renderOfferNever(activityName) : renderOfferSnoozed(activityName)
  return { text, routinesChanged: false }
}

export async function watchRoutineOffer(deps: ChatDeps, watched: WatchedOffer): Promise<ChatReply> {
  const at = toIsoString(deps.clock.now())
  deps.repo.saveUserMessage(watched.userId, WATCH_IT_TEXT, at)
  const text = await saveWatchedRoutine(deps, watched)
  const reply: NewAssistantMessage = {
    text,
    kind: 'action_done',
    strip: [],
    action: null,
    clarification: null,
    quickReplies: [],
    intent: null,
    trace: null,
  }
  return saveReply(deps.repo, watched.userId, reply, at)
}

async function saveWatchedRoutine(deps: ChatDeps, watched: WatchedOffer): Promise<string> {
  const action = deps.repo.getMessage(watched.userId, watched.messageId)?.action ?? null
  if (action?.type !== 'suggest_routine' || action.status !== 'pending') {
    return NOTHING_TO_ANSWER_REPLY
  }
  const { places } = deps.repo.loadUserContext(watched.userId)
  const start = places.find((place) => place.id === watched.startPlaceId)
  const end = places.find((place) => place.id === watched.endPlaceId)
  if (start === undefined || (watched.endPlaceId !== null && end === undefined)) {
    return UNKNOWN_PLACE_REPLY
  }
  const { offer } = action
  const routine = newRoutine(watched, offer)
  const newActivity = newCustomActivity(watched.userId, offer)
  deps.repo.acceptAction(watched.messageId, { type: 'save_routine', routine, newActivity })
  await deps.recheck()
  const when = describeWhen({ days: watched.days, time: watched.time })
  return renderWatching(
    offer.activityName,
    when,
    routeLabel(shortName(start), end ? shortName(end) : null),
  )
}

function newRoutine(watched: WatchedOffer, offer: RoutineOffer): NewRoutine {
  const endPlaceId = watched.endPlaceId === watched.startPlaceId ? null : watched.endPlaceId
  return {
    userId: watched.userId,
    activityId: offer.activityId ?? customActivityId(watched.userId, offer.activityName),
    rrule: ruleOfSchedule(watched),
    startPlaceId: watched.startPlaceId,
    endPlaceId,
    durationMin: watched.durationMin,
    departTime: watched.time,
  }
}

/** The card is the user's Yes for the new activity too (generic scorer, theirs only). */
function newCustomActivity(userId: string, offer: RoutineOffer): NewCustomActivity | null {
  if (offer.newActivity === null) return null
  return {
    id: customActivityId(userId, offer.newActivity.name),
    ownerUserId: userId,
    name: offer.newActivity.name,
    thresholds: genericThresholds(offer.newActivity.conditions),
  }
}

/** "Home", "Work", or the place's own label. */
function shortName(place: KnownPlace): string {
  if (place.kind === 'home') return 'Home'
  return place.kind === 'work' ? 'Work' : place.label
}
