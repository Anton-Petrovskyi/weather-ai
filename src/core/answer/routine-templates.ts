// Fixed chat replies about routines learned or changed in the chat: the "Is this a regular
// thing?" offer, its strong header, the confirm cards for a change ("Ride home: Mon–Fri 17:00
// → 16:00?") and the results. Templates only, so routines work with no LLM.
import type { Weekday } from '../intent/schema'
import { describeDays } from './reply-templates'

export const ROUTINE_OFFER_TEXT =
  "Is this a regular thing? Tell me the days and time — I'll keep an eye on the weather and message you only when it changes."

export const ROUTINE_CHANGE_NEEDS_DETAILS_REPLY =
  'Tell me what changed, e.g. "I cycle 1h earlier now" or "I stopped cycling".'

export const NO_ROUTINES_REPLY =
  "You don't have any routines yet. Tell me the days and time and I'll watch it."

export const WHICH_ROUTINE_REPLY = 'Which one?'

export const NO_DAYS_LEFT_REPLY = 'That would leave no days. Delete it instead?'

export const PAST_MIDNIGHT_REPLY =
  'That would move it past midnight. Tell me the new time instead, e.g. "at 00:30".'

export const ROUTINE_KEPT_REPLY = "OK — I've left it as it is."

/** What doing the activity is called in "Tell me when you ___". */
const ACTIVITY_VERBS: Readonly<Record<string, string>> = { cycling: 'ride' }
const DEFAULT_ACTIVITY_VERB = 'go'

/** "You've asked about cycling around 17:00 on Mon and Tue." */
export function renderAskedAbout(activityName: string, time: string, askedDays: Weekday[]): string {
  return `You've asked about ${activityName} around ${time} on ${dayList(askedDays)}.`
}

/** "Watching cycling Mon–Fri 17:00 · Work → Home. I'll message you only if rain is likely." */
export function renderWatching(activityName: string, when: string, route: string): string {
  return `Watching ${activityName} ${when} · ${route}. I'll message you only if rain is likely.`
}

export function renderNoRoutineFor(activityId: string, activityName: string): string {
  const verb = ACTIVITY_VERBS[activityId] ?? DEFAULT_ACTIVITY_VERB
  return `You don't have a ${activityName} routine. Tell me when you ${verb} and I'll watch it.`
}

/** "Stop watching Ride home (Mon–Fri 17:00)?" */
export function renderStopConfirmation(routineName: string, when: string): string {
  return `Stop watching ${routineName} (${when})?`
}

export function renderPauseConfirmation(routineName: string, when: string): string {
  return `Pause ${routineName} (${when})? I won't check it until you resume it.`
}

export function renderResumeConfirmation(routineName: string, when: string): string {
  return `Resume ${routineName} (${when})?`
}

/** "Ride home: Mon–Fri 17:00 → 16:00?"; `change` comes from describeRoutineChange. */
export function renderChangeConfirmation(routineName: string, change: string): string {
  return `${routineName}: ${change}?`
}

export function renderAlreadyYourRoutine(routineName: string, when: string): string {
  return `That's already your routine: ${routineName}, ${when}.`
}

export function renderAlreadyInState(routineName: string, active: boolean): string {
  return active ? `${routineName} is already on.` : `${routineName} is already paused.`
}

export function renderRoutineDeleted(routineName: string): string {
  return `Deleted ${routineName}. I won't message you about it any more.`
}

export function renderRoutinePaused(routineName: string): string {
  return `Paused ${routineName}. I won't check it until you resume it.`
}

export function renderRoutineResumed(routineName: string): string {
  return `${routineName} is back on. I'll message you only if it matters.`
}

/** "Updated Ride home: Tue, Fri 18:00, 120 min." */
export function renderRoutineUpdated(
  routineName: string,
  when: string,
  durationMin: number,
): string {
  return `Updated ${routineName}: ${when}, ${durationMin} min.`
}

export function renderOfferSnoozed(activityName: string): string {
  return `OK — I won't ask about ${activityName} for a week.`
}

export function renderOfferNever(activityName: string): string {
  return `OK — I won't ask about ${activityName} again.`
}

/** The card's hint when the question's place is unknown: 'tell me "my school is at SW9"'. */
export function renderAddPlaceFirst(placeRef: string): string {
  return `Add the place first: tell me "my ${placeRef} is at SW9".`
}

/** "Mon", "Mon and Tue", "Mon, Tue and Thu". */
function dayList(days: Weekday[]): string {
  const names = describeDays(days) === 'every day' ? ['every day'] : days.map(shortDay)
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

function shortDay(day: Weekday): string {
  return day.charAt(0).toUpperCase() + day.slice(1)
}
