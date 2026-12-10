import { describe, expect, it } from 'vitest'
import { placePhrase } from './place-phrase'

describe('placePhrase', () => {
  it('says "at" for a spot like a seafront, beach, park, pier, common or lido', () => {
    expect(placePhrase('Brighton seafront')).toBe('at Brighton seafront')
    expect(placePhrase('Camber Sands beach')).toBe('at Camber Sands beach')
    expect(placePhrase('Hyde Park')).toBe('at Hyde Park')
    expect(placePhrase('Brighton Pier')).toBe('at Brighton Pier')
    expect(placePhrase('Clapham Common')).toBe('at Clapham Common')
    expect(placePhrase('London Fields Lido')).toBe('at London Fields Lido')
  })

  it('says "in" for an area, a town or a postcode', () => {
    expect(placePhrase('Clapham')).toBe('in Clapham')
    expect(placePhrase('Manchester city centre')).toBe('in Manchester city centre')
    expect(placePhrase('SW4')).toBe('in SW4')
  })

  it('looks only at the last word', () => {
    expect(placePhrase('Park Lane')).toBe('in Park Lane')
  })
})
