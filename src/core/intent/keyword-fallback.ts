// Keyword-based intent parser used when the LLM is unavailable (no key, provider down, bad
// output). Deterministic and dumb on purpose: an activity word (the user's own words for their
// custom activities first), a weather word, recognised time phrases and a known place name, a
// departure question ("what if I leave earlier?"), plain feedback ("didn't need that"), one
// of two fixed "save this place" phrasings, a repeating schedule ("weekdays at 8:15": a routine),
// a change to a routine ("I stopped cycling", "1h earlier now"; routine-change-words.ts) or a
// question about the best time ("when's best?" after an alert; follow-up-words.ts).
// Anything else is 'unsupported'; that is fine.
import { asksForBestTime, DEPARTURE_PATTERN, searchDirectionIn } from './follow-up-words'
import { matchRoutineChange } from './routine-change-words'
import { clockTimeIn, recurringDays, takesMinutes } from './schedule-words'
import type {
  AllowedActivityIds,
  FeedbackRating,
  Intent,
  PlaceDraft,
  RoutineChange,
  RoutineDraft,
} from './schema'

/** First match wins: "cycle home in the rain" is about cycling, not an umbrella. */
const ACTIVITY_KEYWORDS: ReadonlyArray<readonly [string, RegExp]> = [
  ['cycling', /\b(?:cycl\w*|bikes?|biking|ride|riding|commut\w*)\b/],
  ['beach', /\b(?:beach\w*|seaside|swim\w*)\b/],
  ['umbrella', /\b(?:umbrellas?|brolly|rain\w*|wet|drizzl\w*|showers?)\b/],
]

/** One of the user's custom activities as the fallback sees it. */
export interface CustomActivityWords {
  id: string
  /** Its name and the user's other words for it: "Soccer", "football", "footie". */
  words: readonly string[]
}

/** A UK postcode, full or outward only: "SE1", "SW4 0AA", "sw40aa". */
const POSTCODE_PATTERN = String.raw`[a-z]{1,2}\d[a-z\d]?(?:\s?\d[a-z]{2})?`
/** "my gym is at SE1", "my mum's is in SW4 0AA". */
const MY_PLACE_IS_AT = new RegExp(
  String.raw`\bmy\s+(.+?)\s+is\s+(?:at|in)\s+(${POSTCODE_PATTERN})\b`,
  'i',
)
/** "save SE1 as gym". */
const SAVE_POSTCODE_AS = new RegExp(
  String.raw`\bsave\s+(${POSTCODE_PATTERN})\s+as\s+(.+?)[.!?]*$`,
  'i',
)

const WEATHER_WORDS = /\b(?:weather|forecast|sunny|sun|cold|warm|hot|wind\w*|temperature)\b/

/** The departure moved without a clock time: the chat moves the routine's trip. */
const DEPARTURE_SHIFT = /\b(earlier|later)\b/

/** Feedback on the last alert or answer; only read when nothing else in the message was. */
const FEEDBACK_PATTERNS: ReadonlyArray<readonly [FeedbackRating, RegExp]> = [
  [
    'not_needed',
    /\b(?:did ?n[o'’]?t need|do ?n[o'’]?t need|not needed|was ?n['’]?t needed|unnecessary)\b/,
  ],
  ['useful', /\b(?:useful|helpful|thanks|thank you|cheers)\b/],
]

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
 * @param customActivities the user's custom activities and the words that name them.
 * @param contextActivityId the activity of the alert or offer the message replies to, if any:
 *   "when's best?" right after it is about that activity.
 */
export function keywordFallback(
  text: string,
  allowedIds: AllowedActivityIds,
  knownPlaceWords: readonly string[],
  customActivities: readonly CustomActivityWords[] = [],
  contextActivityId: string | null = null,
): Intent {
  const placeToSave = matchPlaceToSave(text.trim())
  if (placeToSave !== null) return savePlaceIntent(placeToSave)
  const lowerText = text.toLowerCase()
  const activity =
    matchCustomActivity(lowerText, allowedIds, customActivities) ??
    matchActivity(lowerText, allowedIds)
  const placeRef = matchPlace(lowerText, knownPlaceWords)
  const schedule = matchSchedule(lowerText, placeRef)
  const routineChange = matchRoutineChange(lowerText, schedule !== null)
  if (routineChange !== null) return changeRoutineIntent(activity, routineChange)
  if (schedule !== null) return { ...emptyIntent('save_routine'), activity, routine: schedule }
  const bestTime = bestTimeIntent(lowerText, activity ?? contextActivityId, contextActivityId)
  if (bestTime !== null) return { ...bestTime, placeRef }
  const kind = intentKind(activity, lowerText)
  return {
    ...emptyIntent(kind),
    activity,
    placeRef,
    timeRef: extractTimeRef(lowerText) ?? departureShift(lowerText),
    feedback: kind === 'feedback' ? feedbackRating(lowerText) : null,
  }
}

function emptyIntent(kind: Intent['kind']): Intent {
  return {
    kind,
    activity: null,
    activityText: null,
    placeRef: null,
    timeRef: null,
    customConditions: null,
    bestTime: null,
    routine: null,
    place: null,
    routineChange: null,
    preference: null,
    feedback: null,
    needsClarification: false,
    clarificationQuestion: null,
  }
}

/**
 * "what time should I pick?" right after the soccer alert, or "best time for a swim tomorrow?":
 * look for the best window. The direction ("later") or the day is the time to search.
 */
function bestTimeIntent(
  lowerText: string,
  activity: string | null,
  contextActivityId: string | null,
): Intent | null {
  if (activity === null || !asksForBestTime(lowerText, contextActivityId !== null)) return null
  const timeRef = searchDirectionIn(lowerText) ?? extractTimeRef(lowerText)
  return { ...emptyIntent('activity_check'), activity, timeRef, bestTime: true }
}

function changeRoutineIntent(activity: string | null, routineChange: RoutineChange): Intent {
  return { ...emptyIntent('change_routine'), activity, routineChange }
}

/**
 * "weekdays at 8:15", "every Tuesday and Thursday at 15:15": repeating days and a clock time
 * make a routine. The places are a guess ("to work" from home, else the named place or home);
 * right after the assistant's "Is this a regular thing?" the chat uses the offer's instead.
 */
function matchSchedule(lowerText: string, placeRef: string | null): RoutineDraft | null {
  const days = recurringDays(lowerText)
  const time = clockTimeIn(lowerText)
  if (days === null || time === null) return null
  const route = guessedRoute(lowerText, placeRef)
  return { ...route, days, time, durationMin: takesMinutes(lowerText) }
}

function guessedRoute(
  lowerText: string,
  placeRef: string | null,
): Omit<RoutineDraft, 'days' | 'time' | 'durationMin'> {
  if (/\bto work\b/.test(lowerText)) return { fromPlace: 'home', toPlace: 'work' }
  if (/\bhome from work\b|\bfrom work\b/.test(lowerText)) {
    return { fromPlace: 'work', toPlace: 'home' }
  }
  return { fromPlace: placeRef ?? 'home', toPlace: null }
}

/** The name and postcode in "my gym is at SE1" or "save SE1 as gym"; null for anything else. */
function matchPlaceToSave(text: string): PlaceDraft | null {
  const myPlace = MY_PLACE_IS_AT.exec(text)
  if (myPlace?.[1] !== undefined && myPlace[2] !== undefined) {
    return { name: myPlace[1], postcode: myPlace[2] }
  }
  const saveAs = SAVE_POSTCODE_AS.exec(text)
  if (saveAs?.[1] !== undefined && saveAs[2] !== undefined) {
    return { name: saveAs[2], postcode: saveAs[1] }
  }
  return null
}

function savePlaceIntent(place: PlaceDraft): Intent {
  return { ...emptyIntent('save_place'), place }
}

function matchActivity(lowerText: string, allowedIds: AllowedActivityIds): string | null {
  const match = ACTIVITY_KEYWORDS.find(
    ([activityId, pattern]) => allowedIds.includes(activityId) && pattern.test(lowerText),
  )
  return match?.[0] ?? null
}

/** The user's own words win: "swim" means their Swimming, not the built-in beach. */
function matchCustomActivity(
  lowerText: string,
  allowedIds: AllowedActivityIds,
  customActivities: readonly CustomActivityWords[],
): string | null {
  const match = customActivities.find(
    (activity) =>
      allowedIds.includes(activity.id) &&
      activity.words.some((word) => wholeWordPattern(word).test(lowerText)),
  )
  return match?.id ?? null
}

function intentKind(activity: string | null, lowerText: string): Intent['kind'] {
  if (activity !== null) return 'activity_check'
  if (WEATHER_WORDS.test(lowerText)) return 'forecast'
  if (DEPARTURE_PATTERN.test(lowerText)) return 'activity_check'
  if (feedbackRating(lowerText) !== null) return 'feedback'
  return 'unsupported'
}

function feedbackRating(lowerText: string): FeedbackRating | null {
  const match = FEEDBACK_PATTERNS.find(([, pattern]) => pattern.test(lowerText))
  return match?.[0] ?? null
}

/** "earlier" / "later" in a departure question with no clock time; null otherwise. */
function departureShift(lowerText: string): string | null {
  if (!DEPARTURE_PATTERN.test(lowerText)) return null
  return DEPARTURE_SHIFT.exec(lowerText)?.[1] ?? null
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
