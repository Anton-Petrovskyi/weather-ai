import { describe, expect, it } from 'vitest'
import { londonIso, windowOf } from '../activities/test-fixtures'
import type { ScoreResult } from '../activities/types'
import { describeDeparted, describeOutlook, occurrenceStatus } from './today-status'

const DEPART = londonIso('2027-06-15T17:45')
const CYCLING = 'Cycling commute'

function statusAt(localNow: string, lastSentKind: 'warn' | 'update' | 'all_clear' | null) {
  return occurrenceStatus({ departAt: DEPART, now: londonIso(localNow), lastSentKind })
}

function aScore(
  risk: number,
  times: Record<string, string> = {},
  activityId = 'cycling',
): ScoreResult {
  return {
    activityId,
    verdict: 'good',
    confidence: 'high',
    horizon: 'hourly',
    window: windowOf('2027-06-15T17:00', '2027-06-15T19:00'),
    risk,
    reasons: [],
    numbers: { rainRisk: risk },
    times,
  }
}

describe('occurrenceStatus', () => {
  it('is watching before anything was sent', () => {
    expect(statusAt('2027-06-15T14:00', null)).toBe('watching')
  })

  it('is heads-up sent after a warning or an update', () => {
    expect(statusAt('2027-06-15T16:00', 'warn')).toBe('heads_up_sent')
    expect(statusAt('2027-06-15T16:00', 'update')).toBe('heads_up_sent')
  })

  it('is all clear after an all-clear', () => {
    expect(statusAt('2027-06-15T16:00', 'all_clear')).toBe('all_clear')
  })

  it('is done once the departure time has come', () => {
    expect(statusAt('2027-06-15T17:45', 'warn')).toBe('done')
  })
})

describe('describeOutlook', () => {
  it('says rain is likely during the ride when it is falling as Sam sets off', () => {
    const score = aScore(0.88, { rainStartsAt: DEPART })
    expect(describeOutlook(score, DEPART, CYCLING)).toBe('Rain likely during the ride (~90%)')
  })

  it("names the user's own activity when rain is falling as it starts", () => {
    const swim = aScore(0.82, { rainStartsAt: DEPART }, 'custom:user-sam:swimming')
    expect(describeOutlook(swim, DEPART, 'Swimming')).toBe('Rain likely during your swim (~80%)')
    const soccer = aScore(0.82, { rainStartsAt: DEPART }, 'custom:user-sam:soccer')
    expect(describeOutlook(soccer, DEPART, 'Soccer')).toBe('Rain likely during your soccer (~80%)')
  })

  it('names the start time when the rain starts after departure', () => {
    const score = aScore(0.66, { rainStartsAt: londonIso('2027-06-15T18:15') })
    expect(describeOutlook(score, DEPART, CYCLING)).toContain('Rain from 18:15 (~70%)')
  })

  it('says possible rain without a start time', () => {
    expect(describeOutlook(aScore(0.4), DEPART, CYCLING)).toBe('Rain possible (~40%)')
  })

  it('says dry with the chance when it is low but not zero', () => {
    expect(describeOutlook(aScore(0.2), DEPART, CYCLING)).toBe('Looks dry (~20%)')
  })

  it('says just "Looks dry" when the chance rounds to 0%', () => {
    expect(describeOutlook(aScore(0.03), DEPART, CYCLING)).toBe('Looks dry')
  })
})

describe('describeDeparted', () => {
  it('names the departure time', () => {
    expect(describeDeparted(DEPART)).toBe('Set off at 17:45')
  })
})
