// How an activity is named inside a sentence: "Good for ___", "warn you about ___". Built-in
// display names ("Cycling commute", "Beach") read badly there; custom activities use the
// user's own words. Shared by the chat replies and the warn-level message after feedback.

const BUILT_IN_SENTENCE_NAMES: Readonly<Record<string, string>> = {
  umbrella: 'umbrella checks',
  cycling: 'cycling',
  beach: 'the beach',
}

export function activitySentenceName(activityId: string, activityName: string): string {
  return BUILT_IN_SENTENCE_NAMES[activityId] ?? activityName
}
