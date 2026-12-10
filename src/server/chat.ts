// Chat server functions: validate the input with Zod, call the chat layer (src/chat) with the
// server's dependencies, return plain JSON. Kept thin on purpose: all logic lives in src/chat.
// The db and LLM are reached only through getChatDeps inside handlers (server-only). Input
// schemas sit inside .validator() so the client build drops them (and zod) with the handlers.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { respondToAction as answerActionCard } from '@/chat/actions'
import { handleMessage } from '@/chat/handle-message'
import { chatHistory } from '@/chat/history'
import type { ChatMessageView, ChatReply } from '@/chat/types'
import { DEMO_USER_ID } from '@/db/seed'
import { MAX_MESSAGE_LENGTH } from '@/lib/chat-limits'
import { getChatDeps } from './deps'

export const sendMessage = createServerFn({ method: 'POST' })
  .validator(z.object({ text: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH) }))
  .handler(({ data }): Promise<ChatReply> => {
    return handleMessage(getChatDeps(), { userId: DEMO_USER_ID, text: data.text })
  })

export const respondToAction = createServerFn({ method: 'POST' })
  .validator(z.object({ messageId: z.string().min(1), accept: z.boolean() }))
  .handler(async ({ data }): Promise<ChatReply> => {
    return answerActionCard(getChatDeps(), { userId: DEMO_USER_ID, ...data })
  })

export const getChatHistory = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ChatMessageView[]> => {
    return chatHistory(getChatDeps().repo, DEMO_USER_ID)
  },
)
