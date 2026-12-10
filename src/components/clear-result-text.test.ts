// Specs for the Demo panel's clear results: counts with the right plural, and the kept places.
import { describe, expect, it } from 'vitest'
import { describeClearOutcome, describeKeptPlaces } from './clear-result-text'

const KEPT = [
  { label: 'Clapham Common', usedBy: ['Soccer'] },
  { label: 'London Fields Lido', usedBy: ['Swimming'] },
]

describe('describeClearOutcome', () => {
  it('counts the weather events and scenarios it cleared', () => {
    expect(describeClearOutcome({ cleared: 'weather', events: 4, scenarios: 2 })).toBe(
      'Cleared 4 weather events and 2 scenarios.',
    )
  })

  it('uses the singular for one', () => {
    expect(describeClearOutcome({ cleared: 'weather', events: 1, scenarios: 1 })).toBe(
      'Cleared 1 weather event and 1 scenario.',
    )
    expect(describeClearOutcome({ cleared: 'routines', routines: 1 })).toBe('Cleared 1 routine.')
  })

  it('counts the routines it cleared', () => {
    expect(describeClearOutcome({ cleared: 'routines', routines: 3 })).toBe('Cleared 3 routines.')
  })

  it('says how many places it kept because routines use them', () => {
    expect(describeClearOutcome({ cleared: 'places', places: 1, kept: KEPT })).toBe(
      'Cleared 1 place; kept 2 still used by routines.',
    )
  })

  it('says only what it cleared when it kept nothing', () => {
    expect(describeClearOutcome({ cleared: 'places', places: 3, kept: [] })).toBe(
      'Cleared 3 places.',
    )
  })
})

describe('describeKeptPlaces', () => {
  it('names each kept place with the routines using it', () => {
    expect(describeKeptPlaces(KEPT)).toBe(
      'Kept 2 places still used by routines: Clapham Common (Soccer), London Fields Lido (Swimming). Clear routines first.',
    )
  })

  it('is null when nothing was kept', () => {
    expect(describeKeptPlaces([])).toBeNull()
  })
})
