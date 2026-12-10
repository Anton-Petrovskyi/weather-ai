// The user's answer on a routine change card: Delete / Pause / Keep it on "Stop watching …?",
// Update / Cancel on "Ride home: Mon–Fri 17:00 → 16:00?", and so on. The change and the card's
// new status are written in one transaction; the caller then re-checks the routines.
import {
  ROUTINE_KEPT_REPLY,
  renderRoutineDeleted,
  renderRoutinePaused,
  renderRoutineResumed,
  renderRoutineUpdated,
} from '@/core/answer/routine-templates'
import { describeWhen, ruleOfSchedule } from '@/core/routines/routine-change'
import type { ActionChoice } from '@/lib/action-choices'
import type { AcceptedAction, ActionStatus, ChatDeps, PendingAction } from './types'

type ChangeAction = Extract<PendingAction, { type: 'change_routine' }>

export const ROUTINE_GONE_REPLY = "That routine isn't there any more — nothing to change."

export interface CardOutcome {
  text: string
  /** A routine was written: the engine should check again now. */
  routinesChanged: boolean
}

interface ChangeWrite {
  status: ActionStatus
  write: AcceptedAction
  text: string
}

export function answerChangeCard(
  deps: ChatDeps,
  userId: string,
  messageId: string,
  action: ChangeAction,
  choice: ActionChoice,
): CardOutcome {
  const write = changeWrite(userId, action, choice)
  if (write === null) {
    deps.repo.markActionStatus(messageId, 'declined')
    return { text: ROUTINE_KEPT_REPLY, routinesChanged: false }
  }
  if (!ownsRoutine(deps, userId, action.routineId)) {
    deps.repo.markActionStatus(messageId, 'declined')
    return { text: ROUTINE_GONE_REPLY, routinesChanged: false }
  }
  deps.repo.acceptAction(messageId, write.write, write.status)
  return { text: write.text, routinesChanged: true }
}

/** What the pressed button writes; null for Keep it / Cancel (and a Pause the card lacks). */
function changeWrite(
  userId: string,
  action: ChangeAction,
  choice: ActionChoice,
): ChangeWrite | null {
  const { routineId, routineName, plan } = action
  if (choice === 'decline') return null
  if (choice === 'alternative') {
    if (plan.kind !== 'stop') return null
    const write = { type: 'set_routine_active', userId, routineId, active: false } as const
    return { status: 'alternative', write, text: renderRoutinePaused(routineName) }
  }
  switch (plan.kind) {
    case 'stop':
    case 'delete':
      return accepted(
        { type: 'delete_routine', userId, routineId },
        renderRoutineDeleted(routineName),
      )
    case 'pause':
      return accepted(
        { type: 'set_routine_active', userId, routineId, active: false },
        renderRoutinePaused(routineName),
      )
    case 'resume':
      return accepted(
        { type: 'set_routine_active', userId, routineId, active: true },
        renderRoutineResumed(routineName),
      )
    case 'update': {
      const update = { rrule: ruleOfSchedule(plan.after), durationMin: plan.after.durationMin }
      const text = renderRoutineUpdated(
        routineName,
        describeWhen(plan.after),
        plan.after.durationMin,
      )
      return accepted({ type: 'update_routine', userId, routineId, update }, text)
    }
  }
}

function accepted(write: AcceptedAction, text: string): ChangeWrite {
  return { status: 'accepted', write, text }
}

function ownsRoutine(deps: ChatDeps, userId: string, routineId: string): boolean {
  return deps.repo.loadUserContext(userId).routines.some((routine) => routine.id === routineId)
}
