// Chat state for the ChatPanel: the message list, loading the history on mount, sending a
// message and answering a Yes/No card. Talks to the server only through the server functions.
// One request at a time, and nothing until the history has loaded: a slow history load would
// otherwise replace the first message sent.
import { useEffect, useState } from 'react'
import type { ChatMessageView, ChatReply, PendingActionView } from '@/chat/types'
import { getChatHistory, respondToAction, sendMessage } from '@/server/chat'

const SEND_FAILED = 'Sorry, that did not go through. Please try again.'
const HISTORY_FAILED = 'Could not load the conversation.'

export interface ChatState {
  messages: ChatMessageView[]
  /** A message or a Yes/No is on its way. */
  sending: boolean
  /** False until the history has loaded and while a request is on its way. */
  canSend: boolean
  error: string | null
  send: (text: string) => Promise<void>
  respond: (messageId: string, accept: boolean) => Promise<void>
}

export function useChat(): ChatState {
  const [messages, setMessages] = useState<ChatMessageView[]>([])
  const [sending, setSending] = useState(false)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canSend = historyLoaded && !sending

  useEffect(() => {
    getChatHistory()
      .then(setMessages)
      .catch(() => setError(HISTORY_FAILED))
      .finally(() => setHistoryLoaded(true))
  }, [])

  async function send(text: string) {
    const trimmed = text.trim()
    if (trimmed === '' || !canSend) return
    setSending(true)
    setError(null)
    setMessages((previous) => [...previous, userBubble(trimmed)])
    try {
      const reply = await sendMessage({ data: { text: trimmed } })
      setMessages((previous) => [...previous, assistantCard(reply)])
    } catch {
      setError(SEND_FAILED)
    } finally {
      setSending(false)
    }
  }

  async function respond(messageId: string, accept: boolean) {
    if (!canSend) return
    setSending(true)
    setError(null)
    try {
      const reply = await respondToAction({ data: { messageId, accept } })
      const status: PendingActionView['status'] = accept ? 'accepted' : 'declined'
      setMessages((previous) => [
        ...markAction(previous, messageId, status),
        userBubble(accept ? 'Yes' : 'No'),
        assistantCard(reply),
      ])
    } catch {
      setError(SEND_FAILED)
    } finally {
      setSending(false)
    }
  }

  return { messages, sending, canSend, error, send, respond }
}

function userBubble(text: string): ChatMessageView {
  return { role: 'user', messageId: crypto.randomUUID(), text }
}

function assistantCard(reply: ChatReply): ChatMessageView {
  return { role: 'assistant', ...reply }
}

function markAction(
  messages: ChatMessageView[],
  messageId: string,
  status: PendingActionView['status'],
): ChatMessageView[] {
  return messages.map((message) => {
    if (message.role !== 'assistant' || message.messageId !== messageId) return message
    if (message.action === null) return message
    return { ...message, action: { ...message.action, status } }
  })
}
