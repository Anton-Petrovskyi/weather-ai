import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import { isDaylightDuringHour, sunTimes } from './daylight'
import { nearestRegion } from './regions'

const LONDON = nearestRegion(51.5072, -0.1276)
const EDINBURGH = nearestRegion(55.9533, -3.1883)

function londonTime(local: string): DateTime {
  return DateTime.fromISO(local, { zone: 'Europe/London' })
}

describe('isDaylightDuringHour', () => {
  it('is light at midday in June in London', () => {
    expect(isDaylightDuringHour(LONDON, londonTime('2027-06-15T12:00'))).toBe(true)
  })

  it('is dark at 23:00 in June in London', () => {
    expect(isDaylightDuringHour(LONDON, londonTime('2027-06-15T23:00'))).toBe(false)
  })

  it('is dark at 17:00 in December in London', () => {
    expect(isDaylightDuringHour(LONDON, londonTime('2027-12-15T17:00'))).toBe(false)
  })
})

describe('sunTimes', () => {
  it('puts the London midsummer sunrise and sunset within 15 minutes of the almanac', () => {
    const { sunrise, sunset } = sunTimes(LONDON, londonTime('2027-06-21T12:00'))
    // Almanac: about 04:43 and 21:21 BST.
    expect(Math.abs(sunrise.diff(londonTime('2027-06-21T04:43'), 'minutes').minutes)).toBeLessThan(
      15,
    )
    expect(Math.abs(sunset.diff(londonTime('2027-06-21T21:21'), 'minutes').minutes)).toBeLessThan(
      15,
    )
  })

  it('sets later in Edinburgh than in London in June', () => {
    const day = londonTime('2027-06-15T12:00')
    expect(sunTimes(EDINBURGH, day).sunset > sunTimes(LONDON, day).sunset).toBe(true)
  })
})
