// The words of the event popover's "Effect on your routines": one line per routine occurrence
// ("🏊 Swimming Mon 14:00 — alert at 13:00 (rain 70%)"), its tone (alert, all-clear or quiet)
// and the rain mm/h hint. Pure, so it is tested without a browser.
import type { EventFormValues } from '@/lib/event-form'
import type { EffectOutcome, RoutineEffectView } from '@/lib/weather-editor-types'
import { activityIcon, clockPart, weekdayClock } from './weather-editor-text'

export const NO_ROUTINE_TEXT = 'No routine during this time: nothing to alert.'

/**
 * Cycling's and custom activities' drizzle tolerance: rain under it does not count. (The
 * umbrella and beach count from 0.1 mm/h; the hint keeps to one number.)
 */
export const COUNTED_RAIN_MM = 0.2
export const RAIN_MM_HINT = `Rain chance needs mm/h ≥ ${COUNTED_RAIN_MM} to count as rain.`

const PERCENT = 100

const KIND_WORDS = { warn: 'alert', update: 'update', all_clear: 'all-clear' } as const

export type EffectTone = 'alert' | 'all_clear' | 'quiet'

/** "🏊 Swimming Mon 14:00 — no alert: rain 33% is below your 60% alert level" */
export function effectLine(view: RoutineEffectView): string {
  const routine = `${activityIcon(view.activityId)} ${view.name} ${weekdayClock(view.departAt)}`
  return `${routine} — ${outcomeText(view.effect)}`
}

function outcomeText(effect: EffectOutcome): string {
  if (effect.outcome === 'quiet') return `no alert: ${effect.reason}`
  const rain = `rain ${Math.round(effect.risk * PERCENT)}%`
  return `${KIND_WORDS[effect.kind]} at ${clockPart(effect.at)} (${rain})`
}

export function effectTone(effect: EffectOutcome): EffectTone {
  if (effect.outcome === 'quiet') return 'quiet'
  return effect.kind === 'all_clear' ? 'all_clear' : 'alert'
}

/** The hint when a rain chance is set but no rain amount that counts (empty or 0 mm/h). */
export function rainMmHint(values: Pick<EventFormValues, 'rainProb' | 'rainMm'>): string | null {
  const chanceText = values.rainProb.trim()
  if (chanceText === '' || !(Number(chanceText) > 0)) return null
  const amountText = values.rainMm.trim()
  return amountText === '' || Number(amountText) === 0 ? RAIN_MM_HINT : null
}
