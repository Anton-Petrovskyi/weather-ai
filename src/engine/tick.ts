// The proactive engine. On each clock tick it evaluates every active routine:
//   1. find occurrences departing within the look-ahead window (occurrences.ts)
//   2. forecast both ends of the route as issued at `now` and score them (occurrences.ts)
//   3. shouldNotify() applies the five rules with the user's warn level (decide)
//   4. render the template, insert with its dedup_key, then deliver into the chat (deliver.ts)
// Never calls the LLM: every word comes from templates, every decision from src/core.
import type { DateTime } from 'luxon'
import {
  DEFAULT_NOTIFY_PREFS,
  type LatestScore,
  type NotifyDecision,
  type NotifyHistory,
  type NotifyPrefs,
  shouldNotify,
  type Watch,
} from '@/core/notify/should-notify'
import { localDateOf, toIsoString } from '@/core/time/local-time'
import type { TickDecisionView } from '@/lib/proactive-types'
import { persistAndDeliver } from './deliver'
import { assessOccurrence, type DueOccurrence, findDueOccurrences } from './occurrences'
import type { EngineRepository, TickDeps, TickResult } from './types'

interface Outcome {
  sent: boolean
  /** "sent warn" or "skip (actionable): too early: 75 min to go (max 60)". */
  decision: string
}

export async function tick(deps: TickDeps, now: DateTime): Promise<TickResult> {
  const at = toIsoString(now)
  const dueOccurrences = findDueOccurrences(deps.repo.activeRoutines(), now)
  const decisions: TickDecisionView[] = []
  let sent = 0
  // One at a time: a warning sent for one routine counts toward the next one's daily cap.
  for (const due of dueOccurrences) {
    const outcome = await evaluateOccurrence(deps, due, now)
    decisions.push({ at, routineLabel: due.routine.label, decision: outcome.decision })
    if (outcome.sent) sent += 1
  }
  return { at, evaluated: dueOccurrences.length, sent, decisions }
}

async function evaluateOccurrence(
  deps: TickDeps,
  due: DueOccurrence,
  now: DateTime,
): Promise<Outcome> {
  const context = deps.repo.routineContext(due.routine)
  const latest = await assessOccurrence(deps.weather, due, context.thresholds, now)
  const decision = decide(deps, due, latest, context.warnAt, now)
  if (decision.action === 'skip') {
    return { sent: false, decision: `skip (${decision.failedRule}): ${decision.reason}` }
  }
  const request = { due, kind: decision.kind, dedupKey: decision.dedupKey, latest }
  if (!persistAndDeliver(deps.repo, request, now)) {
    return { sent: false, decision: `skip (dedup): ${decision.kind} already sent` }
  }
  return { sent: true, decision: `sent ${decision.kind}` }
}

function decide(
  deps: TickDeps,
  due: DueOccurrence,
  latest: LatestScore,
  warnAt: number,
  now: DateTime,
): NotifyDecision {
  const { watch, history, prefs } = notifyInputs(deps.repo, due, { warnAt, at: now, active: true })
  return shouldNotify(watch, latest, history, prefs, toIsoString(now))
}

export interface NotifyInputs {
  watch: Watch
  history: NotifyHistory
  prefs: NotifyPrefs
}

interface NotifyInputOptions {
  warnAt: number
  /** When the decision is made: the daily cap counts that London date's warnings. */
  at: DateTime
  active: boolean
}

/** What shouldNotify needs besides the score; the editor's effect preview builds it the same way. */
export function notifyInputs(
  repo: EngineRepository,
  due: DueOccurrence,
  options: NotifyInputOptions,
): NotifyInputs {
  const { routine } = due
  const watch: Watch = {
    userId: routine.userId,
    routineId: routine.id,
    activityId: routine.activityId,
    active: options.active,
    occurrenceStart: due.departAt,
  }
  const history = {
    forOccurrence: repo.notificationsForOccurrence(routine.id, due.occurrenceDate),
    warningsSentToday: repo.warningsSentToday(routine.userId, localDateOf(options.at)),
  }
  return { watch, history, prefs: { ...DEFAULT_NOTIFY_PREFS, warnAt: options.warnAt } }
}
