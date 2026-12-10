import { describe, expect, it, vi } from 'vitest'
import type { Intent } from '@/core/intent/schema'
import { type ExtractInput, extractIntent } from './extract-intent'
import {
  firstCall,
  httpError,
  MOCK_PROVIDER_OPTIONS,
  mockAdapter,
  type ScriptedReply,
  scriptedModel,
  steppingClock,
} from './test-helpers'

const UMBRELLA_INTENT: Intent = {
  kind: 'activity_check',
  activity: 'umbrella',
  activityText: null,
  placeRef: null,
  timeRef: 'tomorrow',
  customConditions: null,
  bestTime: null,
  routine: null,
  place: null,
  routineChange: null,
  preference: null,
  feedback: null,
  needsClarification: false,
  clarificationQuestion: null,
}
const VALID: ScriptedReply = { text: JSON.stringify(UMBRELLA_INTENT) }
const NOT_JSON: ScriptedReply = { text: 'Sure! You will need an umbrella.' }
const WRONG_SHAPE: ScriptedReply = { text: JSON.stringify({ ...UMBRELLA_INTENT, kind: 'chat' }) }

const INPUT: ExtractInput = {
  today: 'Tuesday 15 June 2027, 16:05',
  placeLabels: ['home', 'work'],
  activities: [{ id: 'umbrella', name: 'Umbrella' }],
  recentUserMessages: [],
  message: 'Will I need an umbrella tomorrow?',
  allowedIds: ['umbrella', 'cycling', 'beach'],
}
const FAST = { retryDelaysMs: [1, 1], now: steppingClock(250) }

describe('extractIntent', () => {
  it('returns the parsed intent with token usage and latency', async () => {
    const model = scriptedModel(VALID)
    const result = await extractIntent(mockAdapter(model), INPUT, FAST)
    expect(result).toEqual({
      ok: true,
      intent: UMBRELLA_INTENT,
      usage: {
        inputTokens: 120,
        outputTokens: 30,
        latencyMs: 250,
        attempts: 1,
        modelId: 'mock-model',
      },
    })
  })

  it('calls the model at temperature 0 with the adapter provider options and the prompt', async () => {
    const model = scriptedModel(VALID)
    await extractIntent(mockAdapter(model), INPUT, FAST)
    const call = firstCall(model)
    expect(call.temperature).toBe(0)
    expect(call.providerOptions).toEqual(MOCK_PROVIDER_OPTIONS)
    expect(JSON.stringify(call.prompt)).toContain('Will I need an umbrella tomorrow?')
  })

  it('retries once after invalid output and succeeds on the second attempt', async () => {
    const model = scriptedModel(NOT_JSON, VALID)
    const result = await extractIntent(mockAdapter(model), INPUT, FAST)
    expect(result.ok).toBe(true)
    expect(result.usage?.attempts).toBe(2)
    expect(result.usage?.inputTokens).toBe(240)
  })

  it('gives up with invalid_output after two outputs that fail the schema', async () => {
    const model = scriptedModel(WRONG_SHAPE)
    const result = await extractIntent(mockAdapter(model), INPUT, FAST)
    expect(result).toMatchObject({ ok: false, reason: 'invalid_output', usage: { attempts: 2 } })
  })

  it('retries a 429 twice, then reports rate_limited', async () => {
    const model = scriptedModel({ error: httpError(429) })
    const result = await extractIntent(mockAdapter(model), INPUT, FAST)
    expect(result).toMatchObject({ ok: false, reason: 'rate_limited', usage: { attempts: 3 } })
  })

  it('recovers when a 503 is followed by a good answer', async () => {
    const model = scriptedModel({ error: httpError(503) }, VALID)
    const result = await extractIntent(mockAdapter(model), INPUT, FAST)
    expect(result).toMatchObject({ ok: true, usage: { attempts: 2 } })
  })

  it('does not retry a 400 and reports provider_error', async () => {
    const model = scriptedModel({ error: httpError(400) })
    const result = await extractIntent(mockAdapter(model), INPUT, FAST)
    expect(result).toMatchObject({ ok: false, reason: 'provider_error', usage: { attempts: 1 } })
  })

  it('reports timeout when the model does not answer within the budget', async () => {
    const model = scriptedModel('hang')
    const result = await extractIntent(mockAdapter(model), INPUT, { ...FAST, timeoutMs: 20 })
    expect(result).toMatchObject({ ok: false, reason: 'timeout', usage: { attempts: 1 } })
  })

  it('returns not_configured without touching the model', async () => {
    const adapter = mockAdapter(scriptedModel(VALID), false)
    const modelSpy = vi.spyOn(adapter, 'model')
    const result = await extractIntent(adapter, INPUT, FAST)
    expect(result).toEqual({ ok: false, reason: 'not_configured', usage: null })
    expect(modelSpy).not.toHaveBeenCalled()
  })
})
