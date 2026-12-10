// LLM model factory. The model is only used to turn chat text into an Intent (structured output);
// it never decides weather outcomes. Creating the provider does no network IO.
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { LanguageModel } from 'ai'
import type { Env } from '@/config/env'

export function getModel(
  env: Pick<Env, 'LLM_PROVIDER' | 'OLLAMA_BASE_URL' | 'OLLAMA_MODEL'>,
): LanguageModel {
  switch (env.LLM_PROVIDER) {
    case 'ollama': {
      const ollama = createOpenAICompatible({
        name: 'ollama',
        baseURL: env.OLLAMA_BASE_URL,
        supportsStructuredOutputs: true,
      })
      return ollama(env.OLLAMA_MODEL)
    }
    case 'openai':
    case 'anthropic':
      throw new Error(`LLM_PROVIDER=${env.LLM_PROVIDER} is not wired in the POC; use ollama`)
  }
}
