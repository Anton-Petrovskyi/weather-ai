// "Useful" / "Not needed" under a notification in the chat. The chosen one stays highlighted;
// tapping the other one changes the rating.
import type { FeedbackRating } from '@/core/intent/schema'

const OPTIONS: { rating: FeedbackRating; label: string }[] = [
  { rating: 'useful', label: '👍 Useful' },
  { rating: 'not_needed', label: '👎 Not needed' },
]

const SELECTED_CLASS = 'border-slate-900 bg-slate-900 text-white'
const UNSELECTED_CLASS = 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'

interface FeedbackButtonsProps {
  selected: FeedbackRating | null
  onRate: (rating: FeedbackRating) => void
}

export function FeedbackButtons({ selected, onRate }: FeedbackButtonsProps) {
  return (
    <div className="mt-2 flex gap-2">
      {OPTIONS.map(({ rating, label }) => (
        <button
          key={rating}
          type="button"
          aria-pressed={selected === rating}
          onClick={() => onRate(rating)}
          className={`rounded-md border px-2.5 py-1 text-xs ${
            selected === rating ? SELECTED_CLASS : UNSELECTED_CLASS
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
