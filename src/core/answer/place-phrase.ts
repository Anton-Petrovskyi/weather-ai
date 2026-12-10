// The place part of an answer sentence with the right preposition: "at Brighton seafront" for a
// spot (a beach, seafront, park, pier, common or lido), "in Clapham" for an area, a town or a
// postcode.

/** Last words of a label that name a spot you are at, not an area you are in. */
const SPOT_WORDS: readonly string[] = ['beach', 'seafront', 'park', 'pier', 'common', 'lido']

/** "Brighton seafront" → "at Brighton seafront"; "Clapham" → "in Clapham". */
export function placePhrase(label: string): string {
  const lastWord = label.trim().toLowerCase().split(/\s+/).at(-1) ?? ''
  const preposition = SPOT_WORDS.includes(lastWord) ? 'at' : 'in'
  return `${preposition} ${label}`
}
