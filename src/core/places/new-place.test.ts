import { describe, expect, it } from 'vitest'
import {
  checkNewPlace,
  cleanPlaceName,
  describeNewPlaceProblem,
  MAX_PLACE_NAME_LENGTH,
  type NewPlaceCheck,
} from './new-place'
import type { PostcodeMap } from './types'

const POSTCODES: PostcodeMap = {
  SW4: { lat: 51.4622, lon: -0.1381, regionId: 'london', area: 'Clapham' },
  SE1: { lat: 51.498, lon: -0.09, regionId: 'london', area: 'Southwark' },
}
const SAMS_PLACES = [
  { label: 'Clapham', aliases: ['home', 'my place'] },
  { label: 'Shoreditch', aliases: ['work', 'office'] },
]

function check(name: string, postcode = 'SE1'): NewPlaceCheck {
  return checkNewPlace({ name, postcode }, SAMS_PLACES, POSTCODES)
}

function problemOf(result: NewPlaceCheck): string {
  if (result.status === 'ok') throw new Error('expected a problem')
  return describeNewPlaceProblem(result)
}

describe('checkNewPlace', () => {
  it('locates a new place from the postcode map, capitalised, with its name as an alias', () => {
    expect(check('gym')).toEqual({
      status: 'ok',
      place: {
        label: 'Gym',
        aliases: ['gym'],
        postcode: 'SE1',
        area: 'Southwark',
        lat: 51.498,
        lon: -0.09,
        regionId: 'london',
      },
    })
  })

  it('keeps the full postcode the user gave and looks up its outward code', () => {
    const result = check('Gym', 'sw40aa')
    expect(result).toMatchObject({ status: 'ok', place: { postcode: 'SW4 0AA', area: 'Clapham' } })
  })

  it('drops a leading "my" or "the" from the name', () => {
    expect(check('my gym')).toMatchObject({ place: { label: 'Gym', aliases: ['gym'] } })
    expect(cleanPlaceName('  The   climbing wall ')).toBe('climbing wall')
  })

  it('refuses an empty name', () => {
    expect(check('   ')).toEqual({ status: 'empty_name' })
    expect(problemOf(check(''))).toBe('Give the place a name, e.g. "Gym".')
  })

  it('refuses a name longer than 40 characters', () => {
    expect(check('x'.repeat(MAX_PLACE_NAME_LENGTH))).toMatchObject({ status: 'ok' })
    expect(check('x'.repeat(MAX_PLACE_NAME_LENGTH + 1))).toEqual({ status: 'name_too_long' })
  })

  it('refuses a name the user already uses for a place, label or alias, whatever the case', () => {
    expect(check('clapham')).toEqual({ status: 'duplicate', name: 'clapham' })
    expect(check('Office')).toEqual({ status: 'duplicate', name: 'Office' })
    expect(problemOf(check('Home'))).toBe(
      'You already have a place called "Home". Pick another name.',
    )
  })

  it('refuses a postcode outside the map and suggests known ones', () => {
    const result = check('Gym', 'ZZ9 9ZZ')
    expect(result).toEqual({
      status: 'unknown_postcode',
      postcode: 'ZZ9 9ZZ',
      examples: ['SW4', 'SE1'],
    })
    expect(problemOf(result)).toBe(
      "I don't know ZZ9 9ZZ yet. I can save places at postcodes I know, e.g. SW4, SE1.",
    )
  })

  it('refuses text that is not a postcode at all', () => {
    expect(check('Gym', 'Brighton')).toMatchObject({
      status: 'unknown_postcode',
      postcode: 'Brighton',
    })
  })
})
