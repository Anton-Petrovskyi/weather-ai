// Saving replies and reading the conversation back for the UI. A stored assistant message
// keeps its whole reply payload, so a page reload restores the cards and their Yes/No state.
// Delivered notifications are in the same thread (the engine appends them), shown as their own
// bubble with feedback buttons and quick replies.
import { quickRepliesFor } from '@/core/notify/quick-replies'
import type {
  ChatMessageView,
  ChatReply,
  ChatRepository,
  NewAssistantMessage,
  NotificationMessageView,
  PendingAction,
  PendingActionView,
  PendingClarification,
  StoredMessage,
  ThreadNotification,
} from './types'

/** How many messages the chat shows after a reload. */
export const HISTORY_LIMIT = 30

export function chatHistory(repo: ChatRepository, userId: string): ChatMessageView[] {
  return repo.recentMessages(userId, HISTORY_LIMIT).map(toMessageView)
}

/** Saves the assistant's reply at `at` (simulated time) and returns it as the UI receives it. */
export function saveReply(
  repo: ChatRepository,
  userId: string,
  message: NewAssistantMessage,
  at: string,
): ChatReply {
  const messageId = repo.saveAssistantMessage(userId, message, at)
  return {
    messageId,
    text: message.text,
    kind: message.kind,
    strip: message.strip,
    action: actionView(message.action),
    choices: choicesOf(message.clarification, message.quickReplies),
    trace: message.trace,
  }
}

function toMessageView(message: StoredMessage): ChatMessageView {
  if (message.role === 'user') {
    return { role: 'user', messageId: message.id, text: message.text }
  }
  if (message.notification !== null) return notificationView(message, message.notification)
  return {
    role: 'assistant',
    messageId: message.id,
    text: message.text,
    kind: message.kind === null || message.kind === 'notification' ? 'answer' : message.kind,
    strip: message.strip,
    action: actionView(message.action),
    choices: choicesOf(message.clarification, message.quickReplies),
    trace: message.trace,
  }
}

/** A deleted notification keeps its bubble, but there is nothing left to rate or ask about. */
function notificationView(
  message: StoredMessage,
  notification: ThreadNotification,
): NotificationMessageView {
  const { notificationId, activityId } = notification
  const isLive = notificationId !== null && activityId !== null
  return {
    role: 'assistant',
    kind: 'notification',
    messageId: message.id,
    notificationId,
    title: notification.title,
    text: message.text,
    sentAt: message.createdAt,
    feedback: notification.rating,
    quickReplies: isLive ? quickRepliesFor(activityId) : [],
  }
}

/**
 * What is offered and whether it was answered; a change card also says which change (its
 * buttons differ), and a routine offer brings its prefilled fields for the card to edit.
 */
function actionView(action: PendingAction | null): PendingActionView | null {
  return action === null ? null : viewOfAction(action)
}

export function viewOfAction(action: PendingAction): PendingActionView {
  switch (action.type) {
    case 'change_routine':
      return { type: action.type, status: action.status, plan: action.plan.kind }
    case 'suggest_routine':
      return { type: action.type, status: action.status, offer: action.offer }
    default:
      return { type: action.type, status: action.status }
  }
}

/**
 * "Which one?" offers the user's routines as chips; other questions are answered in words. A
 * reply may also bring its own quick replies.
 */
function choicesOf(
  clarification: PendingClarification | null,
  quickReplies: readonly string[],
): string[] {
  if (clarification?.awaiting !== 'routine') return [...quickReplies]
  return clarification.candidates.map((candidate) => candidate.label)
}
