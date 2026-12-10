import { describe, expect, it } from 'vitest'
import { BUILT_IN_ACTIVITIES } from '../activities/built-ins'
import { type HourOverride, makeForecast, windowOf } from '../activities/test-fixtures'
import { buildHourlyStrip } from './hourly-strip'

const CYCLING = BUILT_IN_ACTIVITIES.cycling.defaults

function stripFor(
  window = windowOf('2026-12-10T16:00', '2026-12-10T22:00'),
  hours: HourOverride[] = [],
) {
  const forecast = makeForecast({ start: '2026-12-10T10:00', hours })
  return buildHourlyStrip(forecast.hours, window, CYCLING)
}

describe('buildHourlyStrip', () => {
  it('has one cell per hour in the window, with local times', () => {
    const strip = stripFor(windowOf('2026-12-10T17:00', '2026-12-10T20:00'))
    expect(strip.map((hour) => hour.time)).toEqual(['17:00', '18:00', '19:00'])
  })

  it('shows rounded figures, like the answer text', () => {
    const hours = [
      {
        from: '2026-12-10T17:00',
        to: '2026-12-10T18:00',
        set: { rainProb: 0.78, rainMm: 1.2, tempC: 8.6, windMph: 12.4 },
      },
    ]
    const [first] = stripFor(windowOf('2026-12-10T17:00', '2026-12-10T18:00'), hours)
    expect(first).toEqual({
      time: '17:00',
      icon: 'rain',
      rainPct: 80,
      tempC: 9,
      windMph: 12,
      highlight: true,
    })
  })

  it('picks icons for rain, drizzle, cloud, sun and night', () => {
    const hours = [
      { from: '2026-12-10T15:00', to: '2026-12-10T16:00', set: { rainProb: 0.05 } },
      { from: '2026-12-10T16:00', to: '2026-12-10T17:00', set: { rainProb: 0.3 } },
      { from: '2026-12-10T17:00', to: '2026-12-10T18:00', set: { rainProb: 0.6, rainMm: 0.2 } },
      { from: '2026-12-10T18:00', to: '2026-12-10T19:00', set: { rainProb: 0.6, rainMm: 1.5 } },
    ]
    const strip = stripFor(windowOf('2026-12-10T15:00', '2026-12-10T21:00'), hours)
    expect(strip.map((hour) => hour.icon)).toEqual([
      'sun',
      'cloud',
      'drizzle',
      'rain',
      'sun',
      'moon',
    ])
  })

  it('highlights only the hours that fail the thresholds', () => {
    const hours = [
      { from: '2026-12-10T18:00', to: '2026-12-10T19:00', set: { rainProb: 0.8, rainMm: 1 } },
    ]
    const strip = stripFor(windowOf('2026-12-10T17:00', '2026-12-10T20:00'), hours)
    expect(strip.map((hour) => hour.highlight)).toEqual([false, true, false])
  })

  it('stops after 12 hours by default', () => {
    expect(stripFor(windowOf('2026-12-10T10:00', '2026-12-11T10:00'))).toHaveLength(12)
  })

  it('is empty for a window beyond the hourly forecast (daily horizon)', () => {
    expect(stripFor(windowOf('2026-12-14T07:00', '2026-12-14T21:00'))).toEqual([])
  })
})
