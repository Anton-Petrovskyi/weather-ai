import { describe, expect, it } from 'vitest'
import { nearestRegion, REGION_IDS } from './regions'

describe('nearestRegion', () => {
  it.each([
    { place: 'Clapham', lat: 51.4622, lon: -0.1381, expected: 'london' },
    { place: 'Brighton seafront', lat: 50.8197, lon: -0.1366, expected: 'brighton' },
    { place: 'Leeds', lat: 53.8008, lon: -1.5491, expected: 'manchester' },
    { place: 'Glasgow', lat: 55.8642, lon: -4.2518, expected: 'edinburgh' },
  ])('maps $place to $expected', ({ lat, lon, expected }) => {
    expect(nearestRegion(lat, lon).id).toBe(expected)
  })

  it('has exactly the four demo regions', () => {
    expect(REGION_IDS).toEqual(['london', 'brighton', 'manchester', 'edinburgh'])
  })
})
