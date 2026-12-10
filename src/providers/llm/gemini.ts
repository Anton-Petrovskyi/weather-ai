// Gemini adapter (default LLM). Uses @ai-sdk/google against the Gemini API.
// thinkingLevel 'minimal' keeps intent parsing fast; it is supported by the flash-lite / 3.6-flash
// models, but not by gemini-3.8-flash (lowest there is 'low').
// A missing API key is not an env error: isConfigured() is false and chat uses the keyword fallback.
import { createGoogle, type GoogleLanguageModelOptions } from '@ai-sdk/google'
import type { LlmAdapter, LlmCheckResult } from './adapter'
import { LlmNotConfiguredError } from './adapter'

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta'

export interface GeminiConfig {
  apiKey: string | undefined
  modelId: string
}

const geminiOptions = {
  thinkingConfig: { thinkingLevel: 'minimal' },
} satisfies GoogleLanguageModelOptions

export function createGeminiAdapter({ apiKey, modelId }: GeminiConfig): LlmAdapter {
  const key = apiKey?.trim() || undefined

  return {
    id: 'gemini',
    modelId,
    isConfigured: () => key !== undefined,
    model() {
      if (!key) throw new LlmNotConfiguredError('gemini', 'GEMINI_API_KEY is not set')
      return createGoogle({ apiKey: key })(modelId)
    },
    providerOptions: { google: geminiOptions },
    check: () => checkGemini(key, modelId),
  }
}

async function checkGemini(key: string | undefined, modelId: string): Promise<LlmCheckResult> {
  if (!key) {
    return {
      ok: false,
      message: 'GEMINI_API_KEY is not set.',
      fix: [
        'Create a key at https://aistudio.google.com/apikey',
        'Add it to .env as GEMINI_API_KEY=... and run `bun run llm:check` again.',
      ],
    }
  }

  // Model metadata lookup: validates the key and the model id without spending tokens.
  let res: Response
  try {
    res = await fetch(`${GEMINI_API_BASE}/models/${encodeURIComponent(modelId)}`, {
      headers: { 'x-goog-api-key': key },
      signal: AbortSignal.timeout(5000),
    })
  } catch (err) {
    return {
      ok: false,
      message: `Gemini API is not reachable (${(err as Error).message}).`,
      fix: ['Check your internet connection.'],
    }
  }

  if (res.ok)
    return { ok: true, message: `Gemini API key is valid and model ${modelId} is available.` }
  if (res.status === 404) {
    return {
      ok: false,
      message: `Gemini model "${modelId}" was not found.`,
      fix: ['Set GEMINI_MODEL in .env to a current model, e.g. gemini-3.5-flash-lite.'],
    }
  }
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    return {
      ok: false,
      message: `Gemini rejected the API key (HTTP ${res.status}).`,
      fix: [
        'Check GEMINI_API_KEY in .env, or create a new key at https://aistudio.google.com/apikey',
      ],
    }
  }
  return {
    ok: false,
    message: `Gemini API returned HTTP ${res.status}.`,
    fix: ['Try again in a moment; if it persists, check the key and quota in Google AI Studio.'],
  }
}
