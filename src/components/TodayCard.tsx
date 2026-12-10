// "Today" tab of the side panel: the demo user's routines for the simulated day, each with its
// departure time, what the assistant is doing about it (status pill) and one line of detail.
// The first line names the simulated date, so a jump to another weekday visibly changes it.
import type { OccurrenceStatus, TodayRoutine } from '@/lib/proactive-types'
import { formatLondonDay } from './format-time'

const STATUS_PILLS: Record<OccurrenceStatus, { label: string; className: string }> = {
  watching: { label: 'Watching', className: 'bg-slate-200 text-slate-800' },
  heads_up_sent: { label: 'Heads-up sent', className: 'bg-amber-100 text-amber-900' },
  all_clear: { label: 'All clear', className: 'bg-emerald-100 text-emerald-900' },
  done: { label: 'Done', className: 'bg-gray-100 text-gray-500' },
}

interface TodayCardProps {
  /** Simulated now, ISO 8601; null until the demo state has loaded. */
  now: string | null
  routines: TodayRoutine[]
}

export function TodayCard({ now, routines }: TodayCardProps) {
  return (
    <div className="flex flex-col">
      <p className="text-sm font-semibold text-slate-900">
        {now === null ? 'Today' : formatLondonDay(now)}
      </p>
      <p className="mt-0.5 text-xs text-slate-500">
        Your routines on this day and what the assistant is doing about each.
      </p>
      {routines.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No routines on this day.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {routines.map((routine) => (
            <TodayRoutineRow key={routine.routineId} routine={routine} />
          ))}
        </ul>
      )}
    </div>
  )
}

function TodayRoutineRow({ routine }: { routine: TodayRoutine }) {
  const pill = STATUS_PILLS[routine.status]
  return (
    <li className="rounded-md border border-slate-200 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-900">
          <span className="font-mono">{routine.departTime}</span> {routine.label}
        </p>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${pill.className}`}>
          {pill.label}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-slate-600">{routine.detail}</p>
    </li>
  )
}
