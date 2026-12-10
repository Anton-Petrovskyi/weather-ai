import { describe, expect, it } from 'vitest'
import { columnBox, minuteTop, placeBlocks, segmentBox, slotRangeOf } from './weather-grid-layout'

const HOUR_PX = 20

describe('weather grid layout', () => {
  it('turns an event into week quarter-hour slots', () => {
    expect(slotRangeOf('2027-06-14', { from: '2027-06-15T16:45', to: '2027-06-15T18:15' })).toEqual(
      { start: 96 + 67, end: 96 + 73 },
    )
  })

  it('places minutes and segments in pixels and percent', () => {
    expect(minuteTop(16 * 60 + 15, HOUR_PX)).toBe(325)
    const box = segmentBox({ dayIndex: 1, startSlot: 67, endSlot: 73 }, 0, 1, HOUR_PX)
    expect(box).toMatchObject({ top: 335, height: 30 })
    expect(box.left).toBeCloseTo(100 / 7)
    expect(columnBox(6).left).toBeCloseTo(600 / 7)
  })

  it('splits overlapping blocks of a column into lanes, but not blocks on other days', () => {
    const placed = placeBlocks(
      [
        { id: 'rain', range: { start: 160, end: 176 } },
        { id: 'wind', range: { start: 168, end: 184 } },
        { id: 'monday', range: { start: 64, end: 80 } },
      ],
      HOUR_PX,
    )
    const widthOf = (id: string) => placed.find((block) => block.blockId === id)?.box.width ?? 0
    expect(widthOf('rain')).toBeCloseTo(widthOf('monday') / 2)
    expect(widthOf('wind')).toBeCloseTo(widthOf('monday') / 2)
  })

  it('gives a block that crosses midnight one segment per day', () => {
    const placed = placeBlocks([{ id: 'night', range: { start: 184, end: 216 } }], HOUR_PX)
    expect(placed.map((block) => block.key)).toEqual(['night@1', 'night@2'])
  })
})
