import { describe, expect, it } from 'vitest'
import type { RoutineOffer } from '@/chat/types'
import { initialOfferForm, toggleDay, watchProblem } from './offer-form'

const OFFER: RoutineOffer = {
  strength: 'soft',
  activityKey: 'cycling',
  activityId: 'cycling',
  activityName: 'cycling',
  newActivity: null,
  invitation: 'Is this a regular thing?',
  header: null,
  days: ['mon', 'tue', 'wed', 'thu', 'fri'],
  time: '08:00',
  durationMin: 30,
  startPlaceId: 'place-clapham',
  endPlaceId: 'place-shoreditch',
  placeHint: null,
}

describe('the routine offer form', () => {
  it('starts from the offer and can be saved as it is', () => {
    const form = initialOfferForm(OFFER)
    expect(form).toMatchObject({ days: OFFER.days, time: '08:00', startPlaceId: 'place-clapham' })
    expect(watchProblem(form)).toBeNull()
  })

  it('toggles day chips, keeping Monday-first order', () => {
    const withoutWednesday = toggleDay(initialOfferForm(OFFER), 'wed')
    expect(withoutWednesday.days).toEqual(['mon', 'tue', 'thu', 'fri'])
    expect(toggleDay(withoutWednesday, 'sat').days).toEqual(['mon', 'tue', 'thu', 'fri', 'sat'])
  })

  it('waits for a place when the question’s place was unknown', () => {
    const form = initialOfferForm({ ...OFFER, startPlaceId: null })
    expect(watchProblem(form)).toBe('Pick a place first.')
  })

  it('refuses no days, an off-quarter time and a length out of range', () => {
    const form = initialOfferForm(OFFER)
    expect(watchProblem({ ...form, days: [] })).toBe('Pick at least one day.')
    expect(watchProblem({ ...form, time: '08:10' })).toBe('Pick a time on the quarter hour.')
    expect(watchProblem({ ...form, durationMin: 300 })).toMatch(/^Pick a length/)
  })
})
