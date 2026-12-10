// Specs for alertTickFor: the first engine tick inside the 20–60 min heads-up window that is not
// in quiet hours (default 22:00–07:00).
import { describe, expect, it } from 'vitest'
import { alertTickFor } from './alert-tick'
import { DEFAULT_NOTIFY_PREFS } from './types'

function local(clock: string): string {
  return `2027-06-14T${clock}:00+01:00`
}

function tickFor(departClock: string, nowClock: string): string | null {
  return alertTickFor(local(departClock), local(nowClock), DEFAULT_NOTIFY_PREFS)
}

describe('alertTickFor', () => {
  it('waits for the window to open: 13:00 for a 14:00 start', () => {
    expect(tickFor('14:00', '08:00')).toBe(local('13:00'))
  })

  it('rounds up to the next quarter hour for an off-quarter start (17:50 → 16:50 → 17:00)', () => {
    expect(tickFor('17:50', '12:00')).toBe(local('17:00'))
  })

  it('is now when now is inside the window', () => {
    expect(tickFor('14:00', '13:10')).toBe(local('13:10'))
  })

  it('is null when the window has passed', () => {
    expect(tickFor('14:00', '13:41')).toBeNull()
    expect(tickFor('14:00', '14:15')).toBeNull()
  })

  it('skips ticks in quiet hours: 07:00 for a 07:30 start', () => {
    expect(tickFor('07:30', '05:00')).toBe(local('07:00'))
  })

  it('is null when quiet hours cover the whole window', () => {
    expect(tickFor('07:15', '05:00')).toBeNull()
  })
})
