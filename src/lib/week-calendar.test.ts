import { describe, expect, it } from 'vitest'
import {
  addDays,
  hourIndexOf,
  isCalendarDate,
  localDateTimeAt,
  localDateTimeAtSlot,
  slotIndexOf,
  wallClockHoursBetween,
  wallClockMinutesBetween,
  weekDates,
  weekLabel,
  weekMinuteOf,
  weekStartOf,
} from './week-calendar'

describe('week-calendar', () => {
  it('starts the week on Monday', () => {
    expect(weekStartOf('2027-06-14')).toBe('2027-06-14')
    expect(weekStartOf('2027-06-17')).toBe('2027-06-14')
    expect(weekStartOf('2027-06-20')).toBe('2027-06-14')
  })

  it('lists the seven dates across a month end', () => {
    expect(weekDates('2027-06-28')).toEqual([
      '2027-06-28',
      '2027-06-29',
      '2027-06-30',
      '2027-07-01',
      '2027-07-02',
      '2027-07-03',
      '2027-07-04',
    ])
  })

  it('labels the week like a calendar app', () => {
    expect(weekLabel('2027-06-14')).toBe('14–20 Jun 2027')
    expect(weekLabel('2027-06-28')).toBe('28 Jun – 4 Jul 2027')
    expect(weekLabel('2027-12-27')).toBe('27 Dec 2027 – 2 Jan 2028')
  })

  it('moves days forwards and backwards', () => {
    expect(addDays('2027-06-14', -7)).toBe('2027-06-07')
    expect(addDays('2027-06-30', 1)).toBe('2027-07-01')
  })

  it('maps local times to week positions and back', () => {
    expect(weekMinuteOf('2027-06-14', '2027-06-15T16:15')).toBe(24 * 60 + 16 * 60 + 15)
    expect(hourIndexOf('2027-06-14', '2027-06-15T16:15')).toBe(40)
    expect(localDateTimeAt('2027-06-14', 40)).toBe('2027-06-15T16:00')
    expect(localDateTimeAt('2027-06-14', 168)).toBe('2027-06-21T00:00')
    expect(localDateTimeAt('2027-06-14', -1)).toBe('2027-06-13T23:00')
  })

  it('maps local times to quarter-hour slots and back', () => {
    expect(slotIndexOf('2027-06-14', '2027-06-15T16:45')).toBe(24 * 4 + 16 * 4 + 3)
    expect(localDateTimeAtSlot('2027-06-14', 24 * 4 + 16 * 4 + 3)).toBe('2027-06-15T16:45')
    expect(localDateTimeAtSlot('2027-06-14', 7 * 96)).toBe('2027-06-21T00:00')
    expect(localDateTimeAtSlot('2027-06-14', -1)).toBe('2027-06-13T23:45')
  })

  it('counts wall-clock minutes', () => {
    expect(wallClockMinutesBetween('2027-06-15T16:45', '2027-06-15T18:15')).toBe(90)
  })

  it('counts wall-clock hours, also across a DST change', () => {
    expect(wallClockHoursBetween('2027-06-15T22:00', '2027-06-16T06:00')).toBe(8)
    expect(wallClockHoursBetween('2027-03-28T00:00', '2027-03-28T03:00')).toBe(3)
  })

  it('accepts only real calendar dates', () => {
    expect(isCalendarDate('2027-02-28')).toBe(true)
    expect(isCalendarDate('2027-02-30')).toBe(false)
    expect(isCalendarDate('15/06/2027')).toBe(false)
  })
})
