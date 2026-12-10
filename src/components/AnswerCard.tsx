// One assistant reply: the sentence, the hourly strip (if any), the card's buttons (Yes/No,
// Update/Cancel, …) or the routine offer under it, "Which one?" chips on the latest reply, and a
// collapsed trace for debugging.
import type { ChatReply } from '@/chat/types'
import type { ActionChoice } from '@/lib/action-choices'
import { ActionButtons } from './ActionButtons'
import { HourlyStrip } from './HourlyStrip'
import type { OfferForm } from './offer-form'
import { RoutineOfferCard } from './RoutineOfferCard'
import { TracePanel } from './TracePanel'

interface AnswerCardProps {
  reply: ChatReply
  /** Choice chips only make sense on the latest reply: older ones are no longer the question. */
  isLatest: boolean
  canSend: boolean
  onRespond: (messageId: string, choice: ActionChoice) => Promise<void>
  onWatch: (messageId: string, form: OfferForm) => Promise<void>
  onSend: (text: string) => Promise<void>
}

export function AnswerCard({
  reply,
  isLatest,
  canSend,
  onRespond,
  onWatch,
  onSend,
}: AnswerCardProps) {
  const { action } = reply
  return (
    <article className="max-w-[90%] self-start rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3 py-2 shadow-sm">
      <p className="text-sm text-slate-900">{reply.text}</p>
      {reply.strip.length > 0 && <HourlyStrip hours={reply.strip} />}
      {action !== null && action.type === 'suggest_routine' && (
        <RoutineOfferCard
          action={action}
          onRespond={(choice) => onRespond(reply.messageId, choice)}
          onWatch={(form) => onWatch(reply.messageId, form)}
        />
      )}
      {action !== null && action.type !== 'suggest_routine' && (
        <ActionButtons action={action} onRespond={(choice) => onRespond(reply.messageId, choice)} />
      )}
      {isLatest && reply.choices.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {reply.choices.map((choice) => (
            <button
              key={choice}
              type="button"
              disabled={!canSend}
              onClick={() => void onSend(choice)}
              className="rounded-full border border-sky-300 px-2.5 py-0.5 text-xs text-sky-800 disabled:opacity-50"
            >
              {choice}
            </button>
          ))}
        </div>
      )}
      {reply.trace !== null && <TracePanel trace={reply.trace} />}
    </article>
  )
}
