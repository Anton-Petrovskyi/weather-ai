// "My routines" tab of the side panel: every routine the assistant knows about for the demo user,
// with its schedule, route, next departure and alert settings. Pause/Resume toggles whether the
// engine watches it; × deletes it for good (after a confirm). New routines are added in the chat.
// The tab label shows the count, reported through onCountChange.
import { useEffect } from 'react'
import type { RoutineView } from '@/lib/proactive-types'
import { SMALL_BUTTON_CLASS } from './button-styles'
import { useRoutines } from './use-routines'

const ADD_HINT = 'Add one in the chat, e.g. "I cycle to work weekdays at 8:15"'
const EMPTY_TEXT = 'No routines yet.'

function deleteConfirmation(name: string): string {
  return `Delete "${name}" for good? You can add it again in the chat. Its past alerts are removed too.`
}

export function RoutinesPanel({ onCountChange }: { onCountChange: (count: number) => void }) {
  const state = useRoutines()
  const count = state.routines.length
  useEffect(() => {
    onCountChange(count)
  }, [count, onCountChange])

  function confirmDelete(routine: RoutineView) {
    if (window.confirm(deleteConfirmation(routine.name))) void state.remove(routine.id)
  }

  return (
    <div className="flex flex-col">
      {state.error !== null && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          {state.error}
        </p>
      )}
      {state.routines.length === 0 ? (
        <p className="text-sm text-slate-500">{EMPTY_TEXT}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {state.routines.map((routine) => (
            <RoutineRow
              key={routine.id}
              routine={routine}
              busy={state.pendingId === routine.id}
              onToggle={() => void state.setActive(routine.id, !routine.active)}
              onDelete={() => confirmDelete(routine)}
            />
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">{ADD_HINT}</p>
    </div>
  )
}

interface RoutineRowProps {
  routine: RoutineView
  busy: boolean
  onToggle: () => void
  onDelete: () => void
}

function RoutineRow({ routine, busy, onToggle, onDelete }: RoutineRowProps) {
  const toggleLabel = routine.active ? 'Pause' : 'Resume'
  return (
    <li
      className={`rounded-md border border-slate-200 p-2.5 ${routine.active ? '' : 'bg-slate-50 opacity-70'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-slate-900">
          {routine.name}
          {!routine.active && (
            <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">
              Paused
            </span>
          )}
        </p>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            className={SMALL_BUTTON_CLASS}
            aria-label={`${toggleLabel} ${routine.name}`}
            disabled={busy}
            onClick={onToggle}
          >
            {toggleLabel}
          </button>
          <button
            type="button"
            className={SMALL_BUTTON_CLASS}
            aria-label={`Delete ${routine.name}`}
            title="Delete for good"
            disabled={busy}
            onClick={onDelete}
          >
            ×
          </button>
        </div>
      </div>
      <p className="mt-0.5 text-xs text-slate-700">
        {routine.activity} · {routine.schedule} · {routine.duration}
      </p>
      <p className="text-xs text-slate-600">{routine.route}</p>
      {routine.next !== null && <p className="text-xs text-slate-600">{routine.next}</p>}
      <p className="mt-0.5 text-xs text-slate-500">{routine.alerts}</p>
    </li>
  )
}
