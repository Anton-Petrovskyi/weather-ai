// Conversation context from a routine offer: right after "Is this a regular thing?", a reply
// such as "weekdays at 8:15" is the routine for the offered activity and places, like a
// follow-up right after a notification is about its routine. Code only: the LLM sees just the
// activity's name (a label) so it can read the bare reply as a routine.
import type { Conversation } from './conversation'
import type { RoutineOffer } from './types'

/** The offer in the assistant's last message, while it is still unanswered. */
export function pendingOffer(conversation: Conversation): RoutineOffer | null {
  const action = conversation.lastAssistant?.action ?? null
  if (action?.type !== 'suggest_routine' || action.status !== 'pending') return null
  return action.offer
}
