// Offers the user can accept or decline: saving a routine they described, or remembering an
// ad-hoc ("other") activity. Right after "Is this a regular thing?" a routine ("weekdays at
// 8:15") takes the offer's activity and places (offer-context.ts). Nothing is written here; the
// database changes only after a Yes (actions.ts).
import {
  ROUTINE_NEEDS_DETAILS_REPLY,
  renderCustomActivityOffer,
  renderRoutineConfirmation,
  renderUnknownPlace,
} from '@/core/answer/reply-templates'
import { type Intent, OTHER_ACTIVITY, type RoutineDraft } from '@/core/intent/schema'
import { resolvePlace } from '@/core/places/resolve-place'
import type { KnownPlace } from '@/core/places/types'
import { ruleOfSchedule } from '@/core/routines/routine-change'
import { type RoutineSpec, routineFromDraft } from '@/core/routines/routine-from-draft'
import type { Conversation } from './conversation'
import { customActivityId } from './custom-activity-id'
import { pendingOffer } from './offer-context'
import { plainReply, type ReplyDraft } from './reply-draft'
import type { ChatActivity, PendingAction, RoutineOffer } from './types'

/** Routines are cycling commutes unless the user named another activity. */
const DEFAULT_ROUTINE_ACTIVITY_ID = 'cycling'

export function proposeRoutine(conversation: Conversation, intent: Intent): ReplyDraft {
  if (intent.routine === null) {
    return plainReply('clarification', ROUTINE_NEEDS_DETAILS_REPLY, 'routine:needs_details')
  }
  const offer = pendingOffer(conversation)
  if (offer !== null) return proposeOfferedRoutine(conversation, intent.routine, offer)
  const { places, activities } = conversation.context
  const result = routineFromDraft(intent.routine, (label) => savedPlaceId(label, places))
  if (result.status === 'unknown_place') {
    return plainReply('clarification', renderUnknownPlace(result.label), 'routine:unknown_place')
  }
  const { routine } = result
  const text = renderRoutineConfirmation({
    startLabel: labelOf(routine.startPlaceId, places),
    endLabel: routine.endPlaceId === null ? null : labelOf(routine.endPlaceId, places),
    days: intent.routine.days,
    departTime: routine.departTime,
  })
  const action: PendingAction = {
    type: 'save_routine',
    status: 'pending',
    activityId: routineActivityId(intent, activities),
    routine,
  }
  return { ...plainReply('confirm_routine', text, 'confirm_routine'), action }
}

/** "weekdays at 8:15" after the offer: its days and time, the offer's activity and places. */
function proposeOfferedRoutine(
  conversation: Conversation,
  draft: RoutineDraft,
  offer: RoutineOffer,
): ReplyDraft {
  const { startPlaceId, endPlaceId } = offer
  if (startPlaceId === null) {
    const hint = offer.placeHint ?? ROUTINE_NEEDS_DETAILS_REPLY
    return plainReply('clarification', hint, 'routine:offer_unknown_place')
  }
  const durationMin = draft.durationMin ?? offer.durationMin
  const routine: RoutineSpec = {
    rrule: ruleOfSchedule({ days: draft.days, time: draft.time, durationMin }),
    startPlaceId,
    endPlaceId,
    durationMin,
    departTime: draft.time,
  }
  const { places } = conversation.context
  const text = renderRoutineConfirmation({
    startLabel: labelOf(startPlaceId, places),
    endLabel: endPlaceId === null ? null : labelOf(endPlaceId, places),
    days: draft.days,
    departTime: draft.time,
    activityName: offer.activityId === 'cycling' ? undefined : offer.activityName,
  })
  const action: PendingAction = {
    type: 'save_routine',
    status: 'pending',
    activityId: offer.activityId ?? customActivityId(conversation.userId, offer.activityName),
    routine,
    newActivity: offer.newActivity,
  }
  return { ...plainReply('confirm_routine', text, 'confirm_routine:offer'), action }
}

/** Adds "Want me to remember paddleboarding…?" to an answer about an unsaved activity. */
export function withCustomActivityOffer(answer: ReplyDraft, intent: Intent): ReplyDraft {
  const activityText = intent.activity === OTHER_ACTIVITY ? intent.activityText : null
  if (activityText === null || answer.kind !== 'answer') return answer
  const action: PendingAction = {
    type: 'save_custom_activity',
    status: 'pending',
    activityText,
    conditions: intent.customConditions,
  }
  return {
    ...answer,
    kind: 'offer_activity',
    text: `${answer.text} ${renderCustomActivityOffer(activityText)}`,
    action,
    details: { ...answer.details, decision: `${answer.details.decision}+offer_activity` },
  }
}

/** Routines need a stored place: postcodes (ad-hoc places) are not accepted. */
function savedPlaceId(label: string, places: readonly KnownPlace[]): string | null {
  const resolution = resolvePlace({ placeRef: label, activityId: null, places, postcodes: {} })
  return resolution.status === 'resolved' ? resolution.place.id : null
}

function labelOf(placeId: string, places: readonly KnownPlace[]): string {
  return places.find((place) => place.id === placeId)?.label ?? placeId
}

function routineActivityId(intent: Intent, activities: readonly ChatActivity[]): string {
  const named = activities.find((activity) => activity.id === intent.activity)
  return named?.id ?? DEFAULT_ROUTINE_ACTIVITY_ID
}
