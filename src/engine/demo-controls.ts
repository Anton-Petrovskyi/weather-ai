// The demo controls: time travel on the simulated clock (every crossed 15-minute step runs a
// tick), removing a scenario from the calendar, and reset (the clears are in demo-clears.ts).
// Every weather change ticks at once, so the assistant reacts straight away. Each returns the
// fresh DemoState so the panel re-renders from one source.

import type { DateTime } from 'luxon'
import { parseLocalDateTime, toIsoString } from '@/core/time/local-time'
import type { DemoState, TickSummary } from '@/lib/proactive-types'
import type { Clock } from '@/providers/clock/clock'
import { DEMO_START } from '@/providers/clock/simulated-clock'
import { type DemoWeatherState, defaultDemoState } from '@/providers/weather/demo-state'
import type { Scenario } from '@/providers/weather/scenario-schema'
import type { WeatherProvider } from '@/providers/weather/weather-provider'
import { runTicksBetween, summarise } from './run-ticks'
import { tick } from './tick'
import { todayRoutines } from './today'
import type { TickDeps, WeekWeatherSource } from './types'

export const NOT_SETTABLE_ERROR = 'Time travel needs the simulated clock (CLOCK=simulated)'
export const BACKWARDS_JUMP_ERROR =
  'That time is before the simulated now. Reset the demo to go back in time.'

/** A clock the demo can move: FileSimulatedClock on the server, SimulatedClock in tests. */
export interface SettableClock extends Clock {
  set(dateTime: DateTime): void
}

export interface DemoDeps {
  engine: TickDeps
  clock: Clock
  fileScenarios: readonly Scenario[]
  readWeatherState(): DemoWeatherState
  writeWeatherState(state: DemoWeatherState): void
  /** The same layered weather as engine.weather, for whole weeks (the weather editor). */
  weekWeather: WeekWeatherSource
  /** The same weather model over a given state, in memory: the editor's "what if I save" preview. */
  weatherForState(state: DemoWeatherState): WeatherProvider
  /** Clears and reseeds the database in place, in one transaction. */
  resetDatabase(): void
  /** The last check (clock move or weather change), shown under the clock: in memory, lost on
   * restart (fine for a demo). */
  session: { lastTick: TickSummary | null }
}

export async function loadDemoState(deps: DemoDeps): Promise<DemoState> {
  const now = deps.clock.now()
  const weather = deps.readWeatherState()
  return {
    now: toIsoString(now),
    scenarios: deps.fileScenarios.map(({ id, description }) => ({ id, description })),
    activeScenarioIds: weather.activeScenarioIds,
    today: await todayRoutines(deps.engine, now),
    lastTick: deps.session.lastTick,
  }
}

export async function advanceDemoClock(deps: DemoDeps, minutes: number): Promise<DemoState> {
  const clock = settableClock(deps.clock)
  const from = clock.now()
  const to = from.plus({ minutes })
  clock.set(to)
  deps.session.lastTick = await runTicksBetween(deps.engine, from, to)
  return loadDemoState(deps)
}

/**
 * `localDateTime` is London wall-clock time, e.g. "2027-06-15T16:00". Forward only: going back
 * would leave notifications "from the future" in the chat, so the way back is a reset.
 */
export async function jumpDemoClock(deps: DemoDeps, localDateTime: string): Promise<DemoState> {
  const clock = settableClock(deps.clock)
  const target = parseLocalDateTime(localDateTime)
  if (!target.isValid) throw new Error(`Invalid local time: ${localDateTime}`)
  if (target < clock.now()) throw new Error(BACKWARDS_JUMP_ERROR)
  clock.set(target)
  return runDemoTick(deps)
}

export async function runDemoTick(deps: DemoDeps): Promise<DemoState> {
  const result = await tick(deps.engine, deps.clock.now())
  deps.session.lastTick = summarise([result], result.at)
  return loadDemoState(deps)
}

/** Sets the active file scenarios without a tick (tests set up worlds with it). Unknown ids are
 * dropped; the order follows the scenario list. */
export async function setDemoScenarios(
  deps: DemoDeps,
  scenarioIds: readonly string[],
): Promise<DemoState> {
  const activeScenarioIds = deps.fileScenarios
    .map((scenario) => scenario.id)
    .filter((id) => scenarioIds.includes(id))
  deps.writeWeatherState({ ...deps.readWeatherState(), activeScenarioIds })
  return loadDemoState(deps)
}

/** Takes a scenario off the calendar (the × on its chip or popover), then ticks. */
export async function removeDemoScenario(deps: DemoDeps, scenarioId: string): Promise<DemoState> {
  const weather = deps.readWeatherState()
  const activeScenarioIds = weather.activeScenarioIds.filter((id) => id !== scenarioId)
  deps.writeWeatherState({ ...weather, activeScenarioIds })
  return runDemoTick(deps)
}

/** Checks the clock first: with CLOCK=system nothing is touched, not even the database. */
export async function resetDemoWorld(deps: DemoDeps): Promise<DemoState> {
  const clock = settableClock(deps.clock)
  deps.resetDatabase()
  clock.set(DEMO_START)
  deps.writeWeatherState(defaultDemoState(deps.fileScenarios))
  deps.session.lastTick = null
  return loadDemoState(deps)
}

function settableClock(clock: Clock): SettableClock {
  if ('set' in clock && typeof clock.set === 'function') return clock as SettableClock
  throw new Error(NOT_SETTABLE_ERROR)
}
