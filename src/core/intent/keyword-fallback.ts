// Keyword-based intent parser used when the LLM is unavailable (no key, provider down, bad
// output). Deterministic and dumb on purpose: an activity word, a weather word, recognised
// time phrases and a known place name. Anything else is 'unsupported'; that is fine.
import type { AllowedActivityIds, Intent } from './schema'

/** First match wins: "cycle home in the rain" is about cycling, not an umbrella. */
const ACTIVITY_KEYWORDS: ReadonlyArray<readonly [string, RegExp]> = [
  ['cycling', /\b(?:cycl\w*|bikes?|biking|ride|riding|commut\w*)\b/],
  ['beach', /\b(?:beach\w*|seaside|swim\w*)\b/],
  ['umbrella', /\b(?:umbrellas?|brolly|rain\w*|wet|drizzl\w*|showers?)\b/],
]

const WEATHER_WORDS = /\b(?:weather|forecast|sunny|sun|cold|warm|hot|wind\w*|temperature)\b/

/** Longest alternatives first so "at 6pm" is one phrase, not "at 6" + "pm". */
const TIME_PHRASES: readonly RegExp[] = [
  /today|tonight|tomorrow|tmrw|tmr|tomoz/,
  /(?:this |next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)/,
  /(?:this |next )?weekend/,
  /(?:this |in the )?(?:morning|afternoon|arvo|evening)/,
  /(?:at )?\d{1,2}(?::[0-5]\d)? ?(?:am|pm)/,
  /at \d{1,2}(?::[0-5]\d)?/,
  /\d{1,2}:[0-5]\d/,
]
const TIME_PHRASE_PATTERN = new RegExp(
  `\\b(?:${TIME_PHRASES.map((phrase) => phrase.source).join('|')})\\b`,
  'g',
)

/**
 * @param knownPlaceWords the user's place labels and aliases ("Clapham", "home", "work");
 *   the matched one is returned as written there.
 */
export function keywordFallback(
  text: string,
  allowedIds: AllowedActivityIds,
  knownPlaceWords: readonly string[],
): Intent {
  const lowerText = text.toLowerCase()
  const activity = matchActivity(lowerText, allowedIds)
  return {
    kind: intentKind(activity, lowerText),
    activity,
    activityText: null,
    placeRef: matchPlace(lowerText, knownPlaceWords),
    timeRef: extractTimeRef(lowerText),
    customConditions: null,
    routine: null,
    preference: null,
    feedback: null,
    needsClarification: false,
    clarificationQuestion: null,
  }
}

function matchActivity(lowerText: string, allowedIds: AllowedActivityIds): string | null {
  const match = ACTIVITY_KEYWORDS.find(
    ([activityId, pattern]) => allowedIds.includes(activityId) && pattern.test(lowerText),
  )
  return match?.[0] ?? null
}

function intentKind(activity: string | null, lowerText: string): Intent['kind'] {
  if (activity !== null) return 'activity_check'
  if (WEATHER_WORDS.test(lowerText)) return 'forecast'
  return 'unsupported'
}

/** The recognised time phrases, in the order they appear; null when there are none. */
function extractTimeRef(lowerText: string): string | null {
  const phrases = [...lowerText.matchAll(TIME_PHRASE_PATTERN)].map((match) => match[0])
  return phrases.length > 0 ? phrases.join(' ') : null
}

/** Longest place word first, so "Brighton seafront" wins over "Brighton". */
function matchPlace(lowerText: string, knownPlaceWords: readonly string[]): string | null {
  const longestFirst = [...knownPlaceWords].sort((first, second) => second.length - first.length)
  const found = longestFirst.find((word) => wholeWordPattern(word).test(lowerText))
  return found ?? null
}

function wholeWordPattern(word: string): RegExp {
  const escaped = word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(String.raw`\b${escaped}\b`)
}
