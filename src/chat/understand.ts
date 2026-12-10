// Step 1 of a chat turn: what does the user want? Asks the LLM for an Intent (with today's
// date, place labels, activities and the user's last few messages as context) and drops to the keyword
// fallback on any failure, so the user always gets an answer. If the assistant had just asked
// a question, the message is read as the answer to it (clarification.ts).
import { keywordFallback } from '@/core/intent/keyword-fallback'
import { normalizeIntent } from '@/core/intent/normalize'
import type { AllowedActivityIds, Intent } from '@/core/intent/schema'
import type { KnownPlace } from '@/core/places/types'
import { mergeAnswer } from './clarification'
import type { Conversation } from './conversation'
import { type ExtractInput, extractIntent } from './llm/extract-intent'
import type { LlmFailureReason, LlmUsage } from './llm/llm-call'
import type { ChatActivity, ChatDeps, PendingClarification } from './types'

/** "Tuesday 15 June 2027, 16:05": the LLM needs a date to read "tmrw" against. */
const TODAY_FORMAT = 'cccc d LLLL yyyy, HH:mm'

export interface Understanding {
  intent: Intent
  source: 'llm' | 'fallback'
  fallbackReason?: LlmFailureReason
  usage: LlmUsage | null
  /** The question this message answered, if it was an answer. */
  answered: PendingClarification | null
}

export async function understand(
  deps: ChatDeps,
  conversation: Conversation,
  message: string,
): Promise<Understanding> {
  const allowedIds = allowedActivityIds(conversation.context.activities)
  const extracted = await extractIntent(deps.llm, extractInput(conversation, message, allowedIds))
  const understood: Understanding = extracted.ok
    ? { intent: extracted.intent, source: 'llm', usage: extracted.usage, answered: null }
    : {
        intent: keywordFallback(message, allowedIds, placeWords(conversation.context.places)),
        source: 'fallback',
        fallbackReason: extracted.reason,
        usage: extracted.usage,
        answered: null,
      }
  const intent = normalizeIntent(understood.intent, allowedIds)
  return readAsAnswer({ ...understood, intent }, conversation, message)
}

function readAsAnswer(
  understood: Understanding,
  conversation: Conversation,
  message: string,
): Understanding {
  const pending = conversation.lastAssistant?.clarification ?? null
  if (pending === null) return understood
  const merged = mergeAnswer(pending, understood.intent, message)
  if (merged === null) return understood
  return { ...understood, intent: merged, answered: pending }
}

function extractInput(
  conversation: Conversation,
  message: string,
  allowedIds: AllowedActivityIds,
): ExtractInput {
  const { context } = conversation
  return {
    today: conversation.now.toFormat(TODAY_FORMAT),
    placeLabels: promptPlaceLabels(context.places),
    activities: context.activities.map((activity) => ({ id: activity.id, name: activity.name })),
    recentUserMessages: conversation.recentUserMessages,
    message,
    allowedIds,
  }
}

/** Built-ins come first, so the list is never empty. */
function allowedActivityIds(activities: readonly ChatActivity[]): AllowedActivityIds {
  const [first, ...rest] = activities.map((activity) => activity.id)
  if (first === undefined) throw new Error('A user always has the built-in activities')
  return [first, ...rest]
}

/** Home and work go to the LLM as "home" and "work", never their real labels. */
function promptPlaceLabels(places: readonly KnownPlace[]): string[] {
  return places.map((place) =>
    place.kind === 'home' || place.kind === 'work' ? place.kind : place.label,
  )
}

/** Every label and alias, for the keyword fallback's place matching. */
function placeWords(places: readonly KnownPlace[]): string[] {
  return places.flatMap((place) => [place.label, ...place.aliases])
}
