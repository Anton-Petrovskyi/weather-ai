import { describe, expect, it } from 'vitest'
import { londonIso, windowOf } from '../activities/test-fixtures'
import type { ScoreResult } from '../activities/types'
import { type NotificationTemplateInput, renderNotification } from './templates'

const RIDE_HOME = windowOf('2027-06-15T17:45', '2027-06-15T18:20')

function aRainyScore(set: Partial<ScoreResult> = {}): ScoreResult {
  return {
    activityId: 'cycling',
    verdict: 'bad',
    confidence: 'high',
    horizon: 'hourly',
    window: RIDE_HOME,
    risk: 0.78,
    reasons: ['rain_likely'],
    numbers: { rainRisk: 0.78, maxRainProb: 0.85 },
    times: { rainStartsAt: londonIso('2027-06-15T17:45') },
    ...set,
  }
}

function render(set: Partial<NotificationTemplateInput> = {}) {
  return renderNotification({
    kind: 'warn',
    routineName: 'Ride home',
    activityName: 'Cycling commute',
    route: 'Shoreditch → Clapham',
    departAt: londonIso('2027-06-15T17:45'),
    score: aRainyScore(),
    ...set,
  })
}

const AFTER_DEPARTURE = { rainStartsAt: londonIso('2027-06-15T18:15') }

describe('renderNotification', () => {
  it('warns of rain during the ride when it is falling as Sam sets off', () => {
    const rendered = render()
    expect(rendered.title).toBe('Rain on your ride home')
    expect(rendered.body).toContain(
      'Rain likely during your 17:45 ride Shoreditch → Clapham (~80%).',
    )
    expect(rendered.body).toContain('Leave earlier or pack a waterproof.')
  })

  it('names the start time only when the rain starts after departure', () => {
    const body = render({ score: aRainyScore({ times: AFTER_DEPARTURE }) }).body
    expect(body).toContain('Rain from 18:15 (~80%) on your 17:45 ride Shoreditch → Clapham.')
  })

  it('says "rain is back" for an update', () => {
    const rendered = render({ kind: 'update', score: aRainyScore({ numbers: { rainRisk: 0.66 } }) })
    expect(rendered.title).toBe('Rain is back on your ride home')
    expect(rendered.body).toContain('Rain is back: likely during your 17:45 ride')
    expect(rendered.body).toContain('(~70%)')
  })

  it('says "rain is back" with the start time when it starts after departure', () => {
    const update = render({ kind: 'update', score: aRainyScore({ times: AFTER_DEPARTURE }) })
    expect(update.body).toContain('Rain is back: from 18:15 (~80%) on your 17:45 ride')
  })

  it('sends an all-clear without numbers', () => {
    expect(render({ kind: 'all_clear', score: aRainyScore({ risk: 0.1, times: {} }) })).toEqual({
      title: 'All clear for your ride home',
      body: 'The rain has moved on — your 17:45 ride looks dry.',
    })
  })

  it('says "likely during" when the score has no rain start time', () => {
    expect(render({ score: aRainyScore({ times: {} }) }).body).toContain(
      'Rain likely during your 17:45 ride',
    )
  })

  it('calls another built-in routine a trip', () => {
    const beach = render({
      routineName: 'Beach day',
      activityName: 'Beach',
      score: aRainyScore({ activityId: 'beach' }),
    })
    expect(beach.title).toBe('Rain on your beach day')
    expect(beach.body).toContain('during your 17:45 trip Shoreditch → Clapham')
  })

  it('names a custom activity by its name, at its one place, with advice to move it', () => {
    const soccer = render({
      routineName: 'Soccer',
      activityName: 'Soccer',
      route: 'at Clapham Common',
      departAt: londonIso('2027-06-15T09:00'),
      score: aRainyScore({ activityId: 'custom:user-sam:soccer', times: {} }),
    })
    expect(soccer.title).toBe('Rain during your soccer')
    expect(soccer.body).toBe(
      'Rain likely during your 09:00 soccer at Clapham Common (~80%). Consider moving it to a drier time.',
    )
  })

  it('shortens a custom activity name that reads better as a noun', () => {
    const swim = render({
      kind: 'all_clear',
      routineName: 'Swimming',
      activityName: 'Swimming',
      route: 'at London Fields Lido',
      departAt: londonIso('2027-06-15T14:00'),
      score: aRainyScore({ activityId: 'custom:user-sam:swimming', risk: 0.1, times: {} }),
    })
    expect(swim.body).toBe('The rain has moved on — your 14:00 swim looks dry.')
  })
})
