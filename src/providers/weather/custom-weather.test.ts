import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseLocalDateTime } from '@/core/time/local-time'
import type { ForecastHour } from '@/core/weather/types'
import {
  CustomWeatherEventSchema,
  customWeatherScenarios,
  type StoredCustomWeatherEvent,
} from './custom-weather'
import { DemoStateSchema, type DemoWeatherState, demoScenarios } from './demo-state'
import { readDemoState } from './demo-state-store'
import { generateMockForecast } from './mock-weather-provider'
import { loadScenario } from './scenario-loader'

const SEED = 42
const CLAPHAM = { lat: 51.4622, lon: -0.1381 }
const MANCHESTER = { lat: 53.4808, lon: -2.2426 }
const COMMUTE_RAIN = loadScenario('scenarios/commute-rain.json')

function customEvent(overrides: Partial<StoredCustomWeatherEvent> = {}): StoredCustomWeatherEvent {
  return {
    id: 'cw-1',
    regionId: 'london',
    from: '2027-06-15T18:00',
    to: '2027-06-15T19:00',
    set: { rainProb: 0.05, rainMm: 0, tempC: 3 },
    ...overrides,
  }
}

function stateWith(state: Partial<DemoWeatherState>): DemoWeatherState {
  return { activeScenarioIds: ['commute-rain'], customWeather: [], ...state }
}

function hourAt(state: DemoWeatherState, place: typeof CLAPHAM, local: string): ForecastHour {
  const forecast = generateMockForecast(SEED, demoScenarios([COMMUTE_RAIN], state), {
    ...place,
    asOf: parseLocalDateTime('2027-06-15T16:30'),
  })
  const wanted = parseLocalDateTime(local).toMillis()
  const hour = forecast.hours.find((candidate) => Date.parse(candidate.time) === wanted)
  if (hour === undefined) throw new Error(`No hour ${local}`)
  return hour
}

describe('custom weather in the weather model', () => {
  it('lets the file scenario rain at 18:00 without a custom event', () => {
    expect(hourAt(stateWith({}), CLAPHAM, '2027-06-15T18:00').rainProb).toBe(0.85)
  })

  it('overrides the baseline and a file scenario', () => {
    const state = stateWith({ customWeather: [customEvent()] })
    expect(hourAt(state, CLAPHAM, '2027-06-15T18:00')).toMatchObject({
      rainProb: 0.05,
      rainMm: 0,
      tempC: 3,
    })
  })

  it('keeps the other layers outside the event', () => {
    const state = stateWith({ customWeather: [customEvent()] })
    expect(hourAt(state, CLAPHAM, '2027-06-15T19:00').rainProb).toBe(0.85)
  })

  it('does not leak into another region', () => {
    const state = stateWith({ customWeather: [customEvent({ regionId: 'manchester' })] })
    expect(hourAt(state, CLAPHAM, '2027-06-15T18:00').rainProb).toBe(0.85)
    expect(hourAt(state, MANCHESTER, '2027-06-15T18:00').tempC).toBe(3)
  })

  it('lets the later of two overlapping events win', () => {
    const state = stateWith({
      customWeather: [customEvent(), customEvent({ id: 'cw-2', set: { tempC: 30 } })],
    })
    expect(hourAt(state, CLAPHAM, '2027-06-15T18:00').tempC).toBe(30)
  })
})

describe('customWeatherScenarios', () => {
  it('builds one version-less scenario per region with events', () => {
    const scenarios = customWeatherScenarios([
      customEvent(),
      customEvent({ id: 'cw-2', regionId: 'edinburgh' }),
      customEvent({ id: 'cw-3' }),
    ])
    expect(scenarios.map((scenario) => [scenario.regionId, scenario.overlays.length])).toEqual([
      ['london', 2],
      ['edinburgh', 1],
    ])
    expect(scenarios.every((scenario) => scenario.versions === undefined)).toBe(true)
  })
})

describe('the stored demo state', () => {
  it('reads an old demo-state.json without customWeather, ignoring its published presets', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'demo-state-')), 'demo-state.json')
    const published = [{ preset: 'rain_on_ride_home', issuedAt: '2027-06-15T16:00:00+01:00' }]
    writeFileSync(path, JSON.stringify({ activeScenarioIds: ['flip-flop'], published }))
    expect(readDemoState(path)).toEqual({ activeScenarioIds: ['flip-flop'], customWeather: [] })
  })

  it('refuses a stored event that breaks the editor rules', () => {
    const gustsBelowWind = customEvent({ set: { windMph: 30, gustMph: 20 } })
    expect(CustomWeatherEventSchema.safeParse(gustsBelowWind).success).toBe(false)
    expect(
      DemoStateSchema.safeParse({ ...stateWith({}), customWeather: [gustsBelowWind] }).success,
    ).toBe(false)
  })
})
