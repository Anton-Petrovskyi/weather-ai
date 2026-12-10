// Applies the cross-field rules the LLM's JSON schema can't express (Gemini accepts no unions
// or refinements): each optional field is kept only for the kind/activity that uses it, free
// text is trimmed (blank → null), and an activity outside the allowed list becomes "other".
import type { AllowedActivityIds, Intent, RoutineDraft } from './schema'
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
    routine: intent.kind === 'save_routine' ? cleanRoutine(intent.routine) : null,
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
