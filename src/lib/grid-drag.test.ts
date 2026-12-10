import { describe, expect, it } from 'vitest'
import {
  type DragAnchor,
  daySegments,
  dragRange,
  moveRange,
  rangeBetween,
  resizeEnd,
  resizeStart,
  slotIndexAtPoint,
} from './grid-drag'

/** 7 columns of 100 px, 96 quarter-hour rows of 5 px. */
const GRID = { width: 700, height: 480 }
const SLOTS_PER_HOUR = 4
const SLOTS_PER_DAY = 96
const SLOTS_PER_WEEK = 7 * SLOTS_PER_DAY

/** The week slot of a day index and wall-clock "HH:mm". */
function slot(dayIndex: number, clock: string): number {
  const [hours, minutes] = clock.split(':').map(Number)
  return dayIndex * SLOTS_PER_DAY + (hours ?? 0) * SLOTS_PER_HOUR + (minutes ?? 0) / 15
}

const TUESDAY = 1
const WEDNESDAY = 2

describe('slotIndexAtPoint', () => {
  it('snaps a point down to its quarter hour', () => {
    expect(slotIndexAtPoint({ x: 150, y: slot(0, '16:45') * 5 + 4 }, GRID)).toBe(
      slot(TUESDAY, '16:45'),
    )
  })

  it('clamps points outside the grid to the nearest slot', () => {
    expect(slotIndexAtPoint({ x: -20, y: -5 }, GRID)).toBe(0)
    expect(slotIndexAtPoint({ x: 900, y: 600 }, GRID)).toBe(SLOTS_PER_WEEK - 1)
  })
})

describe('rangeBetween', () => {
  it('covers both quarters when dragging down', () => {
    expect(rangeBetween(slot(TUESDAY, '16:15'), slot(TUESDAY, '17:30'))).toEqual({
      start: slot(TUESDAY, '16:15'),
      end: slot(TUESDAY, '17:45'),
    })
  })

  it('runs in time order when dragging up', () => {
    expect(rangeBetween(slot(TUESDAY, '16:00'), slot(TUESDAY, '15:30'))).toEqual({
      start: slot(TUESDAY, '15:30'),
      end: slot(TUESDAY, '16:15'),
    })
  })

  it('spans midnight when dragging into the next day column', () => {
    expect(rangeBetween(slot(TUESDAY, '23:30'), slot(WEDNESDAY, '00:15'))).toEqual({
      start: slot(TUESDAY, '23:30'),
      end: slot(WEDNESDAY, '00:30'),
    })
  })

  it('is one hour from the clicked quarter for a plain click', () => {
    expect(rangeBetween(slot(TUESDAY, '16:45'), slot(TUESDAY, '16:45'))).toEqual({
      start: slot(TUESDAY, '16:45'),
      end: slot(TUESDAY, '17:45'),
    })
  })
})

describe('moveRange', () => {
  it('keeps the duration in quarters, also across days', () => {
    const range = { start: slot(TUESDAY, '16:45'), end: slot(TUESDAY, '18:15') }
    expect(moveRange(range, SLOTS_PER_DAY + 1)).toEqual({
      start: slot(WEDNESDAY, '17:00'),
      end: slot(WEDNESDAY, '18:30'),
    })
  })

  it('stops at the edges of the week', () => {
    expect(moveRange({ start: 2, end: 6 }, -10)).toEqual({ start: 0, end: 4 })
    expect(moveRange({ start: 660, end: 670 }, 10)).toEqual({ start: 662, end: SLOTS_PER_WEEK })
  })

  it('never pushes an event that already sticks out further out', () => {
    expect(moveRange({ start: -3, end: 2 }, -5)).toEqual({ start: -3, end: 2 })
    expect(moveRange({ start: -3, end: 2 }, 4)).toEqual({ start: 1, end: 6 })
  })
})

describe('resizing', () => {
  const range = { start: slot(TUESDAY, '16:00'), end: slot(TUESDAY, '17:00') }

  it('moves the start by quarters but keeps at least 15 minutes', () => {
    expect(resizeStart(range, slot(TUESDAY, '15:15'))).toEqual({ ...range, start: 160 - 3 })
    expect(resizeStart(range, slot(TUESDAY, '18:00'))).toEqual({
      ...range,
      start: slot(TUESDAY, '16:45'),
    })
  })

  it('moves the end by quarters but keeps at least 15 minutes', () => {
    expect(resizeEnd(range, slot(TUESDAY, '17:30'))).toEqual({
      ...range,
      end: slot(TUESDAY, '17:30'),
    })
    expect(resizeEnd(range, slot(TUESDAY, '12:00'))).toEqual({
      ...range,
      end: slot(TUESDAY, '16:15'),
    })
  })

  it('keeps an event at most 7 days and inside the week', () => {
    expect(resizeEnd({ start: 0, end: 4 }, 2000)).toEqual({ start: 0, end: SLOTS_PER_WEEK })
    expect(resizeStart({ start: 400, end: 480 }, -30)).toEqual({ start: 0, end: 480 })
  })
})

describe('dragRange', () => {
  const event = { start: slot(TUESDAY, '16:00'), end: slot(TUESDAY, '17:00') }
  const anchor = (kind: DragAnchor['kind'], pressIndex: number): DragAnchor => ({
    kind,
    pressIndex,
    original: event,
  })

  it('moves by how many quarters the pointer went, up or down', () => {
    expect(dragRange(anchor('move', event.start + 1), event.start + 4)).toEqual({
      start: slot(TUESDAY, '16:45'),
      end: slot(TUESDAY, '17:45'),
    })
    expect(dragRange(anchor('move', event.start), event.start - 2)).toEqual({
      start: slot(TUESDAY, '15:30'),
      end: slot(TUESDAY, '16:30'),
    })
  })

  it('resizes the end to include the quarter under the pointer', () => {
    expect(dragRange(anchor('resize-end', event.end - 1), slot(TUESDAY, '18:00'))).toEqual({
      start: event.start,
      end: slot(TUESDAY, '18:15'),
    })
  })

  it('resizes the start to the quarter under the pointer', () => {
    expect(dragRange(anchor('resize-start', event.start), slot(TUESDAY, '15:45'))).toEqual({
      start: slot(TUESDAY, '15:45'),
      end: event.end,
    })
  })
})

describe('daySegments', () => {
  it('gives one segment inside a day', () => {
    expect(daySegments({ start: slot(TUESDAY, '16:45'), end: slot(TUESDAY, '18:15') })).toEqual([
      { dayIndex: 1, startSlot: 67, endSlot: 73, isFirst: true, isLast: true },
    ])
  })

  it('splits an event that crosses midnight', () => {
    expect(daySegments({ start: slot(TUESDAY, '23:30'), end: slot(WEDNESDAY, '01:00') })).toEqual([
      { dayIndex: 1, startSlot: 94, endSlot: 96, isFirst: true, isLast: false },
      { dayIndex: 2, startSlot: 0, endSlot: 4, isFirst: false, isLast: true },
    ])
  })

  it('clips to the shown week', () => {
    expect(daySegments({ start: -2, end: 3 })).toEqual([
      { dayIndex: 0, startSlot: 0, endSlot: 3, isFirst: false, isLast: true },
    ])
    expect(daySegments({ start: SLOTS_PER_WEEK + 2, end: SLOTS_PER_WEEK + 5 })).toEqual([])
  })
})
