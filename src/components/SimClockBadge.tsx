// Shows the simulated "now" in the header, so answers like "today at 18:00" make sense.
// The page passes it in from the demo state, which every demo action refreshes.
import { formatLondonDateTime } from './format-time'

export function SimClockBadge({ now }: { now: string | null }) {
  if (now === null) return null
  return (
    <span className="rounded-full bg-slate-200 px-3 py-1 font-mono text-xs text-slate-700">
      🕗 {formatLondonDateTime(now)}
    </span>
  )
}
