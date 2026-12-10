// Deterministic pseudo-random numbers for the mock weather. A string key (seed, region, date,
// hour, field) is hashed to 32 bits and fed to mulberry32, so the same key always gives the same
// number and no state is shared between calls. The mock never uses Math.random or Date.now.

const FNV_OFFSET_BASIS = 0x811c9dc5
const FNV_PRIME = 0x01000193
const MULBERRY_INCREMENT = 0x6d2b79f5
const TWO_TO_THE_32 = 4294967296

/** 32-bit FNV-1a hash of a string. */
export function hashString(text: string): number {
  let hash = FNV_OFFSET_BASIS
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, FNV_PRIME)
  }
  return hash >>> 0
}

/** mulberry32: a tiny 32-bit PRNG. Returns a generator of numbers in [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + MULBERRY_INCREMENT) >>> 0
    let mixed = state
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / TWO_TO_THE_32
  }
}

/** One deterministic number in [0, 1) for a key. */
export function unitRandom(key: string): number {
  return mulberry32(hashString(key))()
}

/** Maps a unit random number in [0, 1) to [-amplitude, +amplitude). */
export function signedNoise(unit: number, amplitude: number): number {
  return (unit * 2 - 1) * amplitude
}
