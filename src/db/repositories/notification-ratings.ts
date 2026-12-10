// Useful / Not needed on a delivered notification, from its buttons or a reply in the chat.
// A rating and the warn-level rule it may trigger (core/notify/warn-level.ts) are written in
// one transaction.
import { randomUUID } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import type { NotificationRatingInput, RaisedWarnLevel } from '@/chat/types'
import type { FeedbackRating } from '@/core/intent/schema'
import { WARN_AT } from '@/core/notify/should-notify'
import { nextWarnLevel } from '@/core/notify/warn-level'
import { toMillis } from '@/core/time/local-time'
import type { Db, DbExecutor } from '../client'
import { activities, feedback, notifications, userActivitySettings } from '../schema'
import { loadActivitySettings } from './activity-settings'

type NotificationRow = typeof notifications.$inferSelect

export function rateNotificationAtomically(
  db: Db,
  input: NotificationRatingInput,
): RaisedWarnLevel | null {
  return db.transaction((tx) => rateNotification(tx, input))
}

/**
 * Throws for a notification that is not the user's. Returns the raised warn level when this
 * rating raised it, else null. A "Not needed" counts once per notification: re-rating it the
 * same is a no-op, and taking it back (rating "Useful") takes its count back too.
 */
function rateNotification(db: DbExecutor, input: NotificationRatingInput): RaisedWarnLevel | null {
  const activityId = ownedNotification(db, input).activityId
  const previous = previousRating(db, input.notificationId)
  saveRating(db, input)
  if (activityId === null || previous === input.rating) return null
  if (input.rating === 'not_needed') return countNotNeeded(db, input, activityId)
  if (previous === 'not_needed') uncountNotNeeded(db, input.userId, activityId)
  return null
}

function ownedNotification(db: DbExecutor, input: NotificationRatingInput): NotificationRow {
  const notification = db
    .select()
    .from(notifications)
    .where(and(eq(notifications.id, input.notificationId), eq(notifications.userId, input.userId)))
    .get()
  if (notification === undefined) throw new Error(`Unknown notification ${input.notificationId}`)
  return notification
}

function previousRating(db: DbExecutor, notificationId: string): FeedbackRating | null {
  const row = db
    .select({ rating: feedback.rating })
    .from(feedback)
    .where(eq(feedback.notificationId, notificationId))
    .get()
  return row?.rating ?? null
}

/** One rating per notification: rating again replaces the earlier one. */
function saveRating(db: DbExecutor, input: NotificationRatingInput): void {
  const createdAt = new Date(toMillis(input.at))
  db.insert(feedback)
    .values({
      id: randomUUID(),
      userId: input.userId,
      notificationId: input.notificationId,
      rating: input.rating,
      createdAt,
    })
    .onConflictDoUpdate({
      target: feedback.notificationId,
      set: { rating: input.rating, createdAt },
    })
    .run()
}

/** Adds one "Not needed"; returns the new level when that raised it. */
function countNotNeeded(
  db: DbExecutor,
  input: NotificationRatingInput,
  activityId: string,
): RaisedWarnLevel | null {
  const settings = loadActivitySettings(db, input.userId, activityId)
  const notNeededCount = (settings?.notNeededCount ?? 0) + 1
  const change = nextWarnLevel(settings?.warnAt ?? WARN_AT, notNeededCount)
  const values = change.changed
    ? { warnAt: change.warnAt, notNeededCount: 0, warnAtChangedAt: new Date(toMillis(input.at)) }
    : { notNeededCount }
  db.insert(userActivitySettings)
    .values({ userId: input.userId, activityId, overrides: {}, ...values })
    .onConflictDoUpdate({
      target: [userActivitySettings.userId, userActivitySettings.activityId],
      set: values,
    })
    .run()
  if (!change.changed) return null
  return { activityId, activityName: activityName(db, activityId), warnAt: change.warnAt }
}

/** A "Not needed" taken back. A raise it helped make stays: the level is never lowered. */
function uncountNotNeeded(db: DbExecutor, userId: string, activityId: string): void {
  db.update(userActivitySettings)
    .set({ notNeededCount: sql`max(${userActivitySettings.notNeededCount} - 1, 0)` })
    .where(
      and(eq(userActivitySettings.userId, userId), eq(userActivitySettings.activityId, activityId)),
    )
    .run()
}

function activityName(db: DbExecutor, activityId: string): string {
  const row = db
    .select({ name: activities.name })
    .from(activities)
    .where(eq(activities.id, activityId))
    .get()
  return row?.name ?? activityId
}
