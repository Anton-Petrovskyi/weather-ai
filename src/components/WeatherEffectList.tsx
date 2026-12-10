// The event popover's "Effect on your routines" block: one line per routine occurrence the event
// touches, refreshed live while the user edits (use-weather-effect.ts). Alerts stand out in
// amber, all-clears in green; quiet lines are muted and say why.
import type { EffectDraft } from '@/lib/weather-editor-types'
import { useWeatherEffect, type WeatherEffectState } from './use-weather-effect'
import { type EffectTone, effectLine, effectTone, NO_ROUTINE_TEXT } from './weather-effect-text'

const TONE_CLASSES: Record<EffectTone, string> = {
  alert: 'font-medium text-amber-800',
  all_clear: 'font-medium text-green-700',
  quiet: 'text-slate-500',
}

const MUTED_CLASS = 'text-xs text-slate-500'
const UNPARSED_TEXT = 'Fix the fields above to see the effect.'

export function WeatherEffectList({ draft }: { draft: EffectDraft | null }) {
  const state = useWeatherEffect(draft)
  return (
    <section
      aria-label="Effect on your routines"
      aria-live="polite"
      className="flex flex-col gap-1 rounded-md bg-slate-50 p-2"
    >
      <h4 className="text-xs font-medium text-slate-600">Effect on your routines</h4>
      <EffectBody state={state} />
    </section>
  )
}

function EffectBody({ state }: { state: WeatherEffectState | null }) {
  if (state === null) return <p className={MUTED_CLASS}>{UNPARSED_TEXT}</p>
  if (state.status === 'loading') return <p className={MUTED_CLASS}>Checking…</p>
  if (state.status === 'error') return <p className="text-xs text-red-700">{state.message}</p>
  const { preview } = state
  if ('problem' in preview) return <p className={MUTED_CLASS}>{preview.problem}</p>
  if (preview.effects.length === 0) return <p className={MUTED_CLASS}>{NO_ROUTINE_TEXT}</p>
  return (
    <ul className="flex flex-col gap-0.5 text-xs">
      {preview.effects.map((view) => (
        <li
          key={`${view.routineId}-${view.departAt}`}
          className={TONE_CLASSES[effectTone(view.effect)]}
        >
          {effectLine(view)}
        </li>
      ))}
    </ul>
  )
}
