import { describe, expect, it } from 'vitest'
import { assignLanes } from './event-lanes'

describe('assignLanes', () => {
  it('gives a lone block the whole column', () => {
    expect(assignLanes([{ key: 'a', start: 16, end: 20 }]).get('a')).toEqual({
      lane: 0,
      laneCount: 1,
    })
  })

  it('puts overlapping blocks side by side', () => {
    const lanes = assignLanes([
      { key: 'rain', start: 16, end: 20 },
      { key: 'wind', start: 18, end: 22 },
    ])
    expect(lanes.get('rain')).toEqual({ lane: 0, laneCount: 2 })
    expect(lanes.get('wind')).toEqual({ lane: 1, laneCount: 2 })
  })

  it('reuses a lane once it is free, within a chain of overlaps', () => {
    const lanes = assignLanes([
      { key: 'long', start: 8, end: 20 },
      { key: 'morning', start: 9, end: 11 },
      { key: 'afternoon', start: 14, end: 16 },
    ])
    expect(lanes.get('afternoon')).toEqual({ lane: 1, laneCount: 2 })
  })

  it('keeps blocks that only touch at an hour in separate full-width clusters', () => {
    const lanes = assignLanes([
      { key: 'first', start: 8, end: 10 },
      { key: 'second', start: 10, end: 12 },
    ])
    expect(lanes.get('second')).toEqual({ lane: 0, laneCount: 1 })
  })
})
