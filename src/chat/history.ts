// Saving replies and reading the conversation back for the UI. A stored assistant message
// keeps its whole reply payload, so a page reload restores the cards and their Yes/No state.
import type {
  ChatMessageView,
  ChatReply,
  ChatRepository,
  NewAssistantMessage,
  PendingAction,
  PendingActionView,
  StoredMessage,
} from './types'

/** How many messages the chat shows after a reload. */
export const HISTORY_LIMIT = 30

export function chatHistory(repo: ChatRepository, userId: string): ChatMessageView[] {
  return repo.recentMessages(userId, HISTORY_LIMIT).map(toMessageView)
}

/** Saves the assistant's reply and returns it as the UI receives it. */
export function saveReply(
  repo: ChatRepository,
  userId: string,
  message: NewAssistantMessage,
): ChatReply {
  const messageId = repo.saveAssistantMessage(userId, message)
  return {
    messageId,
    text: message.text,
    kind: message.kind,
    strip: message.strip,
    action: actionView(message.action),
    trace: message.trace,
  }
}

function toMessageView(message: StoredMessage): ChatMessageView {
  if (message.role === 'user') {
    return { role: 'user', messageId: message.id, text: message.text }
  }
  return {
    role: 'assistant',
    messageId: message.id,
    text: message.text,
    kind: message.kind ?? 'answer',
    strip: message.strip,
    action: actionView(message.action),
    trace: message.trace,
  }
}

/** The UI only needs to know what is offered and whether it was answered. */
function actionView(action: PendingAction | null): PendingActionView | null {
  return action === null ? null : { type: action.type, status: action.status }
}
