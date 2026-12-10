import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import { baselineHours, diurnalFraction } from './baseline'
import { REGIONS } from './regions'

const SEED = 42
const SAMPLE_WEEK_STARTS = ['2027-01-04', '2027-04-12', '2027-06-14', '2027-10-25']

function sampleWeek(weekStart: string) {
  const from = DateTime.fromISO(weekStart, { zone: 'Europe/London' })
  return REGIONS.flatMap((region) => baselineHours(SEED, region, from, from.plus({ days: 7 })))
}

describe('baselineHours', () => {
  it.each(SAMPLE_WEEK_STARTS)(
    'stays quiet (rain prob <= 0.25, <= 0.3 mm) in the week of %s',
    (weekStart) => {
      for (const hour of sampleWeek(weekStart)) {
        expect(hour.rainProb).toBeLessThanOrEqual(0.25)
        expect(hour.rainMm).toBeLessThanOrEqual(0.3)
      }
    },
  )

  it('keeps gusts at or above the wind speed', () => {
    for (const hour of sampleWeek('2027-06-14')) {
      expect(hour.gustMph).toBeGreaterThanOrEqual(hour.windMph)
    }
  })

  it('gives the same hour the same weather every time', () => {
    expect(sampleWeek('2027-06-14')).toEqual(sampleWeek('2027-06-14'))
  })
})

describe('diurnalFraction', () => {
  it('is coldest at 05:00 and warmest at 15:00', () => {
    expect(diurnalFraction(5)).toBe(0)
    expect(diurnalFraction(15)).toBe(1)
  })

  it('warms through the morning and cools through the evening', () => {
    expect(diurnalFraction(10)).toBeGreaterThan(diurnalFraction(7))
    expect(diurnalFraction(21)).toBeLessThan(diurnalFraction(17))
  })
})
