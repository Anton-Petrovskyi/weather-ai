import { describe, expect, it } from 'vitest'
import type { RoutineDraft } from '../intent/schema'
import { DEFAULT_RIDE_MIN, routineFromDraft } from './routine-from-draft'

const SAMS_PLACE_IDS: Record<string, string> = {
  home: 'place-clapham',
  work: 'place-shoreditch',
  shoreditch: 'place-shoreditch',
}

function resolveSamsPlace(label: string): string | null {
  return SAMS_PLACE_IDS[label.toLowerCase()] ?? null
}

const RIDE_HOME: RoutineDraft = {
  fromPlace: 'Shoreditch',
  toPlace: 'home',
  days: ['mon', 'tue', 'wed', 'thu', 'fri'],
  time: '17:45',
  durationMin: 40,
}

describe('routineFromDraft', () => {
  it('builds a weekly rule with resolved places and the given duration', () => {
    expect(routineFromDraft(RIDE_HOME, resolveSamsPlace)).toEqual({
      status: 'ok',
      routine: {
        rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=17;BYMINUTE=45',
        startPlaceId: 'place-shoreditch',
        endPlaceId: 'place-clapham',
        durationMin: 40,
        departTime: '17:45',
      },
    })
  })

  it('assumes a half-hour ride when the user gave no duration', () => {
    const result = routineFromDraft({ ...RIDE_HOME, durationMin: null }, resolveSamsPlace)
    expect(result).toMatchObject({ routine: { durationMin: DEFAULT_RIDE_MIN } })
  })

  it('allows a routine with no destination', () => {
    const result = routineFromDraft({ ...RIDE_HOME, toPlace: null }, resolveSamsPlace)
    expect(result).toMatchObject({ status: 'ok', routine: { endPlaceId: null } })
  })

  it('reports a starting place it cannot resolve', () => {
    const result = routineFromDraft({ ...RIDE_HOME, fromPlace: 'the gym' }, resolveSamsPlace)
    expect(result).toEqual({ status: 'unknown_place', label: 'the gym' })
  })

  it('reports a destination it cannot resolve', () => {
    const result = routineFromDraft({ ...RIDE_HOME, toPlace: 'Narnia' }, resolveSamsPlace)
    expect(result).toEqual({ status: 'unknown_place', label: 'Narnia' })
  })

  it('writes an early-morning time without leading zeros', () => {
    const result = routineFromDraft({ ...RIDE_HOME, time: '08:05' }, resolveSamsPlace)
    expect(result).toMatchObject({
      routine: { rrule: expect.stringContaining('BYHOUR=8;BYMINUTE=5') },
    })
  })
})
