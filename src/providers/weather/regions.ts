// UK forecast regions used by the mock provider. Places map to a region; a forecast is per region.

export interface Region {
  id: string
  name: string
  lat: number
  lon: number
}

export const REGIONS = [
  { id: 'london', name: 'London', lat: 51.5072, lon: -0.1276 },
  { id: 'brighton', name: 'Brighton', lat: 50.8225, lon: -0.1372 },
  { id: 'manchester', name: 'Manchester', lat: 53.4808, lon: -2.2426 },
  { id: 'edinburgh', name: 'Edinburgh', lat: 55.9533, lon: -3.1883 },
  { id: 'bristol', name: 'Bristol', lat: 51.4545, lon: -2.5879 },
] as const satisfies readonly Region[]

export type RegionId = (typeof REGIONS)[number]['id']
