// Test kit for the proactive engine: a migrated + seeded in-memory SQLite (with Sam's 17:00
// ride home), the in-memory simulated clock, the real scenarios with the demo weather state
// kept in memory, the demo controls wired exactly as the server wires them, and the chat
// repository (delivered notifications land in the chat thread). No LLM.
import type { DateTime } from 'luxon'
import type { ChatRepository, StoredMessage } from '@/chat/types'
import { parseLocalDateTime } from '@/core/time/local-time'
import { createDb, type Db } from '@/db/client'
import { applyMigrations } from '@/db/migrate'
import { createChatRepository } from '@/db/repositories/chat-repository'
import { createEngineRepository } from '@/db/repositories/engine-repository'
import { createPlaceRepository } from '@/db/repositories/place-repository'
import { createRoutineRepository } from '@/db/repositories/routine-repository'
import { reseed } from '@/db/reseed'
import { notifications } from '@/db/schema'
import { seed } from '@/db/seed'
import type { CustomWeatherInput } from '@/lib/custom-weather'
import type { NotificationKind, TickSummary } from '@/lib/proactive-types'
import { DEMO_START, SimulatedClock } from '@/providers/clock/simulated-clock'
import { DEFAULT_WEATHER_SEED, loadAllScenarios } from '@/providers/weather'
import {
  type DemoWeatherState,
  defaultDemoState,
  emptyDemoState,
} from '@/providers/weather/demo-state'
import { DemoWeatherProvider } from '@/providers/weather/demo-weather-provider'
import type { DemoDeps } from './demo-controls'
import type { PlaceRepository, RoutineRepository, TickDeps } from './types'

const FILE_SCENARIOS = loadAllScenarios()

export interface EngineWorld {
  db: Db
  clock: SimulatedClock
  engine: TickDeps
  chat: ChatRepository
  routines: RoutineRepository
  places: PlaceRepository
  demo: DemoDeps
}

export function createEngineWorld(now: DateTime = DEMO_START): EngineWorld {
  const { db } = createDb(':memory:')
  applyMigrations(db)
  seed(db)
  const clock = new SimulatedClock(now)
  let weatherState: DemoWeatherState = defaultDemoState(FILE_SCENARIOS)
  const weather = new DemoWeatherProvider({
    seed: DEFAULT_WEATHER_SEED,
    fileScenarios: FILE_SCENARIOS,
    readState: () => weatherState,
  })
  const engine: TickDeps = { repo: createEngineRepository(db), weather }
  const demo: DemoDeps = {
    engine,
    clock,
    fileScenarios: FILE_SCENARIOS,
    readWeatherState: () => weatherState,
    writeWeatherState: (state) => {
      weatherState = state
    },
    weekWeather: weather,
    weatherForState: (state) =>
      new DemoWeatherProvider({
        seed: DEFAULT_WEATHER_SEED,
        fileScenarios: FILE_SCENARIOS,
        readState: () => state,
      }),
    resetDatabase: () => reseed(db),
    session: { lastTick: null },
  }
  return {
    db,
    clock,
    engine,
    chat: createChatRepository(db),
    routines: createRoutineRepository(db),
    places: createPlaceRepository(db),
    demo,
  }
}

/** Fair weather everywhere: no scenario, no custom events. No tick. */
export function clearWeather(world: EngineWorld): void {
  world.demo.writeWeatherState(emptyDemoState())
}

/** Rain over Sam's 17:00–19:00 London ride home on a date: the default Thursday event's numbers. */
export function rainOnRideHome(date: string): CustomWeatherInput {
  return {
    regionId: 'london',
    from: `${date}T17:00`,
    to: `${date}T19:00`,
    set: { rainProb: 0.85, rainMm: 2.5, windMph: 14, gustMph: 26 },
  }
}

/** London wall-clock time, e.g. at('2027-06-15T17:45'). */
export function at(localDateTime: string): DateTime {
  return parseLocalDateTime(localDateTime)
}

export function storedNotifications(world: EngineWorld) {
  return world.db.select().from(notifications).all()
}

/** How many messages the thread helpers read: more than any test writes. */
const WHOLE_THREAD = 100

/** The user's chat thread, oldest first. */
export function chatThread(world: EngineWorld, userId: string): StoredMessage[] {
  return world.chat.recentMessages(userId, WHOLE_THREAD)
}

/** The notification messages in the user's chat thread, oldest first. */
export function notificationMessages(world: EngineWorld, userId: string): StoredMessage[] {
  return chatThread(world, userId).filter((message) => message.kind === 'notification')
}

/** Kinds of the notifications delivered into the chat, in thread order. */
export function chatNotificationKinds(world: EngineWorld, userId: string): NotificationKind[] {
  const kinds = new Map(storedNotifications(world).map((row) => [row.id, row.kind]))
  return notificationMessages(world, userId).map((message) => {
    const kind = kinds.get(message.notification?.notificationId ?? '')
    if (kind === undefined) throw new Error(`Message ${message.id} has no notification row`)
    return kind
  })
}

/** "15:45 Ride home · Shoreditch → Clapham: sent warn" lines: the assertion message on failure. */
export function traceOf(summary: TickSummary): string {
  return summary.decisions
    .map((line) => `${line.at.slice(11, 16)} ${line.routineLabel}: ${line.decision}`)
    .join('\n')
}

/** The decisions that sent something, as "HH:mm sent <kind>". */
export function sentLines(summary: TickSummary): string[] {
  return summary.decisions
    .filter((line) => line.decision.startsWith('sent'))
    .map((line) => `${line.at.slice(11, 16)} ${line.decision}`)
}
