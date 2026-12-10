import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import { baselineHours } from './baseline'
import { REGIONS } from './regions'

const SEED = 42
const SAMPLE_WEEK_STARTS = ['2027-01-04', '2027-04-12', '2027-06-14', '2027-10-25']

function sampleWeek(weekStart: string) {
  const from = DateTime.fromISO(weekStart, { zone: 'Europe/London' })
  return REGIONS.flatMap((region) => baselineHours(SEED, region, from, from.plus({ days: 7 })))
}

describe('baselineHours (fair weather everywhere)', () => {
  it.each(SAMPLE_WEEK_STARTS)(
    'is dry (rain chance <= 5%%, 0 mm) in the week of %s',
    (weekStart) => {
      for (const hour of sampleWeek(weekStart)) {
        expect(hour.rainProb).toBeLessThanOrEqual(0.05)
        expect(hour.rainMm).toBe(0)
      }
    },
  )

  it.each(SAMPLE_WEEK_STARTS)('is 22–24°C day and night in the week of %s', (weekStart) => {
    for (const hour of sampleWeek(weekStart)) {
      expect(hour.tempC).toBeGreaterThanOrEqual(22)
      expect(hour.tempC).toBeLessThanOrEqual(24)
    }
  })

  it('keeps the wind light: 3–8 mph, gusts at or above the wind and at most 12 mph', () => {
    for (const hour of sampleWeek('2027-06-14')) {
      expect(hour.windMph).toBeGreaterThanOrEqual(3)
      expect(hour.windMph).toBeLessThanOrEqual(8)
      expect(hour.gustMph).toBeGreaterThanOrEqual(hour.windMph)
      expect(hour.gustMph).toBeLessThanOrEqual(12)
    }
  })

  it('gives the same hour the same weather every time', () => {
    expect(sampleWeek('2027-06-14')).toEqual(sampleWeek('2027-06-14'))
  })

  it('is not robotic: temperatures wobble a little from hour to hour', () => {
    const temps = sampleWeek('2027-06-14').map((hour) => hour.tempC)
    expect(new Set(temps).size).toBeGreaterThan(1)
  })
})
