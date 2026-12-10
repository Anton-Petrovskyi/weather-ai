// Pure maths for dragging on the weather editor's week grid: pointer position → quarter-hour
// slot, the slot range a create / move / resize drag gives (snapped to 15 minutes, clamped), and
// splitting a range into one segment per day column. Ranges are [start, end) in week slot
// indices (week-calendar.ts), so a range can cross midnight and even start before the shown week.
import { MAX_EVENT_MINUTES, MIN_EVENT_MINUTES } from './custom-weather'
import { DAYS_PER_WEEK, SLOT_MINUTES, SLOTS_PER_DAY, SLOTS_PER_WEEK } from './week-calendar'

const MIN_EVENT_SLOTS = MIN_EVENT_MINUTES / SLOT_MINUTES
const MAX_EVENT_SLOTS = MAX_EVENT_MINUTES / SLOT_MINUTES
/** A plain click (no drag) draws one hour from the clicked quarter: big enough to grab. */
const CLICK_EVENT_SLOTS = 4

export interface SlotRange {
  start: number
  end: number
}

export interface GridPoint {
  x: number
  y: number
}

export interface GridSize {
  width: number
  height: number
}

export type DragKind = 'create' | 'move' | 'resize-start' | 'resize-end'

/** Where a drag began: the pressed slot and, for move/resize, the event's range at that moment. */
export interface DragAnchor {
  kind: DragKind
  pressIndex: number
  original: SlotRange
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/** The quarter-hour slot under a point in the grid body (7 day columns × 96 slots), clamped. */
export function slotIndexAtPoint(point: GridPoint, size: GridSize): number {
  const day = clamp(Math.floor((point.x / size.width) * DAYS_PER_WEEK), 0, DAYS_PER_WEEK - 1)
  const slot = clamp(Math.floor((point.y / size.height) * SLOTS_PER_DAY), 0, SLOTS_PER_DAY - 1)
  return day * SLOTS_PER_DAY + slot
}

/** Both slots and everything between, in time order; a plain click gives one hour. */
export function rangeBetween(pressIndex: number, currentIndex: number): SlotRange {
  if (pressIndex === currentIndex) return { start: pressIndex, end: pressIndex + CLICK_EVENT_SLOTS }
  return { start: Math.min(pressIndex, currentIndex), end: Math.max(pressIndex, currentIndex) + 1 }
}

/** Shifted by deltaSlots, never further out of the week than it already was. */
export function moveRange(range: SlotRange, deltaSlots: number): SlotRange {
  const lowest = Math.min(0, range.start)
  const highest = Math.max(SLOTS_PER_WEEK, range.end)
  const delta = clamp(deltaSlots, lowest - range.start, highest - range.end)
  return { start: range.start + delta, end: range.end + delta }
}

/** A new start: at least 15 minutes before the end and at most 7 days before it. */
export function resizeStart(range: SlotRange, startIndex: number): SlotRange {
  const lowest = Math.max(range.end - MAX_EVENT_SLOTS, Math.min(0, range.start))
  return { start: clamp(startIndex, lowest, range.end - MIN_EVENT_SLOTS), end: range.end }
}

/** A new end: at least 15 minutes after the start and at most 7 days after it. */
export function resizeEnd(range: SlotRange, endIndex: number): SlotRange {
  const highest = Math.min(range.start + MAX_EVENT_SLOTS, Math.max(SLOTS_PER_WEEK, range.end))
  return { start: range.start, end: clamp(endIndex, range.start + MIN_EVENT_SLOTS, highest) }
}

/** The range a drag gives with the pointer over `currentIndex`. */
export function dragRange(anchor: DragAnchor, currentIndex: number): SlotRange {
  switch (anchor.kind) {
    case 'create':
      return rangeBetween(anchor.pressIndex, currentIndex)
    case 'move':
      return moveRange(anchor.original, currentIndex - anchor.pressIndex)
    case 'resize-start':
      return resizeStart(anchor.original, currentIndex)
    case 'resize-end':
      return resizeEnd(anchor.original, currentIndex + 1)
  }
}

export function sameRange(first: SlotRange, second: SlotRange): boolean {
  return first.start === second.start && first.end === second.end
}

/** The part of a range inside one day column; slots 0–96 within that day. */
export interface DaySegment {
  dayIndex: number
  startSlot: number
  endSlot: number
  /** The range starts in this segment (gets the top resize handle). */
  isFirst: boolean
  /** The range ends in this segment (gets the bottom resize handle). */
  isLast: boolean
}

/** One segment per day column the range touches, clipped to the shown week. */
export function daySegments(range: SlotRange): DaySegment[] {
  const segments: DaySegment[] = []
  for (let dayIndex = 0; dayIndex < DAYS_PER_WEEK; dayIndex++) {
    const dayStart = dayIndex * SLOTS_PER_DAY
    const start = Math.max(range.start, dayStart)
    const end = Math.min(range.end, dayStart + SLOTS_PER_DAY)
    if (start >= end) continue
    segments.push({
      dayIndex,
      startSlot: start - dayStart,
      endSlot: end - dayStart,
      isFirst: start === range.start,
      isLast: end === range.end,
    })
  }
  return segments
}
