// LLM adapter contract. Each provider (Gemini, Ollama, ...) implements LlmAdapter in its own file
// and is registered in ./index.ts; the rest of the app only sees this interface, so switching
// provider is a config change (LLM_PROVIDER). The LLM only turns user text into a Zod Intent:
// callers pass adapter.model() + adapter.providerOptions to generateText with Output.object.
import type { generateText, LanguageModel } from 'ai'

/** The providerOptions shape generateText accepts (not exported by name from 'ai'). */
export type ProviderOptions = NonNullable<Parameters<typeof generateText>[0]['providerOptions']>

export const LLM_PROVIDER_IDS = ['gemini', 'ollama'] as const
export type LlmProviderId = (typeof LLM_PROVIDER_IDS)[number]

export type LlmCheckResult =
  | { ok: true; message: string }
  | { ok: false; message: string; fix: string[] }

export interface LlmAdapter {
  readonly id: LlmProviderId
  readonly modelId: string
  /** False when required config (API key, model) is missing. Callers then use the keyword fallback. */
  isConfigured(): boolean
  /** The AI SDK model. Creating it does no network IO. Throws LlmNotConfiguredError if not configured. */
  model(): LanguageModel
  /** Provider-specific call options (e.g. Gemini thinking level). Pass them to generateText as-is. */
  readonly providerOptions?: ProviderOptions
  /** Is the provider reachable and the model available? Used by `bun run llm:check`; may call the network. */
  check(): Promise<LlmCheckResult>
}

export class LlmNotConfiguredError extends Error {
  constructor(
    readonly providerId: LlmProviderId,
    reason: string,
  ) {
    super(`LLM provider "${providerId}" is not configured: ${reason}`)
    this.name = 'LlmNotConfiguredError'
  }
}
