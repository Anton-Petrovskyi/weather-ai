// Small outward-code -> location map so users can type "SW4" instead of a full address.
// No geocoding service in the POC; unknown codes are simply not resolved.

export interface PostcodeLocation {
  lat: number
  lon: number
  regionId: string
}

export const POSTCODE_MAP: Readonly<Record<string, PostcodeLocation>> = {
  SW4: { lat: 51.4622, lon: -0.1381, regionId: 'london' },
  E1: { lat: 51.5154, lon: -0.0583, regionId: 'london' },
  EC2A: { lat: 51.5246, lon: -0.0833, regionId: 'london' },
  BN1: { lat: 50.8279, lon: -0.1395, regionId: 'brighton' },
  M1: { lat: 53.4794, lon: -2.2367, regionId: 'manchester' },
}

/** Look up an outward code (case/whitespace-insensitive). */
export function lookupPostcode(_outward: string): PostcodeLocation | undefined {
  throw new Error('Not implemented: lookupPostcode')
}
