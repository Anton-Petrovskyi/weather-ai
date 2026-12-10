import { describe, expect, it } from 'vitest'
import type { TimeSpan } from '../time/types'
import { findBestTime, slotStarts } from './best-time'
import { genericThresholds } from './generic'
import { type HourOverride, londonIso, makeForecast, windowOf } from './test-fixtures'

// Sam's soccer: rain up to 50%, at least 5°C, wind up to 25 mph, daylight only. The fixture's
// baseline is dry, 20°C, light wind, with daylight from 07:00 to 20:00.
const SOCCER = genericThresholds({
  maxRainProb: 0.5,
  minTempC: 5,
  maxWindMph: 25,
  needsDaylight: true,
})
const SOCCER_MIN = 120
const MONDAY = '2027-06-14'
const NOW = londonIso(`${MONDAY}T07:00`)
const WHOLE_DAY = windowOf(`${MONDAY}T07:00`, `${MONDAY}T20:00`)

function at(time: string): string {
  return londonIso(`${MONDAY}T${time}`)
}

function slot(from: string, to: string): TimeSpan {
  return windowOf(`${MONDAY}T${from}`, `${MONDAY}T${to}`)
}

function rain(from: string, to: string, rainProb = 0.9): HourOverride {
  return { from: `${MONDAY}T${from}`, to: `${MONDAY}T${to}`, set: { rainProb, rainMm: 2 } }
}

function find(options: {
  hours?: HourOverride[]
  span?: TimeSpan
  durationMin?: number
  nearTo?: string | null
}) {
  return findBestTime({
    activityId: 'custom:user-sam:soccer',
    forecast: makeForecast({ start: `${MONDAY}T07:00`, hours: options.hours }),
    span: options.span ?? WHOLE_DAY,
    durationMin: options.durationMin ?? SOCCER_MIN,
    thresholds: SOCCER,
    now: NOW,
    nearTo: options.nearTo ?? null,
  })
}

describe('findBestTime', () => {
  it('moves a 2-hour soccer game after rain from 08:00 to 12:00 to 12:00–14:00', () => {
    const result = find({ hours: [rain('08:00', '12:00')] })
    expect(result?.hasGoodSlot).toBe(true)
    expect(result?.best.window).toEqual(slot('12:00', '14:00'))
    expect(result?.best).toMatchObject({ verdict: 'good', reasons: ['dry'] })
    expect(result?.best.numbers).toMatchObject({ maxTempC: 20, maxWindMph: 8 })
  })

  it('says how long the rain it avoids lasts, and how likely it is', () => {
    const result = find({ hours: [rain('08:00', '12:00')] })
    expect(result?.rainBefore).toEqual({ ...slot('08:00', '12:00'), risk: 0.9 })
    expect(result?.rainAfter).toBeNull()
  })

  it('offers up to two other good slots that do not overlap, in time order', () => {
    const result = find({ hours: [rain('08:00', '12:00')] })
    expect(result?.alternatives.map((other) => other.window)).toEqual([
      slot('14:00', '16:00'),
      slot('16:00', '18:00'),
    ])
  })

  it('finds no dry slot in all-day rain and returns the least bad one', () => {
    const result = find({ hours: [rain('07:00', '20:00'), rain('15:00', '17:00', 0.6)] })
    expect(result?.hasGoodSlot).toBe(false)
    expect(result?.best.window).toEqual(slot('15:00', '17:00'))
    expect(result?.best.risk).toBe(0.6)
    expect(result?.alternatives).toEqual([])
  })

  it('takes the earliest of equally good slots', () => {
    expect(find({})?.best.window).toEqual(slot('07:00', '09:00'))
  })

  it('takes the good slot nearest the planned time when looking earlier', () => {
    const result = find({ hours: [rain('09:00', '12:00')], nearTo: at('09:00') })
    expect(result?.best.window).toEqual(slot('07:00', '09:00'))
  })

  it('stays out of the dark: a slot that runs past daylight is not good', () => {
    const evening = slot('17:00', '22:00')
    const result = find({ hours: [rain('17:00', '19:00')], span: evening })
    expect(result?.hasGoodSlot).toBe(false)
    expect(result?.best.reasons).toContain('dark')
  })

  it('starts on a quarter hour, judging every hour a slot touches', () => {
    const fromTwenty = { start: at('09:20'), end: WHOLE_DAY.end }
    expect(find({ span: fromTwenty })?.best.window).toEqual(slot('09:30', '11:30'))
    const afterShower = find({ span: fromTwenty, hours: [rain('11:00', '12:00')], durationMin: 60 })
    expect(afterShower?.best.window).toEqual(slot('09:30', '10:30'))
    const noEarlySlot = find({ span: fromTwenty, hours: [rain('09:00', '11:00')], durationMin: 60 })
    expect(noEarlySlot?.best.window).toEqual(slot('11:00', '12:00'))
  })

  it('is null when the span is shorter than the activity', () => {
    expect(find({ span: slot('19:00', '20:00') })).toBeNull()
  })
})

describe('slotStarts', () => {
  it('steps every 15 minutes from the first quarter hour while the slot fits', () => {
    expect(slotStarts(slot('09:05', '10:30'), 60)).toEqual([at('09:15'), at('09:30')])
  })
})
