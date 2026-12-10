// "I cycle 1h earlier now", "I stopped cycling", "no more soccer on Fridays": a change to one of
// the user's routines, always behind a confirm card that shows it ("Ride home: Mon–Fri 17:00 →
// 16:00?"). Code picks the routine: the one the latest notification was about, else the user's
// routine for that activity, asking "Which one?" when there are several. Nothing is written
// here; routine-change-actions.ts applies the card's answer.
import {
  NO_DAYS_LEFT_REPLY,
  NO_ROUTINES_REPLY,
  PAST_MIDNIGHT_REPLY,
  ROUTINE_CHANGE_NEEDS_DETAILS_REPLY,
  renderAlreadyInState,
  renderAlreadyYourRoutine,
  renderChangeConfirmation,
  renderNoRoutineFor,
  renderPauseConfirmation,
  renderResumeConfirmation,
  renderStopConfirmation,
  WHICH_ROUTINE_REPLY,
} from '@/core/answer/routine-templates'
import { type Intent, OTHER_ACTIVITY, type RoutineChange } from '@/core/intent/schema'
import {
  applyRoutineChange,
  describeRoutineChange,
  describeWhen,
  scheduleOfRule,
} from '@/core/routines/routine-change'
import { sentenceNameOf } from './activity-names'
import { askAbout, namedCandidateId } from './clarification'
import type { Conversation } from './conversation'
import { plainReply, type ReplyDraft } from './reply-draft'
import type { ChatRoutine, PendingClarification, RoutineChangePlan } from './types'

type Target =
  | { status: 'found'; routine: ChatRoutine }
  | { status: 'several'; candidates: ChatRoutine[] }
  | { status: 'none' }

export function proposeRoutineChange(
  conversation: Conversation,
  intent: Intent,
  answered: PendingClarification | null,
  message: string,
): ReplyDraft {
  const change = intent.routineChange
  if (change === null) {
    return plainReply('clarification', ROUTINE_CHANGE_NEEDS_DETAILS_REPLY, 'change:needs_details')
  }
  const target = targetRoutine(conversation, intent, answered, message)
  switch (target.status) {
    case 'none':
      return plainReply('clarification', noRoutineReply(conversation, intent), 'change:no_routine')
    case 'several':
      return askWhichRoutine(intent, target.candidates)
    case 'found':
      return changeCard(target.routine, change)
  }
}

/** "Ride home Mon–Fri 17:00": how a routine is named on the "Which one?" chips. */
export function routineChoiceLabel(routine: ChatRoutine): string {
  return `${routine.name} ${whenOf(routine)}`
}

function targetRoutine(
  conversation: Conversation,
  intent: Intent,
  answered: PendingClarification | null,
  message: string,
): Target {
  const { routines } = conversation.context
  const chosenId = answered?.awaiting === 'routine' ? namedCandidateId(answered, message) : null
  const notifiedId = notifiedRoutineId(conversation, intent)
  const picked = routines.find((routine) => routine.id === (chosenId ?? notifiedId))
  if (picked !== undefined) return { status: 'found', routine: picked }
  const candidates = routines.filter(
    (routine) => intent.activity === null || routine.activityId === intent.activity,
  )
  const [only] = candidates
  if (only === undefined) return { status: 'none' }
  return candidates.length === 1
    ? { status: 'found', routine: only }
    : { status: 'several', candidates }
}

/** Right after a notification, a change with no other activity is about its routine. */
function notifiedRoutineId(conversation: Conversation, intent: Intent): string | null {
  const { notification } = conversation
  if (notification === null) return null
  const sameActivity = intent.activity === null || intent.activity === notification.activityId
  return sameActivity ? notification.routineId : null
}

function noRoutineReply(conversation: Conversation, intent: Intent): string {
  if (intent.activity === null) return NO_ROUTINES_REPLY
  if (intent.activity === OTHER_ACTIVITY) {
    return renderNoRoutineFor(OTHER_ACTIVITY, intent.activityText ?? 'that')
  }
  const activity = conversation.context.activities.find((known) => known.id === intent.activity)
  const name = activity === undefined ? intent.activity : sentenceNameOf(activity)
  return renderNoRoutineFor(intent.activity, name)
}

function askWhichRoutine(intent: Intent, candidates: ChatRoutine[]): ReplyDraft {
  const choices = candidates.map((routine) => ({
    id: routine.id,
    label: routineChoiceLabel(routine),
  }))
  return {
    ...plainReply('clarification', WHICH_ROUTINE_REPLY, 'clarify:routine'),
    clarification: askAbout('routine', intent, choices),
  }
}

function changeCard(routine: ChatRoutine, change: RoutineChange): ReplyDraft {
  const when = whenOf(routine)
  switch (change.action) {
    case 'stop':
      return confirmChange(routine, { kind: 'stop' }, renderStopConfirmation(routine.name, when))
    case 'pause':
      if (!routine.active) return alreadyInState(routine)
      return confirmChange(routine, { kind: 'pause' }, renderPauseConfirmation(routine.name, when))
    case 'resume':
      if (routine.active) return alreadyInState(routine)
      return confirmChange(
        routine,
        { kind: 'resume' },
        renderResumeConfirmation(routine.name, when),
      )
    case 'update':
      return updateCard(routine, change)
  }
}

function updateCard(routine: ChatRoutine, change: RoutineChange): ReplyDraft {
  const before = scheduleOfRule(routine.rrule, routine.durationMin)
  const result = applyRoutineChange(before, change)
  if (result.status === 'changed') {
    const text = renderChangeConfirmation(routine.name, describeRoutineChange(before, result.after))
    return confirmChange(routine, { kind: 'update', after: result.after }, text)
  }
  switch (result.problem) {
    case 'no_days_left':
      return confirmChange(routine, { kind: 'delete' }, NO_DAYS_LEFT_REPLY)
    case 'crosses_midnight':
      return plainReply('clarification', PAST_MIDNIGHT_REPLY, 'change:past_midnight')
    case 'unchanged':
      return plainReply(
        'clarification',
        renderAlreadyYourRoutine(routine.name, whenOf(routine)),
        'change:unchanged',
      )
  }
}

function confirmChange(routine: ChatRoutine, plan: RoutineChangePlan, text: string): ReplyDraft {
  const action = {
    type: 'change_routine',
    status: 'pending',
    routineId: routine.id,
    routineName: routine.name,
    plan,
  } as const
  return { ...plainReply('confirm_change', text, `confirm_change:${plan.kind}`), action }
}

function alreadyInState(routine: ChatRoutine): ReplyDraft {
  return plainReply(
    'clarification',
    renderAlreadyInState(routine.name, routine.active),
    'change:no_op',
  )
}

function whenOf(routine: ChatRoutine): string {
  return describeWhen(scheduleOfRule(routine.rrule, routine.durationMin))
}
