// "Start from scratch": clear all weather, all routines or the saved places, so a demo can show
// them being added from nothing, and Reset demo, which brings everything back. Each asks first
// and then shows a one-line result (and, for places, the ones kept because routines use them).
import { DEMO_START_LABEL } from '@/lib/demo-week'
import type { ClearOutcome } from '@/lib/proactive-types'
import { DANGER_SMALL_BUTTON_CLASS } from './button-styles'
import { describeClearOutcome, describeKeptPlaces } from './clear-result-text'
import type { ClearTarget } from './use-demo'

interface ClearButton {
  target: ClearTarget
  label: string
  confirmation: string
}

const CLEAR_BUTTONS: readonly ClearButton[] = [
  {
    target: 'weather',
    label: 'Clear weather',
    confirmation:
      'Clear all weather? Every weather event and scenario goes, so it is sunny all week everywhere. Reset demo brings the default weather back.',
  },
  {
    target: 'routines',
    label: 'Clear routines',
    confirmation:
      'Clear all routines? Every routine, active or paused, goes with its notifications and feedback. Custom activities and warn levels stay. Reset demo brings the routines back.',
  },
  {
    target: 'places',
    label: 'Clear places',
    confirmation:
      'Clear your saved places? Home, work and places a routine still uses stay. Clear routines first to remove every place. Reset demo brings the places back.',
  },
]

const RESET_CONFIRMATION = `Reset the demo? This brings the default routines, places and weather back, clears notifications and feedback and moves the clock back to ${DEMO_START_LABEL}.`

interface DemoScratchSectionProps {
  busy: boolean
  lastClear: ClearOutcome | null
  onClear: (target: ClearTarget) => void
  onReset: () => void
}

export function DemoScratchSection({ busy, lastClear, onClear, onReset }: DemoScratchSectionProps) {
  function confirmThen(confirmation: string, action: () => void) {
    if (window.confirm(confirmation)) action()
  }

  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Start from scratch
      </h3>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {CLEAR_BUTTONS.map(({ target, label, confirmation }) => (
          <button
            key={target}
            type="button"
            disabled={busy}
            onClick={() => confirmThen(confirmation, () => onClear(target))}
            className={DANGER_SMALL_BUTTON_CLASS}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          disabled={busy}
          onClick={() => confirmThen(RESET_CONFIRMATION, onReset)}
          className={`ml-3 ${DANGER_SMALL_BUTTON_CLASS}`}
        >
          Reset demo
        </button>
      </div>
      {lastClear !== null && <ClearResult outcome={lastClear} />}
    </div>
  )
}

function ClearResult({ outcome }: { outcome: ClearOutcome }) {
  const keptNote = outcome.cleared === 'places' ? describeKeptPlaces(outcome.kept) : null
  return (
    <div role="status" className="mt-2 text-xs">
      <p className="text-slate-700">{describeClearOutcome(outcome)}</p>
      {keptNote !== null && <p className="mt-1 text-amber-800">{keptNote}</p>}
    </div>
  )
}
