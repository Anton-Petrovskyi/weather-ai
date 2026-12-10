import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import type { ForecastHour } from '@/core/weather/types'
import { aggregateDay } from './aggregate-days'
import { baselineHours } from './baseline'
import { applyHourFields } from './overlays'
import { nearestRegion } from './regions'

const SEED = 42
const LONDON = nearestRegion(51.5072, -0.1276)
const ONE_MM = { rainMm: 1 }

function londonMidnight(date: string): DateTime {
  return DateTime.fromISO(date, { zone: 'Europe/London' })
}

/** Every hour of the local day with exactly 1 mm of rain, so the daily sum counts the hours. */
function oneMillimetreHours(date: string): ForecastHour[] {
  const from = londonMidnight(date)
  return baselineHours(SEED, LONDON, from, from.plus({ days: 1 })).map((hour) =>
    applyHourFields(hour, ONE_MM),
  )
}

describe('aggregateDay', () => {
  it.each([
    { date: '2027-06-15', label: 'an ordinary day', hourCount: 24 },
    { date: '2027-03-28', label: 'the spring-forward day', hourCount: 23 },
    { date: '2027-10-31', label: 'the autumn fall-back day', hourCount: 25 },
  ])('aggregates $hourCount hours on $label', ({ date, hourCount }) => {
    const day = aggregateDay(oneMillimetreHours(date), LONDON, londonMidnight(date))
    expect(day.rainMm).toBe(hourCount)
  })

  it('takes min and max temperature, the wettest hour and the windiest hour', () => {
    const hours = oneMillimetreHours('2027-06-15')
    const day = aggregateDay(hours, LONDON, londonMidnight('2027-06-15'))
    expect(day.minTempC).toBe(Math.min(...hours.map((hour) => hour.tempC)))
    expect(day.maxTempC).toBe(Math.max(...hours.map((hour) => hour.tempC)))
    expect(day.rainProb).toBe(Math.max(...hours.map((hour) => hour.rainProb)))
    expect(day.maxGustMph).toBe(Math.max(...hours.map((hour) => hour.gustMph)))
  })

  it('ignores hours from other days', () => {
    const hours = [...oneMillimetreHours('2027-06-14'), ...oneMillimetreHours('2027-06-15')]
    expect(aggregateDay(hours, LONDON, londonMidnight('2027-06-15')).rainMm).toBe(24)
  })
})
