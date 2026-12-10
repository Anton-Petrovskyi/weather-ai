// Applies the cross-field rules the LLM's JSON schema can't express (Gemini accepts no unions
// or refinements): each optional field is kept only for the kind/activity that uses it, free
// text is trimmed (blank → null), and an activity outside the allowed list becomes "other".
import type {
  AllowedActivityIds,
  Intent,
  PlaceDraft,
  RoutineChange,
  RoutineDraft,
  Weekday,
} from './schema'
import { OTHER_ACTIVITY } from './schema'

export function normalizeIntent(intent: Intent, allowedIds: AllowedActivityIds): Intent {
  const activity = allowedActivityOrOther(intent.activity, allowedIds)
  return {
    ...intent,
    activity,
    activityText: cleanText(intent.activityText),
    placeRef: cleanText(intent.placeRef),
    timeRef: cleanText(intent.timeRef),
    customConditions: activity === OTHER_ACTIVITY ? intent.customConditions : null,
    bestTime: intent.kind === 'activity_check' && intent.bestTime === true ? true : null,
    routine: intent.kind === 'save_routine' ? cleanRoutine(intent.routine) : null,
    place: intent.kind === 'save_place' ? cleanPlace(intent.place) : null,
    routineChange:
      intent.kind === 'change_routine' ? cleanRoutineChange(intent.routineChange) : null,
    preference: intent.kind === 'save_preference' ? intent.preference : null,
    feedback: intent.kind === 'feedback' ? intent.feedback : null,
    clarificationQuestion: intent.needsClarification
      ? cleanText(intent.clarificationQuestion)
      : null,
  }
}

/** Defensive: the schema already restricts the enum, but a hand-built Intent might not. */
function allowedActivityOrOther(
  activity: string | null,
  allowedIds: AllowedActivityIds,
): string | null {
  if (activity === null || activity === OTHER_ACTIVITY) return activity
  return allowedIds.includes(activity) ? activity : OTHER_ACTIVITY
}

function cleanText(text: string | null): string | null {
  const trimmed = text?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

/** A routine without a starting place can't be saved, so it is dropped. */
function cleanRoutine(routine: RoutineDraft | null): RoutineDraft | null {
  if (routine === null) return null
  const fromPlace = cleanText(routine.fromPlace)
  if (fromPlace === null) return null
  return { ...routine, fromPlace, toPlace: cleanText(routine.toPlace) }
}

/** A place needs both a name and a postcode to be offered for saving. */
function cleanPlace(place: PlaceDraft | null): PlaceDraft | null {
  if (place === null) return null
  const name = cleanText(place.name)
  const postcode = cleanText(place.postcode)
  if (name === null || postcode === null) return null
  return { name, postcode }
}

/**
 * Stop, pause and resume carry no fields; an update keeps only what it changes (empty day
 * lists and a zero shift change nothing). Precedence between fields is applyRoutineChange's.
 */
function cleanRoutineChange(change: RoutineChange | null): RoutineChange | null {
  if (change === null) return null
  const unchanged: RoutineChange = {
    action: change.action,
    days: null,
    removeDays: null,
    time: null,
    shiftMinutes: null,
    durationMin: null,
  }
  if (change.action !== 'update') return unchanged
  return {
    ...unchanged,
    days: nonEmptyDays(change.days),
    removeDays: nonEmptyDays(change.removeDays),
    time: cleanText(change.time),
    shiftMinutes: change.shiftMinutes === 0 ? null : change.shiftMinutes,
    durationMin: change.durationMin,
  }
}

function nonEmptyDays(days: Weekday[] | null): Weekday[] | null {
  return days === null || days.length === 0 ? null : days
}
