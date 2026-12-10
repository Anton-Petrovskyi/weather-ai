import { describe, expect, it } from 'vitest'
import type { WeekEvent } from '@/lib/weather-editor-types'
import { currentTarget, targetKey } from './editor-target'

const SHOWER: WeekEvent = {
  id: 'cw-1',
  from: '2027-06-17T17:00',
  to: '2027-06-17T19:00',
  set: { rainProb: 0.85 },
  source: { kind: 'custom' },
  layer: 2,
}

describe('currentTarget', () => {
  it('shows the saved times after the open block was dragged (was stale)', () => {
    const moved = { ...SHOWER, from: '2027-06-17T21:00', to: '2027-06-17T22:00' }
    const target = currentTarget(
      { mode: 'event', event: SHOWER },
      { events: [moved], scenarios: [] },
    )
    expect(target).toEqual({ mode: 'event', event: moved })
  })

  it('closes when the block or scenario is gone', () => {
    const empty = { events: [], scenarios: [] }
    expect(currentTarget({ mode: 'event', event: SHOWER }, empty)).toBeNull()
    expect(currentTarget({ mode: 'scenario', scenarioId: 'flip-flop' }, empty)).toBeNull()
  })

  it('keeps a range being drawn', () => {
    const drawing = { mode: 'new', from: '2027-06-17T09:15', to: '2027-06-17T10:15' } as const
    expect(currentTarget(drawing, { events: [], scenarios: [] })).toBe(drawing)
  })
})

describe('targetKey', () => {
  it('changes when the block is moved or edited, so the form restarts with the new values', () => {
    const moved = { ...SHOWER, to: '2027-06-17T19:15' }
    const wetter = { ...SHOWER, set: { rainProb: 0.95 } }
    const keyOf = (event: WeekEvent) => targetKey({ mode: 'event', event })
    expect(new Set([keyOf(SHOWER), keyOf(moved), keyOf(wetter)]).size).toBe(3)
  })
})
