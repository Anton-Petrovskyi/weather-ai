// A routine's alert settings: its activity's thresholds merged with the user's overrides, and
// the user's warn level for that activity. Shared by the engine and the routines panel.
import { mergeThresholds } from '@/core/activities/thresholds'
import type { RoutineContext } from '@/engine/types'
import type { Db } from '../client'
import { loadWarnAt } from './activity-settings'
import { loadActivityContext } from './user-context'

interface RoutineOwner {
  userId: string
  activityId: string
}

export function loadRoutineContext(db: Db, routine: RoutineOwner): RoutineContext {
  const user = loadActivityContext(db, routine.userId)
  const activity = user.activities.find((candidate) => candidate.id === routine.activityId)
  if (activity === undefined) throw new Error(`Unknown activity ${routine.activityId}`)
  const overrides = user.overridesByActivity[routine.activityId] ?? {}
  return {
    thresholds: mergeThresholds(activity.defaults, overrides),
    warnAt: loadWarnAt(db, routine.userId, routine.activityId),
  }
}
