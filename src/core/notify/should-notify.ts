// Decides whether a routine occurrence deserves a proactive notification right now.
// Five rules, checked in order; the first that fails explains the skip:
//   relevant   - the watch is active, the occurrence is ahead, the forecast is fresh and hourly
//   material   - risk crosses the user's warn level (or, after a warning, drops to all-clear)
//   new        - it differs from what was last sent for this occurrence
//   actionable - lead time is within [minLeadMin, maxLeadMin]
//   allowed    - not in quiet hours; a new warning must also be under the daily cap
//                (updates and all-clears correct an earlier warning, so they are exempt)
// Hysteresis details: hysteresis.ts. The DB's unique dedup_key is the final never-twice guard.
// Pure: `now` is passed in.
import { localDateOf, toZonedDateTime } from '../time/local-time'
import { dedupKey, type NotificationKind } from './dedup-key'
import { pickCandidateKind, whyNotNew } from './hysteresis'
import { whyNotActionable, whyNotAllowed, whyNotRelevant } from './rules'
import type {
  LatestScore,
  NotifyContext,
  NotifyDecision,
  NotifyHistory,
  NotifyPrefs,
  NotifyRule,
  RuleSkip,
  Watch,
} from './types'

export * from './types'

export function shouldNotify(
  watch: Watch,
  latest: LatestScore,
  history: NotifyHistory,
  prefs: NotifyPrefs,
  now: string,
): NotifyDecision {
  assertValidTimes(watch.occurrenceStart, latest.forecastIssuedAt)
  const context: NotifyContext = { watch, latest, history, prefs, now: toZonedDateTime(now) }

  const notRelevant = whyNotRelevant(context)
  if (notRelevant) return skip('relevant', notRelevant)
  const candidate = pickCandidateKind(context)
  if ('skip' in candidate) return skip('material', candidate.skip)
  const notNew = whyNotNew(context, candidate.kind)
  if (notNew) return skip('new', notNew)
  const notActionable = whyNotActionable(context)
  if (notActionable) return skip('actionable', notActionable)
  const notAllowed = whyNotAllowed(context, candidate.kind)
  if (notAllowed) return skip('allowed', notAllowed)
  return send(watch, candidate.kind, latest.score.risk)
}

function skip(failedRule: NotifyRule, why: RuleSkip): NotifyDecision {
  return { action: 'skip', failedRule, code: why.code, reason: why.reason }
}

function send(watch: Watch, kind: NotificationKind, risk: number): NotifyDecision {
  return {
    action: 'send',
    kind,
    dedupKey: dedupKey(watch.userId, watch.routineId, localDateOf(watch.occurrenceStart), kind),
    reason: `${kind} at risk ${risk}`,
  }
}

/** Bad timestamps would turn every comparison into NaN and silently pass rules. */
function assertValidTimes(...isoTimes: string[]): void {
  for (const isoTime of isoTimes) toZonedDateTime(isoTime)
}
