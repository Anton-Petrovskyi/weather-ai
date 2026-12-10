// The routine offer card's form as plain data: prefilled from the offer, day chips that toggle,
// and what (if anything) still stops Watch it. The server checks the same rules again.
import type { RoutineOffer } from '@/chat/types'
import type { Weekday } from '@/core/intent/schema'

export const DAY_ORDER: readonly Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const MIN_DURATION_MIN = 15
export const MAX_DURATION_MIN = 240
const QUARTER_HOUR_TIME = /^([01]\d|2[0-3]):(00|15|30|45)$/

export interface OfferForm {
  days: Weekday[]
  /** "HH:mm". */
  time: string
  durationMin: number
  /** '' until a place is chosen. */
  startPlaceId: string
  /** null: one place ("At:"). */
  endPlaceId: string | null
}

export function initialOfferForm(offer: RoutineOffer): OfferForm {
  return {
    days: [...offer.days],
    time: offer.time,
    durationMin: offer.durationMin,
    startPlaceId: offer.startPlaceId ?? '',
    endPlaceId: offer.endPlaceId,
  }
}

export function toggleDay(form: OfferForm, day: Weekday): OfferForm {
  const days = form.days.includes(day)
    ? form.days.filter((chosen) => chosen !== day)
    : DAY_ORDER.filter((candidate) => candidate === day || form.days.includes(candidate))
  return { ...form, days }
}

/** Why Watch it is disabled, or null when the form can be saved. */
export function watchProblem(form: OfferForm): string | null {
  if (form.startPlaceId === '') return 'Pick a place first.'
  if (form.days.length === 0) return 'Pick at least one day.'
  if (!QUARTER_HOUR_TIME.test(form.time)) return 'Pick a time on the quarter hour.'
  const { durationMin } = form
  if (
    !Number.isInteger(durationMin) ||
    durationMin < MIN_DURATION_MIN ||
    durationMin > MAX_DURATION_MIN
  ) {
    return `Pick a length of ${MIN_DURATION_MIN}–${MAX_DURATION_MIN} min.`
  }
  return null
}
