import { describe, expect, it } from 'vitest'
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
