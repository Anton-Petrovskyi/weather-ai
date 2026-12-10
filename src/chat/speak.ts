// Step 4 of a weather question: words. The answer sentence comes from the templates in
// src/core/answer, optionally reworded by the LLM (LLM_REPHRASE; any changed number keeps the
// template). Also the questions to ask when grounding could not finish, and the honest
// "too far ahead" reply.
import { renderActivityAnswer, renderBeyondForecast } from '@/core/answer/answer-templates'
import {
  renderAssumedPlace,
  renderPlaceClarification,
  renderUnknownPlace,
  TIME_CLARIFICATION_REPLY,
} from '@/core/answer/reply-templates'
import type { ResolvedTime } from '@/core/time/resolve'
import { sentenceNameOf } from './activity-names'
import { askAbout } from './clarification'
import type { Decision } from './decide'
import type { Grounding, ReadyGrounding } from './ground'
import { type RephraseResult, rephraseAnswer } from './llm/rephrase'
import { plainReply, type ReplyDraft, type TraceDetails } from './reply-draft'
import type { ChatDeps, ChatTrace } from './types'
import type { Understanding } from './understand'

export async function speakAnswer(
  deps: ChatDeps,
  grounding: ReadyGrounding,
  decision: Decision,
  message: string,
): Promise<ReplyDraft> {
  const { activity, place, time } = grounding
  const template = renderActivityAnswer({
    activityName: sentenceNameOf(activity),
    placeLabel: place.label,
    timeLabel: time.label,
    score: decision.score,
  })
  const worded = await wordAnswer(deps, template, message)
  const text = grounding.assumedPlace
    ? `${renderAssumedPlace(place.label)} ${worded.text}`
    : worded.text
  return {
    kind: decision.score.horizon === 'beyond' ? 'beyond_forecast' : 'answer',
    text,
    strip: decision.strip,
    action: null,
    clarification: null,
    quickReplies: [],
    details: {
      decision: `answer:${activity.scorer}`,
      resolvedPlace: place.label,
      resolvedWindow: windowView(time),
      horizon: decision.score.horizon,
      score: decision.score,
    },
    rephraseUsed: worded.usedLlm,
    rephraseUsage: worded.usage,
  }
}

type GroundingGap = Exclude<Grounding, ReadyGrounding>

/** The reply when grounding stopped short: ask for the place or time, or admit the horizon. */
export function speakGroundingGap(
  grounding: GroundingGap,
  understanding: Understanding,
): ReplyDraft {
  switch (grounding.status) {
    case 'needs_time':
      return askForTime(understanding)
    case 'needs_place':
      return askForPlace(grounding, understanding)
    case 'beyond':
      return beyondForecastReply(grounding.time)
  }
}

function askForTime({ intent }: Understanding): ReplyDraft {
  return {
    ...plainReply('clarification', TIME_CLARIFICATION_REPLY, 'clarify:time'),
    clarification: askAbout('time', intent, []),
  }
}

function askForPlace(
  grounding: Extract<GroundingGap, { status: 'needs_place' }>,
  { intent }: Understanding,
): ReplyDraft {
  const candidates = grounding.candidates.map(({ id, label }) => ({ id, label }))
  const labels = candidates.map((candidate) => candidate.label)
  const text =
    grounding.unknownRef === null
      ? renderPlaceClarification(labels, grounding.activity.id)
      : renderUnknownPlace(grounding.unknownRef)
  return {
    ...plainReply('clarification', text, 'clarify:place'),
    clarification: askAbout('place', intent, candidates),
  }
}

/** No score: there is no forecast to judge, only the honest "too far ahead". */
function beyondForecastReply(time: ResolvedTime): ReplyDraft {
  const reply = plainReply('beyond_forecast', renderBeyondForecast(time.label), 'beyond_forecast')
  const details: TraceDetails = {
    ...reply.details,
    resolvedWindow: windowView(time),
    horizon: 'beyond',
  }
  return { ...reply, details }
}

export function wordAnswer(
  deps: ChatDeps,
  templateText: string,
  message: string,
): Promise<RephraseResult> {
  if (!deps.rephrase) return Promise.resolve({ text: templateText, usedLlm: false, usage: null })
  return rephraseAnswer(deps.llm, { templateText, userMessage: message })
}

export function windowView(time: ResolvedTime): ChatTrace['resolvedWindow'] {
  return { label: time.label, start: time.window.start, end: time.window.end }
}
