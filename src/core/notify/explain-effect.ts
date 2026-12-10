// Explains what a weather event does to one routine occurrence, for the weather editor's
// "Effect on your routines" preview: either the alert the engine would send (and at which tick),
// or ONE human reason why it stays quiet. It decides nothing itself: shouldNotify decides at
// the first tick that may alert (alert-tick.ts), and the reason is built from its skip code
// plus the score's numbers. Pure: `now` is passed in.
import type { Thresholds } from '../activities/thresholds'
import { clockTime } from '../answer/format'
import { toMillis } from '../time/local-time'
import type { TimeSpan } from '../time/types'
import { alertTickFor } from './alert-tick'
import type { NotificationKind } from './dedup-key'
import { isAffected, notAffectedReason } from './effect-overlap'
import { type QuietReason, quietReasonForSkip } from './effect-reasons'
import { shouldNotify } from './should-notify'
import type { LatestScore, NotifyHistory, NotifyPrefs, Watch } from './types'

export type { QuietCode, QuietReason } from './effect-reasons'

const MINUTE_MS = 60 * 1000

export interface EffectInput {
  watch: Watch
  /** The occurrence's score under the weather with the event, as issued at the alert tick. */
  latest: LatestScore
  history: NotifyHistory
  prefs: NotifyPrefs
  /** The routine's activity thresholds (for the drizzle tolerance, minRainMm). */
  thresholds: Thresholds
  durationMin: number
  /** The weather event's span, ISO 8601. */
  event: TimeSpan
  now: string
}

export type RoutineEffect =
  | {
      outcome: 'alert'
      kind: NotificationKind
      /** The tick it is sent at, ISO 8601. */
      at: string
      risk: number
    }
  | ({ outcome: 'quiet' } & QuietReason)

export function explainEffect(input: EffectInput): RoutineEffect {
  const { watch, latest, history, prefs, now } = input
  if (!isAffected(watch.occurrenceStart, input.durationMin, input.event)) {
    return quiet({
      code: 'not_affected',
      reason: notAffectedReason(watch.occurrenceStart, input.event),
    })
  }
  const tick = alertTickFor(watch.occurrenceStart, now, prefs)
  const decision = shouldNotify(watch, latest, history, prefs, tick ?? now)
  if (decision.action === 'skip' && decision.code === 'inactive') {
    return quiet({ code: 'paused', reason: 'routine paused' })
  }
  if (tick === null) return quiet(noTickReason(watch.occurrenceStart, now, prefs))
  if (decision.action === 'send') {
    return { outcome: 'alert', kind: decision.kind, at: tick, risk: latest.score.risk }
  }
  return quiet(quietReasonForSkip(decision, input))
}

function quiet(reason: QuietReason): RoutineEffect {
  return { outcome: 'quiet', ...reason }
}

/** No tick left that may alert: the occurrence started, it is too close, or all ticks are quiet. */
function noTickReason(departAt: string, now: string, prefs: NotifyPrefs): QuietReason {
  const minutesToGo = (toMillis(departAt) - toMillis(now)) / MINUTE_MS
  if (minutesToGo <= 0) {
    return { code: 'too_late', reason: `already started (now ${clockTime(now)})` }
  }
  if (minutesToGo < prefs.minLeadMin) {
    const window = `${prefs.minLeadMin}–${prefs.maxLeadMin} min before`
    return {
      code: 'too_late',
      reason: `too late for a heads-up (now ${clockTime(now)}; it comes ${window})`,
    }
  }
  return { code: 'quiet_hours', reason: 'quiet hours cover the whole heads-up window' }
}
