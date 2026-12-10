import { describe, expect, it } from 'vitest'
import {
  formatLocalDateTime,
  formatLocalDay,
  formatLondonClock,
  formatLondonDateTime,
  formatLondonDay,
  formatLondonTime,
  londonDateOf,
  toLocalDateTime,
} from './format-time'

describe('format-time', () => {
  it('shows weekday and time in London', () => {
    expect(formatLondonTime('2027-06-15T17:45:00+01:00')).toBe('Tue 17:45')
  })

  it('converts a UTC instant to British Summer Time', () => {
    expect(formatLondonClock('2027-06-15T16:45:00Z')).toBe('17:45')
  })

  it('uses GMT in winter', () => {
    expect(formatLondonClock('2027-01-12T08:05:00Z')).toBe('08:05')
  })

  it('shows weekday, day, month and time', () => {
    expect(formatLondonDateTime('2027-06-14T08:00:00+01:00')).toBe('Mon 14 Jun 08:00')
  })

  it('names the London day for the Today heading, even late in the UTC evening', () => {
    expect(formatLondonDay('2027-06-15T23:30:00Z')).toBe('Wed 16 Jun')
  })

  it('takes the London calendar date, not the UTC one', () => {
    expect(londonDateOf('2027-06-14T23:30:00Z')).toBe('2027-06-15')
  })

  it('builds the jumpClock local date-time', () => {
    expect(toLocalDateTime('2027-06-15', '16:00')).toBe('2027-06-15T16:00')
  })
})

describe('local wall-clock formatting (weather editor)', () => {
  it('names a calendar date without shifting it', () => {
    expect(formatLocalDay('2027-06-15')).toBe('Tue 15 Jun')
  })

  it('shows a wall-clock time as day and time', () => {
    expect(formatLocalDateTime('2027-06-15T23:00')).toBe('Tue 15 Jun 23:00')
  })
})
