// The conversation: the user's messages as bubbles on the right, the assistant's replies as
// cards on the left. Scrolls to the newest message.
import { useEffect, useRef } from 'react'
import type { ChatMessageView } from '@/chat/types'
import { AnswerCard } from './AnswerCard'

interface MessageListProps {
  messages: ChatMessageView[]
  sending: boolean
  onRespond: (messageId: string, accept: boolean) => Promise<void>
}

export function MessageList({ messages, sending, onRespond }: MessageListProps) {
  const endRef = useRef<HTMLDivElement>(null)
  // Scroll whenever a message is added or the "thinking" line appears.
  const messageCount = messages.length
  useEffect(() => {
    if (messageCount > 0 || sending) endRef.current?.scrollIntoView({ block: 'end' })
  }, [messageCount, sending])

  return (
    <div className="mt-3 flex h-[28rem] flex-col gap-3 overflow-y-auto rounded-md bg-slate-50 p-3">
      {messages.length === 0 && (
        <p className="text-sm text-slate-500">
          Ask about the weather for your plans, or tap an example below.
        </p>
      )}
      {messages.map((message) =>
        message.role === 'user' ? (
          <p
            key={message.messageId}
            className="max-w-[80%] self-end rounded-2xl rounded-br-sm bg-slate-900 px-3 py-2 text-sm text-white"
          >
            {message.text}
          </p>
        ) : (
          <AnswerCard key={message.messageId} reply={message} onRespond={onRespond} />
        ),
      )}
      {sending && <p className="text-sm text-slate-400">Checking the forecast…</p>}
      <div ref={endRef} />
    </div>
  )
}
