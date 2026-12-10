// The weather editor's scenario popover (inside WeatherPopover), opened from a day-header chip
// or a ghost block: the scenario's description, its forecast version timeline (issue time,
// type, rain chance, hours; past / ← current / next) and "Remove from calendar", which takes
// it out until the next reset. Versioned scenarios are locked: their changing forecast is the
// point of the demo, so they are removed, not edited.
import { useEffect, useRef } from 'react'
import type { ScenarioSummary, ScenarioVersionRow } from '@/lib/weather-editor-types'
import { DANGER_SMALL_BUTTON_CLASS, SMALL_BUTTON_CLASS } from './button-styles'
import { versionRowText, versionStatusMark } from './scenario-text'
import { useCloseOnEscape, WeatherPopover } from './WeatherPopover'

interface WeatherScenarioPanelProps {
  scenario: ScenarioSummary
  busy: boolean
  onRemove: (scenarioId: string) => void
  onClose: () => void
}

const ROW_CLASSES: Record<ScenarioVersionRow['status'], string> = {
  always: 'text-slate-700',
  past: 'text-slate-400',
  current: 'bg-blue-50 font-semibold text-blue-900',
  next: 'border border-dashed border-slate-400 text-slate-800',
  later: 'text-slate-600',
}

export function WeatherScenarioPanel({
  scenario,
  busy,
  onRemove,
  onClose,
}: WeatherScenarioPanelProps) {
  useCloseOnEscape(onClose)
  const closeButton = useRef<HTMLButtonElement>(null)
  useEffect(() => closeButton.current?.focus(), [])
  return (
    <WeatherPopover title={`📋 ${scenario.id}`}>
      <p className="text-xs text-slate-700">{scenario.description}</p>
      <section aria-label="Forecast versions">
        <h4 className="text-xs font-medium text-slate-600">Forecast versions</h4>
        <ol className="mt-1 flex flex-col gap-0.5">
          {scenario.versions.map((row) => (
            <VersionRow key={row.issuedAt ?? 'always'} row={row} />
          ))}
        </ol>
      </section>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => onRemove(scenario.id)}
          className={DANGER_SMALL_BUTTON_CLASS}
        >
          × Remove from calendar
        </button>
        <button type="button" ref={closeButton} onClick={onClose} className={SMALL_BUTTON_CLASS}>
          Close
        </button>
      </div>
      <p className="text-[11px] text-slate-500">Reset demo brings it back.</p>
    </WeatherPopover>
  )
}

function VersionRow({ row }: { row: ScenarioVersionRow }) {
  const mark = versionStatusMark(row.status)
  return (
    <li
      className={`flex items-baseline justify-between gap-2 rounded px-1.5 py-0.5 text-xs ${ROW_CLASSES[row.status]}`}
    >
      <span className="truncate" title={versionRowText(row)}>
        {versionRowText(row)}
      </span>
      {mark !== '' && <span className="shrink-0 text-[11px]">{mark}</span>}
    </li>
  )
}
