// Specs for shouldNotify, told through Sam's ride home: Tue 2027-06-15, sets off 17:45 London
// time, the engine ticks at 17:00 (45 min ahead) with a forecast issued at 15:00 (all defaults
// below).
import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import type { ScoreResult } from '../activities/types'
import type { NotificationKind } from './dedup-key'
import {
  DEFAULT_NOTIFY_PREFS,
  type LatestScore,
  type NotifyDecision,
  type NotifyHistory,
  type NotifyPrefs,
  type SentNotification,
  type SkipCode,
  shouldNotify,
  type Watch,
} from './should-notify'

const RIDE_HOME = '2027-06-15T17:45:00+01:00'
const TICK = '2027-06-15T17:00:00+01:00'
const FORECAST_ISSUED = '2027-06-15T15:00:00+01:00'
const RAIN_AT_1730 = '2027-06-15T17:30:00+01:00'

function aWatch(overrides: Partial<Watch> = {}): Watch {
  return {
    userId: 'user-sam',
    routineId: 'ride-home',
    activityId: 'cycling',
    active: true,
    occurrenceStart: RIDE_HOME,
    ...overrides,
  }
}

interface LatestScoreOptions {
  risk?: number
  horizon?: ScoreResult['horizon']
  rainStartsAt?: string
  forecastIssuedAt?: string
}

function aLatestScore(options: LatestScoreOptions = {}): LatestScore {
  const risk = options.risk ?? 0.7
  const rainStartsAt = options.rainStartsAt ?? RAIN_AT_1730
  return {
    forecastIssuedAt: options.forecastIssuedAt ?? FORECAST_ISSUED,
    score: {
      activityId: 'cycling',
      verdict: risk >= 0.6 ? 'bad' : 'good',
      confidence: 'high',
      horizon: options.horizon ?? 'hourly',
      window: { start: RIDE_HOME, end: '2027-06-15T18:30:00+01:00' },
      risk,
      reasons: risk >= 0.6 ? ['rain_likely'] : ['dry'],
      numbers: { rainRisk: risk },
      times: { rainStartsAt },
    },
  }
}

function aSent(
  kind: NotificationKind,
  risk: number,
  rainStartsAt = RAIN_AT_1730,
): SentNotification {
  return { kind, risk, rainStartsAt, createdAt: '2027-06-15T16:00:00+01:00' }
}

/** Warnings sent today default to the ones in this occurrence's history. */
function aHistory(forOccurrence: SentNotification[] = [], warningsSentToday = 0): NotifyHistory {
  const warningsForOccurrence = forOccurrence.filter((sent) => sent.kind === 'warn').length
  return {
    forOccurrence,
    warningsSentToday: Math.max(warningsSentToday, warningsForOccurrence),
  }
}

function somePrefs(overrides: Partial<NotifyPrefs> = {}): NotifyPrefs {
  return { ...DEFAULT_NOTIFY_PREFS, ...overrides }
}

function minutesBeforeRide(minutes: number): string {
  return DateTime.fromISO(RIDE_HOME, { setZone: true }).minus({ minutes }).toISO() ?? ''
}

interface Scenario {
  watch?: Watch
  latest?: LatestScore
  history?: NotifyHistory
  prefs?: NotifyPrefs
  now?: string
}

function decide(scenario: Scenario = {}): NotifyDecision {
  return shouldNotify(
    scenario.watch ?? aWatch(),
    scenario.latest ?? aLatestScore(),
    scenario.history ?? aHistory(),
    scenario.prefs ?? somePrefs(),
    scenario.now ?? TICK,
  )
}

function expectSkip(decision: NotifyDecision, failedRule: string, code?: SkipCode): void {
  expect(decision).toMatchObject({ action: 'skip', failedRule })
  if (code !== undefined) expect(decision).toMatchObject({ code })
}

function expectSend(decision: NotifyDecision, kind: NotificationKind): void {
  expect(decision).toMatchObject({ action: 'send', kind })
}

describe('shouldNotify', () => {
  describe('warning', () => {
    it('warns when rain risk for the ride home reaches the warn level', () => {
      expect(decide({ latest: aLatestScore({ risk: 0.7 }) })).toEqual({
        action: 'send',
        kind: 'warn',
        dedupKey: 'user-sam:ride-home:2027-06-15:warn',
        reason: expect.any(String),
      })
    })

    it('warns at exactly 0.6', () => {
      expectSend(decide({ latest: aLatestScore({ risk: 0.6 }) }), 'warn')
    })

    it('stays silent at 0.59', () => {
      expectSkip(decide({ latest: aLatestScore({ risk: 0.59 }) }), 'material', 'below_warn_level')
    })

    it("respects a raised warn level: 0.7 doesn't warn when the user set 0.8", () => {
      const decision = decide({
        latest: aLatestScore({ risk: 0.7 }),
        prefs: somePrefs({ warnAt: 0.8 }),
      })
      expectSkip(decision, 'material')
    })

    it('does not warn twice when the engine ticks again with the same forecast', () => {
      const history = aHistory([aSent('warn', 0.7)])
      expectSkip(
        decide({ latest: aLatestScore({ risk: 0.7 }), history }),
        'new',
        'no_material_change',
      )
    })
  })

  describe('all-clear', () => {
    const warned = aHistory([aSent('warn', 0.7)])

    it('sends an all-clear when risk drops to 0.29 after a warning', () => {
      const decision = decide({ latest: aLatestScore({ risk: 0.29 }), history: warned })
      expect(decision).toMatchObject({
        action: 'send',
        kind: 'all_clear',
        dedupKey: 'user-sam:ride-home:2027-06-15:all_clear',
      })
    })

    it('stays silent at 0.3 (inside the hysteresis band)', () => {
      expectSkip(
        decide({ latest: aLatestScore({ risk: 0.3 }), history: warned }),
        'material',
        'in_hysteresis_band',
      )
    })

    it('never sends an all-clear without a warning first', () => {
      expectSkip(decide({ latest: aLatestScore({ risk: 0.1 }) }), 'material')
    })

    it('does not send a second all-clear', () => {
      const history = aHistory([aSent('warn', 0.7), aSent('all_clear', 0.1)])
      expectSkip(
        decide({ latest: aLatestScore({ risk: 0.1 }), history }),
        'material',
        'all_clear_sent',
      )
    })

    it('is sent even when the daily cap of warnings is reached (it corrects a warning)', () => {
      const history = aHistory([aSent('warn', 0.7)], 2)
      expectSend(decide({ latest: aLatestScore({ risk: 0.1 }), history }), 'all_clear')
    })

    it('still waits out quiet hours', () => {
      const prefs = somePrefs({ quietHours: { start: '16:30', end: '17:30' } })
      const decision = decide({ latest: aLatestScore({ risk: 0.1 }), history: warned, prefs })
      expectSkip(decision, 'allowed', 'quiet_hours')
    })
  })

  describe('update', () => {
    const warned = aHistory([aSent('warn', 0.7, RAIN_AT_1730)])

    it('sends one update when the rain start moves by 45 min', () => {
      const latest = aLatestScore({ risk: 0.7, rainStartsAt: '2027-06-15T16:45:00+01:00' })
      expect(decide({ latest, history: warned })).toMatchObject({
        action: 'send',
        kind: 'update',
        dedupKey: 'user-sam:ride-home:2027-06-15:update',
      })
    })

    it('sends an update when the risk rises by 0.2', () => {
      expectSend(decide({ latest: aLatestScore({ risk: 0.9 }), history: warned }), 'update')
    })

    it('is sent even when the daily cap of warnings is reached (it corrects a warning)', () => {
      const history = aHistory([aSent('warn', 0.7)], 2)
      expectSend(decide({ latest: aLatestScore({ risk: 0.9 }), history }), 'update')
    })

    it('stays silent when the rain start moves by only 15 min and risk barely changes', () => {
      const latest = aLatestScore({ risk: 0.75, rainStartsAt: '2027-06-15T17:15:00+01:00' })
      expectSkip(decide({ latest, history: warned }), 'new', 'no_material_change')
    })

    it('stays silent on a second change once the one update is used', () => {
      const history = aHistory([
        aSent('warn', 0.7, RAIN_AT_1730),
        aSent('update', 0.7, '2027-06-15T16:45:00+01:00'),
      ])
      const latest = aLatestScore({ risk: 0.95, rainStartsAt: '2027-06-15T18:00:00+01:00' })
      expectSkip(decide({ latest, history }), 'new', 'update_limit')
    })
  })

  describe('relevant', () => {
    it('skips a paused watch', () => {
      expectSkip(decide({ watch: aWatch({ active: false }) }), 'relevant', 'inactive')
    })

    it('skips an occurrence that has already started', () => {
      expectSkip(decide({ now: '2027-06-15T17:50:00+01:00' }), 'relevant', 'started')
    })

    it('skips a stale forecast (181 min old) but accepts one at the 180 min limit', () => {
      const stale = aLatestScore({ forecastIssuedAt: '2027-06-15T13:59:00+01:00' })
      const borderline = aLatestScore({ forecastIssuedAt: '2027-06-15T14:00:00+01:00' })
      expectSkip(decide({ latest: stale }), 'relevant', 'stale_forecast')
      expectSend(decide({ latest: borderline }), 'warn')
    })

    it('never alerts proactively from daily forecast data', () => {
      expectSkip(decide({ latest: aLatestScore({ horizon: 'daily' }) }), 'relevant', 'not_hourly')
    })
  })

  describe('actionable', () => {
    it.each([
      { leadMinutes: 19, expected: 'skip' },
      { leadMinutes: 20, expected: 'send' },
      { leadMinutes: 60, expected: 'send' },
      { leadMinutes: 61, expected: 'skip' },
    ])('$expected with $leadMinutes min to go', ({ leadMinutes, expected }) => {
      const decision = decide({ now: minutesBeforeRide(leadMinutes) })
      expect(decision.action).toBe(expected)
      if (decision.action === 'skip') expect(decision.failedRule).toBe('actionable')
    })
  })

  describe('allowed', () => {
    it('stays silent during quiet hours', () => {
      const prefs = somePrefs({ quietHours: { start: '16:30', end: '17:30' } })
      expectSkip(decide({ prefs }), 'allowed', 'quiet_hours')
    })

    it('honours quiet hours that wrap past midnight (22:00–07:00)', () => {
      const nightRide = aWatch({ occurrenceStart: '2027-06-16T00:30:00+01:00' })
      const latest = aLatestScore({ forecastIssuedAt: '2027-06-15T23:00:00+01:00' })
      expectSkip(decide({ watch: nightRide, latest, now: '2027-06-15T23:30:00+01:00' }), 'allowed')
    })

    it('treats the end of quiet hours as exclusive: 06:59 is quiet, 07:00 is not', () => {
      const earlyRide = aWatch({ occurrenceStart: '2027-06-15T07:45:00+01:00' })
      const latest = aLatestScore({ forecastIssuedAt: '2027-06-15T06:00:00+01:00' })
      const at = (now: string) => decide({ watch: earlyRide, latest, now })
      expectSkip(at('2027-06-15T06:59:00+01:00'), 'allowed')
      expectSend(at('2027-06-15T07:00:00+01:00'), 'warn')
    })

    it('sends at night when the user has no quiet hours', () => {
      const nightRide = aWatch({ occurrenceStart: '2027-06-16T00:30:00+01:00' })
      const latest = aLatestScore({ forecastIssuedAt: '2027-06-15T23:00:00+01:00' })
      const prefs = somePrefs({ quietHours: null })
      const now = '2027-06-15T23:30:00+01:00'
      expectSend(decide({ watch: nightRide, latest, prefs, now }), 'warn')
    })

    it('blocks a third routine warning on the same day once two warnings went out', () => {
      const twoOtherRoutinesWarned = aHistory([], 2)
      const decision = decide({
        watch: aWatch({ routineId: 'gym-run' }),
        history: twoOtherRoutinesWarned,
      })
      expectSkip(decision, 'allowed', 'daily_cap')
    })

    it('still warns a second routine when only one warning went out today', () => {
      expectSend(decide({ history: aHistory([], 1) }), 'warn')
    })
  })

  it("keys the notification by the occurrence's London date, even when written in UTC", () => {
    const afterMidnight = aWatch({ occurrenceStart: '2027-06-15T23:30:00Z' })
    const latest = aLatestScore({ forecastIssuedAt: '2027-06-15T23:00:00+01:00' })
    const prefs = somePrefs({ quietHours: null })
    const decision = decide({
      watch: afterMidnight,
      latest,
      prefs,
      now: '2027-06-15T23:30:00+01:00',
    })
    expect(decision).toMatchObject({ dedupKey: 'user-sam:ride-home:2027-06-16:warn' })
  })

  it('reports whole minutes in the skip reason', () => {
    const decision = decide({ now: minutesBeforeRide(10.4) })
    expect(decision).toMatchObject({ code: 'too_late', reason: 'too late: 10 min to go (min 20)' })
  })

  it('rejects an invalid timestamp instead of silently passing the rules', () => {
    expect(() => decide({ now: 'not a time' })).toThrow(/Invalid ISO time/)
  })

  describe('flip-flop story: risk 0.7 → 0.15 → 0.65 → 0.2 → 0.7 over five ticks', () => {
    const story = [
      { leadMinutes: 60, risk: 0.7, expected: 'warn' },
      { leadMinutes: 50, risk: 0.15, expected: 'all_clear' },
      { leadMinutes: 40, risk: 0.65, expected: 'update' },
      { leadMinutes: 30, risk: 0.2, expected: 'silent' },
      { leadMinutes: 25, risk: 0.7, expected: 'silent' },
    ] as const

    /** Runs the ticks in order, feeding every sent notification back into the history. */
    function playStory(prefs: NotifyPrefs): NotifyDecision[] {
      const sent: SentNotification[] = []
      return story.map(({ leadMinutes, risk }) => {
        const now = minutesBeforeRide(leadMinutes)
        const decision = decide({
          latest: aLatestScore({ risk }),
          history: aHistory(sent),
          prefs,
          now,
        })
        if (decision.action === 'send') sent.push({ kind: decision.kind, risk, createdAt: now })
        return decision
      })
    }

    function sentKinds(decisions: NotifyDecision[]): NotificationKind[] {
      return decisions.flatMap((decision) => (decision.action === 'send' ? [decision.kind] : []))
    }

    it('goes warn → all-clear → one update → silence with the default prefs', () => {
      const decisions = playStory(somePrefs())
      const outcomes = decisions.map((decision) =>
        decision.action === 'send' ? decision.kind : 'silent',
      )
      expect(outcomes).toEqual(story.map((tick) => tick.expected))
    })

    it('sends at most 3 notifications and never the same kind twice', () => {
      const kinds = sentKinds(playStory(somePrefs()))
      expect(kinds.length).toBeLessThanOrEqual(3)
      expect(new Set(kinds).size).toBe(kinds.length)
    })

    it('uses only one warning of the daily cap of 2', () => {
      const warnings = sentKinds(playStory(somePrefs())).filter((kind) => kind === 'warn')
      expect(warnings).toHaveLength(1)
    })
  })
})
