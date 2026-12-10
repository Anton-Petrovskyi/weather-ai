// LLM adapter registry. LLM_PROVIDER picks the adapter; nothing outside src/providers/llm
// knows which provider is in use. To add a provider: implement LlmAdapter in <name>.ts,
// add the id to LLM_PROVIDER_IDS (adapter.ts), register it below, add its env vars to
// src/config/env.ts and .env.example. Ask the user before adding a new SDK package.
import type { Env } from '@/config/env'
import type { LlmAdapter, LlmProviderId } from './adapter'
import { createGeminiAdapter } from './gemini'
import { createOllamaAdapter } from './ollama'

export type { LlmAdapter, LlmCheckResult, LlmProviderId } from './adapter'
export { LLM_PROVIDER_IDS, LlmNotConfiguredError } from './adapter'

type LlmEnv = Pick<
  Env,
  'LLM_PROVIDER' | 'GEMINI_API_KEY' | 'GEMINI_MODEL' | 'OLLAMA_BASE_URL' | 'OLLAMA_MODEL'
>

const registry: Record<LlmProviderId, (env: LlmEnv) => LlmAdapter> = {
  gemini: (env) => createGeminiAdapter({ apiKey: env.GEMINI_API_KEY, modelId: env.GEMINI_MODEL }),
  ollama: (env) => createOllamaAdapter({ baseURL: env.OLLAMA_BASE_URL, modelId: env.OLLAMA_MODEL }),
}

/** The adapter for the configured LLM_PROVIDER. Creating it does no network IO. */
export function createLlmAdapter(env: LlmEnv): LlmAdapter {
  return registry[env.LLM_PROVIDER](env)
}
