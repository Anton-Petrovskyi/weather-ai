// The buttons of a confirm, offer or change card: Yes/No, Save/Cancel, Update/Cancel, or
// Delete / Pause / Keep it on "Stop watching …?". Once answered, shows what happened instead.
import { useState } from 'react'
import type { PendingActionView } from '@/chat/types'
import type { ActionChoice } from '@/lib/action-choices'
import { buttonLabels, outcomeLabel } from '@/lib/action-labels'

const PRIMARY_CLASS =
  'rounded-md bg-sky-700 px-3 py-1 text-xs font-medium text-white disabled:opacity-50'
const SECONDARY_CLASS =
  'rounded-md border border-slate-300 px-3 py-1 text-xs text-slate-700 disabled:opacity-50'

interface ActionButtonsProps {
  action: PendingActionView
  onRespond: (choice: ActionChoice) => Promise<void>
}

export function ActionButtons({ action, onRespond }: ActionButtonsProps) {
  const [busy, setBusy] = useState(false)
  const labels = buttonLabels(action)
  if (action.status !== 'pending') {
    return <p className="mt-2 text-xs text-slate-500">{outcomeLabel(action)}</p>
  }

  async function answer(choice: ActionChoice) {
    setBusy(true)
    await onRespond(choice)
    setBusy(false)
  }

  return (
    <div className="mt-2 flex gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => void answer('accept')}
        className={PRIMARY_CLASS}
      >
        {labels.accept}
      </button>
      {labels.alternative !== null && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void answer('alternative')}
          className={SECONDARY_CLASS}
        >
          {labels.alternative}
        </button>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void answer('decline')}
        className={SECONDARY_CLASS}
      >
        {labels.decline}
      </button>
    </div>
  )
}
