// Demo controls: time travel on the simulated clock (with what the last check decided), then
// "Start from scratch" (clear weather, routines or places) and Reset demo, which brings the
// default routines, places and weather back. Weather itself is seen and edited in the weather
// editor's calendar. State comes from useDemo (owned by the page, so the Today card shares it).
import { DemoClockSection } from './DemoClockSection'
import { DemoScratchSection } from './DemoScratchSection'
import type { DemoControls } from './use-demo'

export function DemoPanel({ demo }: { demo: DemoControls }) {
  const { state, busy } = demo

  return (
    <section
      aria-labelledby="demo-heading"
      className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <h2 id="demo-heading" className="text-lg font-semibold text-slate-900">
        Demo controls
      </h2>
      {demo.error !== null && <DemoError message={demo.error} busy={busy} onRetry={demo.reload} />}
      <DemoClockSection
        now={state?.now ?? null}
        lastTick={state?.lastTick}
        busy={busy}
        onAdvance={(minutes) => void demo.advance(minutes)}
        onJump={(localDateTime) => void demo.jump(localDateTime)}
      />
      <DemoScratchSection
        busy={busy}
        lastClear={demo.lastClear}
        onClear={(target) => void demo.clear(target)}
        onReset={() => void demo.reset()}
      />
    </section>
  )
}

interface DemoErrorProps {
  message: string
  busy: boolean
  onRetry: () => Promise<void>
}

function DemoError({ message, busy, onRetry }: DemoErrorProps) {
  return (
    <p role="alert" className="text-xs text-red-700">
      {message}{' '}
      <button
        type="button"
        disabled={busy}
        onClick={() => void onRetry()}
        className="underline disabled:opacity-50"
      >
        Retry
      </button>
    </p>
  )
}
