import { describe, expect, it } from 'vitest'
import { londonIso, windowOf } from '../activities/test-fixtures'
import { resolveTripTime, type Trip } from './trip-time'

// Sam's ride home on Tuesday 15 June 2027: 17:00, 35 minutes; asked at 16:00.
const RIDE_HOME: Trip = { departAt: londonIso('2027-06-15T17:00'), durationMin: 35 }
const NOW = londonIso('2027-06-15T16:00')

describe('resolveTripTime', () => {
  it('is the trip as planned when no time is given', () => {
    const resolved = resolveTripTime(null, RIDE_HOME, NOW)
    expect(resolved?.window).toEqual(windowOf('2027-06-15T17:00', '2027-06-15T17:35'))
    expect(resolved?.label).toBe('today at 17:00')
  })

  it('leaves 30 minutes earlier for "earlier"', () => {
    const resolved = resolveTripTime('a bit earlier', RIDE_HOME, NOW)
    expect(resolved?.window).toEqual(windowOf('2027-06-15T16:30', '2027-06-15T17:05'))
    expect(resolved?.label).toBe('today at 16:30 (30 min earlier)')
  })

  it('never leaves before now', () => {
    const resolved = resolveTripTime('earlier', RIDE_HOME, londonIso('2027-06-15T16:45'))
    expect(resolved?.window.start).toBe(londonIso('2027-06-15T16:45'))
  })

  it('leaves 30 minutes later for "later"', () => {
    expect(resolveTripTime('later', RIDE_HOME, NOW)?.label).toBe('today at 17:30 (30 min later)')
  })

  it('takes a clock time as the new departure, for the length of the trip', () => {
    const resolved = resolveTripTime('at 16:30', RIDE_HOME, NOW)
    expect(resolved?.window).toEqual(windowOf('2027-06-15T16:30', '2027-06-15T17:05'))
    expect(resolved?.label).toBe('today at 16:30')
  })

  it('leaves a day or a part of the day to the usual rules', () => {
    expect(resolveTripTime('tomorrow', RIDE_HOME, NOW)).toBeNull()
    expect(resolveTripTime('Saturday afternoon', RIDE_HOME, NOW)).toBeNull()
  })
})
