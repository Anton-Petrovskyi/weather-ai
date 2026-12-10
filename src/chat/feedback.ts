// "That was useful" / "didn't need it": stores the rating against the assistant's previous
// message and says thanks. Repeated "not needed" feedback can later tune thresholds.
import { renderFeedbackThanks, UNSUPPORTED_REPLY } from '@/core/answer/reply-templates'
import type { Intent } from '@/core/intent/schema'
import type { Conversation } from './conversation'
import { plainReply, type ReplyDraft } from './reply-draft'
import type { ChatDeps } from './types'

export function recordFeedback(
  deps: ChatDeps,
  conversation: Conversation,
  intent: Intent,
): ReplyDraft {
  if (intent.feedback === null) return plainReply('unsupported', UNSUPPORTED_REPLY, 'unsupported')
  deps.repo.insertFeedback({
    userId: conversation.userId,
    messageId: conversation.lastAssistant?.id ?? null,
    rating: intent.feedback,
  })
  const text = renderFeedbackThanks(intent.feedback)
  return plainReply('feedback_thanks', text, `feedback:${intent.feedback}`)
}
