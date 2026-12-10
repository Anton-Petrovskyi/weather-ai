// Ollama adapter (local, offline). Talks to Ollama's OpenAI-compatible endpoint via
// @ai-sdk/openai-compatible with JSON-schema structured output.
// Fetch the model any time with `bun run llm:pull`; select it with LLM_PROVIDER=ollama.
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { isPlaceholderModel } from '@/config/env'
import type { LlmAdapter, LlmCheckResult } from './adapter'
import { LlmNotConfiguredError } from './adapter'

export interface OllamaConfig {
  /** OpenAI-compatible base URL, e.g. http://localhost:11434/v1 */
  baseURL: string
  modelId: string
}

export function createOllamaAdapter({ baseURL, modelId }: OllamaConfig): LlmAdapter {
  const configured = !isPlaceholderModel(modelId)

  return {
    id: 'ollama',
    modelId,
    isConfigured: () => configured,
    model() {
      if (!configured) throw new LlmNotConfiguredError('ollama', 'OLLAMA_MODEL is not set')
      return createOpenAICompatible({ name: 'ollama', baseURL, supportsStructuredOutputs: true })(
        modelId,
      )
    },
    check: () => checkOllama(baseURL, modelId, configured),
  }
}

/** Native Ollama API root (strips the OpenAI-compatible /v1 suffix). */
export function ollamaNativeBase(baseURL: string): string {
  return baseURL.replace(/\/+$/, '').replace(/\/v1$/, '')
}

async function checkOllama(
  baseURL: string,
  modelId: string,
  configured: boolean,
): Promise<LlmCheckResult> {
  if (!configured) {
    return {
      ok: false,
      message: 'OLLAMA_MODEL is still the placeholder (__choose_me__).',
      fix: [
        'Set OLLAMA_MODEL in .env (e.g. qwen3.5:9b, gemma4:e4b or ministral-3:8b),',
        'then run `bun run llm:pull`.',
      ],
    }
  }

  const nativeBase = ollamaNativeBase(baseURL)
  let tags: { models?: { name: string; model?: string }[] }
  try {
    const res = await fetch(`${nativeBase}/api/tags`, { signal: AbortSignal.timeout(3000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    tags = (await res.json()) as typeof tags
  } catch (err) {
    return {
      ok: false,
      message: `Ollama is not reachable at ${nativeBase} (${(err as Error).message}).`,
      fix: [
        'Start it with `ollama serve` (or `brew services start ollama`).',
        'Not installed? brew install ollama (or https://ollama.com/download)',
      ],
    }
  }

  const names = (tags.models ?? []).flatMap((m) => [m.name, m.model ?? ''])
  if (!names.some((n) => n === modelId || n === `${modelId}:latest`)) {
    return {
      ok: false,
      message: `Model ${modelId} is not pulled in Ollama.`,
      fix: ['Run `bun run llm:pull`.'],
    }
  }
  return {
    ok: true,
    message: `Ollama reachable at ${nativeBase} and model ${modelId} is available.`,
  }
}
