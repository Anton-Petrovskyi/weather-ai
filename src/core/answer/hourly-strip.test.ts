import { describe, expect, it } from 'vitest'
import { BUILT_IN_ACTIVITIES } from '../activities/built-ins'
import { type HourOverride, londonIso, makeForecast, windowOf } from '../activities/test-fixtures'
import { buildBestTimeStrip, buildHourlyStrip, tripStripWindow } from './hourly-strip'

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

describe('tripStripWindow', () => {
  const RIDE = windowOf('2026-12-10T17:00', '2026-12-10T17:35')

  it('runs from the current hour to an hour after arrival', () => {
    expect(tripStripWindow(RIDE, londonIso('2026-12-10T16:20'))).toEqual(
      windowOf('2026-12-10T16:00', '2026-12-10T18:35'),
    )
  })

  it('starts at most two hours before departure', () => {
    expect(tripStripWindow(RIDE, londonIso('2026-12-10T09:00')).start).toBe(
      londonIso('2026-12-10T15:00'),
    )
  })
})

describe('buildBestTimeStrip', () => {
  const forecast = makeForecast({ start: '2026-12-10T07:00' })

  it('shows the searched hours and marks the chosen slot', () => {
    const searched = windowOf('2026-12-10T09:00', '2026-12-10T14:00')
    const slot = windowOf('2026-12-10T12:00', '2026-12-10T14:00')
    const strip = buildBestTimeStrip(forecast.hours, searched, slot, CYCLING)
    expect(strip.map((hour) => hour.time)).toEqual(['09:00', '10:00', '11:00', '12:00', '13:00'])
    expect(strip.filter((hour) => hour.chosen).map((hour) => hour.time)).toEqual(['12:00', '13:00'])
  })

  it('starts later when a long search would push the slot off the strip', () => {
    const searched = windowOf('2026-12-10T07:00', '2026-12-10T22:00')
    const slot = windowOf('2026-12-10T18:00', '2026-12-10T20:00')
    const strip = buildBestTimeStrip(forecast.hours, searched, slot, CYCLING)
    expect(strip[0]?.time).toBe('08:00')
    expect(strip.at(-1)).toMatchObject({ time: '19:00', chosen: true })
  })
})
