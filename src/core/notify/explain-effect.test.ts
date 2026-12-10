// Specs for explainEffect, told through Sam's swim: Mon 2027-06-14, 14:00–16:00 at the lido,
// and a weather event 11:00–16:00. The heads-up window is 13:00–13:40 (60 to 20 min before).
import { describe, expect, it } from 'vitest'
import { GENERIC_DEFAULTS } from '../activities/generic'
import type { ScoreResult } from '../activities/types'
import { type EffectInput, explainEffect } from './explain-effect'
import { DEFAULT_NOTIFY_PREFS, type SentNotification } from './types'

const SWIM = '2027-06-14T14:00:00+01:00'
const SWIM_MINUTES = 120

function local(clock: string): string {
  return `2027-06-14T${clock}:00+01:00`
}

interface ScoreOptions {
  risk?: number
  maxRainProb?: number
  peakRainMm?: number
}

function aScore({ risk = 0.7, maxRainProb = risk, peakRainMm = 1 }: ScoreOptions): ScoreResult {
  return {
    activityId: 'custom:user-sam:swimming',
    verdict: risk > 0.3 ? 'bad' : 'good',
    confidence: 'high',
    horizon: 'hourly',
    window: { start: SWIM, end: local('16:00') },
    risk,
    reasons: [],
    numbers: { rainRisk: risk, maxRainProb, peakRainMm },
    times: {},
  }
}

function sent(kind: SentNotification['kind'], risk: number): SentNotification {
  return { kind, risk, createdAt: local('13:00') }
}

interface Situation extends ScoreOptions {
  now?: string
  active?: boolean
  departAt?: string
  event?: [string, string]
  forOccurrence?: SentNotification[]
  warningsSentToday?: number
}

function explain(situation: Situation = {}) {
  const now = situation.now ?? local('12:30')
  const [from, to] = situation.event ?? [local('11:00'), local('16:00')]
  const input: EffectInput = {
    watch: {
      userId: 'user-sam',
      routineId: 'routine-swim',
      activityId: 'custom:user-sam:swimming',
      active: situation.active ?? true,
      occurrenceStart: situation.departAt ?? SWIM,
    },
    latest: { forecastIssuedAt: local('13:00'), score: aScore(situation) },
    history: {
      forOccurrence: situation.forOccurrence ?? [],
      warningsSentToday: situation.warningsSentToday ?? 0,
    },
    prefs: DEFAULT_NOTIFY_PREFS,
    thresholds: GENERIC_DEFAULTS,
    durationMin: SWIM_MINUTES,
    event: { start: from, end: to },
    now,
  }
  return explainEffect(input)
}

describe('explainEffect', () => {
  describe('alert', () => {
    it('alerts at the first tick of the heads-up window (13:00 for a 14:00 swim)', () => {
      expect(explain({ risk: 0.7 })).toEqual({
        outcome: 'alert',
        kind: 'warn',
        at: local('13:00'),
        risk: 0.7,
      })
    })

    it('alerts at once when now is already inside the window (saving ticks at once)', () => {
      expect(explain({ now: local('13:10') })).toMatchObject({
        outcome: 'alert',
        at: local('13:10'),
      })
    })

    it('sends an all-clear when the risk drops after a warning', () => {
      const effect = explain({ risk: 0.1, forOccurrence: [sent('warn', 0.7)] })
      expect(effect).toMatchObject({ outcome: 'alert', kind: 'all_clear' })
    })
  })

  describe('quiet', () => {
    function reasonOf(situation: Situation) {
      const effect = explain(situation)
      if (effect.outcome !== 'quiet') throw new Error(`expected quiet, got ${effect.kind}`)
      return { code: effect.code, reason: effect.reason }
    }

    it('is not affected by an event that ends before the swim', () => {
      expect(reasonOf({ event: [local('08:00'), local('11:00')] })).toEqual({
        code: 'not_affected',
        reason: 'not affected (event ends 11:00)',
      })
    })

    it('is not affected by an event that starts after the swim', () => {
      expect(reasonOf({ event: [local('16:15'), local('17:00')] })).toEqual({
        code: 'not_affected',
        reason: 'not affected (event starts 16:15)',
      })
    })

    it('counts a short shower in an hour the swim uses (the forecast is hourly)', () => {
      expect(explain({ event: [local('15:30'), local('15:45')] }).outcome).toBe('alert')
    })

    it('says the routine is paused, before any timing reason', () => {
      expect(reasonOf({ active: false, now: local('14:15') })).toEqual({
        code: 'paused',
        reason: 'routine paused',
      })
    })

    it('says the swim already started', () => {
      expect(reasonOf({ now: local('14:15'), risk: 0 })).toEqual({
        code: 'too_late',
        reason: 'already started (now 14:15)',
      })
    })

    it('says it is too late for a heads-up 15 min before', () => {
      expect(reasonOf({ now: local('13:45') })).toEqual({
        code: 'too_late',
        reason: 'too late for a heads-up (now 13:45; it comes 20–60 min before)',
      })
    })

    it('explains that a rain chance with 0 mm/h is no rain at all', () => {
      expect(reasonOf({ risk: 0, maxRainProb: 0.33, peakRainMm: 0 })).toEqual({
        code: 'no_counted_rain',
        reason: '0 mm/h means no rain falls (needs ≥ 0.2 mm/h)',
      })
    })

    it('explains that drizzle under the tolerance does not count', () => {
      expect(reasonOf({ risk: 0, maxRainProb: 0.8, peakRainMm: 0.1 })).toMatchObject({
        code: 'no_counted_rain',
        reason: '0.1 mm/h is too light to count as rain (needs ≥ 0.2 mm/h)',
      })
    })

    it('says the rain chance is below the alert level', () => {
      expect(reasonOf({ risk: 0.33 })).toEqual({
        code: 'below_alert_level',
        reason: 'rain 33% is below your 60% alert level',
      })
    })

    it('says it already warned when nothing changed enough', () => {
      expect(reasonOf({ risk: 0.75, forOccurrence: [sent('warn', 0.7)] })).toEqual({
        code: 'already_warned',
        reason: 'already warned; nothing changed enough for an update',
      })
    })

    it('says the daily cap of warnings is reached', () => {
      expect(reasonOf({ warningsSentToday: 2 })).toEqual({
        code: 'daily_cap',
        reason: 'daily cap of 2 warnings reached',
      })
    })

    it('says the one update was already used', () => {
      const forOccurrence = [sent('warn', 0.7), sent('all_clear', 0.1), sent('update', 0.7)]
      expect(reasonOf({ risk: 0.95, forOccurrence })).toEqual({
        code: 'update_limit',
        reason: 'the one update for this occurrence was already sent',
      })
    })

    it('says quiet hours cover the whole heads-up window of an early start', () => {
      const departAt = '2027-06-14T07:15:00+01:00'
      expect(
        reasonOf({ departAt, now: '2027-06-14T05:00:00+01:00', event: [departAt, local('09:00')] }),
      ).toEqual({
        code: 'quiet_hours',
        reason: 'quiet hours cover the whole heads-up window',
      })
    })
  })
})
