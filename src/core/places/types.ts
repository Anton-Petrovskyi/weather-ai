// Place shapes core needs to resolve a user's place reference. The places provider and db
// map their rows into these, so core never imports from src/providers or src/db.

export type PlaceKind = 'home' | 'work' | 'saved' | 'public'

export interface KnownPlace {
  id: string
  label: string
  /** Other names the user may use, e.g. "home", "my place" (home) or "work", "office" (work). */
  aliases: string[]
  /** What the place is good for, matched against activities: ['beach'] for a seafront. */
  tags: string[]
  lat: number
  lon: number
  regionId: string
  kind: PlaceKind
}

export interface PostcodeLocation {
  lat: number
  lon: number
  regionId: string
  /** The neighbourhood or town the code covers ("Southwark"), shown next to the code. */
  area: string
}

/** UK outward code (upper case, e.g. "SW4") → location. */
export type PostcodeMap = Readonly<Record<string, PostcodeLocation>>
