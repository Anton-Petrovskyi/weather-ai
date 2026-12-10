// The weather editor's calendar, laid out like a calendar app's week view: a time gutter, 7 day
// columns under a sticky header (today's date in a filled circle, the day's worst weather and
// high, a 📋 chip per scenario touching the day), a calm background (pale warm daylight, grey
// night, dimmed past; every hour has a tooltip with its effective numbers), the weather blocks
// side by side where they overlap, the ghosts of upcoming forecast versions in their own lane,
// the routine bars, the red now line, and hand-written drag to create, move and resize in
// 15-minute steps.
import { type ReactNode, useRef } from 'react'
import type { SlotRange } from '@/lib/grid-drag'
import type {
  ScenarioSummary,
  WeatherWeekView,
  WeekEvent,
  WeekHour,
} from '@/lib/weather-editor-types'
import {
  DAYS_PER_WEEK,
  HOURS_PER_DAY,
  localDateTimeAt,
  localDateTimeAtSlot,
  MINUTES_PER_HOUR,
  weekDates,
  weekMinuteOf,
} from '@/lib/week-calendar'
import { formatLocalDay } from './format-time'
import { scenarioChipLabel, scenarioChipTitle } from './scenario-text'
import { useGridDrag } from './use-grid-drag'
import { WeatherEventBlock } from './WeatherEventBlock'
import { WeatherGhostBlock } from './WeatherGhostBlock'
import { DraftBlock, NowLine, RoutineBar } from './WeatherGridMarkers'
import {
  DAY_CELL_CLASS,
  HOUR_HEIGHT_PX,
  NIGHT_CELL_CLASS,
  PAST_CELL_CLASS,
} from './weather-editor-styles'
import { daySummary, hourTooltip, rangeSpan } from './weather-editor-text'
import { type GridBlock, placeBlocks, slotRangeOf } from './weather-grid-layout'

const DRAFT_ID = 'draft'
const DAY_HOURS = Array.from({ length: HOURS_PER_DAY }, (_, hour) => hour)
const WEEK_DAYS = Array.from({ length: DAYS_PER_WEEK }, (_, dayIndex) => dayIndex)
const GRID_COLUMNS = 'grid grid-cols-[3.25rem_repeat(7,minmax(0,1fr))]'

interface WeatherWeekGridProps {
  view: WeatherWeekView
  selectedEventId: string | null
  /** The range of a new event whose form is open: drawn as a dashed draft. */
  draft: SlotRange | null
  onCreate: (range: SlotRange) => void
  onEventChange: (event: WeekEvent, range: SlotRange) => void
  onOpenEvent: (event: WeekEvent) => void
  /** A scenario chip or ghost block was clicked. */
  onOpenScenario: (scenarioId: string) => void
  /** The × on a scenario chip. */
  onRemoveScenario: (scenarioId: string) => void
}

export function WeatherWeekGrid(props: WeatherWeekGridProps) {
  const { view } = props
  const nowMinute = weekMinuteOf(view.weekStart, view.nowLocal)
  const todayIndex = Math.floor(nowMinute / (HOURS_PER_DAY * MINUTES_PER_HOUR))
  return (
    <div className="max-h-[72vh] overflow-auto rounded-md border border-slate-200 bg-white">
      <div className="min-w-[44rem]">
        <WeekHeader
          view={view}
          todayIndex={todayIndex}
          onOpenScenario={props.onOpenScenario}
          onRemoveScenario={props.onRemoveScenario}
        />
        <div className={GRID_COLUMNS}>
          <TimeGutter />
          <div className="col-span-7">
            <GridBody {...props} nowMinute={nowMinute} todayIndex={todayIndex} />
          </div>
        </div>
      </div>
    </div>
  )
}

interface WeekHeaderProps {
  view: WeatherWeekView
  todayIndex: number
  onOpenScenario: (scenarioId: string) => void
  onRemoveScenario: (scenarioId: string) => void
}

function WeekHeader({ view, todayIndex, onOpenScenario, onRemoveScenario }: WeekHeaderProps) {
  return (
    <div className={`sticky top-0 z-30 border-b border-slate-200 bg-white ${GRID_COLUMNS}`}>
      <div />
      {weekDates(view.weekStart).map((date, dayIndex) => (
        <DayHeader
          key={date}
          date={date}
          isToday={dayIndex === todayIndex}
          summary={daySummary(dayHours(view.hours, dayIndex))}
        >
          {view.scenarios
            .filter((scenario) => scenario.days.includes(date))
            .map((scenario) => (
              <ScenarioChip
                key={scenario.id}
                scenario={scenario}
                onOpen={() => onOpenScenario(scenario.id)}
                onRemove={() => onRemoveScenario(scenario.id)}
              />
            ))}
        </DayHeader>
      ))}
    </div>
  )
}

interface ScenarioChipProps {
  scenario: ScenarioSummary
  onOpen: () => void
  onRemove: () => void
}

/** "📋 commute-rain ×": opens the scenario popover; the × takes it off the calendar. */
function ScenarioChip({ scenario, onOpen, onRemove }: ScenarioChipProps) {
  return (
    <span className="mt-1 flex w-full max-w-full items-center rounded-full border border-violet-300 bg-violet-50 text-[10px] leading-4 text-violet-900">
      <button
        type="button"
        title={scenarioChipTitle(scenario)}
        onClick={onOpen}
        className="min-w-0 flex-1 truncate rounded-l-full px-1.5 text-left hover:bg-violet-100"
      >
        {scenarioChipLabel(scenario)}
      </button>
      <button
        type="button"
        aria-label={`Remove ${scenario.id} from the calendar`}
        title={`Remove ${scenario.id} from the calendar (Reset demo brings it back)`}
        onClick={onRemove}
        className="shrink-0 rounded-r-full px-1 hover:bg-violet-200"
      >
        ×
      </button>
    </span>
  )
}

function dayHours(hours: readonly WeekHour[], dayIndex: number): WeekHour[] {
  return hours.slice(dayIndex * HOURS_PER_DAY, (dayIndex + 1) * HOURS_PER_DAY)
}

function DayHeader({
  date,
  isToday,
  summary,
  children,
}: {
  date: string
  isToday: boolean
  summary: string
  children: ReactNode
}) {
  const [weekday, dayNumber, month] = formatLocalDay(date).split(' ')
  return (
    <div
      className={`flex flex-col items-center border-l border-slate-200 py-1.5 ${isToday ? 'bg-blue-50/60' : ''}`}
    >
      <span
        className={`text-[11px] font-medium uppercase tracking-wide ${isToday ? 'text-blue-700' : 'text-slate-500'}`}
      >
        {weekday}
      </span>
      <span
        title={`${weekday} ${dayNumber} ${month}${isToday ? ' (today)' : ''}`}
        className={`mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-lg leading-none ${isToday ? 'bg-blue-600 font-semibold text-white' : 'text-slate-800'}`}
      >
        {Number(dayNumber)}
        {isToday && <span className="sr-only"> (today)</span>}
      </span>
      <span className="mt-0.5 text-xs text-slate-600" title="Worst weather and high of the day">
        {summary}
      </span>
      <div className="w-full px-1">{children}</div>
    </div>
  )
}

function TimeGutter() {
  return (
    <div aria-hidden="true" className="relative" style={{ height: HOURS_PER_DAY * HOUR_HEIGHT_PX }}>
      {DAY_HOURS.map((hour) => (
        <span
          key={hour}
          className="absolute right-1.5 -translate-y-1/2 text-[10px] text-slate-400 first:translate-y-0"
          style={{ top: hour * HOUR_HEIGHT_PX }}
        >
          {String(hour).padStart(2, '0')}:00
        </span>
      ))}
    </div>
  )
}

interface GridBodyProps extends WeatherWeekGridProps {
  nowMinute: number
  todayIndex: number
}

function GridBody(props: GridBodyProps) {
  const { view, selectedEventId, draft, nowMinute, todayIndex } = props
  const bodyRef = useRef<HTMLDivElement>(null)
  const drag = useGridDrag(bodyRef, {
    onCreate: props.onCreate,
    onEventChange: (eventId, range) => {
      const event = view.events.find((candidate) => candidate.id === eventId)
      if (event !== undefined) props.onEventChange(event, range)
    },
  })
  const placed = placeBlocks(gridBlocks(view, drag.drag, draft), HOUR_HEIGHT_PX)
  const toLocal = (slotIndex: number) => localDateTimeAtSlot(view.weekStart, slotIndex)
  return (
    <div
      ref={bodyRef}
      onPointerDown={drag.startCreate}
      className="relative grid touch-none select-none grid-cols-7"
      style={{ height: HOURS_PER_DAY * HOUR_HEIGHT_PX }}
    >
      {WEEK_DAYS.map((dayIndex) => (
        <DayColumn
          key={dayIndex}
          view={view}
          dayIndex={dayIndex}
          isToday={dayIndex === todayIndex}
          nowMinute={nowMinute}
        />
      ))}
      {view.routines.map((routine) => (
        <RoutineBar
          key={`${routine.label}-${routine.departAt}`}
          weekStart={view.weekStart}
          routine={routine}
          hourHeight={HOUR_HEIGHT_PX}
        />
      ))}
      {placed.map(({ key, blockId, segment, box }) => {
        if (blockId === DRAFT_ID) {
          const range = drag.drag?.range ?? draft ?? { start: 0, end: 1 }
          return <DraftBlock key={key} box={box} label={`New · ${rangeSpan(range, toLocal)}`} />
        }
        const ghost = view.upcoming.find((upcoming) => upcoming.id === blockId)
        if (ghost !== undefined) {
          return (
            <WeatherGhostBlock
              key={key}
              block={ghost}
              segment={segment}
              box={box}
              onOpen={() => props.onOpenScenario(ghost.scenarioId)}
            />
          )
        }
        const event = shownEvent(view, blockId, drag.drag, toLocal)
        if (event === undefined) return null
        return (
          <WeatherEventBlock
            key={key}
            event={event}
            segment={segment}
            box={box}
            selected={event.id === selectedEventId}
            isPast={weekMinuteOf(view.weekStart, event.to) <= nowMinute}
            onDragStart={(pointer, kind) =>
              drag.startEventDrag(pointer, kind, event.id, slotRangeOf(view.weekStart, event))
            }
            onOpen={() => {
              if (!drag.consumeDragClick()) props.onOpenEvent(event)
            }}
          />
        )
      })}
      <NowLine weekStart={view.weekStart} nowLocal={view.nowLocal} hourHeight={HOUR_HEIGHT_PX} />
    </div>
  )
}

/**
 * The blocks to lay out: every event (a dragged one at its drag range), then the upcoming
 * versions' ghosts (so they take the lane next to the block in effect), then the draft.
 */
function gridBlocks(
  view: WeatherWeekView,
  drag: ReturnType<typeof useGridDrag>['drag'],
  draft: SlotRange | null,
): GridBlock[] {
  const blocks = view.events.map((event) => ({
    id: event.id,
    range: drag?.eventId === event.id ? drag.range : slotRangeOf(view.weekStart, event),
  }))
  const ghosts = view.upcoming.map((block) => ({
    id: block.id,
    range: slotRangeOf(view.weekStart, block),
  }))
  const drawn = drag !== null && drag.eventId === null ? drag.range : draft
  const all = [...blocks, ...ghosts]
  return drawn === null ? all : [...all, { id: DRAFT_ID, range: drawn }]
}

/** The event as shown: while it is dragged, with the dragged times. */
function shownEvent(
  view: WeatherWeekView,
  eventId: string,
  drag: ReturnType<typeof useGridDrag>['drag'],
  toLocal: (slotIndex: number) => string,
): WeekEvent | undefined {
  const event = view.events.find((candidate) => candidate.id === eventId)
  if (event === undefined || drag?.eventId !== eventId) return event
  return { ...event, from: toLocal(drag.range.start), to: toLocal(drag.range.end) }
}

interface DayColumnProps {
  view: WeatherWeekView
  dayIndex: number
  isToday: boolean
  nowMinute: number
}

function DayColumn({ view, dayIndex, isToday, nowMinute }: DayColumnProps) {
  return (
    <div className={`border-l border-slate-200 ${isToday ? 'bg-blue-50/50' : ''}`}>
      {DAY_HOURS.map((hourOfDay) => {
        const hourIndex = dayIndex * HOURS_PER_DAY + hourOfDay
        const hour = view.hours[hourIndex]
        if (hour === undefined) return null
        const isPast = (hourIndex + 1) * MINUTES_PER_HOUR <= nowMinute
        return (
          <div
            key={hourIndex}
            title={hourTooltip(localDateTimeAt(view.weekStart, hourIndex), hour)}
            className={`relative border-t border-slate-200 first:border-t-0 ${cellClass(hour, isPast)}`}
            style={{ height: HOUR_HEIGHT_PX }}
          >
            <div className="absolute inset-x-0 top-1/2 border-t border-dotted border-slate-100" />
          </div>
        )
      })}
    </div>
  )
}

function cellClass(hour: WeekHour, isPast: boolean): string {
  if (isPast) return PAST_CELL_CLASS
  return hour.isDaylight ? DAY_CELL_CLASS : NIGHT_CELL_CLASS
}
