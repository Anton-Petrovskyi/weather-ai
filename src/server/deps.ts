// Composition root: builds the chat's dependencies once per server process from the env.
// SQLite db, the clock (simulated: read from data/sim-clock.json on every call; or system),
// mock weather with every scenario active (Phase 3 adds a picker) and the configured LLM.
// Server-only: imported by server function handlers, never by components.
import type { ChatDeps } from '@/chat/types'
import { type Env, getEnv } from '@/config/env'
import { createDb } from '@/db/client'
import { createChatRepository } from '@/db/repositories/chat-repository'
import { createClock } from '@/providers/clock'
import { createLlmAdapter } from '@/providers/llm'
import { POSTCODE_MAP } from '@/providers/places/postcode-map'
import { createWeatherProvider, loadAllScenarios } from '@/providers/weather'

let chatDeps: ChatDeps | undefined

export function getChatDeps(): ChatDeps {
  chatDeps ??= buildChatDeps(getEnv())
  return chatDeps
}

export function buildChatDeps(env: Env): ChatDeps {
  const { db } = createDb(env.DATABASE_URL)
  return {
    clock: createClock(env),
    weather: createWeatherProvider(env, loadAllScenarios()),
    llm: createLlmAdapter(env),
    repo: createChatRepository(db),
    postcodes: POSTCODE_MAP,
    rephrase: env.LLM_REPHRASE,
  }
}
