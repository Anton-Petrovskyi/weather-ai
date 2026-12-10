import { describe, expect, it } from 'vitest'
import { type AskedQuestion, type SuggestRoutineInput, suggestRoutine } from './suggest-routine'

const MONDAY = '2027-06-14'
const TUESDAY = '2027-06-15'
const WORK = 'place-shoreditch'
const HOME = 'place-clapham'

/** "Can I cycle home at 5?" asked on a date: Work → Home at 17:00. */
function rideHomeQuestion(date: string, set: Partial<AskedQuestion> = {}): AskedQuestion {
  const weekday = date === MONDAY ? 'mon' : date === TUESDAY ? 'tue' : 'sat'
  return {
    activityKey: 'cycling',
    startPlaceId: WORK,
    endPlaceId: HOME,
    targetTime: '17:00',
    weekday,
    date,
    askedOn: date,
    offered: false,
    ...set,
  }
}

function input(set: Partial<SuggestRoutineInput> = {}): SuggestRoutineInput {
  return {
    question: rideHomeQuestion(TUESDAY),
    earlier: [],
    routines: [],
    dismissals: [],
    now: `${TUESDAY}T15:00:00+01:00`,
    commuteLike: true,
    durationMin: 30,
    ...set,
  }
}

describe('suggestRoutine', () => {
  it('makes a soft offer for a first question: Mon–Fri for a weekday commute', () => {
    expect(suggestRoutine(input({ question: rideHomeQuestion(MONDAY) }))).toEqual({
      strength: 'soft',
      activityKey: 'cycling',
      askedDays: ['mon'],
      days: ['mon', 'tue', 'wed', 'thu', 'fri'],
      time: '17:00',
      durationMin: 30,
      startPlaceId: WORK,
      endPlaceId: HOME,
    })
  })

  it('offers just the weekday asked about for an activity that is not a commute', () => {
    const swim = rideHomeQuestion(MONDAY, { activityKey: 'custom:user-sam:swimming' })
    const suggestion = suggestRoutine(input({ question: swim, commuteLike: false }))
    expect(suggestion?.days).toEqual(['mon'])
  })

  it('makes a strong offer when asked on two different days at about the same time', () => {
    const suggestion = suggestRoutine(
      input({ earlier: [rideHomeQuestion(MONDAY, { targetTime: '17:30', offered: true })] }),
    )
    expect(suggestion).toMatchObject({
      strength: 'strong',
      askedDays: ['mon', 'tue'],
      days: ['mon', 'tue', 'wed', 'thu', 'fri'],
      time: '17:15',
    })
  })

  it('keeps only the asked days when one of them is a weekend day', () => {
    const saturday = rideHomeQuestion('2027-06-19', { offered: true })
    const suggestion = suggestRoutine(input({ earlier: [saturday] }))
    expect(suggestion).toMatchObject({ strength: 'strong', days: ['tue', 'sat'] })
  })

  it('treats times two hours apart as different questions', () => {
    const morning = rideHomeQuestion(MONDAY, { targetTime: '15:00', offered: true })
    expect(suggestRoutine(input({ earlier: [morning] }))?.strength).toBe('soft')
  })

  it('treats another start place as a different question, but an unknown one as the same', () => {
    const fromHome = rideHomeQuestion(MONDAY, { startPlaceId: HOME, offered: true })
    expect(suggestRoutine(input({ earlier: [fromHome] }))?.strength).toBe('soft')
    const unknown = rideHomeQuestion(MONDAY, { startPlaceId: null, offered: true })
    expect(suggestRoutine(input({ earlier: [unknown] }))?.strength).toBe('strong')
  })

  it('offers nothing when a routine already covers that activity and time', () => {
    const rideHome = { activityId: 'cycling', days: ['tue' as const], time: '17:45' }
    expect(suggestRoutine(input({ routines: [rideHome] }))).toBeNull()
  })

  it('still offers when the routine is on other days or at another time', () => {
    const weekendRide = { activityId: 'cycling', days: ['sat' as const], time: '17:00' }
    const morningRide = { activityId: 'cycling', days: ['tue' as const], time: '08:00' }
    expect(suggestRoutine(input({ routines: [weekendRide, morningRide] }))).not.toBeNull()
  })

  it('offers at most once a day per activity, counting the day it was asked', () => {
    const earlierToday = rideHomeQuestion(TUESDAY, { targetTime: '08:00', offered: true })
    expect(suggestRoutine(input({ earlier: [earlierToday] }))).toBeNull()
    const askedTodayAboutFriday = rideHomeQuestion('2027-06-18', {
      weekday: 'fri',
      askedOn: TUESDAY,
      targetTime: '08:00',
      offered: true,
    })
    expect(suggestRoutine(input({ earlier: [askedTodayAboutFriday] }))).toBeNull()
  })

  it('stays quiet for 7 days after "Not now", then offers again', () => {
    const snooze = {
      activityKey: 'cycling',
      kind: 'snooze',
      until: '2027-06-21T15:00:00+01:00',
    } as const
    expect(suggestRoutine(input({ dismissals: [snooze] }))).toBeNull()
    const weekLater = rideHomeQuestion('2027-06-22', { weekday: 'tue', askedOn: '2027-06-22' })
    const later = input({
      question: weekLater,
      dismissals: [snooze],
      now: '2027-06-22T15:00:00+01:00',
    })
    expect(suggestRoutine(later)).not.toBeNull()
  })

  it('never offers again after "Don\'t ask about cycling"', () => {
    const never = { activityKey: 'cycling', kind: 'never', until: null } as const
    expect(suggestRoutine(input({ dismissals: [never] }))).toBeNull()
  })

  it('keeps dismissals to their own activity', () => {
    const never = { activityKey: 'umbrella', kind: 'never', until: null } as const
    expect(suggestRoutine(input({ dismissals: [never] }))).not.toBeNull()
  })
})
