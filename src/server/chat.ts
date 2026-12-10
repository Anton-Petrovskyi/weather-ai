// Chat server functions: validate the input with Zod, call the chat layer (src/chat) with the
// server's dependencies, return plain JSON. Kept thin on purpose: all logic lives in src/chat.
// The thread includes delivered notifications; rateNotification is their 👍 / 👎.
// watchRoutineOffer is the routine offer's Watch it, with the card's edited fields.
// The db and LLM are reached only through getChatDeps inside handlers (server-only). Input
// schemas sit inside .validator() so the client build drops them (and zod) with the handlers.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { respondToAction as answerActionCard } from '@/chat/actions'
import { handleMessage } from '@/chat/handle-message'
import { chatHistory } from '@/chat/history'
import { rateFromButton } from '@/chat/notification-feedback'
import { watchRoutineOffer as saveWatchedOffer } from '@/chat/routine-offer-actions'
import type { ChatMessageView, ChatReply, NotificationRatingResult } from '@/chat/types'
import { ROUTINE_CHANGE_BOUNDS, WEEKDAYS } from '@/core/intent/schema'
import { DEMO_USER_ID } from '@/db/seed'
import { ACTION_CHOICES } from '@/lib/action-choices'
import { MAX_MESSAGE_LENGTH } from '@/lib/chat-limits'
import { getChatDeps } from './deps'

export const sendMessage = createServerFn({ method: 'POST' })
  .validator(z.object({ text: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH) }))
  .handler(({ data }): Promise<ChatReply> => {
    return handleMessage(getChatDeps(), { userId: DEMO_USER_ID, text: data.text })
  })

export const respondToAction = createServerFn({ method: 'POST' })
  .validator(z.object({ messageId: z.string().min(1), choice: z.enum(ACTION_CHOICES) }))
  .handler(async ({ data }): Promise<ChatReply> => {
    return answerActionCard(getChatDeps(), { userId: DEMO_USER_ID, ...data })
  })

/** Watch it: at least one day, a time on the quarter hour, 15–240 min, place ids (checked to be
 * the user's own or public ones in src/chat). */
export const watchRoutineOffer = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      messageId: z.string().min(1),
      days: z.array(z.enum(WEEKDAYS)).min(1).max(WEEKDAYS.length),
      time: z.string().regex(/^([01]\d|2[0-3]):(00|15|30|45)$/),
      durationMin: z
        .number()
        .int()
        .min(ROUTINE_CHANGE_BOUNDS.durationMin.min)
        .max(ROUTINE_CHANGE_BOUNDS.durationMin.max),
      startPlaceId: z.string().min(1),
      endPlaceId: z.string().min(1).nullable(),
    }),
  )
  .handler(async ({ data }): Promise<ChatReply> => {
    return saveWatchedOffer(getChatDeps(), { userId: DEMO_USER_ID, ...data })
  })

export const getChatHistory = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ChatMessageView[]> => {
    return chatHistory(getChatDeps().repo, DEMO_USER_ID)
  },
)

export const rateNotification = createServerFn({ method: 'POST' })
  .validator(
    z.object({ notificationId: z.string().min(1), rating: z.enum(['useful', 'not_needed']) }),
  )
  .handler(async ({ data }): Promise<NotificationRatingResult> => {
    return rateFromButton(getChatDeps(), { userId: DEMO_USER_ID, ...data })
  })
