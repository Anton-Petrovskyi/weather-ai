// The user's answer on a card. Save cards (a routine, a place, a custom activity for this user
// only): accept writes what was offered and marks the card in one transaction; decline writes
// nothing. Change cards (routine-change-actions.ts) and routine offers (routine-offer-actions.ts)
// have their own answers. A card that was already answered, or isn't this user's, gets a polite
// "nothing to do". Whenever a routine was written, the engine re-checks at once (deps.recheck).
// Either way the assistant replies with a short result message.
import { genericThresholds } from '@/core/activities/generic'
import {
  ACTION_DECLINED_REPLY,
  NOTHING_TO_ANSWER_REPLY,
  ROUTINE_SAVED_REPLY,
  renderCustomActivitySaved,
  renderPlaceSaved,
} from '@/core/answer/reply-templates'
import { toIsoString } from '@/core/time/local-time'
import type { ActionChoice } from '@/lib/action-choices'
import { choiceText } from '@/lib/action-labels'
import { customActivityId } from './custom-activity-id'
import { saveReply, viewOfAction } from './history'
import { savePlaceRefusal } from './place-proposals'
import { answerChangeCard, type CardOutcome } from './routine-change-actions'
import { answerOfferCard } from './routine-offer-actions'
import type {
  AcceptedAction,
  ChatDeps,
  ChatReply,
  NewAssistantMessage,
  NewCustomActivity,
  PendingAction,
} from './types'

export { customActivityId }

export interface ActionResponse {
  userId: string
  messageId: string
  choice: ActionChoice
}

type SaveAction = Extract<
  PendingAction,
  { type: 'save_routine' | 'save_custom_activity' | 'save_place' }
>

export async function respondToAction(
  deps: ChatDeps,
  response: ActionResponse,
): Promise<ChatReply> {
  const action = deps.repo.getMessage(response.userId, response.messageId)?.action ?? null
  const at = toIsoString(deps.clock.now())
  deps.repo.saveUserMessage(response.userId, userBubbleText(action, response.choice), at)
  const outcome = answerAction(deps, response, action)
  if (outcome.routinesChanged) await deps.recheck()
  const reply: NewAssistantMessage = {
    text: outcome.text,
    kind: 'action_done',
    strip: [],
    action: null,
    clarification: null,
    quickReplies: [],
    intent: null,
    trace: null,
  }
  return saveReply(deps.repo, response.userId, reply, at)
}

/** The pressed button's words ("Update", "Not now"); Yes/No when the card is gone. */
function userBubbleText(action: PendingAction | null, choice: ActionChoice): string {
  if (action === null) return choice === 'accept' ? 'Yes' : 'No'
  return choiceText(viewOfAction(action), choice)
}

/** Applies the answer; returns the result message to show. */
function answerAction(
  deps: ChatDeps,
  response: ActionResponse,
  action: PendingAction | null,
): CardOutcome {
  if (action === null || action.status !== 'pending') return nothingToDo()
  const { userId, messageId, choice } = response
  switch (action.type) {
    case 'change_routine':
      return answerChangeCard(deps, userId, messageId, action, choice)
    case 'suggest_routine':
      return answerOfferCard(deps, userId, messageId, action, choice)
    default:
      return answerSaveCard(deps, response, action)
  }
}

function answerSaveCard(deps: ChatDeps, response: ActionResponse, action: SaveAction): CardOutcome {
  if (response.choice !== 'accept') {
    deps.repo.markActionStatus(response.messageId, 'declined')
    return { text: ACTION_DECLINED_REPLY, routinesChanged: false }
  }
  const refusal = acceptRefusal(deps, response.userId, action)
  if (refusal !== null) {
    deps.repo.markActionStatus(response.messageId, 'declined')
    return { text: refusal, routinesChanged: false }
  }
  deps.repo.acceptAction(response.messageId, toAccepted(response.userId, action))
  return { text: confirmationOf(action), routinesChanged: action.type === 'save_routine' }
}

function nothingToDo(): CardOutcome {
  return { text: NOTHING_TO_ANSWER_REPLY, routinesChanged: false }
}

/** Only a place can become unsavable after it was offered: its name may be taken by now. */
function acceptRefusal(deps: ChatDeps, userId: string, action: SaveAction): string | null {
  if (action.type !== 'save_place') return null
  return savePlaceRefusal(deps, userId, action.place)
}

/** The rows a Yes on this card saves. */
function toAccepted(userId: string, action: SaveAction): AcceptedAction {
  switch (action.type) {
    case 'save_routine':
      return {
        type: 'save_routine',
        routine: { userId, activityId: action.activityId, ...action.routine },
        newActivity: newActivityRow(userId, action),
      }
    case 'save_custom_activity':
      return {
        type: 'save_custom_activity',
        activity: customActivityRow(userId, action.activityText, action.conditions),
      }
    case 'save_place':
      return { type: 'save_place', place: { userId, ...action.place } }
  }
}

/** A routine offered for a new activity ("School pickup") saves the activity with it. */
function newActivityRow(
  userId: string,
  action: Extract<SaveAction, { type: 'save_routine' }>,
): NewCustomActivity | null {
  const draft = action.newActivity ?? null
  return draft === null ? null : customActivityRow(userId, draft.name, draft.conditions)
}

function customActivityRow(
  userId: string,
  name: string,
  conditions: Parameters<typeof genericThresholds>[0],
): NewCustomActivity {
  return {
    id: customActivityId(userId, name),
    ownerUserId: userId,
    name,
    thresholds: genericThresholds(conditions),
  }
}

function confirmationOf(action: SaveAction): string {
  switch (action.type) {
    case 'save_routine':
      return ROUTINE_SAVED_REPLY
    case 'save_custom_activity':
      return renderCustomActivitySaved(action.activityText)
    case 'save_place':
      return renderPlaceSaved(action.place.label)
  }
}
