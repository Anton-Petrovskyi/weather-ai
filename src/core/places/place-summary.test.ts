import { describe, expect, it } from 'vitest'
import {
  describeAliases,
  describeLocation,
  describePlaceKind,
  describeUsage,
  placeDeletionRefusal,
  postcodeOptionLabel,
} from './place-summary'
import type { PostcodeMap } from './types'

const POSTCODES: PostcodeMap = {
  SW4: { lat: 51.4622, lon: -0.1381, regionId: 'london', area: 'Clapham' },
}
const GYM = { label: 'Gym', kind: 'saved' } as const

describe('describePlaceKind', () => {
  it('names each kind for the panel badge', () => {
    expect(
      ['home', 'work', 'saved', 'public'].map((kind) => describePlaceKind(kind as never)),
    ).toEqual(['Home', 'Work', 'Saved', 'Public'])
  })
})

describe('describeAliases', () => {
  it('quotes the other names the chat understands', () => {
    expect(describeAliases('Clapham', ['home', 'my place'])).toBe('"home", "my place"')
  })

  it('leaves out the label itself, so a saved "Gym" has no other names', () => {
    expect(describeAliases('Gym', ['gym'])).toBeNull()
  })
})

describe('describeLocation', () => {
  it('shows the postcode with its area and the forecast region', () => {
    expect(describeLocation('SW4', 'London', POSTCODES)).toBe('SW4 (Clapham) · London forecast')
    expect(describeLocation('SW4 0AA', 'London', POSTCODES)).toBe(
      'SW4 0AA (Clapham) · London forecast',
    )
  })

  it('shows a postcode the map does not know without an area', () => {
    expect(describeLocation('BN1', 'Brighton', POSTCODES)).toBe('BN1 · Brighton forecast')
  })

  it('shows just the region for a place with no postcode', () => {
    expect(describeLocation(null, 'Edinburgh', POSTCODES)).toBe('Edinburgh forecast')
  })
})

describe('describeUsage', () => {
  it('lists the routines that use the place', () => {
    expect(describeUsage(['Ride home'])).toBe('Used by: Ride home')
    expect(describeUsage(['Ride home', 'Gym ride'])).toBe('Used by: Ride home, Gym ride')
  })

  it('says when no routine uses it', () => {
    expect(describeUsage([])).toBe('Not used by any routine')
  })
})

describe('postcodeOptionLabel', () => {
  it('labels a picker option with its area', () => {
    expect(postcodeOptionLabel('SE1', 'Southwark')).toBe('SE1 · Southwark')
  })
})

describe('placeDeletionRefusal', () => {
  it('allows deleting a saved place no routine uses', () => {
    expect(placeDeletionRefusal(GYM, [])).toBeNull()
  })

  it('refuses while a routine uses the place, naming it', () => {
    expect(placeDeletionRefusal(GYM, ['Ride to the gym'])).toBe(
      'Gym is used by "Ride to the gym". Delete that routine first.',
    )
    expect(placeDeletionRefusal(GYM, ['A', 'B'])).toBe(
      'Gym is used by "A", "B". Delete those routines first.',
    )
  })

  it('never deletes home or work', () => {
    expect(placeDeletionRefusal({ label: 'Clapham', kind: 'home' }, [])).toBe(
      "Clapham is your home place, so it can't be deleted.",
    )
    expect(placeDeletionRefusal({ label: 'Shoreditch', kind: 'work' }, [])).not.toBeNull()
  })
})
