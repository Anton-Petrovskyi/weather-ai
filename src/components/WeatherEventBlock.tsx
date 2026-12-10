// One day segment of a weather block on the editor's calendar: a rounded block with the kind's
// coloured left accent and soft fill, the emoji and type name, the time span, the key numbers and
// a faint emoji once per hour. Custom events drag (body = move, edges = resize, 15-min steps);
// read-only scenario blocks are striped, dashed and locked, and
// their first line names the source ("🔒 commute-rain").
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { DaySegment, DragKind } from '@/lib/grid-drag'
import type { WeekEvent } from '@/lib/weather-editor-types'
import { classifyWeather, keyNumbers, WEATHER_KIND_INFO } from '@/lib/weather-kinds'
import { SLOTS_PER_HOUR } from '@/lib/week-calendar'
import { KIND_STYLES, READ_ONLY_STRIPES } from './weather-editor-styles'
import { blockSourceLabel, eventAriaLabel, eventSpan, sourceNote } from './weather-editor-text'
import type { BlockBox } from './weather-grid-layout'

/** Below this many hours a segment shows one line only. */
const COMPACT_HOURS = 2

interface WeatherEventBlockProps {
  event: WeekEvent
  segment: DaySegment
  box: BlockBox
  selected: boolean
  isPast: boolean
  onDragStart: (pointer: ReactPointerEvent, kind: DragKind) => void
  onOpen: () => void
}

export function WeatherEventBlock(props: WeatherEventBlockProps) {
  const { event, segment, box, selected, isPast, onDragStart, onOpen } = props
  const kind = classifyWeather(event.set)
  const editable = event.source.kind === 'custom'
  const hours = (segment.endSlot - segment.startSlot) / SLOTS_PER_HOUR
  return (
    <button
      type="button"
      aria-label={eventAriaLabel(event)}
      title={blockTooltip(event)}
      onPointerDown={(pointer) =>
        editable ? onDragStart(pointer, 'move') : pointer.stopPropagation()
      }
      onClick={onOpen}
      className={`absolute z-10 overflow-hidden rounded-md border-l-4 text-left text-[11px] leading-tight shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-blue-600 ${KIND_STYLES[kind].block} ${editable ? 'cursor-grab active:cursor-grabbing' : 'border border-dashed'} ${selected ? 'ring-2 ring-blue-600' : ''} ${isPast ? 'opacity-60' : ''}`}
      style={{
        top: box.top + 1,
        height: box.height - 2,
        left: `calc(${box.left}% + 2px)`,
        width: `calc(${box.width}% - 3px)`,
        ...(editable ? {} : READ_ONLY_STRIPES),
      }}
    >
      <HourlyEmojis icon={WEATHER_KIND_INFO[kind].icon} hours={hours} />
      <BlockText event={event} compact={hours < COMPACT_HOURS} />
      {editable && segment.isFirst && <ResizeHandle edge="top" onDragStart={onDragStart} />}
      {editable && segment.isLast && <ResizeHandle edge="bottom" onDragStart={onDragStart} />}
    </button>
  )
}

function blockTooltip(event: WeekEvent): string {
  const { icon, label } = WEATHER_KIND_INFO[classifyWeather(event.set)]
  const numbers = keyNumbers(event.set)
  const lock = event.source.kind === 'custom' ? '' : '🔒 '
  return `${lock}${icon} ${label} · ${eventSpan(event.from, event.to)}${numbers === '' ? '' : ` · ${numbers}`}\n${sourceNote(event.source)}`
}

function BlockText({ event, compact }: { event: WeekEvent; compact: boolean }) {
  const { icon, label } = WEATHER_KIND_INFO[classifyWeather(event.set)]
  const title = `${icon} ${label}`
  const numbers = keyNumbers(event.set)
  const source = blockSourceLabel(event.source)
  if (compact) {
    return (
      <span className="relative block truncate px-1.5 py-0.5 font-semibold">
        {source === '' ? '' : `${source} `}
        {title} <span className="font-normal opacity-80">{numbers}</span>
      </span>
    )
  }
  if (source !== '') return <LockedBlockText source={source} title={title} event={event} />
  return (
    <span className="relative block px-1.5 py-1">
      <span className="block truncate font-semibold">{title}</span>
      <span className="block truncate opacity-80">{eventSpan(event.from, event.to)}</span>
      {numbers !== '' && <span className="block truncate opacity-80">{numbers}</span>}
    </span>
  )
}

/** Source first, then type and numbers on one line, then the span: fits a 2-hour block. */
function LockedBlockText({
  source,
  title,
  event,
}: {
  source: string
  title: string
  event: WeekEvent
}) {
  return (
    <span className="relative block px-1.5 py-1">
      <span className="block truncate font-semibold">{source}</span>
      <span className="block truncate">
        {title} <span className="opacity-80">{keyNumbers(event.set)}</span>
      </span>
      <span className="block truncate opacity-80">{eventSpan(event.from, event.to)}</span>
    </span>
  )
}

/** The kind's emoji once per hour down the right edge, so the length reads at a glance. */
function HourlyEmojis({ icon, hours }: { icon: string; hours: number }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 right-0.5 flex flex-col opacity-25"
    >
      {hourNumbers(hours).map((hour) => (
        <span key={hour} className="flex flex-1 items-center text-[11px]">
          {icon}
        </span>
      ))}
    </span>
  )
}

/** One emoji per started hour: a 1 h 30 min block gets two. */
function hourNumbers(hours: number): number[] {
  return Array.from({ length: Math.ceil(hours) }, (_, hour) => hour)
}

interface ResizeHandleProps {
  edge: 'top' | 'bottom'
  onDragStart: (pointer: ReactPointerEvent, kind: DragKind) => void
}

function ResizeHandle({ edge, onDragStart }: ResizeHandleProps) {
  const kind: DragKind = edge === 'top' ? 'resize-start' : 'resize-end'
  return (
    <span
      aria-hidden="true"
      onPointerDown={(pointer) => onDragStart(pointer, kind)}
      className={`absolute inset-x-0 h-2 cursor-ns-resize ${edge === 'top' ? 'top-0' : 'bottom-0'} after:absolute after:left-1/2 after:h-0.5 after:w-5 after:-translate-x-1/2 after:rounded after:bg-current after:opacity-40 ${edge === 'top' ? 'after:top-0.5' : 'after:bottom-0.5'}`}
    />
  )
}
