// Keyword-based intent parser used when the LLM (local Ollama) is unavailable.
// Deterministic and dumb on purpose: match activity words and time words, else 'unknown'.
import type { Intent } from './schema'

export function keywordFallback(
  _text: string,
  _allowedActivityIds: readonly [string, ...string[]],
): Intent {
  throw new Error('Not implemented: keywordFallback')
}
