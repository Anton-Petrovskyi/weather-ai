// The weather editor's legend: every event type with its emoji and colour, then what the other
// marks mean (scenario chips, locked scenario blocks, upcoming-forecast ghosts, routine bars,
// the now line, the calm background).
import { WEATHER_KIND_INFO, WEATHER_KINDS } from '@/lib/weather-kinds'
import {
  DAY_CELL_CLASS,
  KIND_STYLES,
  NIGHT_CELL_CLASS,
  PAST_CELL_CLASS,
  READ_ONLY_STRIPES,
} from './weather-editor-styles'

const SWATCH_CLASS = 'inline-block h-3 w-4 rounded-sm border'

export function WeatherLegend() {
  return (
    <section aria-label="Legend" className="flex flex-col gap-1 text-[11px] text-slate-600">
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {WEATHER_KINDS.map((kind) => (
          <li key={kind} className="flex items-center gap-1">
            <span className={`${SWATCH_CLASS} border-l-4 ${KIND_STYLES[kind].swatch}`} />
            {WEATHER_KIND_INFO[kind].icon} {WEATHER_KIND_INFO[kind].label}
          </li>
        ))}
      </ul>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-slate-500">
        <li>No block = sunny (the fair-weather default)</li>
        <li className="flex items-center gap-1">
          <span className="rounded-full border border-violet-300 bg-violet-50 px-1.5 text-[10px] text-violet-900">
            📋 scenario
          </span>
          chip: its forecast versions
        </li>
        <li className="flex items-center gap-1">
          <span
            className={`${SWATCH_CLASS} border-dashed border-slate-400 bg-slate-100`}
            style={READ_ONLY_STRIPES}
          />
          🔒 scenario block (locked)
        </li>
        <li className="flex items-center gap-1">
          <span className={`${SWATCH_CLASS} border-2 border-dashed border-slate-500 opacity-70`} />
          ⏳ upcoming forecast change (not in effect yet)
        </li>
        <li className="flex items-center gap-1">
          <span className={`${SWATCH_CLASS} border-2 border-emerald-600`} /> your routine
        </li>
        <li className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-4 bg-red-500" /> now
        </li>
        <li className="flex items-center gap-1">
          <span className={`${SWATCH_CLASS} border-slate-200 ${DAY_CELL_CLASS}`} /> day
          <span className={`${SWATCH_CLASS} border-slate-200 ${NIGHT_CELL_CLASS}`} /> night
          <span className={`${SWATCH_CLASS} border-slate-200 ${PAST_CELL_CLASS}`} /> past
        </li>
        <li>Hover any hour for its numbers</li>
      </ul>
    </section>
  )
}
