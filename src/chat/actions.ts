// The user's Yes/No on a confirm or offer card. Yes writes what was offered (a routine, or a
// custom activity for this user only) and marks the card in one transaction; No writes
// nothing. A card that was already answered, or isn't this user's, gets a polite "nothing to
// do" instead of an error. Either way the assistant replies with a short result message.
import { genericThresholds } from '@/core/activities/generic'
import {
  ACTION_DECLINED_REPLY,
  NOTHING_TO_ANSWER_REPLY,
  ROUTINE_SAVED_REPLY,
  renderCustomActivitySaved,
} from '@/core/answer/reply-templates'
import { saveReply } from './history'
import type { AcceptedAction, ChatDeps, ChatReply, PendingAction } from './types'

const CUSTOM_ACTIVITY_ID_PREFIX = 'custom:'
/** Used when the activity's name has no letters or digits to make an id from. */
const FALLBACK_SLUG = 'activity'

export interface ActionResponse {
  userId: string
  messageId: string
  accept: boolean
}

export function respondToAction(deps: ChatDeps, response: ActionResponse): ChatReply {
  const action = deps.repo.getMessage(response.userId, response.messageId)?.action ?? null
  deps.repo.saveUserMessage(response.userId, response.accept ? 'Yes' : 'No')
  return saveReply(deps.repo, response.userId, {
    text: answerAction(deps, response, action),
    kind: 'action_done',
    strip: [],
    action: null,
    clarification: null,
    intent: null,
    trace: null,
  })
}

/** Applies the Yes/No; returns the result message to show. */
function answerAction(
  deps: ChatDeps,
  response: ActionResponse,
  action: PendingAction | null,
): string {
  if (action === null || action.status !== 'pending') return NOTHING_TO_ANSWER_REPLY
  if (!response.accept) {
    deps.repo.markActionStatus(response.messageId, 'declined')
    return ACTION_DECLINED_REPLY
  }
  deps.repo.acceptAction(response.messageId, toAccepted(response.userId, action))
  return confirmationOf(action)
}

/** The rows a Yes on this card saves. */
function toAccepted(userId: string, action: PendingAction): AcceptedAction {
  switch (action.type) {
    case 'save_routine':
      return {
        type: 'save_routine',
        routine: { userId, activityId: action.activityId, ...action.routine },
      }
    case 'save_custom_activity':
      return {
        type: 'save_custom_activity',
        activity: {
          id: customActivityId(userId, action.activityText),
          ownerUserId: userId,
          name: action.activityText,
          thresholds: genericThresholds(action.conditions),
        },
      }
  }
}

function confirmationOf(action: PendingAction): string {
  switch (action.type) {
    case 'save_routine':
      return ROUTINE_SAVED_REPLY
    case 'save_custom_activity':
      return renderCustomActivitySaved(action.activityText)
  }
}

/**
 * "Paddle boarding" for user-sam → "custom:user-sam:paddle-boarding". The user id keeps two
 * users' custom activities with the same name from colliding on the primary key.
 */
export function customActivityId(userId: string, activityText: string): string {
  const slug = activityText
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `${CUSTOM_ACTIVITY_ID_PREFIX}${userId}:${slug || FALLBACK_SLUG}`
}
