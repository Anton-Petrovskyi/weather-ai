// Gemini adapter (default LLM). Uses @ai-sdk/google against the Gemini API.
// thinkingLevel 'minimal' keeps intent parsing fast; it is supported by the flash-lite / 3.6-flash
// models, but not by gemini-3.8-flash (lowest there is 'low').
// A missing API key is not an env error: isConfigured() is false and chat uses the keyword fallback.
import { createGoogle, type GoogleLanguageModelOptions } from '@ai-sdk/google'
import type { LanguageModel } from 'ai'
import type { LlmAdapter, LlmCheckResult } from './adapter'
import { LlmNotConfiguredError } from './adapter'
import { type GenerationFailure, probeGeneration } from './generation-probe'

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta'

export interface GeminiConfig {
  /** Already trimmed by env.ts; an empty value arrives as undefined. */
  apiKey: string | undefined
  modelId: string
}

const geminiOptions = {
  thinkingConfig: { thinkingLevel: 'minimal' },
} satisfies GoogleLanguageModelOptions

const providerOptions = { google: geminiOptions }
const METADATA_TIMEOUT_MS = 5000
const AI_STUDIO_KEY_URL = 'https://aistudio.google.com/apikey'

export function createGeminiAdapter({ apiKey, modelId }: GeminiConfig): LlmAdapter {
  return {
    id: 'gemini',
    modelId,
    isConfigured: () => apiKey !== undefined,
    model() {
      if (!apiKey) throw new LlmNotConfiguredError('gemini', 'GEMINI_API_KEY is not set')
      return geminiModel(apiKey, modelId)
    },
    providerOptions,
    check: () => checkGemini(apiKey, modelId),
  }
}

function geminiModel(key: string, modelId: string): LanguageModel {
  return createGoogle({ apiKey: key })(modelId)
}

/** Key set → key + model known (metadata, no tokens) → one tiny real generation. */
async function checkGemini(key: string | undefined, modelId: string): Promise<LlmCheckResult> {
  if (!key) return missingKey()
  const metadata = await checkModelMetadata(key, modelId)
  if (!metadata.ok) return metadata

  const failure = await probeGeneration({ model: geminiModel(key, modelId), providerOptions })
  if (failure) return generationFailed(failure)
  return { ok: true, message: `Gemini API key is valid and model ${modelId} can generate.` }
}

function missingKey(): LlmCheckResult {
  return {
    ok: false,
    message: 'GEMINI_API_KEY is not set.',
    fix: [
      `Create a key at ${AI_STUDIO_KEY_URL}`,
      'Add it to .env as GEMINI_API_KEY=... and run `bun run llm:check` again.',
    ],
  }
}

/** Model metadata lookup: validates the key and the model id without spending tokens. */
async function checkModelMetadata(key: string, modelId: string): Promise<LlmCheckResult> {
  try {
    const res = await fetch(`${GEMINI_API_BASE}/models/${encodeURIComponent(modelId)}`, {
      headers: { 'x-goog-api-key': key },
      signal: AbortSignal.timeout(METADATA_TIMEOUT_MS),
    })
    return metadataResult(res.status, modelId)
  } catch (err) {
    return {
      ok: false,
      message: `Gemini API is not reachable (${(err as Error).message}).`,
      fix: ['Check your internet connection.'],
    }
  }
}

function metadataResult(status: number, modelId: string): LlmCheckResult {
  if (status >= 200 && status < 300) return { ok: true, message: `Model ${modelId} is available.` }
  if (status === 404) {
    return {
      ok: false,
      message: `Gemini model "${modelId}" was not found.`,
      fix: ['Set GEMINI_MODEL in .env to a current model, e.g. gemini-3.5-flash-lite.'],
    }
  }
  if (status === 400 || status === 401 || status === 403) return invalidKey(status)
  return {
    ok: false,
    message: `Gemini API returned HTTP ${status}.`,
    fix: ['Try again in a moment; if it persists, check the key and quota in Google AI Studio.'],
  }
}

function invalidKey(status: number | undefined): LlmCheckResult {
  const http = status === undefined ? '' : ` (HTTP ${status})`
  return {
    ok: false,
    message: `Gemini rejected the API key${http}.`,
    fix: [`Check GEMINI_API_KEY in .env, or create a new key at ${AI_STUDIO_KEY_URL}`],
  }
}

/** Maps a failed generation probe to a check result the user can act on. */
export function generationFailed(failure: GenerationFailure): LlmCheckResult {
  if (failure.kind === 'invalid-key') return invalidKey(failure.statusCode)
  if (failure.kind === 'billing') {
    return {
      ok: false,
      message: `Gemini can't generate: ${failure.message}`,
      fix: ['Top up credits in AI Studio (Billing) or use a key from a project on the free tier.'],
    }
  }
  return {
    ok: false,
    message: `Gemini can't generate: ${failure.message}`,
    fix: ['Try again in a moment; if it persists, check the key and model in Google AI Studio.'],
  }
}
