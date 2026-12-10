// The conversation: the user's messages as bubbles on the right, the assistant's replies as
// cards and delivered notifications as amber bubbles on the left. New messages scroll into view
// only if the user was already at the bottom (or just sent one), so reading back stays put.
import { useEffect, useRef } from 'react'
import type { ChatMessageView } from '@/chat/types'
import type { FeedbackRating } from '@/core/intent/schema'
import type { ActionChoice } from '@/lib/action-choices'
import { AnswerCard } from './AnswerCard'
import { NotificationBubble } from './NotificationBubble'
import type { OfferForm } from './offer-form'

/** Within this many pixels of the end counts as "at the bottom". */
const AT_BOTTOM_PX = 48

interface MessageListProps {
  messages: ChatMessageView[]
  sending: boolean
  canSend: boolean
  onRespond: (messageId: string, choice: ActionChoice) => Promise<void>
  onWatch: (messageId: string, form: OfferForm) => Promise<void>
  onRate: (notificationId: string, rating: FeedbackRating) => Promise<void>
  onSend: (text: string) => Promise<void>
}

export function MessageList({
  messages,
  sending,
  canSend,
  onRespond,
  onWatch,
  onRate,
  onSend,
}: MessageListProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const isAtBottom = useRef(true)
  const lastMessageId = messages.at(-1)?.messageId
  useEffect(() => {
    const list = listRef.current
    if (list === null || lastMessageId === undefined) return
    if (isAtBottom.current || sending) list.scrollTop = list.scrollHeight
  }, [lastMessageId, sending])

  return (
    <div
      ref={listRef}
      onScroll={(event) => {
        isAtBottom.current = distanceFromBottom(event.currentTarget) <= AT_BOTTOM_PX
      }}
      className="mt-3 flex h-[28rem] flex-col gap-3 overflow-y-auto rounded-md bg-slate-50 p-3"
    >
      {messages.length === 0 && (
        <p className="text-sm text-slate-500">
          Ask about the weather for your plans, or tap an example below.
        </p>
      )}
      {messages.map((message) => {
        if (message.role === 'user') {
          return (
            <p
              key={message.messageId}
              className="max-w-[80%] self-end rounded-2xl rounded-br-sm bg-slate-900 px-3 py-2 text-sm text-white"
            >
              {message.text}
            </p>
          )
        }
        if (message.kind === 'notification') {
          return (
            <NotificationBubble
              key={message.messageId}
              message={message}
              canSend={canSend}
              onRate={(notificationId, rating) => void onRate(notificationId, rating)}
              onQuickReply={(text) => void onSend(text)}
            />
          )
        }
        return (
          <AnswerCard
            key={message.messageId}
            reply={message}
            isLatest={message.messageId === lastMessageId}
            canSend={canSend}
            onRespond={onRespond}
            onWatch={onWatch}
            onSend={onSend}
          />
        )
      })}
      {sending && <p className="text-sm text-slate-400">Checking the forecast…</p>}
    </div>
  )
}

function distanceFromBottom(element: HTMLElement): number {
  return element.scrollHeight - element.scrollTop - element.clientHeight
}
