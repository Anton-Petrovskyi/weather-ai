// Useful / Not needed on a delivered notification, from its buttons or a reply in the chat
// ("didn't need that"). Both store the rating the same way (one per notification; a "Not needed"
// counts once) and may raise the user's warn level. When it goes up, the assistant says so in
// the thread: "Got it — I'll only warn you about cycling when rain is 70%+ likely."
import { activitySentenceName } from '@/core/activities/activity-names'
import type { FeedbackRating } from '@/core/intent/schema'
import { describeWarnLevelChange } from '@/core/notify/warn-level'
import { toIsoString } from '@/core/time/local-time'
import { saveReply } from './history'
import type { ChatDeps, NotificationRatingInput, NotificationRatingResult } from './types'

/** Rating needs only the store and the clock (no weather, no LLM). */
export type RatingDeps = Pick<ChatDeps, 'clock' | 'repo'>

export interface NotificationRatingRequest {
  userId: string
  notificationId: string
  rating: FeedbackRating
}

/** Stores the rating; returns the warn-level message when it raised the level, else null. */
export function rateNotification(deps: RatingDeps, input: NotificationRatingInput): string | null {
  const raised = deps.repo.rateNotification(input)
  if (raised === null) return null
  const activityName = activitySentenceName(raised.activityId, raised.activityName)
  return describeWarnLevelChange(activityName, raised.warnAt)
}

/** A tap on 👍 / 👎: rates it, and adds the warn-level message to the thread if it went up. */
export function rateFromButton(
  deps: RatingDeps,
  request: NotificationRatingRequest,
): NotificationRatingResult {
  const at = toIsoString(deps.clock.now())
  const noticeText = rateNotification(deps, { ...request, at })
  if (noticeText === null) return { rating: request.rating, notice: null }
  const notice = saveReply(
    deps.repo,
    request.userId,
    {
      text: noticeText,
      kind: 'warn_level_changed',
      strip: [],
      action: null,
      clarification: null,
      quickReplies: [],
      intent: null,
      trace: null,
    },
    at,
  )
  return { rating: request.rating, notice }
}
