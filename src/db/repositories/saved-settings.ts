// Writes for things the user chose to save from the chat: routines and custom activities
// (only after they said Yes, together with marking the card), threshold overrides from
// preferences, and answer feedback.
import { randomUUID } from 'node:crypto'
import type { AcceptedAction, NewCustomActivity, NewFeedback, NewRoutine } from '@/chat/types'
import type { ThresholdOverrides } from '@/core/activities/thresholds'
import type { Db, DbExecutor } from '../client'
import { activities, feedback, routines, userActivitySettings } from '../schema'
import { markActionStatus } from './messages'

/** Yes on a card: the card is marked accepted only if what it offered was saved too. */
export function acceptAction(db: Db, messageId: string, accepted: AcceptedAction): void {
  db.transaction((tx) => {
    markActionStatus(tx, messageId, 'accepted')
    saveAccepted(tx, accepted)
  })
}

function saveAccepted(db: DbExecutor, accepted: AcceptedAction): void {
  if (accepted.type === 'save_routine') insertRoutine(db, accepted.routine)
  else insertCustomActivity(db, accepted.activity)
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
