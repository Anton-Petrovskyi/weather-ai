// Chat state for the ChatPanel: the thread (the user's messages, the assistant's replies and the
// delivered notifications). It polls every CHAT_POLL_MS while the tab is visible (so CLOCK=system
// deliveries appear) and refetches after a demo action (time travel and calendar saves tick and
// may deliver). Sending, answering a card (Yes/No, Update, Watch it on a routine offer) and
// rating a notification update the thread at once; a routine saved or changed in the chat is
// re-checked by the server, so the Today card, routines and last-check lines refetch too; polls that overlap them are dropped (use-write-guard.ts), so they never undo it. One
// message at a time, and nothing until the history has loaded.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChatMessageView, ChatReply } from '@/chat/types'
import type { FeedbackRating } from '@/core/intent/schema'
import type { ActionChoice } from '@/lib/action-choices'
import { choiceText } from '@/lib/action-labels'
import {
  getChatHistory,
  rateNotification,
  respondToAction,
  sendMessage,
  watchRoutineOffer,
} from '@/server/chat'
import { actionOf, isSameThread, ratingOf, withActionStatus, withRating } from './chat-thread'
import { announceDemoChanged, onDemoChanged } from './demo-events'
import type { OfferForm } from './offer-form'
import { usePolling } from './use-polling'
import { useWriteGuard } from './use-write-guard'

export const CHAT_POLL_MS = 3000
const SEND_FAILED = 'Sorry, that did not go through. Please try again.'
const HISTORY_FAILED = 'Could not load the conversation.'
const FEEDBACK_FAILED = 'Could not save your feedback. Please try again.'

export interface ChatState {
  messages: ChatMessageView[]
  /** A message or a Yes/No is on its way. */
  sending: boolean
  /** False until the history has loaded and while a request is on its way. */
  canSend: boolean
  error: string | null
  send: (text: string) => Promise<void>
  respond: (messageId: string, choice: ActionChoice) => Promise<void>
  /** Watch it on a routine offer, with the card's fields. */
  watch: (messageId: string, form: OfferForm) => Promise<void>
  rate: (notificationId: string, rating: FeedbackRating) => Promise<void>
}

export function useChat(): ChatState {
  const [messages, setMessages] = useState<ChatMessageView[]>([])
  const [sending, setSending] = useState(false)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const writes = useWriteGuard()
  const hasLoaded = useRef(false)
  const canSend = historyLoaded && !sending

  const refresh = useCallback(async () => {
    const ticket = writes.ticket()
    try {
      const history = await getChatHistory()
      if (!writes.isCurrent(ticket)) return
      setMessages((shown) => (isSameThread(shown, history) ? shown : history))
    } catch {
      // A failed poll is retried by the next one; only a failed first load is worth saying.
      if (!hasLoaded.current) setError(HISTORY_FAILED)
    } finally {
      hasLoaded.current = true
      setHistoryLoaded(true)
    }
  }, [writes])

  usePolling(refresh, CHAT_POLL_MS)
  useEffect(() => onDemoChanged(() => void refresh()), [refresh])

  async function send(text: string) {
    const trimmed = text.trim()
    if (trimmed === '' || !canSend) return
    setSending(true)
    setError(null)
    setMessages((shown) => [...shown, userBubble(trimmed)])
    try {
      const reply = await writes.run(() => sendMessage({ data: { text: trimmed } }))
      setMessages((shown) => [...shown, assistantCard(reply)])
    } catch {
      setError(SEND_FAILED)
    } finally {
      setSending(false)
    }
  }

  async function answerCard(
    messageId: string,
    choice: ActionChoice,
    request: () => Promise<ChatReply>,
  ) {
    if (!canSend) return
    const action = actionOf(messages, messageId)
    setSending(true)
    setError(null)
    try {
      const reply = await writes.run(request)
      setMessages((shown) => [
        ...withActionStatus(shown, messageId, STATUS_OF_CHOICE[choice]),
        userBubble(action === null ? 'Yes' : choiceText(action, choice)),
        assistantCard(reply),
      ])
      // A routine saved or changed was re-checked at once: Today, routines and the clock refetch.
      if (choice !== 'decline') announceDemoChanged()
    } catch {
      setError(SEND_FAILED)
    } finally {
      setSending(false)
    }
  }

  function respond(messageId: string, choice: ActionChoice) {
    return answerCard(messageId, choice, () => respondToAction({ data: { messageId, choice } }))
  }

  function watch(messageId: string, form: OfferForm) {
    const data = { messageId, ...form }
    return answerCard(messageId, 'accept', () => watchRoutineOffer({ data }))
  }

  async function rate(notificationId: string, rating: FeedbackRating) {
    const previous = ratingOf(messages, notificationId)
    setError(null)
    setMessages((shown) => withRating(shown, notificationId, rating))
    try {
      const result = await writes.run(() => rateNotification({ data: { notificationId, rating } }))
      const { notice } = result
      if (notice !== null) setMessages((shown) => [...shown, assistantCard(notice)])
    } catch {
      setMessages((shown) => withRating(shown, notificationId, previous))
      setError(FEEDBACK_FAILED)
    }
  }

  return { messages, sending, canSend, error, send, respond, watch, rate }
}

const STATUS_OF_CHOICE = {
  accept: 'accepted',
  decline: 'declined',
  alternative: 'alternative',
} as const satisfies Record<ActionChoice, string>

function userBubble(text: string): ChatMessageView {
  return { role: 'user', messageId: crypto.randomUUID(), text }
}

function assistantCard(reply: ChatReply): ChatMessageView {
  return { role: 'assistant', ...reply }
}
