// Questions the assistant asks when it cannot go on (which place? when? which activity? which
// routine?) and
// how the user's next message is read as the answer. Each request is asked about only once:
// after an answer, grounding assumes (first candidate place, next 12 hours) instead of asking.
import type { Intent } from '@/core/intent/schema'
import { OTHER_ACTIVITY } from '@/core/intent/schema'
import type { PendingClarification } from './types'

/** Kinds that are clearly a new request, never an answer to "which place?". */
const NEW_REQUEST_KINDS: readonly Intent['kind'][] = [
  'save_routine',
  'save_preference',
  'save_place',
  'feedback',
]

type Candidate = PendingClarification['candidates'][number]

export function askAbout(
  awaiting: PendingClarification['awaiting'],
  intent: Intent,
  candidates: Candidate[],
): PendingClarification {
  return { awaiting, intent, candidates }
}

/**
 * The waiting request completed with the user's answer, or null when the message is a new
 * request instead (then it is handled on its own and the question is dropped).
 */
export function mergeAnswer(
  pending: PendingClarification,
  answer: Intent,
  message: string,
): Intent | null {
  if (pending.awaiting === 'routine') {
    return namedCandidate(message, pending.candidates) === undefined ? null : pending.intent
  }
  if (isNewRequest(pending, answer)) return null
  switch (pending.awaiting) {
    case 'place': {
      const placeRef = namedCandidate(message, pending.candidates)?.label ?? answer.placeRef
      return { ...pending.intent, placeRef }
    }
    case 'time':
      return { ...pending.intent, timeRef: answer.timeRef }
    case 'activity':
      return withActivityAnswer(pending, answer, message)
  }
}

/** The id of the candidate the message names ("Ride home Mon–Fri 17:00", "ride home"). */
export function namedCandidateId(pending: PendingClarification, message: string): string | null {
  return namedCandidate(message, pending.candidates)?.id ?? null
}

/** "Will I need an umbrella?" after "Which beach?" is a new question, not an answer. */
function isNewRequest(pending: PendingClarification, answer: Intent): boolean {
  if (NEW_REQUEST_KINDS.includes(answer.kind)) return true
  if (pending.awaiting === 'activity') return false
  return answer.activity !== null && answer.activity !== pending.intent.activity
}

/**
 * "cycling" (or "the bike") answers "Which activity is that for?". A message with its own time
 * or place ("umbrella tomorrow?") is a new question, even though it names an activity.
 */
function withActivityAnswer(
  pending: PendingClarification,
  answer: Intent,
  message: string,
): Intent | null {
  if (!isBareReply(answer)) return null
  const activity = namedCandidate(message, pending.candidates)?.id ?? answer.activity
  if (activity === null || activity === OTHER_ACTIVITY) return null
  return { ...pending.intent, activity }
}

/** Off-topic on its own, or no time and no place: it can only be an answer. */
function isBareReply(answer: Intent): boolean {
  if (answer.kind === 'unsupported') return true
  return answer.timeRef === null && answer.placeRef === null
}

/** "Brighton" names "Brighton seafront"; "the one in Brighton seafront" does too. */
function namedCandidate(message: string, candidates: readonly Candidate[]): Candidate | undefined {
  const said = normaliseText(message)
  if (said === '') return undefined
  return candidates.find((candidate) => {
    const label = normaliseText(candidate.label)
    return said.includes(label) || label.startsWith(said)
  })
}

function normaliseText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
