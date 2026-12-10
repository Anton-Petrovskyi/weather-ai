import { describe, expect, it } from 'vitest'
import type { ResolvedTime } from '../time/resolve'
import { questionTimeOf } from './question-time'

function asked(start: string, granularity: ResolvedTime['granularity']): ResolvedTime {
  return { window: { start, end: start }, label: '', granularity }
}

describe('questionTimeOf', () => {
  it('rounds a clock time to the quarter hour, with its weekday and date', () => {
    expect(questionTimeOf(asked('2027-06-14T15:10:00+01:00', 'hour'))).toEqual({
      targetTime: '15:15',
      weekday: 'mon',
      date: '2027-06-14',
    })
  })

  it('takes the start of a day part: morning 08:00, afternoon 13:00, evening 18:00', () => {
    expect(questionTimeOf(asked('2027-06-14T07:00:00+01:00', 'part_of_day')).targetTime).toBe(
      '08:00',
    )
    expect(questionTimeOf(asked('2027-06-14T12:00:00+01:00', 'part_of_day')).targetTime).toBe(
      '13:00',
    )
    expect(questionTimeOf(asked('2027-06-14T18:00:00+01:00', 'part_of_day')).targetTime).toBe(
      '18:00',
    )
  })

  it('uses 08:00 for a whole day', () => {
    expect(questionTimeOf(asked('2027-06-15T07:00:00+01:00', 'day'))).toMatchObject({
      targetTime: '08:00',
      weekday: 'tue',
    })
  })
})
