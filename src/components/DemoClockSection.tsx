// Demo clock: the simulated now, "+15 min" / "+1 h", "Jump to" a later day of the demo week
// (lib/demo-week.ts) at a chosen London time, and what the engine decided at its last check
// (what it sent, and why it stayed quiet for the other routines).
import { useState } from 'react'
import { DEMO_START_DATE, DEMO_WEEK } from '@/lib/demo-week'
import type { TickSummary } from '@/lib/proactive-types'
import { SMALL_BUTTON_CLASS } from './button-styles'
import { formatLondonDateTime, londonDateOf, toLocalDateTime } from './format-time'
import { lastCheckHeading, lastCheckLines, NO_CHECK_YET } from './last-check-text'

const QUARTER_HOUR_MIN = 15
const ONE_HOUR_MIN = 60
const DEFAULT_JUMP_TIME = '16:00'

interface DemoClockSectionProps {
  now: string | null
  /** null before the first check after a reset; undefined while the demo state loads. */
  lastTick: TickSummary | null | undefined
  busy: boolean
  onAdvance: (minutes: number) => void
  onJump: (localDateTime: string) => void
}

export function DemoClockSection({
  now,
  lastTick,
  busy,
  onAdvance,
  onJump,
}: DemoClockSectionProps) {
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  const [time, setTime] = useState(DEFAULT_JUMP_TIME)
  const day = pickedDay ?? defaultJumpDay(now)

  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Clock</h3>
      <p className="mt-1 font-mono text-sm text-slate-900">
        {now === null ? '—' : formatLondonDateTime(now)}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => onAdvance(QUARTER_HOUR_MIN)}
          className={SMALL_BUTTON_CLASS}
        >
          +15 min
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onAdvance(ONE_HOUR_MIN)}
          className={SMALL_BUTTON_CLASS}
        >
          +1 h
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select
          value={day}
          onChange={(event) => setPickedDay(event.target.value)}
          aria-label="Jump to day"
          className="rounded-md border border-slate-300 px-1.5 py-1 text-xs"
        >
          {DEMO_WEEK.map((option) => (
            <option key={option.date} value={option.date}>
              {option.label}
            </option>
          ))}
        </select>
        <input
          type="time"
          value={time}
          onChange={(event) => setTime(event.target.value)}
          aria-label="Jump to time"
          className="rounded-md border border-slate-300 px-1.5 py-1 text-xs"
        />
        <button
          type="button"
          disabled={busy || time === ''}
          onClick={() => onJump(toLocalDateTime(day, time))}
          className={SMALL_BUTTON_CLASS}
        >
          Jump to
        </button>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Jump runs one check at the new time; use +15 min to step through each quarter hour.
      </p>
      {lastTick !== undefined && <LastCheck tick={lastTick} />}
    </div>
  )
}

/** Compact muted lines: "Last check Wed 16:15 · sent 1", then one line per routine. */
function LastCheck({ tick }: { tick: TickSummary | null }) {
  if (tick === null) return <p className="mt-2 text-xs text-slate-500">{NO_CHECK_YET}</p>
  return (
    <div className="mt-2 text-xs text-slate-500" aria-live="polite">
      <p className="font-medium text-slate-600">{lastCheckHeading(tick)}</p>
      <ul>
        {lastCheckLines(tick).map((line) => (
          <li key={line} className="truncate" title={line}>
            {line}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Today's date if the simulated now is inside the demo week, else its Monday. */
function defaultJumpDay(now: string | null): string {
  if (now === null) return DEMO_START_DATE
  const today = londonDateOf(now)
  return DEMO_WEEK.some((option) => option.date === today) ? today : DEMO_START_DATE
}
