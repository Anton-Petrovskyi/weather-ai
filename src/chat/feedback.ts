// "That was useful" / "didn't need that". Right after a notification (within the conversation's
// notification context) it rates that notification, exactly like its 👍 / 👎 buttons, and may
// raise the warn level, which the reply then says. Otherwise it is stored against the
// assistant's previous answer.
import { renderFeedbackThanks, UNSUPPORTED_REPLY } from '@/core/answer/reply-templates'
import type { FeedbackRating, Intent } from '@/core/intent/schema'
import { toIsoString } from '@/core/time/local-time'
import type { Conversation } from './conversation'
import { rateNotification } from './notification-feedback'
import { plainReply, type ReplyDraft } from './reply-draft'
import type { ChatDeps, RecentNotification } from './types'

export function recordFeedback(
  deps: ChatDeps,
  conversation: Conversation,
  intent: Intent,
): ReplyDraft {
  if (intent.feedback === null) return plainReply('unsupported', UNSUPPORTED_REPLY, 'unsupported')
  if (conversation.notification !== null) {
    return rateLatestNotification(deps, conversation, conversation.notification, intent.feedback)
  }
  deps.repo.insertFeedback({
    userId: conversation.userId,
    messageId: conversation.lastAssistant?.id ?? null,
    rating: intent.feedback,
  })
  const text = renderFeedbackThanks(intent.feedback)
  return plainReply('feedback_thanks', text, `feedback:${intent.feedback}`)
}

function rateLatestNotification(
  deps: ChatDeps,
  conversation: Conversation,
  notification: RecentNotification,
  rating: FeedbackRating,
): ReplyDraft {
  const notice = rateNotification(deps, {
    userId: conversation.userId,
    notificationId: notification.notificationId,
    rating,
    at: toIsoString(conversation.now),
  })
  const decision = `feedback:notification:${rating}`
  if (notice === null) return plainReply('feedback_thanks', renderFeedbackThanks(rating), decision)
  return plainReply('warn_level_changed', notice, `${decision}:warn_level_raised`)
}
