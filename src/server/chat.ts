// Chat server function. Planned path: text -> Intent (LLM structured output, or keyword fallback
// if Ollama is down) -> resolve place + time window in code -> scorer -> template answer.
// Deliberately imports neither the db nor the LLM yet, keeping the client bundle clean.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

export const SendMessageInput = z.object({ text: z.string().min(1).max(500) })

export interface ChatReply {
  role: 'assistant'
  text: string
  /** Where the intent came from once implemented: 'llm' | 'fallback'. */
  source: 'placeholder' | 'llm' | 'fallback'
}

export const sendMessage = createServerFn({ method: 'POST' })
  .validator(SendMessageInput)
  .handler(async ({ data }): Promise<ChatReply> => {
    return {
      role: 'assistant',
      text: `(placeholder) You said: "${data.text}". The assistant is not implemented yet.`,
      source: 'placeholder',
    }
  })
