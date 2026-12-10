// The "Your routines" panel: the user's routines as display rows (active ones by next
// departure, then paused ones), pausing/resuming one and deleting one for good.
// Pausing only clears `active`: the engine and the Today card watch active routines only.
import {
  describeAlertSettings,
  describeDuration,
  describeNextOccurrence,
  describeRoute,
  describeSchedule,
  nextOccurrence,
} from '@/core/routines/routine-summary'
import { toMillis } from '@/core/time/local-time'
import type { RoutineView } from '@/lib/proactive-types'
import type { ListedRoutine, RoutineRepository } from './types'

interface DatedRoutine {
  routine: ListedRoutine
  /** Next departure, ISO 8601; null while paused. */
  nextAt: string | null
}

/** `now` is the simulated time, ISO 8601. */
export function listRoutineViews(
  repo: RoutineRepository,
  userId: string,
  now: string,
): RoutineView[] {
  return repo
    .userRoutines(userId)
    .map((routine) => withNextDeparture(routine, now))
    .sort(bySoonestDeparture)
    .map(toRoutineView)
}

export function setUserRoutineActive(
  repo: RoutineRepository,
  userId: string,
  routineId: string,
  active: boolean,
): void {
  if (!repo.setRoutineActive(userId, routineId, active)) throw unknownRoutine(routineId)
}

export function deleteUserRoutine(
  repo: RoutineRepository,
  userId: string,
  routineId: string,
): void {
  if (!repo.deleteRoutine(userId, routineId)) throw unknownRoutine(routineId)
}

function withNextDeparture(routine: ListedRoutine, now: string): DatedRoutine {
  return { routine, nextAt: routine.active ? nextOccurrence(routine.rrule, now) : null }
}

/** Soonest departure first; routines with none (paused) go last, in a stable order. */
function bySoonestDeparture(first: DatedRoutine, second: DatedRoutine): number {
  if (first.nextAt === null) return second.nextAt === null ? 0 : 1
  if (second.nextAt === null) return -1
  return toMillis(first.nextAt) - toMillis(second.nextAt)
}

function toRoutineView({ routine, nextAt }: DatedRoutine): RoutineView {
  return {
    id: routine.id,
    name: routine.name,
    active: routine.active,
    activity: routine.activityName,
    schedule: describeSchedule(routine.rrule),
    duration: describeDuration(routine.durationMin),
    route: describeRoute(routine.start, routine.end),
    next: nextAt === null ? null : describeNextOccurrence(nextAt),
    alerts: describeAlertSettings(routine.thresholds, routine.warnAt),
  }
}

/** The same message for an unknown id and another user's: it doesn't reveal which. */
function unknownRoutine(routineId: string): Error {
  return new Error(`No routine "${routineId}" in your routines.`)
}
