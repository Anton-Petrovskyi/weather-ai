// Shows the simulated "now" in the header, so answers like "today at 18:00" make sense.
import { useEffect, useState } from 'react'
import { getSimTime } from '@/server/demo'

const LONDON_FORMAT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function SimClockBadge() {
  const [now, setNow] = useState<string | null>(null)

  useEffect(() => {
    getSimTime()
      .then((time) => setNow(time.now))
      .catch(() => setNow(null))
  }, [])

  if (now === null) return null
  return (
    <span className="rounded-full bg-slate-200 px-3 py-1 font-mono text-xs text-slate-700">
      🕗 {LONDON_FORMAT.format(new Date(now))}
    </span>
  )
}
