import { describe, expect, it } from 'vitest'
import type { TimeSpan } from '../time/types'
import { scoreBestWindow } from './best-window'
import { BUILT_IN_ACTIVITIES } from './built-ins'
import { type HourOverride, londonIso, makeForecast, windowOf } from './test-fixtures'

// Beach defaults: rain limit 20%, at least 17°C, wind up to 15 mph, daylight only.
// The fixture's baseline is beach weather with daylight from 07:00 to 20:00.
const BEACH = BUILT_IN_ACTIVITIES.beach.defaults
const NOW = londonIso('2026-12-11T08:00')
const SATURDAY = windowOf('2026-12-12T07:00', '2026-12-12T21:00')
const SHOWERS = { rainProb: 0.7, rainMm: 1 }

function score(options: {
  hours?: HourOverride[]
  days?: Parameters<typeof makeForecast>[0]['days']
  window?: TimeSpan
}) {
  return scoreBestWindow({
    activityId: 'beach',
    forecast: makeForecast({ start: '2026-12-11T08:00', hours: options.hours, days: options.days }),
    window: options.window ?? SATURDAY,
    thresholds: BEACH,
    now: NOW,
  })
}

function showersOnSaturday(fromHour: string, toHour: string): HourOverride {
  return { from: `2026-12-12T${fromHour}`, to: `2026-12-12T${toHour}`, set: SHOWERS }
}

describe('scoreBestWindow', () => {
  it('picks the dry afternoon after a wet morning', () => {
    const result = score({ hours: [showersOnSaturday('07:00', '11:00')] })
    expect(result.verdict).toBe('good')
    expect(result.bestWindow).toEqual(windowOf('2026-12-12T11:00', '2026-12-12T20:00'))
    expect(result.numbers.bestWindowHours).toBe(9)
    expect(result.reasons).toEqual(['dry'])
  })

  it('picks the earliest of two equally long good runs', () => {
    const result = score({
      hours: [showersOnSaturday('10:00', '12:00'), showersOnSaturday('15:00', '21:00')],
    })
    expect(result.bestWindow).toEqual(windowOf('2026-12-12T07:00', '2026-12-12T10:00'))
  })

  it('prefers a longer later run over a shorter earlier one', () => {
    const result = score({
      hours: [showersOnSaturday('09:00', '11:00'), showersOnSaturday('16:00', '21:00')],
    })
    expect(result.bestWindow).toEqual(windowOf('2026-12-12T11:00', '2026-12-12T16:00'))
  })

  it('is marginal when only runs shorter than two hours exist', () => {
    const result = score({
      hours: [showersOnSaturday('07:00', '12:00'), showersOnSaturday('13:00', '21:00')],
    })
    expect(result.verdict).toBe('marginal')
    expect(result.bestWindow).toEqual(windowOf('2026-12-12T12:00', '2026-12-12T13:00'))
  })

  it('is bad with no_good_window when no hour is good', () => {
    const result = score({ hours: [showersOnSaturday('07:00', '21:00')] })
    expect(result.verdict).toBe('bad')
    expect(result.reasons.slice(0, 2)).toEqual(['no_good_window', 'rain_likely'])
    expect(result.bestWindow).toBeUndefined()
  })

  it('explains a cold day with too_cold', () => {
    const chilly = { from: '2026-12-12T07:00', to: '2026-12-12T21:00', set: { tempC: 12 } }
    expect(score({ hours: [chilly] }).reasons).toContain('too_cold')
  })

  it('does not count drizzle-sized rain against a good hour', () => {
    const drizzle = {
      from: '2026-12-12T07:00',
      to: '2026-12-12T21:00',
      set: { rainProb: 0.6, rainMm: 0.05 },
    }
    expect(score({ hours: [drizzle] }).verdict).toBe('good')
  })

  it('judges day 4 from the daily point, with no best window', () => {
    const result = score({
      days: { '2026-12-14': { rainProb: 0.1 } },
      window: windowOf('2026-12-14T07:00', '2026-12-14T21:00'),
    })
    expect(result).toMatchObject({
      horizon: 'daily',
      confidence: 'low',
      verdict: 'good',
      times: {},
    })
    expect(result.bestWindow).toBeUndefined()
  })

  it('reports beyond_forecast for day 9', () => {
    const result = score({ window: windowOf('2026-12-20T07:00', '2026-12-20T21:00') })
    expect(result.horizon).toBe('beyond')
  })
})
