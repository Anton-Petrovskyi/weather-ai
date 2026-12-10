// Markers drawn over the weather editor's grid body: the red "now" line with its label, the
// user's routine occurrences as thin outlined bars (does the weather hit the ride?), and the
// dashed ghost of a range being drawn. None of them catch the pointer, so drags pass through.
import type { WeekRoutine } from '@/lib/weather-editor-types'
import { MINUTES_PER_DAY, weekMinuteOf } from '@/lib/week-calendar'
import { routineText } from './weather-editor-text'
import { type BlockBox, columnBox, minuteTop } from './weather-grid-layout'

/** Thinner than this the bar would vanish; the ride is still readable as a line. */
const MIN_ROUTINE_BAR_PX = 6

interface NowLineProps {
  weekStart: string
  nowLocal: string
  hourHeight: number
}

export function NowLine({ weekStart, nowLocal, hourHeight }: NowLineProps) {
  const minute = weekMinuteOf(weekStart, nowLocal)
  const dayIndex = Math.floor(minute / MINUTES_PER_DAY)
  if (dayIndex < 0 || dayIndex > 6) return null
  const { left, width } = columnBox(dayIndex)
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-20 h-0.5 bg-red-500"
      style={{
        top: minuteTop(minute % MINUTES_PER_DAY, hourHeight),
        left: `${left}%`,
        width: `${width}%`,
      }}
    >
      <span className="absolute -top-[5px] -left-[5px] h-3 w-3 rounded-full bg-red-500" />
      <span className="absolute -top-2.5 left-2 rounded bg-red-500 px-1 text-[10px] font-semibold leading-4 text-white">
        now {nowLocal.slice(11, 16)}
      </span>
    </div>
  )
}

interface RoutineBarProps {
  weekStart: string
  routine: WeekRoutine
  hourHeight: number
}

export function RoutineBar({ weekStart, routine, hourHeight }: RoutineBarProps) {
  const start = weekMinuteOf(weekStart, routine.departAt)
  const end = weekMinuteOf(weekStart, routine.arriveAt)
  const dayIndex = Math.floor(start / MINUTES_PER_DAY)
  if (dayIndex < 0 || dayIndex > 6) return null
  const { left, width } = columnBox(dayIndex)
  const top = minuteTop(start % MINUTES_PER_DAY, hourHeight)
  const height = Math.max(minuteTop(end - start, hourHeight), MIN_ROUTINE_BAR_PX)
  return (
    <div
      className="pointer-events-none absolute z-20 flex items-center justify-end rounded-sm border-2 border-emerald-600"
      style={{ top, height, left: `calc(${left}% + 1px)`, width: `calc(${width}% - 2px)` }}
    >
      <span className="mr-0.5 truncate rounded-sm bg-white/90 px-1 text-[10px] font-medium leading-3 text-emerald-800">
        {routineText(routine)}
      </span>
    </div>
  )
}

export function DraftBlock({ box, label }: { box: BlockBox; label: string }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 overflow-hidden rounded-md border-2 border-dashed border-blue-500 bg-blue-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-blue-800"
      style={{
        top: box.top + 1,
        height: box.height - 2,
        left: `calc(${box.left}% + 2px)`,
        width: `calc(${box.width}% - 3px)`,
      }}
    >
      {label}
    </div>
  )
}
