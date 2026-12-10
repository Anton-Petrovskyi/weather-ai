// Where things sit on the weather editor's grid body: quarter-hour slot ranges and minutes →
// top/height in pixels (so a 16:45 start sits three quarters down the 16:00 row), day column + lane → left/width in percent, and the blocks of a week laid out side by
// side per day. Pure, so the layout is tested without a browser.
import { assignLanes } from '@/lib/event-lanes'
import { type DaySegment, daySegments, type SlotRange } from '@/lib/grid-drag'
import type { WeekOverlay } from '@/lib/weather-editor-types'
import {
  DAYS_PER_WEEK,
  MINUTES_PER_HOUR,
  SLOTS_PER_DAY,
  SLOTS_PER_HOUR,
  slotIndexOf,
} from '@/lib/week-calendar'

/** Blocks leave a strip on the right of each column free, so you can still draw beside them. */
const BLOCK_WIDTH_SHARE = 0.9
const COLUMN_PERCENT = 100 / DAYS_PER_WEEK

export interface BlockBox {
  top: number
  height: number
  /** Percent of the grid body's width. */
  left: number
  width: number
}

export function slotRangeOf(weekStart: string, event: Pick<WeekOverlay, 'from' | 'to'>): SlotRange {
  return { start: slotIndexOf(weekStart, event.from), end: slotIndexOf(weekStart, event.to) }
}

/** Pixel offset of a minute of the day. */
export function minuteTop(minuteOfDay: number, hourHeight: number): number {
  return (minuteOfDay / MINUTES_PER_HOUR) * hourHeight
}

/** The box of a day segment in its lane. */
export function segmentBox(
  segment: Pick<DaySegment, 'dayIndex' | 'startSlot' | 'endSlot'>,
  lane: number,
  laneCount: number,
  hourHeight: number,
): BlockBox {
  const laneWidth = (COLUMN_PERCENT * BLOCK_WIDTH_SHARE) / laneCount
  return {
    top: (segment.startSlot / SLOTS_PER_HOUR) * hourHeight,
    height: ((segment.endSlot - segment.startSlot) / SLOTS_PER_HOUR) * hourHeight,
    left: segment.dayIndex * COLUMN_PERCENT + lane * laneWidth,
    width: laneWidth,
  }
}

/** Left and width (percent) of a whole day column. */
export function columnBox(dayIndex: number): Pick<BlockBox, 'left' | 'width'> {
  return { left: dayIndex * COLUMN_PERCENT, width: COLUMN_PERCENT }
}

export interface PlacedSegment {
  /** "<block id>@<day index>" */
  key: string
  blockId: string
  segment: DaySegment
  box: BlockBox
}

export interface GridBlock {
  id: string
  range: SlotRange
}

/** Every block's day segments, with overlapping segments of a day split into lanes. */
export function placeBlocks(blocks: readonly GridBlock[], hourHeight: number): PlacedSegment[] {
  const segments = blocks.flatMap((block) =>
    daySegments(block.range).map((segment) => ({
      key: `${block.id}@${segment.dayIndex}`,
      blockId: block.id,
      segment,
    })),
  )
  // Week slots keep segments of different days apart, so one call lays out every column.
  const lanes = assignLanes(
    segments.map(({ key, segment }) => ({
      key,
      start: segment.dayIndex * SLOTS_PER_DAY + segment.startSlot,
      end: segment.dayIndex * SLOTS_PER_DAY + segment.endSlot,
    })),
  )
  return segments.map((placed) => {
    const { lane, laneCount } = lanes.get(placed.key) ?? { lane: 0, laneCount: 1 }
    return { ...placed, box: segmentBox(placed.segment, lane, laneCount, hourHeight) }
  })
}
