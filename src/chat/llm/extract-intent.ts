// Turns a chat message into a Zod-validated Intent with one structured-output LLM call.
// Retries: up to 2 for 429/5xx (300 ms, then 900 ms), 1 for output that fails the schema.
// Each attempt has its own LLM_TIMEOUT_MS budget. Any failure returns a reason instead of
// throwing, so the caller can drop to the keyword fallback.
import { generateText, NoObjectGeneratedError, Output } from 'ai'
import { buildIntentPrompt, type PromptInput } from '@/core/intent/prompt'
import { type AllowedActivityIds, buildIntentSchema, type Intent } from '@/core/intent/schema'
import type { LlmAdapter } from '@/providers/llm'
import {
  type ClassifiedError,
  classifyLlmError,
  type LlmCallOptions,
  type LlmFailureReason,
  type LlmUsage,
  resolveCallOptions,
  sleep,
  tokensOf,
} from './llm-call'

/** Extraction must be deterministic: same message, same intent. */
const INTENT_TEMPERATURE = 0
/** A second bad output rarely becomes good on a third try; the keyword fallback is cheaper. */
const MAX_INVALID_OUTPUT_RETRIES = 1

export type ExtractInput = PromptInput & { allowedIds: AllowedActivityIds }

export type ExtractResult =
  | { ok: true; intent: Intent; usage: LlmUsage }
  | { ok: false; reason: LlmFailureReason; usage: LlmUsage | null; error?: string }

type AttemptOutcome = { ok: true; intent: Intent } | ({ ok: false } & ClassifiedError)

type Tally = Pick<LlmUsage, 'attempts' | 'inputTokens' | 'outputTokens'>

function addTokens(tally: Tally, usage: Parameters<typeof tokensOf>[0]): void {
  const tokens = tokensOf(usage)
  tally.inputTokens += tokens.inputTokens
  tally.outputTokens += tokens.outputTokens
}

async function attemptExtraction(
  adapter: LlmAdapter,
  input: ExtractInput,
  timeoutMs: number,
  tally: Tally,
): Promise<AttemptOutcome> {
  const signal = AbortSignal.timeout(timeoutMs)
  tally.attempts += 1
  try {
    const result = await generateText({
      model: adapter.model(),
      providerOptions: adapter.providerOptions,
      ...buildIntentPrompt(input),
      output: Output.object({ schema: buildIntentSchema(input.allowedIds) }),
      temperature: INTENT_TEMPERATURE,
      maxRetries: 0,
      abortSignal: signal,
    })
    addTokens(tally, result.usage)
    return { ok: true, intent: result.output }
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) addTokens(tally, error.usage)
    return { ok: false, ...classifyLlmError(error, signal) }
  }
}

/** Runs attempts until one succeeds or the failure is not worth retrying. */
async function attemptWithRetries(
  attempt: () => Promise<AttemptOutcome>,
  retryDelaysMs: readonly number[],
): Promise<AttemptOutcome> {
  let transientRetries = 0
  let invalidOutputRetries = 0
  while (true) {
    const outcome = await attempt()
    if (outcome.ok) return outcome
    const retryDelayMs = retryDelaysMs[transientRetries]
    if (outcome.transient && retryDelayMs !== undefined) {
      await sleep(retryDelayMs)
      transientRetries += 1
      continue
    }
    if (outcome.reason !== 'invalid_output') return outcome
    if (invalidOutputRetries >= MAX_INVALID_OUTPUT_RETRIES) return outcome
    invalidOutputRetries += 1
  }
}

export async function extractIntent(
  adapter: LlmAdapter,
  input: ExtractInput,
  options: LlmCallOptions = {},
): Promise<ExtractResult> {
  if (!adapter.isConfigured()) return { ok: false, reason: 'not_configured', usage: null }
  const { now, timeoutMs, retryDelaysMs } = resolveCallOptions(options)
  const startedAt = now()
  const tally: Tally = { attempts: 0, inputTokens: 0, outputTokens: 0 }
  const outcome = await attemptWithRetries(
    () => attemptExtraction(adapter, input, timeoutMs, tally),
    retryDelaysMs,
  )
  const usage: LlmUsage = { ...tally, latencyMs: now() - startedAt, modelId: adapter.modelId }
  if (outcome.ok) return { ok: true, intent: outcome.intent, usage }
  return { ok: false, reason: outcome.reason, usage, error: outcome.message }
}
