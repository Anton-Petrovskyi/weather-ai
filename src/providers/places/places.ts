// Seeded places for the demo user. Each place belongs to a forecast region.

export interface Place {
  id: string
  label: string
  lat: number
  lon: number
  regionId: string
  postcode?: string | undefined
}

export const SEEDED_PLACES = [
  {
    id: 'place-clapham',
    label: 'Clapham',
    lat: 51.4622,
    lon: -0.1381,
    regionId: 'london',
    postcode: 'SW4',
  },
  {
    id: 'place-shoreditch',
    label: 'Shoreditch',
    lat: 51.5265,
    lon: -0.0795,
    regionId: 'london',
    postcode: 'EC2A',
  },
  {
    id: 'place-brighton-seafront',
    label: 'Brighton seafront',
    lat: 50.8197,
    lon: -0.1366,
    regionId: 'brighton',
    postcode: 'BN1',
  },
] as const satisfies readonly Place[]
