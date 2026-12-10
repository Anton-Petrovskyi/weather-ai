// Specs for the effect preview's words: the per-routine line, its tone and the rain mm/h hint.
import { describe, expect, it } from 'vitest'
import type { EffectOutcome, RoutineEffectView } from '@/lib/weather-editor-types'
import { effectLine, effectTone, RAIN_MM_HINT, rainMmHint } from './weather-effect-text'

function aView(
  effect: EffectOutcome,
  overrides: Partial<RoutineEffectView> = {},
): RoutineEffectView {
  return {
    routineId: 'routine-swim',
    activityId: 'custom:user-sam:swimming',
    name: 'Swimming',
    departAt: '2027-06-14T14:00',
    effect,
    ...overrides,
  }
}

const ALERT: EffectOutcome = { outcome: 'alert', kind: 'warn', at: '2027-06-14T13:00', risk: 0.7 }

describe('effectLine', () => {
  it('names the alert tick and the rain chance', () => {
    expect(effectLine(aView(ALERT))).toBe('🏊 Swimming Mon 14:00 — alert at 13:00 (rain 70%)')
  })

  it('gives the one reason a routine stays quiet', () => {
    const quiet: EffectOutcome = {
      outcome: 'quiet',
      code: 'below_alert_level',
      reason: 'rain 33% is below your 60% alert level',
    }
    expect(effectLine(aView(quiet))).toBe(
      '🏊 Swimming Mon 14:00 — no alert: rain 33% is below your 60% alert level',
    )
  })

  it('uses each activity icon and names an all-clear', () => {
    const allClear: EffectOutcome = { ...ALERT, kind: 'all_clear', risk: 0.1 }
    const ride = { activityId: 'cycling', name: 'Ride home', departAt: '2027-06-14T17:00' }
    expect(effectLine(aView(allClear, ride))).toBe(
      '🚲 Ride home Mon 17:00 — all-clear at 13:00 (rain 10%)',
    )
    expect(effectLine(aView(ALERT, { activityId: 'custom:user-sam:soccer' }))).toMatch(/^⚽/)
    expect(effectLine(aView(ALERT, { activityId: 'custom:user-sam:picnic' }))).toMatch(/^📍/)
  })
})

describe('effectTone', () => {
  it('tells alerts, all-clears and quiet lines apart', () => {
    expect(effectTone(ALERT)).toBe('alert')
    expect(effectTone({ ...ALERT, kind: 'all_clear' })).toBe('all_clear')
    expect(effectTone({ outcome: 'quiet', code: 'paused', reason: 'routine paused' })).toBe('quiet')
  })
})

describe('rainMmHint', () => {
  it('hints when a rain chance has no rain amount that counts', () => {
    expect(rainMmHint({ rainProb: '33', rainMm: '' })).toBe(RAIN_MM_HINT)
    expect(rainMmHint({ rainProb: '33', rainMm: '0' })).toBe(RAIN_MM_HINT)
  })

  it('stays out of the way otherwise', () => {
    expect(rainMmHint({ rainProb: '33', rainMm: '1' })).toBeNull()
    expect(rainMmHint({ rainProb: '0', rainMm: '' })).toBeNull()
    expect(rainMmHint({ rainProb: '', rainMm: '' })).toBeNull()
  })
})
