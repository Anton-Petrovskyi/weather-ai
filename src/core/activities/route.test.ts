import { describe, expect, it } from 'vitest'
import { BUILT_IN_ACTIVITIES } from './built-ins'
import { rideWindow, scoreRoute } from './route'
import { type HourOverride, londonIso, makeForecast } from './test-fixtures'
import { mergeThresholds, type ThresholdOverrides } from './thresholds'

// Cycling defaults: rain limit 30% (from 0.2 mm/h), at least 2°C, wind up to 20 mph
// (gusts up to 30 mph).
const CYCLING = BUILT_IN_ACTIVITIES.cycling.defaults
const NOW = londonIso('2026-12-10T10:00')
const TOMORROW_0745 = '2026-12-11T07:45'
const HEAVY_SHOWER = { rainProb: 0.8, rainMm: 1.5 }

function score(options: {
  atStart?: HourOverride[]
  atEnd?: HourOverride[]
  departAt?: string
  overrides?: ThresholdOverrides
}) {
  return scoreRoute({
    activityId: 'cycling',
    startForecast: makeForecast({ start: '2026-12-10T10:00', hours: options.atStart }),
    endForecast: makeForecast({ start: '2026-12-10T10:00', hours: options.atEnd }),
    departAt: londonIso(options.departAt ?? TOMORROW_0745),
    durationMin: 40,
    thresholds: mergeThresholds(CYCLING, options.overrides ?? {}),
    now: NOW,
  })
}

/** Weather for the ride's two hours (07:00 and 08:00 tomorrow). */
function duringRide(set: HourOverride['set']): HourOverride[] {
  return [{ from: '2026-12-11T07:00', to: '2026-12-11T09:00', set }]
}

describe('rideWindow', () => {
  it('runs from departure for the ride duration', () => {
    expect(rideWindow(londonIso(TOMORROW_0745), 40)).toEqual({
      start: londonIso('2026-12-11T07:45'),
      end: londonIso('2026-12-11T08:25'),
    })
  })
})

describe('scoreRoute', () => {
  it('is good for a dry, calm ride', () => {
    const result = score({})
    expect(result).toMatchObject({ verdict: 'good', reasons: ['dry'], horizon: 'hourly' })
    expect(result.window).toEqual({
      start: londonIso('2026-12-11T07:00'),
      end: londonIso('2026-12-11T09:00'),
    })
  })

  it('warns about rain at the destination even when the start is dry', () => {
    const rainFromEight = { from: '2026-12-11T08:00', to: '2026-12-11T09:00', set: HEAVY_SHOWER }
    const result = score({ atEnd: [rainFromEight] })
    expect(result.verdict).toBe('bad')
    expect(result.times.rainStartsAt).toBe(londonIso('2026-12-11T08:00'))
  })

  it('counts rain once when it rains at both ends of the ride', () => {
    const steadyRain = { rainProb: 0.8, rainMm: 1 }
    const result = score({ atStart: duringRide(steadyRain), atEnd: duringRide(steadyRain) })
    expect(result.numbers).toMatchObject({ totalRainMm: 2, peakRainMm: 1, rainRisk: 0.8 })
  })

  it('judges each hour by the worse end: rain at one, wind at the other', () => {
    const result = score({ atStart: duringRide(HEAVY_SHOWER), atEnd: duringRide({ windMph: 22 }) })
    expect(result.reasons).toEqual(['rain_likely', 'too_windy'])
    expect(result.numbers).toMatchObject({ totalRainMm: 3, maxWindMph: 22 })
  })

  it('says rain starts at departure when it is already raining in that hour', () => {
    const result = score({ atStart: duringRide(HEAVY_SHOWER) })
    expect(result.times.rainStartsAt).toBe(londonIso('2026-12-11T07:45'))
  })

  it('does not start the rain in an hour whose chance is exactly the limit', () => {
    const atTheLimit = {
      from: '2026-12-11T07:00',
      to: '2026-12-11T08:00',
      set: { rainProb: 0.3, rainMm: 1 },
    }
    const rainFromEight = { from: '2026-12-11T08:00', to: '2026-12-11T09:00', set: HEAVY_SHOWER }
    const result = score({ atStart: [atTheLimit, rainFromEight] })
    expect(result.times.rainStartsAt).toBe(londonIso('2026-12-11T08:00'))
  })

  it('flags gusts above 1.5 × the wind limit', () => {
    const result = score({ atStart: duringRide({ gustMph: 31 }) })
    expect(result.verdict).toBe('bad')
    expect(result.reasons).toEqual(['too_gusty', 'dry'])
    expect(result.numbers.maxGustMph).toBe(31)
  })

  it('accepts gusts of exactly 1.5 × the wind limit', () => {
    expect(score({ atStart: duringRide({ gustMph: 30 }) }).verdict).toBe('good')
  })

  it('flags sustained wind above the limit', () => {
    expect(score({ atEnd: duringRide({ windMph: 22 }) }).reasons).toContain('too_windy')
  })

  it('flags temperatures below the minimum', () => {
    expect(score({ atStart: duringRide({ tempC: 1 }) }).reasons).toContain('too_cold')
  })

  it('flags dark when the rider wants daylight', () => {
    const result = score({ departAt: '2026-12-11T06:30', overrides: { needsDaylight: true } })
    expect(result.reasons).toContain('dark')
  })

  it('ignores drizzle below the 0.2 mm/h tolerance', () => {
    const result = score({ atStart: duringRide({ rainProb: 0.8, rainMm: 0.15 }) })
    expect(result).toMatchObject({ verdict: 'good', reasons: ['drizzle_only'] })
  })

  it('judges a ride on day 4 from the daily points', () => {
    const result = score({ departAt: '2026-12-14T07:45' })
    expect(result).toMatchObject({ horizon: 'daily', confidence: 'low', times: {} })
  })

  it('reports beyond_forecast for a ride on day 9', () => {
    const result = score({ departAt: '2026-12-18T07:45' })
    expect(result).toMatchObject({ horizon: 'beyond', reasons: ['beyond_forecast'] })
  })
})
