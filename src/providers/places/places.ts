// Seeded places: the demo user's home, work and saved places (the pitch and the lido his
// routines use), plus public places anyone can ask about.
// Each place belongs to a forecast region; aliases are the other names people use for it, and
// tags say which activities it is a destination for (only beach-tagged places are offered for
// the beach).
import type { PlaceKind } from '@/core/places/types'

export interface Place {
  id: string
  label: string
  kind: PlaceKind
  aliases: string[]
  tags: string[]
  lat: number
  lon: number
  regionId: string
  postcode?: string | undefined
}

export const SEEDED_PLACES: readonly Place[] = [
  {
    id: 'place-clapham',
    label: 'Clapham',
    kind: 'home',
    aliases: ['home', 'my place'],
    tags: [],
    lat: 51.4622,
    lon: -0.1381,
    regionId: 'london',
    postcode: 'SW4',
  },
  {
    id: 'place-shoreditch',
    label: 'Shoreditch',
    kind: 'work',
    aliases: ['work', 'office'],
    tags: [],
    lat: 51.5265,
    lon: -0.0795,
    regionId: 'london',
    postcode: 'EC2A',
  },
  {
    id: 'place-clapham-common',
    label: 'Clapham Common',
    kind: 'saved',
    aliases: ['clapham common', 'the common', 'pitch', 'football pitch'],
    tags: [],
    lat: 51.4618,
    lon: -0.1384,
    regionId: 'london',
    postcode: 'SW4',
  },
  {
    id: 'place-london-fields-lido',
    label: 'London Fields Lido',
    kind: 'saved',
    aliases: ['lido', 'the lido', 'pool'],
    tags: [],
    lat: 51.5413,
    lon: -0.061,
    regionId: 'london',
    postcode: 'E8',
  },
  {
    id: 'place-brighton-seafront',
    label: 'Brighton seafront',
    kind: 'public',
    aliases: ['brighton', 'brighton beach'],
    tags: ['beach'],
    lat: 50.8197,
    lon: -0.1366,
    regionId: 'brighton',
    postcode: 'BN1',
  },
  {
    id: 'place-manchester-centre',
    label: 'Manchester city centre',
    kind: 'public',
    aliases: ['manchester'],
    tags: [],
    lat: 53.4808,
    lon: -2.2426,
    regionId: 'manchester',
    postcode: 'M1',
  },
  {
    id: 'place-edinburgh-centre',
    label: 'Edinburgh city centre',
    kind: 'public',
    aliases: ['edinburgh'],
    tags: [],
    lat: 55.9533,
    lon: -3.1883,
    regionId: 'edinburgh',
    postcode: 'EH1',
  },
]
