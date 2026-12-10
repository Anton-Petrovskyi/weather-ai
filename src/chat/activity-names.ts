// How an activity is named inside a sentence: "Good for ___", "… for ___." Built-in display
// names ("Cycling commute", "Beach") read badly there; custom activities use the user's words.
import type { ChatActivity } from './types'

const BUILT_IN_SENTENCE_NAMES: Readonly<Record<string, string>> = {
  umbrella: 'umbrella checks',
  cycling: 'cycling',
  beach: 'the beach',
}

export function sentenceNameOf(activity: ChatActivity): string {
  return BUILT_IN_SENTENCE_NAMES[activity.id] ?? activity.name
}
