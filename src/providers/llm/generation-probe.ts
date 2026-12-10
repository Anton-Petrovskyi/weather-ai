// One tiny real generation, used by the adapters' check() after their cheap config checks.
// Metadata lookups can succeed while generation fails (e.g. Gemini prepaid credits depleted),
// so `bun run llm:check` only passes once the model has actually produced a reply.
import { APICallError, generateText, type LanguageModel, RetryError } from 'ai'
import type { ProviderOptions } from './adapter'

const PROBE_PROMPT = 'Reply with OK'
const PROBE_MAX_OUTPUT_TOKENS = 16
const DEFAULT_PROBE_TIMEOUT_MS = 5000

const BILLING_STATUS_CODES = [402, 403, 429]
const BILLING_TEXT = /credit|quota|billing/i
const INVALID_KEY_TEXT = /api.?key/i
const UNAUTHORIZED = 401

export type GenerationFailureKind = 'billing' | 'invalid-key' | 'other'

export interface GenerationFailure {
  kind: GenerationFailureKind
  /** The provider's own message, shown to the user as-is. */
  message: string
  statusCode?: number
}

export interface ProbeTarget {
  model: LanguageModel
  providerOptions?: ProviderOptions
  timeoutMs?: number
}

/** Runs one minimal generation. Returns undefined on success, the classified failure otherwise. */
export async function probeGeneration(target: ProbeTarget): Promise<GenerationFailure | undefined> {
  try {
    await generateText({
      model: target.model,
      providerOptions: target.providerOptions,
      prompt: PROBE_PROMPT,
      maxOutputTokens: PROBE_MAX_OUTPUT_TOKENS,
      temperature: 0,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(target.timeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS),
    })
    return undefined
  } catch (error) {
    return classifyGenerationError(error)
  }
}

/** Sorts a generation error into billing/quota, invalid key, or anything else. */
export function classifyGenerationError(error: unknown): GenerationFailure {
  const cause = RetryError.isInstance(error) ? error.lastError : error
  const message = cause instanceof Error ? cause.message : String(cause)
  if (!APICallError.isInstance(cause)) return { kind: 'other', message }

  const { statusCode } = cause
  return { kind: failureKind(statusCode, message), message, statusCode }
}

function failureKind(statusCode: number | undefined, message: string): GenerationFailureKind {
  if (BILLING_TEXT.test(message)) return 'billing'
  if (statusCode === UNAUTHORIZED || INVALID_KEY_TEXT.test(message)) return 'invalid-key'
  if (statusCode !== undefined && BILLING_STATUS_CODES.includes(statusCode)) return 'billing'
  return 'other'
}
