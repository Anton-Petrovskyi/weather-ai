// Everything one chat turn reads before it starts: who the user is (places, activities,
// overrides), the user's own last few messages for the LLM (never the assistant's answers or
// notifications), the assistant's latest message (it may hold a question this message answers),
// the latest notification in the recent thread (a reply is read in its context) and "now" from
// the injected clock, read once per turn.
import type { DateTime } from 'luxon'
import { MAX_RECENT_MESSAGES } from '@/core/intent/prompt'
import type { ChatDeps, RecentNotification, StoredMessage, UserContext } from './types'

/**
 * A notification is the context of the replies that follow it for this many messages (about
 * three exchanges); after that, a question with no place or time is a fresh question again.
 */
export const NOTIFICATION_CONTEXT_MESSAGES = 6

export interface Conversation {
  userId: string
  context: UserContext
  /** The user's messages before this one, oldest first. */
  recentUserMessages: string[]
  lastAssistant: StoredMessage | null
  /** The latest notification in the recent thread, with the routine occurrence it was about. */
  notification: RecentNotification | null
  now: DateTime
}

/** Call before saving the new message, so recentUserMessages holds only the earlier ones. */
export function loadConversation(deps: ChatDeps, userId: string): Conversation {
  return {
    userId,
    context: deps.repo.loadUserContext(userId),
    recentUserMessages: deps.repo.recentUserMessages(userId, MAX_RECENT_MESSAGES),
    lastAssistant: deps.repo.lastAssistantMessage(userId),
    notification: deps.repo.recentNotification(userId, NOTIFICATION_CONTEXT_MESSAGES),
    now: deps.clock.now(),
  }
}
