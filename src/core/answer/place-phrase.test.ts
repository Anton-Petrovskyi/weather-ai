import { describe, expect, it } from 'vitest'
import { placePhrase } from './place-phrase'

describe('placePhrase', () => {
  it('says "at" for a spot like a seafront, beach, park or pier', () => {
    expect(placePhrase('Brighton seafront')).toBe('at Brighton seafront')
    expect(placePhrase('Camber Sands beach')).toBe('at Camber Sands beach')
    expect(placePhrase('Hyde Park')).toBe('at Hyde Park')
    expect(placePhrase('Brighton Pier')).toBe('at Brighton Pier')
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
