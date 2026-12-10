// Intent evals: the golden set in intent-golden.json run against the real local Ollama model.
// Run with `bun run test:evals` against the active LLM adapter (LLM_PROVIDER). Kept out of `bun run check`.
// Each case is a todo until the LLM intent parser exists.
import { readFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import type { Intent } from '@/core/intent/schema'

interface GoldenCase {
  text: string
  expected: Pick<Intent, 'kind' | 'activity' | 'placeRef' | 'timeRef'>
}

const golden = JSON.parse(
  readFileSync(new URL('./intent-golden.json', import.meta.url), 'utf8'),
) as GoldenCase[]

describe('intent parsing (golden set)', () => {
  for (const c of golden) {
    it.todo(`${c.text} -> ${c.expected.kind}/${c.expected.activity ?? '-'}`)
  }
})
