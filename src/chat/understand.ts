// Step 1 of a chat turn: what does the user want? Asks the LLM for an Intent (with today's
// date, place labels, activities, the user's last few messages and one context label as
// context) and drops to the keyword fallback on any failure, so the user always gets an answer.
// Safety net: right after an alert or offer, a follow-up the LLM called "unsupported" ("what
// time to pick?") gets the fallback's reading in that context instead. If the assistant had
// just asked a question, the message is read as the answer to it (clarification.ts).
import { isContextFollowUp } from '@/core/intent/follow-up-words'
import { type CustomActivityWords, keywordFallback } from '@/core/intent/keyword-fallback'
import { normalizeIntent } from '@/core/intent/normalize'
import type { AllowedActivityIds, Intent } from '@/core/intent/schema'
import type { KnownPlace } from '@/core/places/types'
import { mergeAnswer } from './clarification'
import type { Conversation } from './conversation'
import { alertContextOf, contextActivityId } from './follow-up-context'
import { type ExtractInput, extractIntent } from './llm/extract-intent'
import type { LlmFailureReason, LlmUsage } from './llm/llm-call'
import { pendingOffer } from './offer-context'
import type { ChatActivity, ChatDeps, IntentSource, PendingClarification } from './types'

/** "Tuesday 15 June 2027, 16:05": the LLM needs a date to read "tmrw" against. */
const TODAY_FORMAT = 'cccc d LLLL yyyy, HH:mm'

export interface Understanding {
  intent: Intent
  source: IntentSource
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
  const fallback = () => fallbackIntent(conversation, message, allowedIds)
  const understood: Understanding = extracted.ok
    ? withContextSafetyNet(
        { intent: extracted.intent, source: 'llm', usage: extracted.usage, answered: null },
        conversation,
        message,
        fallback,
      )
    : {
        intent: fallback(),
        source: 'fallback',
        fallbackReason: extracted.reason,
        usage: extracted.usage,
        answered: null,
      }
  const intent = normalizeIntent(understood.intent, allowedIds)
  return readAsAnswer({ ...understood, intent }, conversation, message)
}

function fallbackIntent(
  conversation: Conversation,
  message: string,
  allowedIds: AllowedActivityIds,
): Intent {
  return keywordFallback(
    message,
    allowedIds,
    placeWords(conversation.context.places),
    customActivityWords(conversation.context.activities),
    contextActivityId(conversation),
  )
}

/**
 * The LLM sometimes misses a follow-up even with the context label ("what if I schedule it
 * later?" came back "unsupported"). In an alert's or offer's context such a message gets the
 * keyword fallback's reading, which knows the context, so the flow doesn't break.
 */
function withContextSafetyNet(
  understood: Understanding,
  conversation: Conversation,
  message: string,
  fallback: () => Intent,
): Understanding {
  if (understood.intent.kind !== 'unsupported') return understood
  if (contextActivityId(conversation) === null) return understood
  if (!isContextFollowUp(message.toLowerCase())) return understood
  const intent = fallback()
  if (intent.kind === 'unsupported') return understood
  return { ...understood, intent, source: 'context-fallback' }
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
  const offer = pendingOffer(conversation)
  return {
    today: conversation.now.toFormat(TODAY_FORMAT),
    placeLabels: promptPlaceLabels(context.places),
    activities: context.activities.map((activity) => ({ id: activity.id, name: activity.name })),
    recentUserMessages: conversation.recentUserMessages,
    // One context label at most: a fresh offer is newer than any alert.
    offeredActivity: offer?.activityName ?? null,
    alertContext: offer === null ? alertContextOf(conversation) : null,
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

/** The user's custom activities by name and their other words, for the keyword fallback. */
function customActivityWords(activities: readonly ChatActivity[]): CustomActivityWords[] {
  return activities
    .filter((activity) => !activity.builtIn)
    .map((activity) => ({ id: activity.id, words: [activity.name, ...activity.keywords] }))
}
