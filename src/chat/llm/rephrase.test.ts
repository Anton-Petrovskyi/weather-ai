import { describe, expect, it } from 'vitest'
import { rephraseAnswer } from './rephrase'
import {
  firstCall,
  httpError,
  MOCK_PROVIDER_OPTIONS,
  mockAdapter,
  scriptedModel,
  steppingClock,
} from './test-helpers'

const INPUT = {
  templateText: 'Take an umbrella: 80% chance of rain from 17:40.',
  userMessage: 'Will I need an umbrella this evening?',
}
const OPTIONS = { now: steppingClock(100) }

describe('rephraseAnswer', () => {
  it('uses a faithful rephrase', async () => {
    const friendly = "Yes, pack a brolly: there's an 80% chance of rain from 17:40."
    const model = scriptedModel({ text: friendly })
    const result = await rephraseAnswer(mockAdapter(model), INPUT, OPTIONS)
    expect(result).toEqual({
      text: friendly,
      usedLlm: true,
      usage: {
        inputTokens: 120,
        outputTokens: 30,
        latencyMs: 100,
        attempts: 1,
        modelId: 'mock-model',
      },
    })
  })

  it('calls the model at temperature 0.3 with the adapter provider options', async () => {
    const model = scriptedModel({ text: 'Rain likely (80%) from 17:40, so take an umbrella.' })
    await rephraseAnswer(mockAdapter(model), INPUT, OPTIONS)
    expect(firstCall(model).temperature).toBe(0.3)
    expect(firstCall(model).providerOptions).toEqual(MOCK_PROVIDER_OPTIONS)
  })

  it('falls back to the template when the rephrase invents a number', async () => {
    const model = scriptedModel({ text: 'Grab a brolly: 90% chance of rain from 17:40.' })
    const result = await rephraseAnswer(mockAdapter(model), INPUT, OPTIONS)
    expect(result.text).toBe(INPUT.templateText)
    expect(result.usedLlm).toBe(false)
  })

  it('falls back to the template when the call fails', async () => {
    const model = scriptedModel({ error: httpError(500) })
    const result = await rephraseAnswer(mockAdapter(model), INPUT, OPTIONS)
    expect(result).toEqual({ text: INPUT.templateText, usedLlm: false, usage: null })
  })

  it('returns the template without a call when the LLM is not configured', async () => {
    const model = scriptedModel({ text: 'unused' })
    const result = await rephraseAnswer(mockAdapter(model, false), INPUT, OPTIONS)
    expect(result.usedLlm).toBe(false)
    expect(model.doGenerateCalls).toHaveLength(0)
  })
})
