// What the routine offer reads and writes: the user's activity questions (place ids and the
// local time asked about, never coordinates) and their "Not now" / "Don't ask" answers.
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { NewDismissal } from '@/chat/types'
import type { AskedQuestion, SuggestionDismissal } from '@/core/routines/suggest-routine'
import { isoFromMillis, localDateOf, toMillis } from '@/core/time/local-time'
import type { Db, DbExecutor } from '../client'
import { activityQuestions, routineOfferDismissals } from '../schema'

export function loadActivityQuestions(db: Db, userId: string): AskedQuestion[] {
  return db
    .select()
    .from(activityQuestions)
    .where(eq(activityQuestions.userId, userId))
    .all()
    .map((row) => ({
      activityKey: row.activityKey,
      startPlaceId: row.startPlaceId,
      endPlaceId: row.endPlaceId,
      targetTime: row.targetTime,
      weekday: row.weekday,
      date: row.localDate,
      askedOn: localDateOf(isoFromMillis(row.askedAt.getTime())),
      offered: row.offered,
    }))
}

export function insertActivityQuestion(
  db: Db,
  userId: string,
  question: AskedQuestion,
  at: string,
): void {
  db.insert(activityQuestions)
    .values({
      id: randomUUID(),
      userId,
      activityKey: question.activityKey,
      startPlaceId: question.startPlaceId,
      endPlaceId: question.endPlaceId,
      targetTime: question.targetTime,
      weekday: question.weekday,
      localDate: question.date,
      offered: question.offered,
      askedAt: new Date(toMillis(at)),
    })
    .run()
}

export function loadOfferDismissals(db: Db, userId: string): SuggestionDismissal[] {
  return db
    .select()
    .from(routineOfferDismissals)
    .where(eq(routineOfferDismissals.userId, userId))
    .all()
    .map((row) => ({
      activityKey: row.activityKey,
      kind: row.kind,
      until: row.until === null ? null : isoFromMillis(row.until.getTime()),
    }))
}

/** A later answer replaces an earlier one: "Don't ask" after "Not now" is for good. */
export function upsertOfferDismissal(db: DbExecutor, dismissal: NewDismissal): void {
  const until = dismissal.until === null ? null : new Date(toMillis(dismissal.until))
  db.insert(routineOfferDismissals)
    .values({ ...dismissal, until })
    .onConflictDoUpdate({
      target: [routineOfferDismissals.userId, routineOfferDismissals.activityKey],
      set: { kind: dismissal.kind, until },
    })
    .run()
}
