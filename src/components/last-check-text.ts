// The Clock section's "last check" lines: what the engine decided at its last check, so the demo
// shows why the assistant stayed quiet as well as what it sent. One line per routine (what it
// sent, else its latest decision), at most MAX_LINES. Pure, so it is tested without a browser.
import type { TickDecisionView, TickSummary } from '@/lib/proactive-types'
import { formatLondonTime } from './format-time'

export const NO_CHECK_YET = 'No check yet: move the clock.'
const MAX_LINES = 4
const MORE = '…'

const SENT_TEXT: Record<string, string> = {
  warn: 'warning sent',
  update: 'update sent',
  all_clear: 'all-clear sent',
}

/** Skip reasons worth saying in plainer words; the rest are shown as the engine wrote them. */
const PLAIN_REASONS: Record<string, string> = {
  'occurrence has already started': 'already departed',
}

/** "Last check Wed 16:15 · sent 1" */
export function lastCheckHeading(tick: TickSummary): string {
  return `Last check ${formatLondonTime(tick.at)} · sent ${tick.sent}`
}

/** "Ride home — all-clear sent", "Soccer — quiet: already departed", then "…" if cut. */
export function lastCheckLines(tick: TickSummary): string[] {
  const lines = decisionPerRoutine(tick.decisions).map(decisionLine)
  return lines.length > MAX_LINES ? [...lines.slice(0, MAX_LINES), MORE] : lines
}

/** Per routine, in first-seen order: the decision that sent something, else the latest one. */
function decisionPerRoutine(decisions: readonly TickDecisionView[]): TickDecisionView[] {
  const chosen = new Map<string, TickDecisionView>()
  for (const decision of decisions) {
    const previous = chosen.get(decision.routineLabel)
    if (previous === undefined || !isSent(previous)) chosen.set(decision.routineLabel, decision)
  }
  return [...chosen.values()]
}

function isSent(decision: TickDecisionView): boolean {
  return decision.decision.startsWith('sent ')
}

function decisionLine(decision: TickDecisionView): string {
  return `${routineName(decision.routineLabel)} — ${outcomeText(decision.decision)}`
}

/** "Ride home · Shoreditch → Clapham" → "Ride home" */
function routineName(routineLabel: string): string {
  return routineLabel.split(' · ')[0] ?? routineLabel
}

/** "sent all_clear" → "all-clear sent"; "skip (relevant): occurrence has…" → "quiet: already departed". */
function outcomeText(decision: string): string {
  if (decision.startsWith('sent ')) {
    const kind = decision.slice('sent '.length)
    return SENT_TEXT[kind] ?? `${kind} sent`
  }
  const reason = decision.includes('): ') ? decision.slice(decision.indexOf('): ') + 3) : decision
  return `quiet: ${PLAIN_REASONS[reason] ?? reason}`
}
