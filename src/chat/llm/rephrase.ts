// Optional polish (LLM_REPHRASE): asks the LLM for a friendlier version of a template answer.
// The template stays the source of truth: if the call fails, or the rephrase contains a number
// or time the template does not, the template text is returned unchanged.
import { generateText } from 'ai'
import { rephraseIsFaithful } from '@/core/answer/numbers-check'
import type { LlmAdapter } from '@/providers/llm'
import { type LlmCallOptions, type LlmUsage, resolveCallOptions, tokensOf } from './llm-call'

/** A little variety in wording; facts are guarded by rephraseIsFaithful. */
const REPHRASE_TEMPERATURE = 0.3

const REPHRASE_SYSTEM = `You rewrite a UK weather assistant's answer so it sounds friendly and natural.
Keep every fact, number and time exactly as given. Add no new facts, numbers or advice.
At most 2 sentences. Reply with the rewritten answer only.`

export interface RephraseInput {
  templateText: string
  userMessage: string
}

export interface RephraseResult {
  text: string
  usedLlm: boolean
  usage: LlmUsage | null
}

function buildRephrasePrompt(input: RephraseInput): string {
  return `User asked: ${input.userMessage}\nAnswer to rewrite: ${input.templateText}`
}

async function requestRephrase(
  adapter: LlmAdapter,
  input: RephraseInput,
  options: Required<LlmCallOptions>,
) {
  return generateText({
    model: adapter.model(),
    providerOptions: adapter.providerOptions,
    system: REPHRASE_SYSTEM,
    prompt: buildRephrasePrompt(input),
    temperature: REPHRASE_TEMPERATURE,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(options.timeoutMs),
  })
}

export async function rephraseAnswer(
  adapter: LlmAdapter,
  input: RephraseInput,
  options: LlmCallOptions = {},
): Promise<RephraseResult> {
  const template: RephraseResult = { text: input.templateText, usedLlm: false, usage: null }
  if (!adapter.isConfigured()) return template
  const settings = resolveCallOptions(options)
  const startedAt = settings.now()
  try {
    const result = await requestRephrase(adapter, input, settings)
    const latencyMs = settings.now() - startedAt
    const usage = { ...tokensOf(result.usage), latencyMs, attempts: 1, modelId: adapter.modelId }
    const text = result.text.trim()
    if (!rephraseIsFaithful(text, input.templateText)) return { ...template, usage }
    return { text, usedLlm: true, usage }
  } catch {
    return template
  }
}
