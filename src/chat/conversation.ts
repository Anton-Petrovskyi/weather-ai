// Everything one chat turn reads before it starts: who the user is (places, activities,
// overrides), the user's own last few messages for the LLM (never the assistant's answers),
// the assistant's latest message (it may hold a question this message answers) and "now" from
// the injected clock, read once per turn.
import type { DateTime } from 'luxon'
import { MAX_RECENT_MESSAGES } from '@/core/intent/prompt'
import type { ChatDeps, StoredMessage, UserContext } from './types'

export interface Conversation {
  userId: string
  context: UserContext
  /** The user's messages before this one, oldest first. */
  recentUserMessages: string[]
  lastAssistant: StoredMessage | null
  now: DateTime
}

/** Call before saving the new message, so recentUserMessages holds only the earlier ones. */
export function loadConversation(deps: ChatDeps, userId: string): Conversation {
  return {
    userId,
    context: deps.repo.loadUserContext(userId),
    recentUserMessages: deps.repo.recentUserMessages(userId, MAX_RECENT_MESSAGES),
    lastAssistant: deps.repo.lastAssistantMessage(userId),
    now: deps.clock.now(),
  }
}
