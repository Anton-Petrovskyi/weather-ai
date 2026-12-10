// Reads what a user typed as a UK postcode: a full one ("SW4 0AA", "sw40aa") or just the
// outward code ("SW4"). The outward code is what the local postcode map knows; the full postcode
// is kept for display and storage. Pure, no lookup service.

/** Outward code, optionally followed by the inward code (with or without the space). */
const UK_POSTCODE = /^([a-z]{1,2}\d[a-z\d]?)(?: ?(\d[a-z]{2}))?$/

export interface ParsedPostcode {
  /** Upper case, e.g. "SW4": the key into the postcode map. */
  outwardCode: string
  /** "SW4 0AA" for a full postcode, or the outward code alone when that is all that was given. */
  postcode: string
}

/** null when the text is not shaped like a UK postcode. */
export function parsePostcode(text: string): ParsedPostcode | null {
  const match = UK_POSTCODE.exec(text.trim().toLowerCase().replace(/\s+/g, ' '))
  const outward = match?.[1]
  if (outward === undefined) return null
  const outwardCode = outward.toUpperCase()
  const inwardCode = match?.[2]?.toUpperCase()
  return {
    outwardCode,
    postcode: inwardCode === undefined ? outwardCode : `${outwardCode} ${inwardCode}`,
  }
}
