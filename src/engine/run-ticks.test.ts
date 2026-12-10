import { describe, expect, it } from 'vitest'
import { runTicksBetween, tickTimesBetween } from './run-ticks'
import { at, createEngineWorld } from './test-kit'

function clockTimes(from: string, to: string): string[] {
  return tickTimesBetween(at(from), at(to)).map((time) => time.toFormat('HH:mm'))
}

describe('tickTimesBetween', () => {
  it('ticks at every quarter hour crossed: 16:10 → 17:05 is 4 ticks', () => {
    expect(clockTimes('2027-06-14T16:10', '2027-06-14T17:05')).toEqual([
      '16:15',
      '16:30',
      '16:45',
      '17:00',
    ])
  })

  it('skips the start time but includes the end time', () => {
    expect(clockTimes('2027-06-14T16:00', '2027-06-14T16:30')).toEqual(['16:15', '16:30'])
  })

  it('does not tick when no boundary is crossed', () => {
    expect(clockTimes('2027-06-14T16:01', '2027-06-14T16:14')).toEqual([])
  })

  it('ticks 96 times across a whole day', () => {
    expect(clockTimes('2027-06-14T08:00', '2027-06-15T08:00')).toHaveLength(96)
  })
})

describe('runTicksBetween', () => {
  it('runs one tick per crossed step and reports the last tick time', async () => {
    const world = createEngineWorld(at('2027-06-14T16:10'))
    const summary = await runTicksBetween(
      world.engine,
      at('2027-06-14T16:10'),
      at('2027-06-14T17:05'),
    )
    expect(summary).toMatchObject({ ticks: 4, at: '2027-06-14T17:00:00+01:00' })
  })

  it('reports the target time when no tick ran', async () => {
    const world = createEngineWorld(at('2027-06-14T16:01'))
    const summary = await runTicksBetween(
      world.engine,
      at('2027-06-14T16:01'),
      at('2027-06-14T16:05'),
    )
    expect(summary).toEqual({ at: '2027-06-14T16:05:00+01:00', ticks: 0, sent: 0, decisions: [] })
  })
})
