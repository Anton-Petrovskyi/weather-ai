import { describe, expect, it } from 'vitest'
import { BUILT_IN_ACTIVITIES } from '../activities/built-ins'
import { londonIso } from '../activities/test-fixtures'
import {
  describeAlertSettings,
  describeDuration,
  describeNextOccurrence,
  describeRoute,
  describeSchedule,
  nextOccurrence,
  placeName,
} from './routine-summary'

const WEEKDAYS_17_45 = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=17;BYMINUTE=45'
const SHOREDITCH = { label: 'Shoreditch', kind: 'work' } as const
const CLAPHAM = { label: 'Clapham', kind: 'home' } as const
const BRIGHTON = { label: 'Brighton seafront', kind: 'public' } as const

describe('describeSchedule', () => {
  it('shows consecutive weekdays as a range with a zero-padded time', () => {
    expect(describeSchedule(WEEKDAYS_17_45)).toBe('Mon–Fri 17:45')
  })

  it('lists scattered days and pads an early-morning time', () => {
    expect(describeSchedule('FREQ=WEEKLY;BYDAY=MO,WE;BYHOUR=8;BYMINUTE=5')).toBe('Mon, Wed 08:05')
  })

  it('says "Every day" for all seven days', () => {
    const everyDay = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA,SU;BYHOUR=7;BYMINUTE=30'
    expect(describeSchedule(everyDay)).toBe('Every day 07:30')
  })
})

describe('describeDuration', () => {
  it('shows minutes', () => {
    expect(describeDuration(35)).toBe('35 min')
  })
})

describe('describeRoute', () => {
  it('names home and work by role with the area in brackets', () => {
    expect(describeRoute(SHOREDITCH, CLAPHAM)).toBe('Work (Shoreditch) → Home (Clapham)')
  })

  it('shows a single place for a routine with no end', () => {
    expect(describeRoute(CLAPHAM, null)).toBe('Home (Clapham)')
  })

  it('names other places by their label alone', () => {
    expect(placeName(BRIGHTON)).toBe('Brighton seafront')
  })
})

describe('nextOccurrence', () => {
  it('finds a departure later today', () => {
    const next = nextOccurrence(WEEKDAYS_17_45, londonIso('2027-06-15T09:00'))
    expect(next).toBe(londonIso('2027-06-15T17:45'))
  })

  it('skips the weekend after Friday’s ride has left', () => {
    const next = nextOccurrence(WEEKDAYS_17_45, londonIso('2027-06-18T18:00'))
    expect(next).toBe(londonIso('2027-06-21T17:45'))
  })

  it('finds the same weekday next week once this week’s only ride has left', () => {
    const mondaysOnly = 'FREQ=WEEKLY;BYDAY=MO;BYHOUR=8;BYMINUTE=0'
    const next = nextOccurrence(mondaysOnly, londonIso('2027-06-14T09:00'))
    expect(next).toBe(londonIso('2027-06-21T08:00'))
  })
})

describe('describeNextOccurrence', () => {
  it('shows the short day, date and time', () => {
    expect(describeNextOccurrence(londonIso('2027-06-15T17:45'))).toBe('Next: Tue 15 Jun 17:45')
  })
})

describe('describeAlertSettings', () => {
  it('lists the cycling limits and the warn level', () => {
    expect(describeAlertSettings(BUILT_IN_ACTIVITIES.cycling.defaults, 0.6)).toBe(
      'Counts as bad: rain chance over 30%, below 2°C, wind over 20 mph · Heads-up if rain is ≥ 60% likely during the trip',
    )
  })

  it('mentions daylight when the activity needs it', () => {
    expect(describeAlertSettings(BUILT_IN_ACTIVITIES.beach.defaults, 0.7)).toBe(
      'Counts as bad: rain chance over 20%, below 17°C, wind over 15 mph, after dark · Heads-up if rain is ≥ 70% likely during the trip',
    )
  })

  it('leaves out temperature and wind limits that never block anything', () => {
    expect(describeAlertSettings(BUILT_IN_ACTIVITIES.umbrella.defaults, 0.6)).toBe(
      'Counts as bad: rain chance over 40% · Heads-up if rain is ≥ 60% likely during the trip',
    )
  })
})
