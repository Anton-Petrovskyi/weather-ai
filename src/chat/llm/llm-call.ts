// Shared plumbing for the two chat LLM calls (intent extraction, answer rephrasing):
// usage bookkeeping, per-attempt timeouts and turning SDK errors into a small set of reasons.
// The SDK's own retry is switched off (its 2s/4s backoff shares one abort signal across
// attempts), so callers retry with short delays here and can count attempts.
import { APICallError, JSONParseError, NoObjectGeneratedError, TypeValidationError } from 'ai'

/** Per-attempt budget: chat must stay responsive, and the keyword fallback is always there. */
export const LLM_TIMEOUT_MS = 5000
/** Backoff before retry 1 and retry 2 of a rate-limited or 5xx call. */
export const TRANSIENT_RETRY_DELAYS_MS = [300, 900] as const
const HTTP_TOO_MANY_REQUESTS = 429

export type LlmFailureReason =
  | 'not_configured'
  | 'timeout'
  | 'rate_limited'
  | 'provider_error'
  | 'invalid_output'

export interface LlmUsage {
  inputTokens: number
  outputTokens: number
  latencyMs: number
  attempts: number
  modelId: string
}

/** Knobs tests override; production uses the defaults. */
export interface LlmCallOptions {
  now?: () => number
  timeoutMs?: number
  retryDelaysMs?: readonly number[]
}

export interface ClassifiedError {
  reason: Exclude<LlmFailureReason, 'not_configured'>
  /** Worth another attempt after a short wait (429, 5xx). */
  transient: boolean
  message: string
}

export function resolveCallOptions(options: LlmCallOptions): Required<LlmCallOptions> {
  return {
    now: options.now ?? (() => performance.now()),
    timeoutMs: options.timeoutMs ?? LLM_TIMEOUT_MS,
    retryDelaysMs: options.retryDelaysMs ?? TRANSIENT_RETRY_DELAYS_MS,
  }
}

function isInvalidOutput(error: unknown): boolean {
  return (
    NoObjectGeneratedError.isInstance(error) ||
    TypeValidationError.isInstance(error) ||
    JSONParseError.isInstance(error)
  )
}

/** Maps a thrown error to a reason. `signal` is the attempt's timeout signal. */
export function classifyLlmError(error: unknown, signal: AbortSignal): ClassifiedError {
  const message = error instanceof Error ? error.message : String(error)
  if (signal.aborted) return { reason: 'timeout', transient: false, message }
  if (isInvalidOutput(error)) return { reason: 'invalid_output', transient: false, message }
  if (APICallError.isInstance(error) && error.statusCode === HTTP_TOO_MANY_REQUESTS) {
    return { reason: 'rate_limited', transient: true, message }
  }
  const transient = APICallError.isInstance(error) && error.isRetryable
  return { reason: 'provider_error', transient, message }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Token counts of one call; the SDK reports undefined when the provider does not say. */
export function tokensOf(usage: { inputTokens?: number; outputTokens?: number } | undefined) {
  return { inputTokens: usage?.inputTokens ?? 0, outputTokens: usage?.outputTokens ?? 0 }
}
