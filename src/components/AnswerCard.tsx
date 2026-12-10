// One assistant reply: the sentence, the hourly strip (if any), Yes/No buttons for confirm
// and offer cards, and a collapsed trace for debugging.
import type { ChatReply } from '@/chat/types'
import { ActionButtons } from './ActionButtons'
import { HourlyStrip } from './HourlyStrip'
import { TracePanel } from './TracePanel'

interface AnswerCardProps {
  reply: ChatReply
  onRespond: (messageId: string, accept: boolean) => Promise<void>
}

export function AnswerCard({ reply, onRespond }: AnswerCardProps) {
  return (
    <article className="max-w-[90%] self-start rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3 py-2 shadow-sm">
      <p className="text-sm text-slate-900">{reply.text}</p>
      {reply.strip.length > 0 && <HourlyStrip hours={reply.strip} />}
      {reply.action !== null && (
        <ActionButtons
          action={reply.action}
          onRespond={(accept) => onRespond(reply.messageId, accept)}
        />
      )}
      {reply.trace !== null && <TracePanel trace={reply.trace} />}
    </article>
  )
}
