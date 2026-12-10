// One chat turn, in the four steps of the architecture:
//   understand (LLM → Intent, or the keyword fallback) → ground (place + time window)
//   → decide (the activity's scorer on the forecast) → speak (template, hourly strip).
// Messages that are not weather questions go to their action instead (save a routine or a
// preference, record feedback). The LLM only ever produces the Intent; code decides.
// Any unexpected error still ends in a saved, plain apology, so no question goes unanswered.
import { ERROR_REPLY, UNSUPPORTED_REPLY } from '@/core/answer/reply-templates'
import { type Conversation, loadConversation } from './conversation'
import { decide } from './decide'
import { recordFeedback } from './feedback'
import { ground } from './ground'
import { saveReply } from './history'
import { savePreference } from './preferences'
import { proposeRoutine, withCustomActivityOffer } from './proposals'
import { plainReply, type ReplyDraft } from './reply-draft'
import { speakAnswer, speakGroundingGap } from './speak'
import { buildTrace } from './trace'
import type { ChatDeps, ChatReply, ChatRequest } from './types'
import { type Understanding, understand } from './understand'

export async function handleMessage(deps: ChatDeps, request: ChatRequest): Promise<ChatReply> {
  const startedAt = performance.now()
  const conversation = loadConversation(deps, request.userId)
  deps.repo.saveUserMessage(request.userId, request.text)
  try {
    return await answerTurn(deps, conversation, request.text, startedAt)
  } catch (error) {
    console.error(`[chat] could not answer a message from ${request.userId}:`, error)
    return saveErrorReply(deps, request.userId)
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
  return saveReply(deps.repo, conversation.userId, {
    text: draft.text,
    kind: draft.kind,
    strip: draft.strip,
    action: draft.action,
    clarification: draft.clarification,
    intent: understanding.intent,
    trace: buildTrace(understanding, draft, performance.now() - startedAt),
  })
}

function saveErrorReply(deps: ChatDeps, userId: string): ChatReply {
  return saveReply(deps.repo, userId, {
    text: ERROR_REPLY,
    kind: 'error',
    strip: [],
    action: null,
    clarification: null,
    intent: null,
    trace: null,
  })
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
    case 'save_preference':
      return savePreference(deps, conversation, understanding)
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
  const scope = { conversation, postcodes: deps.postcodes }
  const grounding = ground(scope, understanding.intent, understanding.answered)
  if (grounding.status !== 'ready') return speakGroundingGap(grounding, understanding)
  const decision = await decide(deps, conversation, grounding)
  const answer = await speakAnswer(deps, grounding, decision, message)
  return withCustomActivityOffer(answer, understanding.intent)
}
