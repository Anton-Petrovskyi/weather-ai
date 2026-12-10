// Deterministic dedup key for proactive notifications. Stored in notifications.dedup_key
// (UNIQUE), so the same warning for the same routine occurrence is never sent twice,
// even if the engine ticks repeatedly or restarts.

export type NotificationKind = 'warn' | 'update' | 'all_clear'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function assertId(name: string, value: string): void {
  if (value.length === 0) throw new Error(`dedupKey: ${name} must not be empty`)
  if (value.includes(':')) throw new Error(`dedupKey: ${name} must not contain ':'`)
}

export function dedupKey(
  userId: string,
  routineId: string,
  occurrenceDate: string,
  kind: NotificationKind,
): string {
  assertId('userId', userId)
  assertId('routineId', routineId)
  if (!ISO_DATE.test(occurrenceDate)) {
    throw new Error(`dedupKey: occurrenceDate must be YYYY-MM-DD, got '${occurrenceDate}'`)
  }
  return `${userId}:${routineId}:${occurrenceDate}:${kind}`
}
