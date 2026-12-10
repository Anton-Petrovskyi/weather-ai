// Builds the debug trace shown under each reply: where the intent came from, what code
// resolved and decided, and what the LLM calls cost (tokens and latency, summed).
import type { LlmUsage } from './llm/llm-call'
import type { ReplyDraft } from './reply-draft'
import type { ChatTrace } from './types'
import type { Understanding } from './understand'

export function buildTrace(
  understanding: Understanding,
  draft: ReplyDraft,
  totalMs: number,
): ChatTrace {
  return {
    intentSource: understanding.source,
    fallbackReason: understanding.fallbackReason,
    intent: understanding.intent,
    ...draft.details,
    usage: combinedUsage(understanding.usage, draft.rephraseUsage),
    rephraseUsed: draft.rephraseUsed,
    totalMs: Math.round(totalMs),
  }
}

/** The intent call plus the rephrase call, as one line in the trace. */
function combinedUsage(
  intentUsage: LlmUsage | null,
  rephraseUsage: LlmUsage | null,
): LlmUsage | null {
  if (intentUsage === null || rephraseUsage === null) return intentUsage ?? rephraseUsage
  return {
    inputTokens: intentUsage.inputTokens + rephraseUsage.inputTokens,
    outputTokens: intentUsage.outputTokens + rephraseUsage.outputTokens,
    latencyMs: intentUsage.latencyMs + rephraseUsage.latencyMs,
    attempts: intentUsage.attempts + rephraseUsage.attempts,
    modelId: intentUsage.modelId,
  }
}
