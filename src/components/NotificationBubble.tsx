// A proactive notification in the chat thread, set apart from the answers: 🔔, an amber left
// border, the title in bold, the body and when it was sent (simulated time, "Wed 16:00"). Under
// it 👍 Useful / 👎 Not needed and quick replies that send a follow-up as the user's message.
// A notification deleted with its routine keeps its words, without buttons or quick replies.
import type { NotificationMessageView } from '@/chat/types'
import type { FeedbackRating } from '@/core/intent/schema'
import { FeedbackButtons } from './FeedbackButtons'
import { formatLondonTime } from './format-time'

interface NotificationBubbleProps {
  message: NotificationMessageView
  /** False while a message is on its way: quick replies wait for it. */
  canSend: boolean
  onRate: (notificationId: string, rating: FeedbackRating) => void
  onQuickReply: (text: string) => void
}

export function NotificationBubble({
  message,
  canSend,
  onRate,
  onQuickReply,
}: NotificationBubbleProps) {
  const { notificationId } = message
  return (
    <article
      aria-label="Notification"
      className="max-w-[90%] self-start rounded-2xl rounded-bl-sm border border-l-4 border-amber-200 border-l-amber-400 bg-amber-50 px-3 py-2 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900">
          <span aria-hidden="true">🔔 </span>
          {message.title}
        </p>
        <time dateTime={message.sentAt} className="shrink-0 font-mono text-xs text-slate-500">
          {formatLondonTime(message.sentAt)}
        </time>
      </div>
      <p className="mt-0.5 text-sm text-slate-800">{message.text}</p>
      {notificationId !== null && (
        <FeedbackButtons
          selected={message.feedback}
          onRate={(rating) => onRate(notificationId, rating)}
        />
      )}
      <QuickReplies replies={message.quickReplies} disabled={!canSend} onPick={onQuickReply} />
    </article>
  )
}

interface QuickRepliesProps {
  replies: string[]
  disabled: boolean
  onPick: (text: string) => void
}

function QuickReplies({ replies, disabled, onPick }: QuickRepliesProps) {
  if (replies.length === 0) return null
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {replies.map((reply) => (
        <button
          key={reply}
          type="button"
          disabled={disabled}
          onClick={() => onPick(reply)}
          className="rounded-full border border-amber-300 bg-white px-3 py-1 text-xs text-amber-900 hover:bg-amber-100 disabled:opacity-50"
        >
          {reply}
        </button>
      ))}
    </div>
  )
}
