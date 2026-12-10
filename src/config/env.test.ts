import { describe, expect, it } from 'vitest'
import { parseEnv } from './env'

describe('parseEnv LLM_REPHRASE', () => {
  it('is off by default', () => {
    expect(parseEnv({}).LLM_REPHRASE).toBe(false)
  })

  it('reads "true" and "false"', () => {
    expect(parseEnv({ LLM_REPHRASE: 'true' }).LLM_REPHRASE).toBe(true)
    expect(parseEnv({ LLM_REPHRASE: 'false' }).LLM_REPHRASE).toBe(false)
  })

  it('rejects anything else with a readable error', () => {
    expect(() => parseEnv({ LLM_REPHRASE: 'yes' })).toThrow(/LLM_REPHRASE/)
  })
})
