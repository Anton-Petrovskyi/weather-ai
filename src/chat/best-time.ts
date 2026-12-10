// "When's best?" in the chat: ground the search (ground-best-time.ts), fetch the forecast, let
// the pure finder in src/core pick the slot, and word it with the best-time template (the LLM
// may only rephrase it, numbers-checked). Right after an alert the answer offers two quick
// replies: move the routine to the slot (the usual change card, which changes the weekly
// routine) and the hourly forecast.
import { type BestTime, findBestTime } from '@/core/activities/best-time'
import { bestTimeSearchSpan } from '@/core/activities/best-time-span'
import type { Thresholds } from '@/core/activities/thresholds'
import {
  renderBestTimeAnswer,
  renderMoveRoutineReply,
  renderNoSlotLeft,
} from '@/core/answer/best-time-templates'
import { clockTime } from '@/core/answer/format'
import { buildBestTimeStrip } from '@/core/answer/hourly-strip'
import { HOURLY_FORECAST_REPLY } from '@/core/notify/quick-replies'
import { scheduleOfRule } from '@/core/routines/routine-change'
import { dayLabel } from '@/core/time/days'
import { startOfLocalDate, toIsoString } from '@/core/time/local-time'
import type { TimeSpan } from '@/core/time/types'
import type { Forecast } from '@/core/weather/types'
import { inlineNameOf } from './activity-names'
import type { Conversation } from './conversation'
import { forecastAt, thresholdsFor } from './decide'
import { type BestTimeGrounding, groundBestTime } from './ground-best-time'
import { plainReply, type ReplyDraft } from './reply-draft'
import { speakGroundingGap, wordAnswer } from './speak'
import type { ChatDeps } from './types'
import type { Understanding } from './understand'

interface FoundSlot {
  result: BestTime
  /** Where slots were searched. */
  span: TimeSpan
}

export async function answerBestTime(
  deps: ChatDeps,
  conversation: Conversation,
  understanding: Understanding,
  message: string,
): Promise<ReplyDraft> {
  const scope = { conversation, postcodes: deps.postcodes }
  const grounding = groundBestTime(scope, understanding.intent, understanding.answered)
  if (grounding.status !== 'ready') return speakGroundingGap(grounding, understanding)
  const thresholds = thresholdsFor(grounding.activity, conversation)
  const forecast = await forecastAt(deps, conversation, grounding.forecastPlace)
  const found = findSlot(grounding, forecast, thresholds, conversation)
  const day = dayLabel(startOfLocalDate(grounding.date), conversation.now)
  if (found === null) {
    const text = renderNoSlotLeft(inlineNameOf(grounding.activity), day)
    return plainReply('answer', text, 'answer:best_time:none')
  }
  const strip = buildBestTimeStrip(forecast.hours, found.span, found.result.best.window, thresholds)
  const draft = await speakBestTime(deps, grounding, found, day, message)
  return { ...draft, strip, quickReplies: quickRepliesFor(grounding, found.result, conversation) }
}

/** Null when nothing of the day is left, or too little for the activity. */
function findSlot(
  grounding: BestTimeGrounding,
  forecast: Forecast,
  thresholds: Thresholds,
  conversation: Conversation,
): FoundSlot | null {
  const now = toIsoString(conversation.now)
  const { date, notBefore, nearTo, durationMin } = grounding
  const hours = forecast.hours
  const span = bestTimeSearchSpan({
    date,
    now,
    notBefore,
    hours,
    needsDaylight: thresholds.needsDaylight,
  })
  if (span === null) return null
  const activityId = grounding.activity.id
  const result = findBestTime({ activityId, forecast, span, durationMin, thresholds, now, nearTo })
  return result === null ? null : { result, span }
}

async function speakBestTime(
  deps: ChatDeps,
  grounding: BestTimeGrounding,
  { result, span }: FoundSlot,
  day: string,
  message: string,
): Promise<ReplyDraft> {
  const template = renderBestTimeAnswer({
    activityName: inlineNameOf(grounding.activity),
    where: grounding.where,
    dayLabel: day,
    result,
  })
  const worded = await wordAnswer(deps, template, message)
  return {
    ...plainReply('answer', worded.text, 'answer:best_time'),
    details: {
      decision: 'answer:best_time',
      resolvedPlace: grounding.forecastPlace.label,
      resolvedWindow: { label: day, start: span.start, end: span.end },
      horizon: result.best.horizon,
      score: result.best,
    },
    rephraseUsed: worded.usedLlm,
    rephraseUsage: worded.usage,
  }
}

/** After an alert: move the routine to the good slot found (when that changes it), the hours. */
function quickRepliesFor(
  grounding: BestTimeGrounding,
  result: BestTime,
  conversation: Conversation,
): string[] {
  if (grounding.routineId === null) return []
  const routine = conversation.context.routines.find((known) => known.id === grounding.routineId)
  if (routine === undefined || !result.hasGoodSlot) return [HOURLY_FORECAST_REPLY]
  const newTime = clockTime(result.best.window.start)
  const plannedTime = scheduleOfRule(routine.rrule, routine.durationMin).time
  if (newTime === plannedTime) return [HOURLY_FORECAST_REPLY]
  return [renderMoveRoutineReply(routine.name, newTime), HOURLY_FORECAST_REPLY]
}
