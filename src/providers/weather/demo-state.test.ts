import { describe, expect, it } from 'vitest'
import { defaultDemoState, demoScenarios, emptyDemoState } from './demo-state'
import type { Scenario } from './scenario-schema'

const VERSIONED: Scenario = {
  id: 'commute-rain',
  description: 'rain',
  regionId: 'london',
  overlays: [],
  versions: [{ issuedAt: '2027-06-15T08:00', overlays: [] }],
}
const PLAIN: Scenario = {
  id: 'fri-showers',
  description: 'showers',
  regionId: 'london',
  overlays: [{ from: '2027-06-18T08:00', to: '2027-06-18T11:00', set: { rainProb: 0.65 } }],
}

describe('defaultDemoState', () => {
  it('keeps versioned scenarios active and turns plain ones into editable custom events', () => {
    const state = defaultDemoState([VERSIONED, PLAIN])
    expect(state).toEqual({
      activeScenarioIds: ['commute-rain'],
      customWeather: [
        {
          id: 'cw-fri-showers-1',
          regionId: 'london',
          from: '2027-06-18T08:00',
          to: '2027-06-18T11:00',
          set: { rainProb: 0.65 },
        },
      ],
    })
  })
})

describe('demoScenarios', () => {
  it('layers the active file scenarios first, then the custom events', () => {
    const state = defaultDemoState([VERSIONED, PLAIN])
    expect(demoScenarios([VERSIONED, PLAIN], state).map((scenario) => scenario.id)).toEqual([
      'commute-rain',
      'custom-weather-london',
    ])
  })

  it('is empty after "Clear weather"', () => {
    expect(demoScenarios([VERSIONED, PLAIN], emptyDemoState())).toEqual([])
  })
})
