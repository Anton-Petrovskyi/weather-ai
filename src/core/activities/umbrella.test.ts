import { describe, expect, it } from 'vitest'
import type { TimeSpan } from '../time/types'
import { BUILT_IN_ACTIVITIES } from './built-ins'
import { type HourOverride, londonIso, makeForecast, windowOf } from './test-fixtures'
import { mergeThresholds, type ThresholdOverrides } from './thresholds'
import { scoreUmbrella } from './umbrella'

// Umbrella defaults: take one at a 40% chance of rain of at least 0.1 mm/h.
const UMBRELLA = BUILT_IN_ACTIVITIES.umbrella.defaults
const NOW = londonIso('2026-12-10T10:00')
const TODAY = windowOf('2026-12-10T10:00', '2026-12-10T22:00')
const TOMORROW = windowOf('2026-12-11T07:00', '2026-12-11T22:00')

function score(options: {
  hours?: HourOverride[]
  days?: Parameters<typeof makeForecast>[0]['days']
  window?: TimeSpan
  overrides?: ThresholdOverrides
}) {
  return scoreUmbrella({
    activityId: 'umbrella',
    forecast: makeForecast({ start: '2026-12-10T10:00', hours: options.hours, days: options.days }),
    window: options.window ?? TODAY,
    thresholds: mergeThresholds(UMBRELLA, options.overrides ?? {}),
    now: NOW,
  })
}

function rainToday(set: { rainProb: number; rainMm: number }): HourOverride[] {
  return [{ from: '2026-12-10T15:00', to: '2026-12-10T18:00', set }]
}

describe('scoreUmbrella', () => {
  it('says no umbrella on a dry day', () => {
    const result = score({})
    expect(result).toMatchObject({ verdict: 'good', risk: 0, reasons: ['dry'], times: {} })
    expect(result).toMatchObject({ horizon: 'hourly', confidence: 'high' })
  })

  it('says take an umbrella when rain is likely, and when it starts', () => {
    const result = score({ hours: rainToday({ rainProb: 0.8, rainMm: 1.2 }) })
    expect(result.verdict).toBe('bad')
    expect(result.risk).toBe(0.8)
    expect(result.reasons[0]).toBe('rain_likely')
    expect(result.times.rainStartsAt).toBe(londonIso('2026-12-10T15:00'))
    expect(result.numbers).toMatchObject({ maxRainProb: 0.8, totalRainMm: 3.6, peakRainMm: 1.2 })
  })

  it('adds heavy_rain when the peak reaches 2 mm/h', () => {
    const result = score({ hours: rainToday({ rainProb: 0.9, rainMm: 2 }) })
    expect(result.reasons).toEqual(['rain_likely', 'heavy_rain'])
  })

  it('already says take one when the risk is exactly the limit', () => {
    const result = score({ hours: rainToday({ rainProb: 0.4, rainMm: 0.5 }) })
    expect(result.verdict).toBe('bad')
  })

  it('gives a start time when the chance is exactly the limit (the limit counts for umbrellas)', () => {
    const result = score({ hours: rainToday({ rainProb: 0.4, rainMm: 0.5 }) })
    expect(result.times.rainStartsAt).toBe(londonIso('2026-12-10T15:00'))
  })

  it('quotes the counted rain risk, not the chance of drizzle it ignores', () => {
    const hours = [
      { from: '2026-12-10T12:00', to: '2026-12-10T13:00', set: { rainProb: 0.7, rainMm: 0.05 } },
      { from: '2026-12-10T15:00', to: '2026-12-10T16:00', set: { rainProb: 0.3, rainMm: 0.5 } },
    ]
    expect(score({ hours }).numbers).toMatchObject({ rainRisk: 0.3, maxRainProb: 0.7 })
  })

  it('says maybe when the risk is just under the limit', () => {
    const result = score({ hours: rainToday({ rainProb: 0.3, rainMm: 0.5 }) })
    expect(result.verdict).toBe('marginal')
    expect(result.reasons).toEqual(['rain_possible'])
  })

  it('counts rain of exactly the drizzle tolerance', () => {
    const result = score({ hours: rainToday({ rainProb: 0.7, rainMm: 0.1 }) })
    expect(result.verdict).toBe('bad')
  })

  it('ignores drizzle below the tolerance and says so', () => {
    const result = score({ hours: rainToday({ rainProb: 0.7, rainMm: 0.05 }) })
    expect(result).toMatchObject({ verdict: 'good', risk: 0, reasons: ['drizzle_only'] })
  })

  it('stops warning once the user says "I don\'t mind drizzle"', () => {
    const lightRain = rainToday({ rainProb: 0.7, rainMm: 0.3 })
    expect(score({ hours: lightRain }).verdict).toBe('bad')
    expect(score({ hours: lightRain, overrides: { minRainMm: 0.5 } }).verdict).toBe('good')
  })

  it('ignores night rain when asked about a whole day', () => {
    const nightRain = [
      { from: '2026-12-11T02:00', to: '2026-12-11T05:00', set: { rainProb: 0.9, rainMm: 3 } },
    ]
    const wholeDay = windowOf('2026-12-11T00:00', '2026-12-12T00:00')
    expect(score({ hours: nightRain, window: wholeDay }).verdict).toBe('good')
  })

  it('is medium confidence for a window more than 24 hours ahead', () => {
    const lateTomorrow = windowOf('2026-12-11T18:00', '2026-12-11T22:00')
    expect(score({ window: lateTomorrow }).confidence).toBe('medium')
    expect(score({ window: TOMORROW }).confidence).toBe('high')
  })

  it('judges day 4 from the daily point: low confidence and no exact times', () => {
    const result = score({
      days: { '2026-12-13': { rainProb: 0.8, rainMm: 6 } },
      window: windowOf('2026-12-13T07:00', '2026-12-13T21:00'),
    })
    expect(result).toMatchObject({ horizon: 'daily', confidence: 'low', verdict: 'bad', times: {} })
    expect(result.window).toEqual(windowOf('2026-12-13T00:00', '2026-12-14T00:00'))
  })

  describe('on clock-change days', () => {
    // A night out from 00:00 to 04:00 local time, raining 1 mm every hour.
    function nightOut(date: string) {
      const window = windowOf(`${date}T00:00`, `${date}T04:00`)
      const rain = { from: `${date}T00:00`, to: `${date}T04:00`, set: { rainProb: 0.9, rainMm: 1 } }
      return scoreUmbrella({
        activityId: 'umbrella',
        forecast: makeForecast({ start: `${date}T00:00`, hours: [rain] }),
        window,
        thresholds: UMBRELLA,
        now: window.start,
      })
    }

    it('counts 3 real hours when the clocks go forward (2027-03-28)', () => {
      const result = nightOut('2027-03-28')
      expect(result.numbers.totalRainMm).toBe(3)
      expect(result.window).toEqual({
        start: '2027-03-28T00:00:00+00:00',
        end: '2027-03-28T04:00:00+01:00',
      })
      expect(result.times.rainStartsAt).toBe('2027-03-28T00:00:00+00:00')
    })

    it('counts 5 real hours when the clocks go back (2027-10-31)', () => {
      const result = nightOut('2027-10-31')
      expect(result.numbers.totalRainMm).toBe(5)
      expect(result.window).toEqual({
        start: '2027-10-31T00:00:00+01:00',
        end: '2027-10-31T04:00:00+00:00',
      })
    })
  })

  it('reports beyond_forecast for day 9', () => {
    const result = score({ window: windowOf('2026-12-18T07:00', '2026-12-18T21:00') })
    expect(result).toMatchObject({ horizon: 'beyond', reasons: ['beyond_forecast'], risk: 0 })
  })
})
