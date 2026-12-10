// Small outward-code -> location map so users can type "SW4" instead of a full address.
// No geocoding service in the POC; unknown codes are simply not resolved, and new places can
// only be saved at a code listed here. Coordinates are approximate centroids; each code sits in
// one of the mock weather regions. Injected via ChatDeps.postcodes; core/places does the lookup.
import type { PostcodeMap } from '@/core/places/types'

export const POSTCODE_MAP: PostcodeMap = {
  SW4: { lat: 51.4622, lon: -0.1381, regionId: 'london', area: 'Clapham' },
  E1: { lat: 51.5154, lon: -0.0583, regionId: 'london', area: 'Whitechapel' },
  EC2A: { lat: 51.5246, lon: -0.0833, regionId: 'london', area: 'Shoreditch' },
  BN1: { lat: 50.8279, lon: -0.1395, regionId: 'brighton', area: 'Brighton' },
  M1: { lat: 53.4794, lon: -2.2367, regionId: 'manchester', area: 'Manchester centre' },
  SE1: { lat: 51.498, lon: -0.09, regionId: 'london', area: 'Southwark' },
  SW1: { lat: 51.4975, lon: -0.1357, regionId: 'london', area: 'Westminster' },
  N1: { lat: 51.5383, lon: -0.0995, regionId: 'london', area: 'Islington' },
  E2: { lat: 51.529, lon: -0.06, regionId: 'london', area: 'Bethnal Green' },
  E8: { lat: 51.5413, lon: -0.061, regionId: 'london', area: 'Hackney' },
  W1: { lat: 51.5142, lon: -0.144, regionId: 'london', area: 'West End' },
  NW1: { lat: 51.5363, lon: -0.1426, regionId: 'london', area: 'Camden' },
  SW11: { lat: 51.468, lon: -0.166, regionId: 'london', area: 'Battersea' },
  E14: { lat: 51.505, lon: -0.02, regionId: 'london', area: 'Canary Wharf' },
  SE10: { lat: 51.48, lon: -0.005, regionId: 'london', area: 'Greenwich' },
  SW9: { lat: 51.465, lon: -0.115, regionId: 'london', area: 'Brixton' },
  BN2: { lat: 50.824, lon: -0.118, regionId: 'brighton', area: 'Kemptown, Brighton' },
  M4: { lat: 53.484, lon: -2.228, regionId: 'manchester', area: 'Ancoats, Manchester' },
  EH1: { lat: 55.95, lon: -3.19, regionId: 'edinburgh', area: 'Edinburgh Old Town' },
}
