import { describe, expect, it } from 'vitest'
import { BUILT_IN_ACTIVITIES } from '../activities/built-ins'
import { londonIso, makeForecast, windowOf } from '../activities/test-fixtures'
import type { ScoreResult } from '../activities/types'
import { scoreUmbrella } from '../activities/umbrella'
import { type ActivityAnswerInput, renderActivityAnswer } from './answer-templates'

const RIDE_HOME = windowOf('2026-12-10T17:45', '2026-12-10T18:15')

function makeScore(set: Partial<ScoreResult>): ScoreResult {
  return {
    activityId: 'cycling',
    verdict: 'good',
    confidence: 'high',
    horizon: 'hourly',
    window: RIDE_HOME,
    risk: 0.05,
    reasons: ['dry'],
    numbers: { rainRisk: 0.05, minTempC: 7, maxTempC: 9, maxWindMph: 10, maxGustMph: 18 },
    times: {},
    ...set,
  }
}

function answer(score: ScoreResult, set: Partial<ActivityAnswerInput> = {}): string {
  return renderActivityAnswer({
    activityName: 'cycling',
    placeLabel: 'Clapham',
    timeLabel: 'today at 17:45',
    score,
    ...set,
  })
}

describe('renderActivityAnswer', () => {
  describe('umbrella', () => {
    const umbrella = (set: Partial<ScoreResult>) => makeScore({ activityId: 'umbrella', ...set })

    it('says to take one, with the time and rounded chance, when rain is likely', () => {
      const score = umbrella({
        verdict: 'bad',
        risk: 0.78,
        reasons: ['rain_likely'],
        numbers: { rainRisk: 0.78, maxRainProb: 0.9 },
        times: { rainStartsAt: londonIso('2026-12-10T17:40') },
      })
      expect(answer(score, { timeLabel: 'this evening' })).toBe(
        'Take an umbrella this evening in Clapham: rain from 17:40, ~80% chance.',
      )
    })

    it('suggests a small one when rain is only possible', () => {
      const score = umbrella({
        verdict: 'marginal',
        reasons: ['rain_possible'],
        numbers: { rainRisk: 0.3 },
      })
      expect(answer(score, { timeLabel: 'tomorrow' })).toBe(
        'Maybe pack a small umbrella tomorrow in Clapham: some rain possible, ~30% chance.',
      )
    })

    it('says there is no need when it stays dry', () => {
      expect(answer(umbrella({}), { timeLabel: 'tomorrow' })).toBe(
        'No umbrella needed tomorrow in Clapham: dry.',
      )
    })

    it('mentions drizzle the user can ignore', () => {
      const score = umbrella({ reasons: ['drizzle_only'] })
      expect(answer(score, { timeLabel: 'the next 12 hours' })).toBe(
        'No umbrella needed over the next 12 hours in Clapham: only a little drizzle.',
      )
    })

    it('reads naturally for a time of day that has passed', () => {
      const score = umbrella({
        verdict: 'bad',
        risk: 0.7,
        reasons: ['rain_likely'],
        numbers: { rainRisk: 0.7 },
        times: { rainStartsAt: londonIso('2026-12-10T10:00') },
      })
      expect(answer(score, { timeLabel: 'the rest of this morning (09:00 has passed)' })).toBe(
        'Take an umbrella for the rest of this morning (09:00 has passed) in Clapham: rain from 10:00, ~70% chance.',
      )
      expect(
        answer(umbrella({}), { timeLabel: 'tomorrow at 09:00 (this morning has passed)' }),
      ).toBe('No umbrella needed tomorrow at 09:00 (this morning has passed) in Clapham: dry.')
    })

    it('quotes the rain risk, never the raw highest probability', () => {
      const forecast = makeForecast({
        start: '2026-12-10T10:00',
        hours: [
          {
            from: '2026-12-11T12:00',
            to: '2026-12-11T14:00',
            set: { rainProb: 0.9, rainMm: 0.05 },
          },
        ],
      })
      const score = scoreUmbrella({
        activityId: 'umbrella',
        forecast,
        window: windowOf('2026-12-11T07:00', '2026-12-11T22:00'),
        thresholds: BUILT_IN_ACTIVITIES.umbrella.defaults,
        now: londonIso('2026-12-10T10:00'),
      })
      const text = answer(score, { timeLabel: 'tomorrow' })
      expect(text).toBe('No umbrella needed tomorrow in Clapham: only a little drizzle.')
      expect(text).not.toContain('90')
    })
  })

  describe('cycling', () => {
    it('cites the rain time and advises a jacket when rain is likely', () => {
      const score = makeScore({
        verdict: 'bad',
        risk: 0.8,
        reasons: ['rain_likely', 'heavy_rain'],
        numbers: { rainRisk: 0.8 },
        times: { rainStartsAt: londonIso('2026-12-10T17:45') },
      })
      expect(answer(score)).toBe(
        'Not great for cycling today at 17:45 in Clapham: rain from 17:45, ~80% chance, heavy at times — take a jacket.',
      )
    })

    it('names wind and gusts with rounded mph and no jacket advice', () => {
      const score = makeScore({
        verdict: 'bad',
        reasons: ['too_windy', 'too_gusty', 'dry'],
        numbers: { rainRisk: 0, maxWindMph: 24.6, maxGustMph: 38.2 },
      })
      expect(answer(score)).toBe(
        'Not great for cycling today at 17:45 in Clapham: wind up to 25 mph, gusts up to 38 mph.',
      )
    })

    it('adds the top temperature on a good ride', () => {
      expect(answer(makeScore({}))).toBe(
        'Good for cycling today at 17:45 in Clapham: dry, up to 9°C.',
      )
    })

    it('says how cold it gets when that rules it out', () => {
      const score = makeScore({
        verdict: 'bad',
        reasons: ['too_cold', 'dry'],
        numbers: { minTempC: -1.4 },
      })
      expect(answer(score)).toBe('Not great for cycling today at 17:45 in Clapham: only -1°C, dry.')
    })
  })

  describe('beach', () => {
    const beach = (set: Partial<ScoreResult>) =>
      makeScore({
        activityId: 'beach',
        window: windowOf('2026-12-12T07:00', '2026-12-12T21:00'),
        ...set,
      })
    const beachAnswer = (score: ScoreResult) =>
      answer(score, {
        activityName: 'the beach',
        placeLabel: 'Brighton seafront',
        timeLabel: 'Saturday',
      })

    it('cites the best window on a good hourly day', () => {
      const score = beach({
        bestWindow: windowOf('2026-12-12T10:00', '2026-12-12T14:00'),
        numbers: { rainRisk: 0, maxTempC: 22.4 },
      })
      expect(beachAnswer(score)).toBe(
        'Good for the beach on Saturday at Brighton seafront: dry, up to 22°C — best from 10:00 to 14:00.',
      )
    })

    it('uses "likely/looks" and no hours on the daily horizon', () => {
      const score = beach({
        horizon: 'daily',
        confidence: 'low',
        numbers: { rainRisk: 0, maxTempC: 23 },
      })
      const text = beachAnswer(score)
      expect(text).toBe(
        'Likely good for the beach on Saturday at Brighton seafront: looks dry, up to 23°C.',
      )
      expect(text).not.toMatch(/\d{2}:\d{2}/)
    })

    it('says rain looks likely on a wet daily-horizon day', () => {
      const score = beach({
        horizon: 'daily',
        verdict: 'bad',
        reasons: ['rain_likely'],
        numbers: { rainRisk: 0.66 },
      })
      expect(beachAnswer(score)).toBe(
        'Looks poor for the beach on Saturday at Brighton seafront: rain looks likely, ~70% chance.',
      )
    })

    it('explains when there is no good spell at all', () => {
      const score = beach({
        verdict: 'bad',
        reasons: ['no_good_window', 'too_cold', 'dry'],
        numbers: { minTempC: 9 },
      })
      expect(beachAnswer(score)).toBe(
        'Not great for the beach on Saturday at Brighton seafront: no long enough good spell, only 9°C.',
      )
    })
  })

  it('names a custom activity as the user said it', () => {
    const score = makeScore({
      activityId: 'paddleboarding',
      verdict: 'marginal',
      reasons: ['rain_possible'],
      numbers: { rainRisk: 0.42 },
    })
    expect(answer(score, { activityName: 'paddleboarding', timeLabel: 'Sunday afternoon' })).toBe(
      'Mixed for paddleboarding on Sunday afternoon in Clapham: some rain possible, ~40% chance.',
    )
  })

  it('says it cannot see that far ahead beyond the forecast', () => {
    const score = makeScore({ horizon: 'beyond', reasons: ['beyond_forecast'], numbers: {} })
    expect(answer(score, { timeLabel: 'Saturday 26 December' })).toBe(
      "I can only see 7 days ahead, so I can't say for Saturday 26 December yet.",
    )
  })
})
