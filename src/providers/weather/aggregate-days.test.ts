import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import { localHourOf } from '@/core/time/local-time'
import type { ForecastHour } from '@/core/weather/types'
import { aggregateDay, DAYTIME_END_HOUR, DAYTIME_START_HOUR } from './aggregate-days'
import { baselineHours } from './baseline'
import { applyHourFields } from './overlays'
import { nearestRegion } from './regions'

const SEED = 42
const LONDON = nearestRegion(51.5072, -0.1276)
const ONE_MM = { rainMm: 1 }
const DAYTIME_HOUR_COUNT = DAYTIME_END_HOUR - DAYTIME_START_HOUR
const CALM = { windMph: 6, gustMph: 10 }
const BREEZY = { windMph: 22, gustMph: 35 }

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

function isDaytime(hour: ForecastHour): boolean {
  const localHour = localHourOf(hour.time)
  return localHour >= DAYTIME_START_HOUR && localHour < DAYTIME_END_HOUR
}

/** A calm day with breezy hours before 07:00 and from 21:00, like a coastal night. */
function calmDayBreezyNight(date: string): ForecastHour[] {
  return oneMillimetreHours(date).map((hour) =>
    applyHourFields(hour, isDaytime(hour) ? CALM : BREEZY),
  )
}

describe('aggregateDay', () => {
  it.each([
    { date: '2027-06-15', label: 'an ordinary day', hourCount: 24 },
    { date: '2027-03-28', label: 'the spring-forward day', hourCount: 23 },
    { date: '2027-10-31', label: 'the autumn fall-back day', hourCount: 25 },
  ])('sums only the daytime hours on $label ($hourCount hours in all)', ({ date, hourCount }) => {
    const hours = oneMillimetreHours(date)
    expect(hours).toHaveLength(hourCount)
    const day = aggregateDay(hours, LONDON, londonMidnight(date))
    expect(day.rainMm).toBe(DAYTIME_HOUR_COUNT)
  })

  it('ignores breezy night hours in the daily wind', () => {
    const day = aggregateDay(calmDayBreezyNight('2027-06-15'), LONDON, londonMidnight('2027-06-15'))
    expect(day.maxWindMph).toBe(CALM.windMph)
    expect(day.maxGustMph).toBe(CALM.gustMph)
  })

  it('takes whole-day temperatures and the wettest daytime hour', () => {
    const hours = oneMillimetreHours('2027-06-15')
    const daytime = hours.filter(isDaytime)
    const day = aggregateDay(hours, LONDON, londonMidnight('2027-06-15'))
    expect(day.minTempC).toBe(Math.min(...hours.map((hour) => hour.tempC)))
    expect(day.maxTempC).toBe(Math.max(...hours.map((hour) => hour.tempC)))
    expect(day.rainProb).toBe(Math.max(...daytime.map((hour) => hour.rainProb)))
  })

  it('ignores hours from other days', () => {
    const hours = [...oneMillimetreHours('2027-06-14'), ...oneMillimetreHours('2027-06-15')]
    expect(aggregateDay(hours, LONDON, londonMidnight('2027-06-15')).rainMm).toBe(
      DAYTIME_HOUR_COUNT,
    )
  })
})
