// Yes/No for a confirm or offer card. Once answered, shows what happened instead.
import { useState } from 'react'
import type { PendingActionView } from '@/chat/types'

const ANSWERED_LABELS: Record<Exclude<PendingActionView['status'], 'pending'>, string> = {
  accepted: '✓ Saved',
  declined: 'Not saved',
}

interface ActionButtonsProps {
  action: PendingActionView
  onRespond: (accept: boolean) => Promise<void>
}

export function ActionButtons({ action, onRespond }: ActionButtonsProps) {
  const [busy, setBusy] = useState(false)
  if (action.status !== 'pending') {
    return <p className="mt-2 text-xs text-slate-500">{ANSWERED_LABELS[action.status]}</p>
  }

  async function answer(accept: boolean) {
    setBusy(true)
    await onRespond(accept)
    setBusy(false)
  }

  return (
    <div className="mt-2 flex gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => void answer(true)}
        className="rounded-md bg-sky-700 px-3 py-1 text-xs font-medium text-white disabled:opacity-50"
      >
        Yes
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => void answer(false)}
        className="rounded-md border border-slate-300 px-3 py-1 text-xs text-slate-700 disabled:opacity-50"
      >
        No
      </button>
    </div>
  )
}
