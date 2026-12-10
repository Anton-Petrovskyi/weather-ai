// Ollama adapter (local, offline). Talks to Ollama's OpenAI-compatible endpoint via
// @ai-sdk/openai-compatible with JSON-schema structured output.
// Fetch the model any time with `bun run llm:pull`; select it with LLM_PROVIDER=ollama.
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { LanguageModel } from 'ai'
import type { LlmAdapter, LlmCheckResult } from './adapter'
import { LlmNotConfiguredError } from './adapter'
import { probeGeneration } from './generation-probe'

/** OLLAMA_MODEL's default (and .env.example's value) until the user picks a model. */
export const PLACEHOLDER_MODEL = '__choose_me__'

const TAGS_TIMEOUT_MS = 3000
// The first generation loads the model into memory, which can take a while on a laptop.
const PROBE_TIMEOUT_MS = 60_000

type OllamaTags = { models?: { name: string; model?: string }[] }

export interface OllamaConfig {
  /** OpenAI-compatible base URL, e.g. http://localhost:11434/v1 */
  baseURL: string
  modelId: string
}

/** True when OLLAMA_MODEL still has the placeholder. */
export function isPlaceholderModel(model: string): boolean {
  return model === PLACEHOLDER_MODEL
}

export function createOllamaAdapter({ baseURL, modelId }: OllamaConfig): LlmAdapter {
  const configured = !isPlaceholderModel(modelId)

  return {
    id: 'ollama',
    modelId,
    isConfigured: () => configured,
    model() {
      if (!configured) throw new LlmNotConfiguredError('ollama', 'OLLAMA_MODEL is not set')
      return ollamaModel(baseURL, modelId)
    },
    check: () => checkOllama(baseURL, modelId, configured),
  }
}

function ollamaModel(baseURL: string, modelId: string): LanguageModel {
  return createOpenAICompatible({ name: 'ollama', baseURL, supportsStructuredOutputs: true })(
    modelId,
  )
}

/** Native Ollama API root (strips the OpenAI-compatible /v1 suffix). */
export function ollamaNativeBase(baseURL: string): string {
  return baseURL.replace(/\/+$/, '').replace(/\/v1$/, '')
}

/** Model chosen → Ollama up and model pulled → one tiny real generation. */
async function checkOllama(
  baseURL: string,
  modelId: string,
  configured: boolean,
): Promise<LlmCheckResult> {
  if (!configured) return placeholderModel()
  const nativeBase = ollamaNativeBase(baseURL)
  const pulled = await checkModelPulled(nativeBase, modelId)
  if (!pulled.ok) return pulled

  const failure = await probeGeneration({
    model: ollamaModel(baseURL, modelId),
    timeoutMs: PROBE_TIMEOUT_MS,
  })
  if (failure) {
    return {
      ok: false,
      message: `Ollama can't generate with ${modelId}: ${failure.message}`,
      fix: [`Try \`ollama run ${modelId}\` and check the \`ollama serve\` logs.`],
    }
  }
  return {
    ok: true,
    message: `Ollama reachable at ${nativeBase} and model ${modelId} can generate.`,
  }
}

function placeholderModel(): LlmCheckResult {
  return {
    ok: false,
    message: `OLLAMA_MODEL is still the placeholder (${PLACEHOLDER_MODEL}).`,
    fix: [
      'Set OLLAMA_MODEL in .env (e.g. qwen3.5:9b, gemma4:e4b or ministral-3:8b),',
      'then run `bun run llm:pull`.',
    ],
  }
}

async function checkModelPulled(nativeBase: string, modelId: string): Promise<LlmCheckResult> {
  let tags: OllamaTags
  try {
    tags = await fetchTags(nativeBase)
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
  if (isModelPulled(tags, modelId)) return { ok: true, message: `Model ${modelId} is pulled.` }
  return {
    ok: false,
    message: `Model ${modelId} is not pulled in Ollama.`,
    fix: ['Run `bun run llm:pull`.'],
  }
}

async function fetchTags(nativeBase: string): Promise<OllamaTags> {
  const res = await fetch(`${nativeBase}/api/tags`, {
    signal: AbortSignal.timeout(TAGS_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as OllamaTags
}

function isModelPulled(tags: OllamaTags, modelId: string): boolean {
  const names = (tags.models ?? []).flatMap((m) => [m.name, m.model ?? ''])
  return names.some((name) => name === modelId || name === `${modelId}:latest`)
}
