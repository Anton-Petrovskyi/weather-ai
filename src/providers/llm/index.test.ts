import { APICallError, RetryError } from 'ai'
import { describe, expect, it } from 'vitest'
import { generationFailed } from './gemini'
import { classifyGenerationError } from './generation-probe'
import { createLlmAdapter, LlmNotConfiguredError } from './index'

const base = {
  GEMINI_API_KEY: undefined,
  GEMINI_MODEL: 'gemini-3.5-flash-lite',
  OLLAMA_BASE_URL: 'http://localhost:11434/v1',
  OLLAMA_MODEL: '__choose_me__',
} as const

describe('createLlmAdapter', () => {
  it('picks the Gemini adapter and its model id', () => {
    const adapter = createLlmAdapter({ ...base, LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'k' })
    expect(adapter.id).toBe('gemini')
    expect(adapter.modelId).toBe('gemini-3.5-flash-lite')
    expect(adapter.isConfigured()).toBe(true)
    expect(adapter.model()).toBeDefined()
    expect(adapter.providerOptions).toEqual({
      google: { thinkingConfig: { thinkingLevel: 'minimal' } },
    })
  })

  it('reports Gemini as not configured without a key, and model() throws', async () => {
    const adapter = createLlmAdapter({ ...base, LLM_PROVIDER: 'gemini' })
    expect(adapter.isConfigured()).toBe(false)
    expect(() => adapter.model()).toThrow(LlmNotConfiguredError)
    // No key: check() answers without touching the network.
    await expect(adapter.check()).resolves.toMatchObject({ ok: false })
  })

  it('picks the Ollama adapter; the placeholder model means not configured', async () => {
    const adapter = createLlmAdapter({ ...base, LLM_PROVIDER: 'ollama' })
    expect(adapter.id).toBe('ollama')
    expect(adapter.isConfigured()).toBe(false)
    expect(() => adapter.model()).toThrow(LlmNotConfiguredError)
    await expect(adapter.check()).resolves.toMatchObject({ ok: false })
  })

  it('creates an Ollama model once a model is chosen', () => {
    const adapter = createLlmAdapter({
      ...base,
      LLM_PROVIDER: 'ollama',
      OLLAMA_MODEL: 'qwen3.5:9b',
    })
    expect(adapter.isConfigured()).toBe(true)
    expect(adapter.model()).toBeDefined()
  })
})

function apiError(statusCode: number, message: string): APICallError {
  return new APICallError({
    message,
    statusCode,
    url: 'https://example.test',
    requestBodyValues: {},
  })
}

const CREDITS_DEPLETED =
  'Your prepayment credits are depleted. Please go to AI Studio to add credits.'

describe('classifyGenerationError', () => {
  it('treats depleted prepaid credits as a billing problem, whatever the status', () => {
    expect(classifyGenerationError(apiError(400, CREDITS_DEPLETED))).toEqual({
      kind: 'billing',
      message: CREDITS_DEPLETED,
      statusCode: 400,
    })
  })

  it('treats 402, 403 and 429 as billing/quota problems', () => {
    for (const status of [402, 403, 429]) {
      expect(classifyGenerationError(apiError(status, 'Denied')).kind).toBe('billing')
    }
  })

  it('recognises an invalid API key', () => {
    const error = apiError(400, 'API key not valid. Please pass a valid API key.')
    expect(classifyGenerationError(error).kind).toBe('invalid-key')
    expect(classifyGenerationError(apiError(401, 'Unauthorized')).kind).toBe('invalid-key')
  })

  it('unwraps a RetryError to classify its last error', () => {
    const lastError = apiError(429, 'Resource has been exhausted (e.g. check quota).')
    const error = new RetryError({
      message: 'Failed',
      reason: 'maxRetriesExceeded',
      errors: [lastError],
    })
    expect(classifyGenerationError(error)).toMatchObject({ kind: 'billing', statusCode: 429 })
  })

  it('passes any other error through with its message', () => {
    expect(classifyGenerationError(apiError(500, 'Internal error'))).toMatchObject({
      kind: 'other',
      message: 'Internal error',
    })
    expect(classifyGenerationError(new Error('fetch failed'))).toEqual({
      kind: 'other',
      message: 'fetch failed',
    })
  })
})

describe('Gemini generationFailed', () => {
  it('quotes the provider message and suggests topping up credits', () => {
    const result = generationFailed({ kind: 'billing', message: CREDITS_DEPLETED, statusCode: 429 })
    expect(result).toMatchObject({
      ok: false,
      message: `Gemini can't generate: ${CREDITS_DEPLETED}`,
    })
    expect(result.ok || result.fix.join(' ')).toContain('Top up credits in AI Studio (Billing)')
  })

  it('reuses the rejected-key message for an invalid key', () => {
    const result = generationFailed({ kind: 'invalid-key', message: 'bad', statusCode: 400 })
    expect(result.message).toBe('Gemini rejected the API key (HTTP 400).')
  })
})
