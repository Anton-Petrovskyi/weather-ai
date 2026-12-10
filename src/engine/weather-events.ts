// The weather editor's writes: create or update a custom weather event, delete one. Events live
// in the demo weather state (data/demo-state.json on the server), so the next forecast, Today
// card and chat answer use them. The *AndTick versions (what the server calls) then run a tick
// at the simulated now, so the assistant re-checks the routines at once.
import { randomUUID } from 'node:crypto'
import {
  type CustomWeatherInput,
  cleanFields,
  customWeatherProblem,
  MAX_CUSTOM_EVENTS,
} from '@/lib/custom-weather'
import type { DemoState } from '@/lib/proactive-types'
import type { StoredCustomWeatherEvent } from '@/providers/weather/custom-weather'
import { isRegionId } from '@/providers/weather/regions'
import { type DemoDeps, runDemoTick } from './demo-controls'

type WeatherStateDeps = Pick<DemoDeps, 'readWeatherState' | 'writeWeatherState'>

/** Creates the event (no id) or replaces the one with that id; throws a one-line reason. */
export function saveCustomWeather(
  deps: WeatherStateDeps,
  input: CustomWeatherInput,
): StoredCustomWeatherEvent {
  const event = checkedCustomEvent(input)
  const state = deps.readWeatherState()
  const events = state.customWeather
  if (input.id === undefined && events.length >= MAX_CUSTOM_EVENTS) {
    throw new Error(`At most ${MAX_CUSTOM_EVENTS} custom weather events: delete one first.`)
  }
  if (input.id !== undefined && !events.some((existing) => existing.id === input.id)) {
    throw new Error(`No custom weather event "${input.id}".`)
  }
  deps.writeWeatherState({ ...state, customWeather: withCustomEvent(events, event) })
  return event
}

/** The events with this one in place of its saved version (same layer), or added on top. */
export function withCustomEvent(
  events: readonly StoredCustomWeatherEvent[],
  event: StoredCustomWeatherEvent,
): StoredCustomWeatherEvent[] {
  if (!events.some((existing) => existing.id === event.id)) return [...events, event]
  return events.map((existing) => (existing.id === event.id ? event : existing))
}

export function deleteCustomWeather(deps: WeatherStateDeps, eventId: string): void {
  const state = deps.readWeatherState()
  const customWeather = state.customWeather.filter((event) => event.id !== eventId)
  if (customWeather.length === state.customWeather.length) {
    throw new Error(`No custom weather event "${eventId}".`)
  }
  deps.writeWeatherState({ ...state, customWeather })
}

/** The event as it would be stored (a new one gets an id); throws the first thing wrong. */
export function checkedCustomEvent(input: CustomWeatherInput): StoredCustomWeatherEvent {
  const { regionId, from, to } = input
  if (!isRegionId(regionId)) throw new Error(`Unknown region "${regionId}".`)
  const set = cleanFields(input.set)
  const problem = customWeatherProblem({ from, to, set })
  if (problem !== null) throw new Error(problem)
  return { id: input.id ?? `cw-${randomUUID()}`, regionId, from, to, set }
}

/** Saves the event, then ticks: a release or Save applies the change at once. */
export async function saveCustomWeatherAndTick(
  deps: DemoDeps,
  input: CustomWeatherInput,
): Promise<DemoState> {
  saveCustomWeather(deps, input)
  return runDemoTick(deps)
}

/** Deletes the event, then ticks (an all-clear may follow). */
export async function deleteCustomWeatherAndTick(
  deps: DemoDeps,
  eventId: string,
): Promise<DemoState> {
  deleteCustomWeather(deps, eventId)
  return runDemoTick(deps)
}
