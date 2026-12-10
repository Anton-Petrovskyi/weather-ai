// How an activity is named inside a sentence: "Good for ___", "… for ___." (see
// core/activities/activity-names.ts for the built-in sentence names).
import { activitySentenceName } from '@/core/activities/activity-names'
import type { ChatActivity } from './types'

export function sentenceNameOf(activity: ChatActivity): string {
  return activitySentenceName(activity.id, activity.name)
}

/** Mid-sentence, after "their" or "for": "soccer", "school pickup", "the beach". */
export function inlineNameOf(activity: ChatActivity): string {
  const name = sentenceNameOf(activity)
  return name.charAt(0).toLowerCase() + name.slice(1)
}
