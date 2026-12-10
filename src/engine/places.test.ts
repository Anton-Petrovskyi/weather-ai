// Specs for the "Your places" panel: the rows it shows, adding a saved place from the postcode
// map, and deleting one, with every refusal (home/work, public, another user's, unknown, in use).
// In-memory db with the seed, no LLM.
import { describe, expect, it } from 'vitest'
import { places, routines, users } from '@/db/schema'
import { SEEDED_PLACES } from '@/providers/places/places'
import { POSTCODE_MAP } from '@/providers/places/postcode-map'
import { addUserPlace, deleteUserPlace, listPlaceViews } from './places'
import { createEngineWorld, type EngineWorld } from './test-kit'

const SAM = 'user-sam'
const ALEX = 'user-alex'
const ALEX_GYM_ID = 'place-alex-gym'

/** Home, work, Clapham Common and London Fields Lido. */
const SAMS_SEEDED_PLACE_COUNT = 4

function samsPlaces(world: EngineWorld) {
  return listPlaceViews(world.places, SAM, POSTCODE_MAP)
}

function samsPlaceNamed(world: EngineWorld, label: string) {
  return samsPlaces(world).own.find((place) => place.label === label)
}

function addGym(world: EngineWorld, postcode = 'SE1'): string {
  addUserPlace(world.places, SAM, { name: 'Gym', postcode }, POSTCODE_MAP)
  const gym = samsPlaceNamed(world, 'Gym')
  if (gym === undefined) throw new Error('expected the gym in Sam’s places')
  return gym.id
}

function addAlexWithGym(world: EngineWorld): void {
  world.db.insert(users).values({ id: ALEX, name: 'Alex' }).run()
  world.db
    .insert(places)
    .values({
      id: ALEX_GYM_ID,
      userId: ALEX,
      label: 'Gym',
      kind: 'saved',
      lat: 51.498,
      lon: -0.09,
      regionId: 'london',
    })
    .run()
}

describe('listPlaceViews', () => {
  it("shows Sam's places with other names, postcode, region and the routine using them", () => {
    expect(samsPlaces(createEngineWorld()).own).toEqual([
      {
        id: 'place-clapham',
        label: 'Clapham',
        kind: 'Home',
        aliases: '"home", "my place"',
        location: 'SW4 (Clapham) · London forecast',
        usage: 'Used by: Ride home',
        deletable: false,
      },
      {
        id: 'place-shoreditch',
        label: 'Shoreditch',
        kind: 'Work',
        aliases: '"work", "office"',
        location: 'EC2A (Shoreditch) · London forecast',
        usage: 'Used by: Ride home',
        deletable: false,
      },
      {
        id: 'place-clapham-common',
        label: 'Clapham Common',
        kind: 'Saved',
        aliases: '"the common", "pitch", "football pitch"',
        location: 'SW4 (Clapham) · London forecast',
        usage: 'Used by: Soccer',
        deletable: true,
      },
      {
        id: 'place-london-fields-lido',
        label: 'London Fields Lido',
        kind: 'Saved',
        aliases: '"lido", "the lido", "pool"',
        location: 'E8 (Hackney) · London forecast',
        usage: 'Used by: Swimming',
        deletable: true,
      },
    ])
  })

  it('lists the public places separately, read-only', () => {
    const publicPlaces = samsPlaces(createEngineWorld()).public
    expect(publicPlaces.map((place) => place.label)).toEqual([
      'Brighton seafront',
      'Edinburgh city centre',
      'Manchester city centre',
    ])
    expect(publicPlaces[0]).toMatchObject({
      kind: 'Public',
      location: 'BN1 (Brighton) · Brighton forecast',
      deletable: false,
    })
  })

  it('offers every postcode in the map, labelled with its area', () => {
    const options = samsPlaces(createEngineWorld()).postcodes
    expect(options).toHaveLength(Object.keys(POSTCODE_MAP).length)
    expect(options).toContainEqual({ code: 'SE1', label: 'SE1 · Southwark' })
  })
})

describe('addUserPlace', () => {
  it('adds a saved place, unused and deletable', () => {
    const world = createEngineWorld()
    addGym(world)
    expect(samsPlaceNamed(world, 'Gym')).toMatchObject({
      label: 'Gym',
      kind: 'Saved',
      aliases: null,
      location: 'SE1 (Southwark) · London forecast',
      usage: 'Not used by any routine',
      deletable: true,
    })
  })

  it('refuses an empty name, a long name, a name in use and an unknown postcode', () => {
    const world = createEngineWorld()
    const add = (name: string, postcode: string) =>
      addUserPlace(world.places, SAM, { name, postcode }, POSTCODE_MAP)
    expect(() => add(' ', 'SE1')).toThrow('Give the place a name')
    expect(() => add('x'.repeat(41), 'SE1')).toThrow('40 characters or fewer')
    expect(() => add('home', 'SE1')).toThrow('You already have a place called "home"')
    expect(() => add('Gym', 'ZZ9')).toThrow("I don't know ZZ9 yet")
    expect(samsPlaces(world).own).toHaveLength(SAMS_SEEDED_PLACE_COUNT)
  })

  it("ignores another user's place of the same name", () => {
    const world = createEngineWorld()
    addAlexWithGym(world)
    expect(() => addGym(world)).not.toThrow()
  })
})

describe('deleteUserPlace', () => {
  it('deletes a saved place no routine uses', () => {
    const world = createEngineWorld()
    deleteUserPlace(world.places, SAM, addGym(world))
    expect(samsPlaces(world).own).toHaveLength(SAMS_SEEDED_PLACE_COUNT)
  })

  it('refuses home and work', () => {
    const world = createEngineWorld()
    expect(() => deleteUserPlace(world.places, SAM, 'place-clapham')).toThrow(
      "Clapham is your home place, so it can't be deleted.",
    )
    expect(() => deleteUserPlace(world.places, SAM, 'place-shoreditch')).toThrow('work place')
  })

  it("refuses a public place, another user's place and an unknown id alike", () => {
    const world = createEngineWorld()
    addAlexWithGym(world)
    for (const placeId of ['place-brighton-seafront', ALEX_GYM_ID, 'place-nope']) {
      expect(() => deleteUserPlace(world.places, SAM, placeId)).toThrow(
        `No place "${placeId}" in your places.`,
      )
    }
    expect(world.db.select().from(places).all()).toHaveLength(SEEDED_PLACES.length + 1)
  })

  it('refuses the seeded pitch and lido while the soccer and swim routines use them', () => {
    const world = createEngineWorld()
    expect(() => deleteUserPlace(world.places, SAM, 'place-clapham-common')).toThrow(
      'Clapham Common is used by "Soccer". Delete that routine first.',
    )
    expect(() => deleteUserPlace(world.places, SAM, 'place-london-fields-lido')).toThrow(
      'London Fields Lido is used by "Swimming". Delete that routine first.',
    )
  })

  it('refuses while a routine, even a paused one, starts or ends there', () => {
    const world = createEngineWorld()
    const gymId = addGym(world)
    world.db
      .insert(routines)
      .values({
        id: 'routine-gym',
        userId: SAM,
        activityId: 'cycling',
        name: 'Ride to the gym',
        rrule: 'FREQ=WEEKLY;BYDAY=MO;BYHOUR=18;BYMINUTE=0',
        startPlaceId: 'place-shoreditch',
        endPlaceId: gymId,
        durationMin: 20,
        active: false,
      })
      .run()
    expect(samsPlaceNamed(world, 'Gym')?.usage).toBe('Used by: Ride to the gym')
    expect(() => deleteUserPlace(world.places, SAM, gymId)).toThrow(
      'Gym is used by "Ride to the gym". Delete that routine first.',
    )
  })
})
