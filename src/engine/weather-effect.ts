// The weather editor's "Effect on your routines" preview: what an unsaved event (new or edited)
// or a 🔒 scenario block does to the user's routines (active and paused) in its region. Each
// occurrence is scored like a tick would score it (as issued at the first tick that may alert)
// and explained by explainEffect (src/core) with the real notification history.
// Read-only: the draft weather lives in memory; it never writes, ticks or delivers.
import type { DateTime } from 'luxon'
import { alertTickFor } from '@/core/notify/alert-tick'
import { explainEffect, type RoutineEffect } from '@/core/notify/explain-effect'
import { DEFAULT_NOTIFY_PREFS } from '@/core/notify/should-notify'
import {
  parseLocalDateTime,
  startOfLocalDay,
  toIsoString,
  toMillis,
  toZonedDateTime,
} from '@/core/time/local-time'
import type { TimeSpan } from '@/core/time/types'
import type {
  EffectDraft,
  EffectOutcome,
  RoutineEffectView,
  WeatherEffectPreview,
} from '@/lib/weather-editor-types'
import type { StoredCustomWeatherEvent } from '@/providers/weather/custom-weather'
import { nearestRegion } from '@/providers/weather/regions'
import type { WeatherProvider } from '@/providers/weather/weather-provider'
import type { DemoDeps } from './demo-controls'
import { assessOccurrence, type DueOccurrence, occurrencesOf } from './occurrences'
import { notifyInputs } from './tick'
import type { PlacePoint, TickDeps, UserRoutine } from './types'
import { checkedCustomEvent, withCustomEvent } from './weather-events'
import { localMinute } from './weather-week'

interface Occurrence {
  due: DueOccurrence
  active: boolean
}

export async function previewWeatherEffect(
  demo: DemoDeps,
  userId: string,
  draft: EffectDraft,
): Promise<WeatherEffectPreview> {
  const checked = checkedDraft(draft)
  if ('problem' in checked) return checked
  const { event } = checked
  const deps: TickDeps = {
    repo: demo.engine.repo,
    weather: draft.locked === true ? demo.engine.weather : weatherWithEvent(demo, event),
  }
  const now = demo.clock.now()
  const span = eventSpan(event)
  const occurrences = occurrencesOnEventDays(demo.engine.repo.userRoutines(userId), event)
  const effects = await Promise.all(
    occurrences.map((occurrence) => routineEffect(deps, occurrence, span, now)),
  )
  return { effects: listedEffects(effects) }
}

/** The same check as Save (a 🔒 block's numbers are the scenario's: only its times count). */
function checkedDraft(
  draft: EffectDraft,
): { event: StoredCustomWeatherEvent } | { problem: string } {
  const input = draft.locked === true ? { ...draft, set: {} } : draft
  try {
    return { event: checkedCustomEvent(input) }
  } catch (error) {
    return { problem: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * The demo weather as if the event were saved: in place of its saved version or on top, in
 * memory. The model itself is injected (deps.ts), so it is the server's weather exactly.
 */
function weatherWithEvent(demo: DemoDeps, event: StoredCustomWeatherEvent): WeatherProvider {
  const state = demo.readWeatherState()
  return demo.weatherForState({
    ...state,
    customWeather: withCustomEvent(state.customWeather, event),
  })
}

function eventSpan(event: StoredCustomWeatherEvent): TimeSpan {
  return {
    start: toIsoString(parseLocalDateTime(event.from)),
    end: toIsoString(parseLocalDateTime(event.to)),
  }
}

/** Occurrences departing on the event's days, of routines starting or ending in its region. */
function occurrencesOnEventDays(
  routines: readonly UserRoutine[],
  event: StoredCustomWeatherEvent,
): Occurrence[] {
  const from = toIsoString(startOfLocalDay(parseLocalDateTime(event.from)))
  const to = toIsoString(startOfLocalDay(parseLocalDateTime(event.to)).plus({ days: 1 }))
  return routines
    .filter((routine) => [routine.start, routine.end].some((place) => isIn(place, event.regionId)))
    .flatMap((routine) =>
      occurrencesOf(routine, from, to).map((due) => ({ due, active: routine.active })),
    )
    .sort((first, second) => toMillis(first.due.departAt) - toMillis(second.due.departAt))
}

function isIn(place: PlacePoint, regionId: string): boolean {
  return nearestRegion(place.lat, place.lon).id === regionId
}

/** Scored as issued at the first tick that may alert (or now, when none is left), like a tick. */
async function routineEffect(
  deps: TickDeps,
  { due, active }: Occurrence,
  event: TimeSpan,
  now: DateTime,
): Promise<RoutineEffectView> {
  const { routine } = due
  const { thresholds, warnAt } = deps.repo.routineContext(routine)
  const tick = alertTickFor(due.departAt, toIsoString(now), DEFAULT_NOTIFY_PREFS)
  const at = tick === null ? now : toZonedDateTime(tick)
  const inputs = notifyInputs(deps.repo, due, { warnAt, at, active })
  const latest = await assessOccurrence(deps.weather, due, thresholds, at)
  const effect = explainEffect({
    ...inputs,
    latest,
    thresholds,
    durationMin: routine.durationMin,
    event,
    now: toIsoString(now),
  })
  return {
    routineId: routine.id,
    activityId: routine.activityId,
    name: routine.name,
    departAt: localMinute(toZonedDateTime(due.departAt)),
    effect: toOutcome(effect),
  }
}

function toOutcome(effect: RoutineEffect): EffectOutcome {
  if (effect.outcome === 'quiet') return effect
  return { ...effect, at: localMinute(toZonedDateTime(effect.at)) }
}

/** Only the occurrences the event touches; the untouched ones only when nothing else is left. */
function listedEffects(effects: RoutineEffectView[]): RoutineEffectView[] {
  const touched = effects.filter(
    (view) => view.effect.outcome === 'alert' || view.effect.code !== 'not_affected',
  )
  return touched.length > 0 ? touched : effects
}
