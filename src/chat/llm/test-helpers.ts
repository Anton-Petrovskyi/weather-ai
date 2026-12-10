// Test helpers for the chat LLM calls: a scripted MockLanguageModelV4 and an LlmAdapter around it.
// No network: every reply is scripted per call.
import { APICallError } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import type { LlmAdapter } from '@/providers/llm'

type GenerateResult = Awaited<ReturnType<MockLanguageModelV4['doGenerate']>>
type GenerateOptions = Parameters<MockLanguageModelV4['doGenerate']>[0]

/** One scripted reply: model text, a thrown error, or a call that waits until aborted. */
export type ScriptedReply = { text: string } | { error: Error } | 'hang'

export const MOCK_PROVIDER_OPTIONS = { google: { thinkingConfig: { thinkingLevel: 'minimal' } } }

export function textResult(text: string): GenerateResult {
  return {
    content: [{ type: 'text', text }],
    finishReason: { unified: 'stop', raw: 'stop' },
    usage: {
      inputTokens: { total: 120, noCache: 120, cacheRead: 0, cacheWrite: 0 },
      outputTokens: { total: 30, text: 30, reasoning: 0 },
    },
    warnings: [],
  }
}

function waitForAbort(options: GenerateOptions): Promise<GenerateResult> {
  return new Promise((_, reject) => {
    options.abortSignal?.addEventListener('abort', () => reject(options.abortSignal?.reason))
  })
}

function playReply(reply: ScriptedReply, options: GenerateOptions): Promise<GenerateResult> {
  if (reply === 'hang') return waitForAbort(options)
  if ('error' in reply) return Promise.reject(reply.error)
  return Promise.resolve(textResult(reply.text))
}

/** A mock model that plays the replies in order (the last one repeats). */
export function scriptedModel(first: ScriptedReply, ...rest: ScriptedReply[]): MockLanguageModelV4 {
  const replies = [first, ...rest]
  const lastReply = rest.at(-1) ?? first
  let callIndex = 0
  return new MockLanguageModelV4({
    modelId: 'mock-model',
    doGenerate: (options) => {
      const reply = replies[callIndex] ?? lastReply
      callIndex += 1
      return playReply(reply, options)
    },
  })
}

export function mockAdapter(model: MockLanguageModelV4, configured = true): LlmAdapter {
  return {
    id: 'gemini',
    modelId: 'mock-model',
    isConfigured: () => configured,
    model: () => model,
    providerOptions: MOCK_PROVIDER_OPTIONS,
    check: async () => ({ ok: true, message: 'mock' }),
  }
}

export function httpError(statusCode: number): APICallError {
  return new APICallError({
    message: `HTTP ${statusCode}`,
    url: 'https://example.invalid',
    requestBodyValues: {},
    statusCode,
  })
}

/** A clock that advances by `stepMs` on every read, so latency is predictable. */
export function steppingClock(stepMs: number): () => number {
  let current = 0
  return () => {
    current += stepMs
    return current
  }
}

/** The options the model received on its first call. */
export function firstCall(model: MockLanguageModelV4): GenerateOptions {
  const [call] = model.doGenerateCalls
  if (!call) throw new Error('the model was not called')
  return call
}
