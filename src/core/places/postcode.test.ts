import { describe, expect, it } from 'vitest'
import { parsePostcode } from './postcode'

describe('parsePostcode', () => {
  it('keeps a full postcode and takes the part before the space as the outward code', () => {
    expect(parsePostcode('SW4 0AA')).toEqual({ outwardCode: 'SW4', postcode: 'SW4 0AA' })
  })

  it('reads a lower-case postcode typed without the space', () => {
    expect(parsePostcode('sw40aa')).toEqual({ outwardCode: 'SW4', postcode: 'SW4 0AA' })
  })

  it('accepts an outward code on its own', () => {
    expect(parsePostcode(' SW4 ')).toEqual({ outwardCode: 'SW4', postcode: 'SW4' })
  })

  it('handles an outward code that ends in a letter', () => {
    expect(parsePostcode('EC2A 4NE')).toEqual({ outwardCode: 'EC2A', postcode: 'EC2A 4NE' })
  })

  it('parses a well-formed code even when no map knows it', () => {
    expect(parsePostcode('ZZ9 9ZZ')).toEqual({ outwardCode: 'ZZ9', postcode: 'ZZ9 9ZZ' })
  })

  it('returns null for words and numbers', () => {
    for (const text of ['Brighton', '6', '', 'SW4 0A']) expect(parsePostcode(text)).toBeNull()
  })
})
