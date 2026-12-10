import { describe, expect, it } from 'vitest'
import type { CustomConditions } from '../intent/schema'
import type { TimeSpan } from '../time/types'
import { GENERIC_DEFAULTS, genericThresholds, scoreGeneric } from './generic'
import { type HourOverride, londonIso, makeForecast, windowOf } from './test-fixtures'
import type { Thresholds } from './thresholds'

const NOW = londonIso('2026-12-10T10:00')
const TOMORROW = windowOf('2026-12-11T07:00', '2026-12-11T22:00')

function score(options: {
  hours?: HourOverride[]
  days?: Parameters<typeof makeForecast>[0]['days']
  window?: TimeSpan
  thresholds?: Thresholds
}) {
  return scoreGeneric({
    activityId: 'picnic',
    forecast: makeForecast({ start: '2026-12-10T10:00', hours: options.hours, days: options.days }),
    window: options.window ?? TOMORROW,
    thresholds: options.thresholds ?? GENERIC_DEFAULTS,
    now: NOW,
  })
}

function tomorrowAfternoon(set: HourOverride['set']): HourOverride[] {
  return [{ from: '2026-12-11T12:00', to: '2026-12-11T15:00', set }]
}

function conditions(set: Partial<CustomConditions>): CustomConditions {
  return { maxRainProb: null, minTempC: null, maxWindMph: null, needsDaylight: null, ...set }
}

describe('genericThresholds', () => {
  it('puts the custom conditions over the generic defaults', () => {
    const thresholds = genericThresholds(conditions({ minTempC: 15 }))
    expect(thresholds).toEqual({ ...GENERIC_DEFAULTS, minTempC: 15 })
  })

  it('keeps the default for every condition the user left out (null)', () => {
    expect(genericThresholds(conditions({}))).toEqual(GENERIC_DEFAULTS)
  })

  it('uses the generic defaults when there are no custom conditions at all', () => {
    expect(genericThresholds(null)).toEqual(GENERIC_DEFAULTS)
  })

  it('keeps an explicit false for daylight', () => {
    expect(genericThresholds(conditions({ needsDaylight: false })).needsDaylight).toBe(false)
  })
})

describe('scoreGeneric', () => {
  it('is good on a mild dry day', () => {
    expect(score({})).toMatchObject({ verdict: 'good', reasons: ['dry'], horizon: 'hourly' })
  })

  it('is still good when the risk is exactly the maximum acceptable chance', () => {
    const result = score({ hours: tomorrowAfternoon({ rainProb: 0.3, rainMm: 0.5 }) })
    expect(result.verdict).toBe('good')
    expect(result.times).toEqual({})
  })

  it('is marginal when the risk is above the limit but within the band', () => {
    const result = score({ hours: tomorrowAfternoon({ rainProb: 0.4, rainMm: 0.5 }) })
    expect(result.verdict).toBe('marginal')
    expect(result.reasons).toEqual(['rain_possible'])
    expect(result.times.rainStartsAt).toBe(londonIso('2026-12-11T12:00'))
  })

  it('starts the rain at the first hour above the limit, not one exactly at it', () => {
    const hours = [
      { from: '2026-12-11T12:00', to: '2026-12-11T13:00', set: { rainProb: 0.3, rainMm: 0.5 } },
      { from: '2026-12-11T14:00', to: '2026-12-11T15:00', set: { rainProb: 0.4, rainMm: 0.5 } },
    ]
    expect(score({ hours }).times.rainStartsAt).toBe(londonIso('2026-12-11T14:00'))
  })

  it('is bad when the risk is more than the band above the limit', () => {
    const result = score({ hours: tomorrowAfternoon({ rainProb: 0.6, rainMm: 0.5 }) })
    expect(result).toMatchObject({ verdict: 'bad', risk: 0.6, reasons: ['rain_likely'] })
  })

  it('is bad when it is too cold, whatever the rain', () => {
    const result = score({ hours: tomorrowAfternoon({ tempC: 3 }) })
    expect(result.verdict).toBe('bad')
    expect(result.reasons).toEqual(['too_cold', 'dry'])
    expect(result.numbers.minTempC).toBe(3)
  })

  it("uses the user's own conditions", () => {
    const warmOnly = genericThresholds(conditions({ minTempC: 22 }))
    expect(score({ thresholds: warmOnly }).reasons).toContain('too_cold')
  })

  it('judges a daylight activity on a whole day by its daylight hours', () => {
    const daylightOnly = genericThresholds(conditions({ needsDaylight: true }))
    expect(score({ thresholds: daylightOnly }).verdict).toBe('good')
  })

  it('flags dark for a daylight activity in a short window after sunset', () => {
    const daylightOnly = genericThresholds(conditions({ needsDaylight: true }))
    const evening = windowOf('2026-12-11T20:00', '2026-12-11T22:00')
    expect(score({ thresholds: daylightOnly, window: evening }).reasons).toContain('dark')
  })

  it('judges day 4 from the daily point', () => {
    const result = score({
      days: { '2026-12-13': { maxWindMph: 30, maxGustMph: 40 } },
      window: windowOf('2026-12-13T07:00', '2026-12-13T21:00'),
    })
    expect(result).toMatchObject({ horizon: 'daily', confidence: 'low', verdict: 'bad', times: {} })
    expect(result.reasons).toEqual(['too_windy', 'too_gusty', 'dry'])
  })

  it('reports beyond_forecast for day 9', () => {
    const result = score({ window: windowOf('2026-12-18T07:00', '2026-12-18T21:00') })
    expect(result).toMatchObject({ horizon: 'beyond', verdict: 'marginal', numbers: {} })
  })
})
