// UK forecast regions used by the mock provider. The real tower API answers for any point in the
// UK; the mock snaps a lat/lon to the nearest of these four regions and forecasts for that.

export const REGION_IDS = ['london', 'brighton', 'manchester', 'edinburgh'] as const

export type RegionId = (typeof REGION_IDS)[number]

export interface Region {
  id: RegionId
  name: string
  lat: number
  lon: number
}

export const REGIONS: readonly Region[] = [
  { id: 'london', name: 'London', lat: 51.5072, lon: -0.1276 },
  { id: 'brighton', name: 'Brighton', lat: 50.8225, lon: -0.1372 },
  { id: 'manchester', name: 'Manchester', lat: 53.4808, lon: -2.2426 },
  { id: 'edinburgh', name: 'Edinburgh', lat: 55.9533, lon: -3.1883 },
]

const DEGREES_TO_RADIANS = Math.PI / 180

/**
 * Squared equirectangular distance in degrees. Fine for ranking UK points by distance:
 * longitude is scaled by cos(latitude) so a degree east counts less than a degree north.
 */
function squaredDistance(lat: number, lon: number, region: Region): number {
  const meanLatRadians = ((lat + region.lat) / 2) * DEGREES_TO_RADIANS
  const northDelta = lat - region.lat
  const eastDelta = (lon - region.lon) * Math.cos(meanLatRadians)
  return northDelta * northDelta + eastDelta * eastDelta
}

/** The region whose centre is closest to the point. */
export function nearestRegion(lat: number, lon: number): Region {
  return REGIONS.reduce((nearest, region) =>
    squaredDistance(lat, lon, region) < squaredDistance(lat, lon, nearest) ? region : nearest,
  )
}

export function isRegionId(id: string): id is RegionId {
  return (REGION_IDS as readonly string[]).includes(id)
}

/** The region with this id (ids come from REGION_IDS, so it always exists). */
export function regionById(id: RegionId): Region {
  const region = REGIONS.find((candidate) => candidate.id === id)
  if (region === undefined) throw new Error(`Unknown region: ${id}`)
  return region
}
