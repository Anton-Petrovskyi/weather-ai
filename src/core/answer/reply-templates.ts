// Fixed chat replies that are not weather verdicts: clarifying questions, the redirect for
// off-topic messages, confirmations before saving routines/activities, and acknowledgements.
// No LLM is needed for any of them, so the app still talks when the LLM is down.
import type { FeedbackRating, Weekday } from '../intent/schema'
import { WEEKDAYS } from '../intent/schema'

export const UNSUPPORTED_REPLY =
  'I can help with weather for your plans — umbrella, cycling, beach, or anything outdoors.'

export const TIME_CLARIFICATION_REPLY =
  'When are you thinking — today, tomorrow, or a day this week?'

export const ACTIVITY_CLARIFICATION_REPLY = 'Which activity is that for?'

export const ROUTINE_NEEDS_DETAILS_REPLY =
  'Tell me where from, which days and what time, e.g. "I cycle home from work weekdays at 17:45".'

export const PLACE_NEEDS_DETAILS_REPLY =
  'Tell me what to call the place and its postcode, e.g. "my gym is at SE1".'

export const ROUTINE_SAVED_REPLY =
  "Saved. I'll keep an eye on the weather for that ride and message you only if it matters."

export const ACTION_DECLINED_REPLY = "No problem — I haven't saved anything."

/** A Yes/No on a card that was already answered, or that isn't there. */
export const NOTHING_TO_ANSWER_REPLY = "That one's already been dealt with — nothing more to do."

/** Something broke while answering: an honest apology instead of an error page. */
export const ERROR_REPLY = "Sorry — I couldn't check that just now. Try again in a moment."

/** What to call a place when asking "Which ___ did you mean?". */
const PLACE_NOUNS: Readonly<Record<string, string>> = { beach: 'beach' }
const DEFAULT_PLACE_NOUN = 'place'
/** Three or more consecutive days read better as a range: "Mon–Fri". */
const MIN_DAYS_FOR_RANGE = 3

/** "Which beach did you mean — Brighton seafront, or somewhere else?" */
export function renderPlaceClarification(
  candidateLabels: readonly string[],
  activityId: string | null,
): string {
  const noun = PLACE_NOUNS[activityId ?? ''] ?? DEFAULT_PLACE_NOUN
  if (candidateLabels.length === 0) return `Which ${noun} did you mean?`
  return `Which ${noun} did you mean — ${candidateLabels.join(', ')}, or somewhere else?`
}

/** Prefix for an answer after the user didn't pick a place: we ask only once. */
export function renderAssumedPlace(placeLabel: string): string {
  return `I'll assume ${placeLabel}.`
}

export function renderUnknownPlace(placeRef: string): string {
  return `I don't know where "${placeRef}" is yet — try one of your saved places or a postcode, or tell me "my gym is at SE1".`
}

/** 'Save "Gym" at SW4 0AA (Clapham)?' */
export function renderPlaceConfirmation(label: string, postcode: string, area: string): string {
  return `Save "${label}" at ${postcode} (${area})?`
}

export function renderPlaceSaved(label: string): string {
  return `Saved "${label}". Ask about the weather there, or use it in a routine.`
}

export interface RoutineConfirmationInput {
  startLabel: string
  endLabel: string | null
  days: readonly Weekday[]
  /** "HH:mm". */
  departTime: string
  /** What the routine is, for anything but a ride: "school pickup" (then one place is "at"). */
  activityName?: string
}

/** "Save your ride Shoreditch → Clapham, Mon–Fri at 17:45? I'll message you only if …" */
export function renderRoutineConfirmation(input: RoutineConfirmationInput): string {
  const noun = input.activityName ?? 'ride'
  const onePlace = input.activityName === undefined ? 'from' : 'at'
  const route =
    input.endLabel === null
      ? `${onePlace} ${input.startLabel}`
      : `${input.startLabel} → ${input.endLabel}`
  const schedule = `${describeDays(input.days)} at ${input.departTime}`
  return `Save your ${noun} ${route}, ${schedule}? I'll message you only if the weather's worth knowing about.`
}

/** "every day", "Mon–Fri", "Mon, Wed". */
export function describeDays(days: readonly Weekday[]): string {
  const ordered = WEEKDAYS.filter((day) => days.includes(day))
  if (ordered.length === WEEKDAYS.length) return 'every day'
  return dayRange(ordered) ?? ordered.map(shortDay).join(', ')
}

/** "Mon–Fri" for three or more consecutive days; null otherwise. */
function dayRange(ordered: readonly Weekday[]): string | null {
  const [first] = ordered
  const last = ordered.at(-1)
  if (first === undefined || last === undefined || ordered.length < MIN_DAYS_FOR_RANGE) return null
  const firstIndex = WEEKDAYS.indexOf(first)
  const isConsecutive = ordered.every(
    (day, offset) => WEEKDAYS.indexOf(day) === firstIndex + offset,
  )
  return isConsecutive ? `${shortDay(first)}–${shortDay(last)}` : null
}

function shortDay(day: Weekday): string {
  return day.charAt(0).toUpperCase() + day.slice(1)
}

export function renderCustomActivityOffer(activityText: string): string {
  return `Want me to remember ${activityText} with these conditions?`
}

export function renderCustomActivitySaved(activityName: string): string {
  return `Saved ${activityName}. Ask me about it any time.`
}

/** `changeDescription` comes from describePreferenceChange. */
export function renderPreferenceSaved(changeDescription: string): string {
  return `Got it. ${changeDescription}`
}

const FEEDBACK_THANKS: Record<FeedbackRating, string> = {
  useful: 'Thanks — glad it helped.',
  not_needed: "Thanks — noted. I'll bear that in mind next time.",
}

export function renderFeedbackThanks(rating: FeedbackRating): string {
  return FEEDBACK_THANKS[rating]
}
