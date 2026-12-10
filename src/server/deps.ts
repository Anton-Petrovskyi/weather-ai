// Composition root: builds the app's dependencies once per server process from the env.
// One SQLite connection, the clock (simulated: read from data/sim-clock.json on every call; or
// system), mock weather shaped by the demo state (data/demo-state.json, read per forecast:
// scenarios, the weather editor's custom events) and the configured LLM. Chat and the proactive engine share them. With CLOCK=system the engine
// scheduler starts once, when the proactive deps are first built. The chat's `recheck` runs one
// engine tick after a routine is saved or changed in the chat. Server-only: imported by
// server function handlers.
import type { ChatDeps } from '@/chat/types'
import { type Env, getEnv } from '@/config/env'
import type { PostcodeMap } from '@/core/places/types'
import { createDb, type Db } from '@/db/client'
import { createChatRepository } from '@/db/repositories/chat-repository'
import { createEngineRepository } from '@/db/repositories/engine-repository'
import { createPlaceRepository } from '@/db/repositories/place-repository'
import { createRoutineRepository } from '@/db/repositories/routine-repository'
import { reseed } from '@/db/reseed'
import { type DemoDeps, runDemoTick } from '@/engine/demo-controls'
import { startScheduler } from '@/engine/scheduler'
import type { PlaceRepository, RoutineRepository, TickDeps } from '@/engine/types'
import { type Clock, createClock } from '@/providers/clock'
import { createLlmAdapter } from '@/providers/llm'
import { POSTCODE_MAP } from '@/providers/places/postcode-map'
import { DEFAULT_WEATHER_SEED, loadAllScenarios, type Scenario } from '@/providers/weather'
import { type DemoWeatherState, defaultDemoState } from '@/providers/weather/demo-state'
import { readDemoState, writeDemoState } from '@/providers/weather/demo-state-store'
import { DemoWeatherProvider } from '@/providers/weather/demo-weather-provider'

interface AppServices {
  env: Env
  db: Db
  clock: Clock
  weather: DemoWeatherProvider
  fileScenarios: Scenario[]
  readWeatherState: () => DemoWeatherState
}

export interface ProactiveDeps {
  engine: TickDeps
  routines: RoutineRepository
  places: PlaceRepository
  /** The local postcode map: the only way to locate a new place (no geocoding). */
  postcodes: PostcodeMap
  demo: DemoDeps
}

let services: AppServices | undefined
let chatDeps: ChatDeps | undefined
let proactiveDeps: ProactiveDeps | undefined
/** Set once the CLOCK=system timer runs: later getProactiveDeps() calls must not start another. */
let schedulerStarted = false

export function getChatDeps(): ChatDeps {
  chatDeps ??= buildChatDeps(getServices())
  return chatDeps
}

export function getProactiveDeps(): ProactiveDeps {
  const app = getServices()
  proactiveDeps ??= buildProactiveDeps(app)
  ensureSchedulerStarted(app, proactiveDeps.engine)
  return proactiveDeps
}

function getServices(): AppServices {
  services ??= buildServices(getEnv())
  return services
}

/**
 * With CLOCK=system the engine ticks on a timer. It starts the first time anything asks for the
 * proactive deps (the demo state loads on page load), so a chat-only process never ticks; the flag
 * keeps it to one timer per process. The simulated clock never ticks by itself.
 */
function ensureSchedulerStarted(app: AppServices, engine: TickDeps): void {
  if (schedulerStarted || app.env.CLOCK !== 'system') return
  schedulerStarted = true
  startScheduler(engine, app.clock)
}

function buildServices(env: Env): AppServices {
  const fileScenarios = loadAllScenarios()
  // WEATHER_PROVIDER has only 'mock', so the demo-aware mock is used directly.
  const readWeatherState = () => readDemoState() ?? defaultDemoState(fileScenarios)
  return {
    env,
    db: createDb(env.DATABASE_URL).db,
    clock: createClock(env),
    weather: demoWeather(fileScenarios, readWeatherState),
    fileScenarios,
    readWeatherState,
  }
}

/** The demo weather model: seeded baseline plus the demo state's scenarios and events. */
function demoWeather(
  fileScenarios: readonly Scenario[],
  readState: () => DemoWeatherState,
): DemoWeatherProvider {
  return new DemoWeatherProvider({ seed: DEFAULT_WEATHER_SEED, fileScenarios, readState })
}

function buildChatDeps(app: AppServices): ChatDeps {
  return {
    clock: app.clock,
    weather: app.weather,
    llm: createLlmAdapter(app.env),
    repo: createChatRepository(app.db),
    postcodes: POSTCODE_MAP,
    rephrase: app.env.LLM_REPHRASE,
    // The same tick as a calendar save: the routine change is checked at the clock's now, and
    // the demo panel's "last check" shows it. Under CLOCK=system it is the same tick too.
    recheck: async () => {
      await runDemoTick(getProactiveDeps().demo)
    },
  }
}

function buildProactiveDeps(app: AppServices): ProactiveDeps {
  const engine: TickDeps = { repo: createEngineRepository(app.db), weather: app.weather }
  return {
    engine,
    routines: createRoutineRepository(app.db),
    places: createPlaceRepository(app.db),
    postcodes: POSTCODE_MAP,
    demo: {
      engine,
      clock: app.clock,
      fileScenarios: app.fileScenarios,
      readWeatherState: app.readWeatherState,
      writeWeatherState: (state) => writeDemoState(state),
      weekWeather: app.weather,
      weatherForState: (state) => demoWeather(app.fileScenarios, () => state),
      resetDatabase: () => reseed(app.db),
      session: { lastTick: null },
    },
  }
}
