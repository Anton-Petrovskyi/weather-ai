// One user's saved settings row for one activity: the warn level learned from feedback and the
// "Not needed" count towards the next raise. Read by the engine and the notification ratings.
import { and, eq } from 'drizzle-orm'
import { WARN_AT } from '@/core/notify/should-notify'
import type { DbExecutor } from '../client'
import { userActivitySettings } from '../schema'

export function loadActivitySettings(db: DbExecutor, userId: string, activityId: string) {
  return db
    .select()
    .from(userActivitySettings)
    .where(
      and(eq(userActivitySettings.userId, userId), eq(userActivitySettings.activityId, activityId)),
    )
    .get()
}

/** The user's warn level for the activity: WARN_AT until feedback raised it. */
export function loadWarnAt(db: DbExecutor, userId: string, activityId: string): number {
  return loadActivitySettings(db, userId, activityId)?.warnAt ?? WARN_AT
}
