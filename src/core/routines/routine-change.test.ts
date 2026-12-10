import { describe, expect, it } from 'vitest'
import type { RoutineChange } from '../intent/schema'
import {
  applyRoutineChange,
  describeRoutineChange,
  type RoutineSchedule,
  ruleOfSchedule,
  scheduleOfRule,
} from './routine-change'

const RIDE_HOME: RoutineSchedule = {
  days: ['mon', 'tue', 'wed', 'thu', 'fri'],
  time: '17:00',
  durationMin: 120,
}

function update(set: Partial<RoutineChange>): RoutineChange {
  return {
    action: 'update',
    days: null,
    removeDays: null,
    time: null,
    shiftMinutes: null,
    durationMin: null,
    ...set,
  }
}

function changed(current: RoutineSchedule, change: RoutineChange): RoutineSchedule {
  const result = applyRoutineChange(current, change)
  if (result.status !== 'changed') throw new Error(`expected a change, got ${result.problem}`)
  return result.after
}

describe('applyRoutineChange', () => {
  it('moves the ride an hour earlier', () => {
    expect(changed(RIDE_HOME, update({ shiftMinutes: -60 }))).toEqual({
      ...RIDE_HOME,
      time: '16:00',
    })
  })

  it('moves it 30 minutes later', () => {
    expect(changed(RIDE_HOME, update({ shiftMinutes: 30 })).time).toBe('17:30')
  })

  it('replaces the days for "only on Tuesdays and Fridays at 18:00"', () => {
    const after = changed(RIDE_HOME, update({ days: ['fri', 'tue'], time: '18:00' }))
    expect(after).toEqual({ days: ['tue', 'fri'], time: '18:00', durationMin: 120 })
  })

  it('removes a day for "no more on Fridays"', () => {
    expect(changed(RIDE_HOME, update({ removeDays: ['fri'] })).days).toEqual([
      'mon',
      'tue',
      'wed',
      'thu',
    ])
  })

  it('changes only the length for "takes 1 hour now"', () => {
    expect(changed(RIDE_HOME, update({ durationMin: 60 }))).toEqual({
      ...RIDE_HOME,
      durationMin: 60,
    })
  })

  it('lets a new time win over a shift said in the same breath', () => {
    expect(changed(RIDE_HOME, update({ time: '18:30', shiftMinutes: -60 })).time).toBe('18:30')
  })

  it('refuses a change that would leave no days', () => {
    const onlyFriday = { ...RIDE_HOME, days: ['fri' as const] }
    expect(applyRoutineChange(onlyFriday, update({ removeDays: ['fri'] }))).toEqual({
      status: 'invalid',
      problem: 'no_days_left',
    })
  })

  it('refuses a shift across midnight instead of wrapping to the next day', () => {
    const lateSwim = { ...RIDE_HOME, time: '23:30' }
    expect(applyRoutineChange(lateSwim, update({ shiftMinutes: 60 }))).toEqual({
      status: 'invalid',
      problem: 'crosses_midnight',
    })
    const earlySwim = { ...RIDE_HOME, time: '00:30' }
    expect(applyRoutineChange(earlySwim, update({ shiftMinutes: -60 }))).toMatchObject({
      problem: 'crosses_midnight',
    })
  })

  it('says when the change is already the routine', () => {
    expect(applyRoutineChange(RIDE_HOME, update({ time: '17:00' }))).toEqual({
      status: 'invalid',
      problem: 'unchanged',
    })
    expect(applyRoutineChange(RIDE_HOME, update({ removeDays: ['sat'] }))).toMatchObject({
      problem: 'unchanged',
    })
  })
})

describe('describeRoutineChange', () => {
  it('shows a new time after the old schedule', () => {
    expect(describeRoutineChange(RIDE_HOME, { ...RIDE_HOME, time: '16:00' })).toBe(
      'Mon–Fri 17:00 → 16:00',
    )
  })

  it('shows both schedules when the days and the time change', () => {
    const after = { days: ['tue', 'fri'] as const, time: '18:00', durationMin: 120 }
    expect(describeRoutineChange(RIDE_HOME, { ...after, days: [...after.days] })).toBe(
      'Mon–Fri 17:00 → Tue, Fri 18:00',
    )
  })

  it('shows the old days and the new schedule when only the days change', () => {
    const soccer = { ...RIDE_HOME, time: '09:00' }
    const after = { ...soccer, days: soccer.days.filter((day) => day !== 'fri') }
    expect(describeRoutineChange(soccer, after)).toBe('Mon–Fri → Mon–Thu 09:00')
  })

  it('shows a new length in minutes', () => {
    expect(describeRoutineChange(RIDE_HOME, { ...RIDE_HOME, durationMin: 60 })).toBe('120 → 60 min')
  })

  it('joins a schedule and a length change', () => {
    const after = { ...RIDE_HOME, time: '16:00', durationMin: 60 }
    expect(describeRoutineChange(RIDE_HOME, after)).toBe('Mon–Fri 17:00 → 16:00, 120 → 60 min')
  })
})

describe('schedules and rules', () => {
  it('round-trips a weekly rule', () => {
    const rule = 'FREQ=WEEKLY;BYDAY=TU,FR;BYHOUR=18;BYMINUTE=15'
    const schedule = scheduleOfRule(rule, 30)
    expect(schedule).toEqual({ days: ['tue', 'fri'], time: '18:15', durationMin: 30 })
    expect(ruleOfSchedule(schedule)).toBe(rule)
  })
})
