// The keyword reading of a follow-up about when to do something. Right after a rain alert or a
// routine offer, "what if I schedule it later?", "what time should I pick?", "when's best?" or
// "can I move it?" ask for the best time for that plan; with an activity named, "best time for
// a swim tomorrow?" asks it anywhere. A departure moved on its own ("what if I leave earlier?")
// stays a check of the moved trip (src/chat/ground-trip.ts). Deterministic, like the fallback.

/**
 * "what if I leave earlier?", "if I go at 16:30": a check with no activity named. After a
 * notification the chat reads it as that routine's trip, moved.
 */
export const DEPARTURE_PATTERN =
  /\b(?:leave|leaving|go|going|set off|setting off|head off)\s+(?:earlier|later|at|now|before|after)\b/

/** In an alert's or offer's context: another time for the same plan. */
const CONTEXT_FOLLOW_UP =
  /\b(?:later|earlier|what time|which time|best time|when(?:'s|’s| is) (?:it )?best|move it|reschedule|another time)\b/

/** Anywhere: the best time asked for outright. */
const BEST_TIME =
  /\b(?:best time|when(?:'s|’s| is) (?:it )?best|which time|what time (?:is best|should i|to))\b/

const SEARCH_DIRECTION = /\b(earlier|later)\b/

export type SearchDirection = 'earlier' | 'later'

/** A follow-up the chat reads in the alert's or offer's context, best time or moved departure. */
export function isContextFollowUp(lowerText: string): boolean {
  return CONTEXT_FOLLOW_UP.test(lowerText) || DEPARTURE_PATTERN.test(lowerText)
}

/** Whether the message asks for the best time; `inContext`: right after an alert or offer. */
export function asksForBestTime(lowerText: string, inContext: boolean): boolean {
  if (BEST_TIME.test(lowerText)) return true
  if (!inContext || DEPARTURE_PATTERN.test(lowerText)) return false
  return CONTEXT_FOLLOW_UP.test(lowerText)
}

/** "later" or "earlier" when the message says which way to look; null otherwise. */
export function searchDirectionIn(text: string | null): SearchDirection | null {
  const word = SEARCH_DIRECTION.exec((text ?? '').toLowerCase())?.[1]
  return word === 'earlier' || word === 'later' ? word : null
}
