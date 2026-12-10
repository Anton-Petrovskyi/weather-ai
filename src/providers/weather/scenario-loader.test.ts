import { describe, expect, it } from 'vitest'
import { loadAllScenarios } from './scenario-loader'
import { ScenarioSchema } from './scenario-schema'

describe('loadAllScenarios', () => {
  it('loads and validates every demo scenario', () => {
    const ids = loadAllScenarios().map((scenario) => scenario.id)
    expect(ids).toEqual([
      'commute-rain',
      'flip-flop',
      'fri-morning-showers',
      'mon-cloudy-cool',
      'sat-heatwave',
      'sun-thunderstorm',
      'sunny-saturday-brighton',
      'thu-afternoon-gale',
      'thu-rain-on-ride-home',
    ])
  })
})

describe('ScenarioSchema', () => {
  const validScenario = {
    id: 'test',
    description: 'test',
    regionId: 'london',
    overlays: [{ from: '2027-06-15T17:00', to: '2027-06-15T18:00', set: { rainProb: 0.7 } }],
  }

  it('accepts local London times', () => {
    expect(ScenarioSchema.safeParse(validScenario).success).toBe(true)
  })

  it.each(['2027-06-15T17:00:00+01:00', '+1d07:00', '2027-02-30T10:00'])(
    'rejects the time %j',
    (from) => {
      const overlay = { ...validScenario.overlays[0], from }
      expect(ScenarioSchema.safeParse({ ...validScenario, overlays: [overlay] }).success).toBe(
        false,
      )
    },
  )

  it('rejects an overlay that ends before it starts', () => {
    const overlay = { from: '2027-06-15T18:00', to: '2027-06-15T17:00', set: {} }
    expect(ScenarioSchema.safeParse({ ...validScenario, overlays: [overlay] }).success).toBe(false)
  })

  it('rejects regions outside the four demo regions', () => {
    expect(ScenarioSchema.safeParse({ ...validScenario, regionId: 'bristol' }).success).toBe(false)
  })
})
