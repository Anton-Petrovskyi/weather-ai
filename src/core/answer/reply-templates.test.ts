import { describe, expect, it } from 'vitest'
import {
  describeDays,
  renderAssumedPlace,
  renderCustomActivityOffer,
  renderCustomActivitySaved,
  renderFeedbackThanks,
  renderPlaceClarification,
  renderPlaceConfirmation,
  renderPreferenceSaved,
  renderRoutineConfirmation,
  renderUnknownPlace,
} from './reply-templates'

describe('renderPlaceClarification', () => {
  it('asks which beach, listing the candidates', () => {
    expect(renderPlaceClarification(['Brighton seafront'], 'beach')).toBe(
      'Which beach did you mean — Brighton seafront, or somewhere else?',
    )
  })

  it('asks which place for other activities', () => {
    expect(renderPlaceClarification(['Brighton seafront', 'Brighton pier'], 'cycling')).toBe(
      'Which place did you mean — Brighton seafront, Brighton pier, or somewhere else?',
    )
  })

  it('still asks when there are no candidates', () => {
    expect(renderPlaceClarification([], 'beach')).toBe('Which beach did you mean?')
  })
})

describe('renderUnknownPlace', () => {
  it('quotes the place the user wrote', () => {
    expect(renderUnknownPlace('Narnia')).toContain('"Narnia"')
  })

  it('hints how to save a place by postcode', () => {
    expect(renderUnknownPlace('the gym')).toBe(
      'I don\'t know where "the gym" is yet — try one of your saved places or a postcode, or tell me "my gym is at SE1".',
    )
  })
})

describe('renderPlaceConfirmation', () => {
  it('asks before saving, with the postcode and its area', () => {
    expect(renderPlaceConfirmation('Gym', 'SW4 0AA', 'Clapham')).toBe(
      'Save "Gym" at SW4 0AA (Clapham)?',
    )
  })
})

describe('describeDays', () => {
  it('shows consecutive weekdays as a range', () => {
    expect(describeDays(['mon', 'tue', 'wed', 'thu', 'fri'])).toBe('Mon–Fri')
  })

  it('lists days that are not a run of three or more', () => {
    expect(describeDays(['wed', 'mon'])).toBe('Mon, Wed')
    expect(describeDays(['sat', 'sun'])).toBe('Sat, Sun')
    expect(describeDays(['mon', 'tue', 'thu'])).toBe('Mon, Tue, Thu')
  })

  it('says "every day" for all seven', () => {
    expect(describeDays(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])).toBe('every day')
  })
})

describe('renderRoutineConfirmation', () => {
  it('asks before saving a ride with a destination', () => {
    const text = renderRoutineConfirmation({
      startLabel: 'Shoreditch',
      endLabel: 'Clapham',
      days: ['mon', 'tue', 'wed', 'thu', 'fri'],
      departTime: '17:45',
    })
    expect(text).toBe(
      "Save your ride Shoreditch → Clapham, Mon–Fri at 17:45? I'll message you only if the weather's worth knowing about.",
    )
  })

  it('asks before saving a ride with no destination', () => {
    const text = renderRoutineConfirmation({
      startLabel: 'Clapham',
      endLabel: null,
      days: ['sat'],
      departTime: '09:00',
    })
    expect(text).toMatch(/^Save your ride from Clapham, Sat at 09:00\?/)
  })
})

describe('other replies', () => {
  it('offers to remember a custom activity', () => {
    expect(renderCustomActivityOffer('paddleboarding')).toBe(
      'Want me to remember paddleboarding with these conditions?',
    )
  })

  it('confirms a saved custom activity by name', () => {
    expect(renderCustomActivitySaved('paddleboarding')).toBe(
      'Saved paddleboarding. Ask me about it any time.',
    )
  })

  it('says which place it assumed after asking once', () => {
    expect(renderAssumedPlace('Brighton seafront')).toBe("I'll assume Brighton seafront.")
  })

  it('confirms a saved preference with the description of the change', () => {
    expect(renderPreferenceSaved("I'll ignore drizzle under 0.5 mm/h for cycling.")).toBe(
      "Got it. I'll ignore drizzle under 0.5 mm/h for cycling.",
    )
  })

  it('thanks the user for either kind of feedback', () => {
    expect(renderFeedbackThanks('useful')).toBe('Thanks — glad it helped.')
    expect(renderFeedbackThanks('not_needed')).toMatch(/^Thanks/)
  })
})
