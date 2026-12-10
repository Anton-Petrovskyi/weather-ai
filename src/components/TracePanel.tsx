// Collapsed debug view of how a reply was reached: intent source, what code resolved and
// decided, and the LLM's tokens and latency. The full trace is pretty-printed below.
import type { ChatTrace } from '@/chat/types'

const PERCENT = 100

export function TracePanel({ trace }: { trace: ChatTrace }) {
  return (
    <details className="mt-2 text-xs text-slate-500">
      <summary className="cursor-pointer select-none">trace</summary>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {summaryRows(trace).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-medium">{label}</dt>
            <dd className="font-mono">{value}</dd>
          </div>
        ))}
      </dl>
      <pre className="mt-1 max-h-64 overflow-auto rounded bg-slate-900 p-2 text-[11px] text-slate-100">
        {JSON.stringify(trace, null, 2)}
      </pre>
    </details>
  )
}

function summaryRows(trace: ChatTrace): [string, string][] {
  const source = trace.fallbackReason ? `fallback (${trace.fallbackReason})` : trace.intentSource
  const rows: [string, string][] = [
    ['intent', source],
    ['decision', trace.decision],
  ]
  if (trace.resolvedPlace) rows.push(['place', trace.resolvedPlace])
  if (trace.resolvedWindow) rows.push(['window', trace.resolvedWindow.label])
  if (trace.horizon) rows.push(['horizon', trace.horizon])
  if (trace.score) {
    rows.push([
      'verdict',
      `${trace.score.verdict}, risk ${Math.round(trace.score.risk * PERCENT)}%`,
    ])
  }
  rows.push(['llm', usageText(trace)])
  return rows
}

function usageText(trace: ChatTrace): string {
  const { usage } = trace
  const total = `total ${trace.totalMs} ms`
  if (usage === null) return `no call · ${total}`
  return `${usage.inputTokens}+${usage.outputTokens} tokens · ${usage.latencyMs} ms · ${total}`
}
