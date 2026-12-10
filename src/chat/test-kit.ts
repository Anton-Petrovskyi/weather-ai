// Test kit for the chat layer: a migrated + seeded in-memory SQLite, the simulated clock, the
// mock weather with the real scenarios, and fake LLM adapters (canned intents, or "down").
// Never calls a real LLM: every model reply is scripted (MockLanguageModelV4).
import { notInArray } from 'drizzle-orm'
import type { DateTime } from 'luxon'
import type { Intent } from '@/core/intent/schema'
import { parseLocalDateTime } from '@/core/time/local-time'
import { createDb, type Db } from '@/db/client'
import { applyMigrations } from '@/db/migrate'
import { createChatRepository } from '@/db/repositories/chat-repository'
import { routineOfferDismissals, routines } from '@/db/schema'
import { DEMO_USER_ID, SEEDED_ROUTINE_IDS, seed } from '@/db/seed'
import { DEMO_START, SimulatedClock } from '@/providers/clock/simulated-clock'
import type { LlmAdapter } from '@/providers/llm'
import { POSTCODE_MAP } from '@/providers/places/postcode-map'
import { DEFAULT_WEATHER_SEED, loadAllScenarios } from '@/providers/weather'
import { MockWeatherProvider } from '@/providers/weather/mock-weather-provider'
import { handleMessage } from './handle-message'
import { httpError, mockAdapter, scriptedModel } from './llm/test-helpers'
import type { ChatDeps, ChatReply } from './types'

export const SAM = DEMO_USER_ID
/** Tuesday 16:00: the commute-rain scenario's 15:00 re-issue brings rain from about 17:40. */
export const TUESDAY_AFTERNOON = parseLocalDateTime('2027-06-15T16:00')
export { DEMO_START }

const SCENARIOS = loadAllScenarios()

export interface ChatWorld {
  deps: ChatDeps
  db: Db
  /** Sends a message as Sam. */
  say: (text: string) => Promise<ChatReply>
  /** How many times the chat asked the engine to re-check (no engine here: just counted). */
  rechecks: { count: number }
}

export function createChatWorld(llm: LlmAdapter, now: DateTime = DEMO_START): ChatWorld {
  const { db } = createDb(':memory:')
  applyMigrations(db)
  seed(db)
  const rechecks = { count: 0 }
  const deps: ChatDeps = {
    clock: new SimulatedClock(now),
    weather: new MockWeatherProvider({ seed: DEFAULT_WEATHER_SEED, scenarios: SCENARIOS }),
    llm,
    repo: createChatRepository(db),
    postcodes: POSTCODE_MAP,
    rephrase: false,
    recheck: async () => {
      rechecks.count += 1
    },
  }
  return { deps, db, rechecks, say: (text) => handleMessage(deps, { userId: SAM, text }) }
}

/** Routines saved through the chat: every row except Sam's seeded ones. */
export function routinesSavedFromChat(world: ChatWorld) {
  return world.db.select().from(routines).where(notInArray(routines.id, SEEDED_ROUTINE_IDS)).all()
}

/** As if Sam had pressed "Don't ask about …" on a routine offer for this activity key. */
export function neverOfferRoutineFor(world: ChatWorld, activityKey: string): void {
  world.db
    .insert(routineOfferDismissals)
    .values({ userId: SAM, activityKey, kind: 'never', until: null })
    .run()
}

/** An LLM that returns these intents, one per message, in order (the last one repeats). */
export function adapterReturning(first: Intent, ...rest: Intent[]): LlmAdapter {
  const toReply = (intent: Intent) => ({ text: JSON.stringify(intent) })
  return mockAdapter(scriptedModel(toReply(first), ...rest.map(toReply)))
}

/** An LLM whose provider rejects every call (like Gemini with no credits left). */
export function adapterDown(): LlmAdapter {
  const BAD_REQUEST = 400
  return mockAdapter(scriptedModel({ error: httpError(BAD_REQUEST) }))
}

/** An LLM with no API key configured. */
export function adapterNotConfigured(): LlmAdapter {
  return mockAdapter(scriptedModel({ text: 'unused' }), false)
}
