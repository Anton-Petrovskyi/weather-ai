// One chat turn, in the four steps of the architecture:
//   understand (LLM → Intent, or the keyword fallback) → ground (place + time window)
//   → decide (the activity's scorer on the forecast) → speak (template, hourly strip).
// Messages that are not weather questions go to their action instead (save a routine, a place
// or a preference, change a routine, record feedback). An activity question may also get the
// "Is this a regular thing?" offer (routine-offers.ts); "when's best?" gets the best slot
// instead of a verdict (best-time.ts). The LLM only ever produces the Intent; code decides.
// Any unexpected error still ends in a saved, plain apology, so no question goes unanswered.
import { ERROR_REPLY, UNSUPPORTED_REPLY } from '@/core/answer/reply-templates'
import { toIsoString } from '@/core/time/local-time'
import { answerBestTime } from './best-time'
import { type Conversation, loadConversation } from './conversation'
import { decide } from './decide'
import { recordFeedback } from './feedback'
import { ground } from './ground'
import { saveReply } from './history'
import { proposePlace } from './place-proposals'
import { savePreference } from './preferences'
import { proposeRoutine, withCustomActivityOffer } from './proposals'
import { plainReply, type ReplyDraft } from './reply-draft'
import { proposeRoutineChange } from './routine-changes'
import { withRoutineOffer } from './routine-offers'
import { speakAnswer, speakGroundingGap } from './speak'
import { buildTrace } from './trace'
import type { ChatDeps, ChatReply, ChatRequest, NewAssistantMessage } from './types'
import { type Understanding, understand } from './understand'

export async function handleMessage(deps: ChatDeps, request: ChatRequest): Promise<ChatReply> {
  const startedAt = performance.now()
  const conversation = loadConversation(deps, request.userId)
  deps.repo.saveUserMessage(request.userId, request.text, toIsoString(conversation.now))
  try {
    return await answerTurn(deps, conversation, request.text, startedAt)
  } catch (error) {
    console.error(`[chat] could not answer a message from ${request.userId}:`, error)
    return saveErrorReply(deps, conversation)
  }
}

async function answerTurn(
  deps: ChatDeps,
  conversation: Conversation,
  message: string,
  startedAt: number,
): Promise<ChatReply> {
  const understanding = await understand(deps, conversation, message)
  const draft = await replyTo(deps, conversation, understanding, message)
  const reply: NewAssistantMessage = {
    text: draft.text,
    kind: draft.kind,
    strip: draft.strip,
    action: draft.action,
    clarification: draft.clarification,
    quickReplies: draft.quickReplies,
    intent: understanding.intent,
    trace: buildTrace(understanding, draft, performance.now() - startedAt),
  }
  return saveReply(deps.repo, conversation.userId, reply, toIsoString(conversation.now))
}

function saveErrorReply(deps: ChatDeps, conversation: Conversation): ChatReply {
  const reply: NewAssistantMessage = {
    text: ERROR_REPLY,
    kind: 'error',
    strip: [],
    action: null,
    clarification: null,
    quickReplies: [],
    intent: null,
    trace: null,
  }
  return saveReply(deps.repo, conversation.userId, reply, toIsoString(conversation.now))
}

async function replyTo(
  deps: ChatDeps,
  conversation: Conversation,
  understanding: Understanding,
  message: string,
): Promise<ReplyDraft> {
  const { intent } = understanding
  switch (intent.kind) {
    case 'activity_check':
    case 'forecast':
      return answerWeatherQuestion(deps, conversation, understanding, message)
    case 'save_routine':
      return proposeRoutine(conversation, intent)
    case 'save_place':
      return proposePlace(deps, conversation, intent)
    case 'save_preference':
      return savePreference(deps, conversation, understanding)
    case 'change_routine':
      return proposeRoutineChange(conversation, intent, understanding.answered, message)
    case 'feedback':
      return recordFeedback(deps, conversation, intent)
    case 'unsupported':
      return plainReply('unsupported', UNSUPPORTED_REPLY, 'unsupported')
  }
}

async function answerWeatherQuestion(
  deps: ChatDeps,
  conversation: Conversation,
  understanding: Understanding,
  message: string,
): Promise<ReplyDraft> {
  const { intent } = understanding
  if (intent.bestTime === true) return answerBestTime(deps, conversation, understanding, message)
  const scope = { conversation, postcodes: deps.postcodes }
  const grounding = ground(scope, intent, understanding.answered)
  if (grounding.status !== 'ready') {
    const gap = speakGroundingGap(grounding, understanding)
    return withRoutineOffer(deps, conversation, intent, grounding, gap)
  }
  const decision = await decide(deps, conversation, grounding)
  const answer = await speakAnswer(deps, grounding, decision, message)
  const offered = withRoutineOffer(deps, conversation, intent, grounding, answer)
  // The routine offer saves a new activity with its routine, so it replaces "remember it?".
  return offered.action !== null ? offered : withCustomActivityOffer(answer, intent)
}
