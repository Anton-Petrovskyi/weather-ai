// Pure helpers behind useChat: setting a notification's rating in the thread, marking a card's
// Yes/No, and telling whether a polled thread is what is already on screen (then nothing is
// re-rendered, so polling never makes the list flicker).
import type { ChatMessageView, PendingActionView } from '@/chat/types'
import type { FeedbackRating } from '@/core/intent/schema'

export function withRating(
  messages: readonly ChatMessageView[],
  notificationId: string,
  rating: FeedbackRating | null,
): ChatMessageView[] {
  return messages.map((message) => {
    if (message.role !== 'assistant' || message.kind !== 'notification') return message
    if (message.notificationId !== notificationId) return message
    return { ...message, feedback: rating }
  })
}

export function ratingOf(
  messages: readonly ChatMessageView[],
  notificationId: string,
): FeedbackRating | null {
  for (const message of messages) {
    if (message.role !== 'assistant' || message.kind !== 'notification') continue
    if (message.notificationId === notificationId) return message.feedback
  }
  return null
}

export function withActionStatus(
  messages: readonly ChatMessageView[],
  messageId: string,
  status: PendingActionView['status'],
): ChatMessageView[] {
  return messages.map((message) => {
    if (message.role !== 'assistant' || message.kind === 'notification') return message
    if (message.messageId !== messageId || message.action === null) return message
    return { ...message, action: { ...message.action, status } }
  })
}

/** A card's action as shown, to word the user's bubble for a button press. */
export function actionOf(
  messages: readonly ChatMessageView[],
  messageId: string,
): PendingActionView | null {
  for (const message of messages) {
    if (message.role !== 'assistant' || message.kind === 'notification') continue
    if (message.messageId === messageId) return message.action
  }
  return null
}

/** Same messages with the same content: a poll that changed nothing. */
export function isSameThread(
  shown: readonly ChatMessageView[],
  polled: readonly ChatMessageView[],
): boolean {
  return shown.length === polled.length && JSON.stringify(shown) === JSON.stringify(polled)
}
