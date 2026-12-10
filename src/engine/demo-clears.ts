// The Demo panel's "Start from scratch" clears, so a demo can show weather, places and routines
// being added from nothing: clear all weather, clear all the user's routines, clear the user's
// saved places. Weather and routine clears tick at once (all-clears may follow); Reset brings
// everything back. Each returns what it removed (and kept) with the fresh DemoState.
import type { DemoClearResult, KeptPlace } from '@/lib/proactive-types'
import { emptyDemoState } from '@/providers/weather/demo-state'
import { type DemoDeps, loadDemoState, runDemoTick } from './demo-controls'
import type { ListedPlace, PlaceRepository, RoutineRepository } from './types'

/** Every custom event and scenario off: sunny everywhere until a reset. */
export async function clearDemoWeather(deps: DemoDeps): Promise<DemoClearResult> {
  const { customWeather, activeScenarioIds } = deps.readWeatherState()
  deps.writeWeatherState(emptyDemoState())
  const state = await runDemoTick(deps)
  const outcome = {
    cleared: 'weather',
    events: customWeather.length,
    scenarios: activeScenarioIds.length,
  } as const
  return { state, outcome }
}

/**
 * Active and paused routines, with their notifications and feedback. Custom activities and warn
 * levels stay: they are learned preferences, not routines.
 */
export async function clearDemoRoutines(
  deps: DemoDeps,
  routines: RoutineRepository,
  userId: string,
): Promise<DemoClearResult> {
  const cleared = routines.deleteAllRoutines(userId)
  const state = await runDemoTick(deps)
  return { state, outcome: { cleared: 'routines', routines: cleared } }
}

/**
 * Only `saved` places: home and work are the user's profile (the chat's "home"/"work"), public
 * places belong to nobody. A place a routine still uses is kept and reported, like the single
 * delete refuses it. No tick: no routine changes, so no decision can.
 */
export async function clearDemoPlaces(
  deps: DemoDeps,
  places: PlaceRepository,
  userId: string,
): Promise<DemoClearResult> {
  const saved = places.userPlaces(userId).filter((place) => place.kind === 'saved')
  const unused = saved.filter((place) => !isUsedByRoutine(place))
  const cleared = places.deleteSavedPlaces(
    userId,
    unused.map((place) => place.id),
  )
  const kept = saved.filter(isUsedByRoutine).map(toKeptPlace)
  return { state: await loadDemoState(deps), outcome: { cleared: 'places', places: cleared, kept } }
}

function isUsedByRoutine(place: ListedPlace): boolean {
  return place.usedBy.length > 0
}

function toKeptPlace({ label, usedBy }: ListedPlace): KeptPlace {
  return { label, usedBy }
}
