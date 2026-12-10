// Test builder for Intents: an empty "unsupported" intent with every field present, so specs
// only spell out the fields they care about.
import type { Intent } from './schema'

export function makeIntent(set: Partial<Intent> = {}): Intent {
  return {
    kind: 'unsupported',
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
    ...set,
  }
}
