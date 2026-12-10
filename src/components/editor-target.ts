// What the weather editor's popover is open on: a range being drawn, a block, or a scenario.
// After every refetch the open block or scenario is looked up again by id, so the popover shows
// what was saved (a drag-move or resize while the popover was open used to leave it showing the
// old times), and it closes when its block or scenario is gone (deleted, cleared). Pure.
import type { WeatherWeekView, WeekEvent } from '@/lib/weather-editor-types'

/** What the event form edits or shows: a new range, or a block. */
export type FormTarget =
  | { mode: 'new'; from: string; to: string }
  | { mode: 'event'; event: WeekEvent }

export type EditorTarget = FormTarget | { mode: 'scenario'; scenarioId: string }

/** The target as of the latest view; null when its block or scenario no longer exists. */
export function currentTarget(
  target: EditorTarget | null,
  view: Pick<WeatherWeekView, 'events' | 'scenarios'>,
): EditorTarget | null {
  if (target === null || target.mode === 'new') return target
  if (target.mode === 'scenario') {
    const exists = view.scenarios.some((scenario) => scenario.id === target.scenarioId)
    return exists ? target : null
  }
  const event = view.events.find((candidate) => candidate.id === target.event.id)
  return event === undefined ? null : { mode: 'event', event }
}

/** A React key that changes whenever the target's content does, so the form starts afresh. */
export function targetKey(target: FormTarget): string {
  if (target.mode === 'new') return `new-${target.from}-${target.to}`
  const { id, from, to, set } = target.event
  return `${id}-${from}-${to}-${JSON.stringify(set)}`
}
