// Writes for what the user chose in the chat: routines (saved, changed, paused, deleted),
// custom activities and places (only after they answered the card, together with marking it),
// routine-offer dismissals, threshold overrides from preferences, and answer feedback.
import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import type {
  AcceptedAction,
  ActionStatus,
  NewCustomActivity,
  NewFeedback,
  NewRoutine,
  RoutineUpdate,
} from '@/chat/types'
import type { ThresholdOverrides } from '@/core/activities/thresholds'
import type { Db, DbExecutor } from '../client'
import { activities, feedback, routines, userActivitySettings } from '../schema'
import { upsertOfferDismissal } from './activity-questions'
import { markActionStatus } from './messages'
import { deleteRoutineWithHistory } from './routine-repository'
import { insertSavedPlace } from './saved-places'

/** Answering a card: it is marked `status` only if what it offered was written too. */
export function acceptAction(
  db: Db,
  messageId: string,
  accepted: AcceptedAction,
  status: ActionStatus = 'accepted',
): void {
  db.transaction((tx) => {
    markActionStatus(tx, messageId, status)
    saveAccepted(tx, accepted)
  })
}

function saveAccepted(db: DbExecutor, accepted: AcceptedAction): void {
  switch (accepted.type) {
    case 'save_routine':
      if (accepted.newActivity !== null) insertCustomActivity(db, accepted.newActivity)
      insertRoutine(db, accepted.routine)
      return
    case 'save_custom_activity':
      insertCustomActivity(db, accepted.activity)
      return
    case 'save_place':
      insertSavedPlace(db, accepted.place.userId, accepted.place)
      return
    case 'delete_routine':
      requireOwned(deleteRoutineWithHistory(db, accepted.userId, accepted.routineId))
      return
    case 'set_routine_active':
      updateOwnedRoutine(db, accepted.userId, accepted.routineId, { active: accepted.active })
      return
    case 'update_routine':
      updateOwnedRoutine(db, accepted.userId, accepted.routineId, scheduleColumns(accepted.update))
      return
    case 'dismiss_offer':
      upsertOfferDismissal(db, accepted.dismissal)
      return
  }
}

function scheduleColumns(update: RoutineUpdate) {
  return { rrule: update.rrule, durationMin: update.durationMin }
}

/** Throws (rolling the card back to pending) when the routine is gone or another user's. */
function updateOwnedRoutine(
  db: DbExecutor,
  userId: string,
  routineId: string,
  set: Partial<typeof routines.$inferInsert>,
): void {
  const owned = and(eq(routines.id, routineId), eq(routines.userId, userId))
  requireOwned(db.update(routines).set(set).where(owned).run().changes === 1)
}

function requireOwned(found: boolean): void {
  if (!found) throw new Error('That routine is no longer there.')
}

function insertRoutine(db: DbExecutor, routine: NewRoutine): void {
  db.insert(routines)
    .values({
      id: randomUUID(),
      userId: routine.userId,
      activityId: routine.activityId,
      rrule: routine.rrule,
      startPlaceId: routine.startPlaceId,
      endPlaceId: routine.endPlaceId,
      durationMin: routine.durationMin,
    })
    .run()
}

/** A per-user row with the generic scorer; it never joins the global (built-in) list. */
function insertCustomActivity(db: DbExecutor, activity: NewCustomActivity): void {
  db.insert(activities)
    .values({
      id: activity.id,
      name: activity.name,
      scorer: 'generic',
      defaultThresholds: activity.thresholds,
      builtIn: false,
      ownerUserId: activity.ownerUserId,
    })
    .onConflictDoNothing()
    .run()
}

/** Replaces the user's overrides for one activity (callers pass the merged result). */
export function upsertActivityOverrides(
  db: Db,
  userId: string,
  activityId: string,
  overrides: ThresholdOverrides,
): void {
  db.insert(userActivitySettings)
    .values({ userId, activityId, overrides })
    .onConflictDoUpdate({
      target: [userActivitySettings.userId, userActivitySettings.activityId],
      set: { overrides },
    })
    .run()
}

export function insertFeedback(db: Db, entry: NewFeedback): void {
  db.insert(feedback)
    .values({
      id: randomUUID(),
      userId: entry.userId,
      messageId: entry.messageId,
      rating: entry.rating,
    })
    .run()
}
