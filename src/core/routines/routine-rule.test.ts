import { describe, expect, it } from 'vitest'
import { londonIso } from '../activities/test-fixtures'
import {
  departureOn,
  formatWeeklyRule,
  nextOccurrences,
  parseWeeklyRule,
  type WeeklyRule,
} from './routine-rule'

const WEEKDAYS_8_15 = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=8;BYMINUTE=15'
const EVERY_DAY_8_15 = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA,SU;BYHOUR=8;BYMINUTE=15'

describe('formatWeeklyRule', () => {
  it('writes days in calendar order whatever order they came in', () => {
    const rule = formatWeeklyRule({ days: ['tue', 'mon'], hour: 17, minute: 45 })
    expect(rule).toBe('FREQ=WEEKLY;BYDAY=MO,TU;BYHOUR=17;BYMINUTE=45')
  })
})

describe('parseWeeklyRule', () => {
  it('reads back what formatWeeklyRule wrote', () => {
    const rule: WeeklyRule = { days: ['mon', 'wed', 'fri'], hour: 8, minute: 15 }
    expect(parseWeeklyRule(formatWeeklyRule(rule))).toEqual(rule)
  })

  it('refuses rules it does not understand', () => {
    expect(() => parseWeeklyRule('FREQ=DAILY;BYHOUR=8')).toThrow('Unsupported routine rule')
    expect(() => parseWeeklyRule('FREQ=WEEKLY;BYDAY=XX;BYHOUR=8')).toThrow("Unknown day 'XX'")
    expect(() => parseWeeklyRule('FREQ=WEEKLY;BYDAY=MO')).toThrow('bad time')
  })
})

describe('nextOccurrences', () => {
  it('lists the weekday rides in a week, skipping the weekend', () => {
    const rides = nextOccurrences(
      WEEKDAYS_8_15,
      londonIso('2026-12-10T00:00'),
      londonIso('2026-12-17T00:00'),
    )
    expect(rides).toEqual([
      londonIso('2026-12-10T08:15'),
      londonIso('2026-12-11T08:15'),
      londonIso('2026-12-14T08:15'),
      londonIso('2026-12-15T08:15'),
      londonIso('2026-12-16T08:15'),
    ])
  })

  it('includes a ride exactly at "from" and leaves out one exactly at "to"', () => {
    const from = londonIso('2026-12-10T08:15')
    const to = londonIso('2026-12-11T08:15')
    expect(nextOccurrences(WEEKDAYS_8_15, from, to)).toEqual([from])
  })

  it('leaves out a ride that already left today', () => {
    const rides = nextOccurrences(
      WEEKDAYS_8_15,
      londonIso('2026-12-10T09:00'),
      londonIso('2026-12-11T09:00'),
    )
    expect(rides).toEqual([londonIso('2026-12-11T08:15')])
  })

  it('keeps the 08:15 wall-clock time across the spring clock change', () => {
    const rides = nextOccurrences(
      EVERY_DAY_8_15,
      '2027-03-27T00:00:00+00:00',
      '2027-03-30T00:00:00+01:00',
    )
    expect(rides).toEqual([
      '2027-03-27T08:15:00+00:00',
      '2027-03-28T08:15:00+01:00',
      '2027-03-29T08:15:00+01:00',
    ])
  })
})

describe('departureOn', () => {
  it("gives the rule's London time on that date, in summer time too", () => {
    expect(departureOn(WEEKDAYS_8_15, '2027-06-15')).toBe(londonIso('2027-06-15T08:15'))
  })
})
