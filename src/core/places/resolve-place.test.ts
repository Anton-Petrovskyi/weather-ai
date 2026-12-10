import { describe, expect, it } from 'vitest'
import { type PlaceQuery, resolvePlace } from './resolve-place'
import type { KnownPlace, PostcodeMap } from './types'

const HOME: KnownPlace = {
  id: 'place-clapham',
  label: 'Clapham',
  aliases: ['home', 'my place'],
  tags: [],
  lat: 51.4622,
  lon: -0.1381,
  regionId: 'london',
  kind: 'home',
}
const WORK: KnownPlace = {
  id: 'place-shoreditch',
  label: 'Shoreditch',
  aliases: ['work', 'office'],
  tags: [],
  lat: 51.5265,
  lon: -0.0795,
  regionId: 'london',
  kind: 'work',
}
const BRIGHTON_SEAFRONT: KnownPlace = {
  id: 'place-brighton-seafront',
  label: 'Brighton seafront',
  aliases: [],
  tags: ['beach'],
  lat: 50.8197,
  lon: -0.1366,
  regionId: 'brighton',
  kind: 'public',
}
const MANCHESTER_CENTRE: KnownPlace = {
  id: 'place-manchester-centre',
  label: 'Manchester city centre',
  aliases: ['manchester'],
  tags: [],
  lat: 53.4808,
  lon: -2.2426,
  regionId: 'manchester',
  kind: 'public',
}
const SAMS_PLACES = [HOME, WORK, BRIGHTON_SEAFRONT, MANCHESTER_CENTRE]
const POSTCODES: PostcodeMap = {
  SW4: { lat: 51.4622, lon: -0.1381, regionId: 'london', area: 'Clapham' },
}

function resolve(placeRef: string | null, set: Partial<PlaceQuery> = {}) {
  return resolvePlace({
    placeRef,
    activityId: 'umbrella',
    places: SAMS_PLACES,
    postcodes: POSTCODES,
    ...set,
  })
}

describe('resolvePlace', () => {
  it('uses home when no place is given', () => {
    expect(resolve(null)).toEqual({ status: 'resolved', place: HOME, matchedBy: 'default' })
    expect(resolve('  ')).toMatchObject({ status: 'resolved', place: HOME })
  })

  it('asks where when no place is given for the beach', () => {
    expect(resolve(null, { activityId: 'beach' })).toEqual({
      status: 'ambiguous',
      candidates: [BRIGHTON_SEAFRONT],
      reason: 'needs_destination',
    })
  })

  it('offers only places tagged for the beach, not city centres', () => {
    const hove: KnownPlace = { ...BRIGHTON_SEAFRONT, id: 'hove', label: 'Hove', kind: 'saved' }
    const park: KnownPlace = { ...MANCHESTER_CENTRE, id: 'park', label: 'The park', kind: 'saved' }
    const result = resolve(null, { activityId: 'beach', places: [...SAMS_PLACES, hove, park] })
    expect(result).toMatchObject({ candidates: [BRIGHTON_SEAFRONT, hove] })
  })

  it("uses the user's own beach for the beach when they have one", () => {
    const myBeach: KnownPlace = {
      ...BRIGHTON_SEAFRONT,
      id: 'hove',
      kind: 'saved',
      aliases: ['the beach'],
    }
    const result = resolve(null, { activityId: 'beach', places: [HOME, myBeach] })
    expect(result).toMatchObject({ status: 'resolved', place: { id: 'hove' } })
  })

  it('matches labels and aliases whatever the case', () => {
    expect(resolve('shoreditch')).toMatchObject({ place: WORK, matchedBy: 'label' })
    expect(resolve('Office')).toMatchObject({ place: WORK, matchedBy: 'alias' })
    expect(resolve('my place')).toMatchObject({ place: HOME, matchedBy: 'alias' })
  })

  it('treats "the beach", "seaside" and "coast" as a question, not a place', () => {
    for (const ref of ['the beach', 'Seaside', 'the coast']) {
      expect(resolve(ref)).toEqual({
        status: 'ambiguous',
        candidates: [BRIGHTON_SEAFRONT],
        reason: 'generic_place',
      })
      expect(resolve(ref, { activityId: 'beach' })).toMatchObject({
        candidates: [BRIGHTON_SEAFRONT],
      })
    }
  })

  it('resolves a UK outward postcode, with or without the inward part', () => {
    const sw4 = resolve('sw4')
    expect(sw4).toMatchObject({ status: 'resolved', matchedBy: 'postcode' })
    expect(sw4.status === 'resolved' && sw4.place).toMatchObject({
      id: 'postcode:SW4',
      label: 'SW4',
      tags: [],
      regionId: 'london',
    })
    expect(resolve('SW4 6AB')).toMatchObject({ status: 'resolved', matchedBy: 'postcode' })
  })

  it('resolves a full postcode typed without the space by its outward code', () => {
    expect(resolve('sw40aa')).toMatchObject({ status: 'resolved', place: { id: 'postcode:SW4' } })
  })

  it('finds a saved place by name or alias when the user says "the gym" or "my gym"', () => {
    const gym: KnownPlace = {
      ...MANCHESTER_CENTRE,
      id: 'gym',
      label: 'Gym',
      aliases: ['gym'],
      kind: 'saved',
    }
    const places = [...SAMS_PLACES, gym]
    expect(resolve('the gym', { places })).toMatchObject({
      place: { id: 'gym' },
      matchedBy: 'label',
    })
    expect(resolve('my gym', { places })).toMatchObject({ place: { id: 'gym' } })
    const climbing: KnownPlace = { ...gym, id: 'wall', label: 'Castle', aliases: ['climbing wall'] }
    expect(resolve('the climbing wall', { places: [climbing] })).toMatchObject({
      place: { id: 'wall' },
      matchedBy: 'alias',
    })
  })

  it('still matches "my place" as the alias of home before dropping "my"', () => {
    expect(resolve('my place')).toMatchObject({ place: HOME, matchedBy: 'alias' })
  })

  it('does not know a postcode outside the map', () => {
    expect(resolve('M1 1AA')).toEqual({ status: 'unknown', ref: 'M1 1AA' })
  })

  it('matches the start of a label when only one place fits', () => {
    expect(resolve('Brighton')).toMatchObject({
      place: BRIGHTON_SEAFRONT,
      matchedBy: 'label_start',
    })
  })

  it('asks which one when several labels start the same way', () => {
    const brightonPier = { ...BRIGHTON_SEAFRONT, id: 'pier', label: 'Brighton pier' }
    const result = resolve('brighton', { places: [...SAMS_PLACES, brightonPier] })
    expect(result).toMatchObject({ status: 'ambiguous', reason: 'several_matches' })
  })

  it('reports a place it does not know, as the user wrote it', () => {
    expect(resolve(' Narnia ')).toEqual({ status: 'unknown', ref: 'Narnia' })
  })
})
