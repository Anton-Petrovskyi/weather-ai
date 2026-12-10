// Demo server functions: simulated clock time-travel (each crossed 15-minute step runs a tick),
// removing a scenario (the weather editor; ticks), the "Start from scratch" clears (weather,
// routines, places of the demo user) and reset. Every mutation returns the fresh DemoState so
// the panel re-renders from one source. Input schemas sit inside .validator() so the client
// build drops them (and zod). Thin handlers: the logic lives in src/engine/demo-controls.ts and
// demo-clears.ts.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { DEMO_USER_ID } from '@/db/seed'
import { clearDemoPlaces, clearDemoRoutines, clearDemoWeather } from '@/engine/demo-clears'
import {
  advanceDemoClock,
  jumpDemoClock,
  loadDemoState,
  removeDemoScenario,
  resetDemoWorld,
} from '@/engine/demo-controls'
import type { DemoClearResult, DemoState } from '@/lib/proactive-types'
import { getProactiveDeps } from './deps'

const MINUTES_PER_DAY = 1440

function demo() {
  return getProactiveDeps().demo
}

export const getDemoState = createServerFn({ method: 'GET' }).handler(
  async (): Promise<DemoState> => loadDemoState(demo()),
)

export const advanceClock = createServerFn({ method: 'POST' })
  .validator(z.object({ minutes: z.number().int().min(1).max(MINUTES_PER_DAY) }))
  .handler(async ({ data }): Promise<DemoState> => advanceDemoClock(demo(), data.minutes))

/** Jump forward to a local date-time ("2027-06-15T16:00"); runs one tick at the new time. */
export const jumpClock = createServerFn({ method: 'POST' })
  .validator(z.object({ localDateTime: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/) }))
  .handler(async ({ data }): Promise<DemoState> => jumpDemoClock(demo(), data.localDateTime))

/** Takes a versioned scenario off the calendar until the next reset; ticks. */
export const removeScenario = createServerFn({ method: 'POST' })
  .validator(z.object({ scenarioId: z.string().min(1) }))
  .handler(async ({ data }): Promise<DemoState> => removeDemoScenario(demo(), data.scenarioId))

/** Every scenario and custom event off: sunny until a reset; ticks. */
export const clearWeather = createServerFn({ method: 'POST' }).handler(
  async (): Promise<DemoClearResult> => clearDemoWeather(demo()),
)

/** All the demo user's routines with their notifications and feedback; ticks. */
export const clearRoutines = createServerFn({ method: 'POST' }).handler(
  async (): Promise<DemoClearResult> =>
    clearDemoRoutines(demo(), getProactiveDeps().routines, DEMO_USER_ID),
)

/** The demo user's saved places that no routine uses; home and work stay. */
export const clearPlaces = createServerFn({ method: 'POST' }).handler(
  async (): Promise<DemoClearResult> =>
    clearDemoPlaces(demo(), getProactiveDeps().places, DEMO_USER_ID),
)

export const resetDemo = createServerFn({ method: 'POST' }).handler(
  async (): Promise<DemoState> => resetDemoWorld(demo()),
)
