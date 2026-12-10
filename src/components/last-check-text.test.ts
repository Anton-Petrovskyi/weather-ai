import { describe, expect, it } from 'vitest'
import type { TickSummary } from '@/lib/proactive-types'
import { lastCheckHeading, lastCheckLines } from './last-check-text'

const WED_1600 = '2027-06-16T16:00:00+01:00'
const WED_1615 = '2027-06-16T16:15:00+01:00'

function summary(decisions: TickSummary['decisions'], sent = 1): TickSummary {
  return { at: WED_1615, ticks: 1, sent, decisions }
}

const ride = (at: string, decision: string) => ({
  at,
  routineLabel: 'Ride home · Shoreditch → Clapham',
  decision,
})

describe('lastCheckHeading', () => {
  it('gives the time of the last check and what it sent', () => {
    expect(lastCheckHeading(summary([]))).toBe('Last check Wed 16:15 · sent 1')
  })
})

describe('lastCheckLines', () => {
  it('says what was sent and why the others stayed quiet', () => {
    const lines = lastCheckLines(
      summary([
        ride(WED_1615, 'sent all_clear'),
        {
          at: WED_1615,
          routineLabel: 'Soccer · Clapham Common',
          decision: 'skip (relevant): occurrence has already started',
        },
      ]),
    )
    expect(lines).toEqual(['Ride home — all-clear sent', 'Soccer — quiet: already departed'])
  })

  it('keeps one line per routine over several ticks, preferring what was sent', () => {
    const lines = lastCheckLines(
      summary([
        ride(WED_1600, 'sent warn'),
        ride(WED_1615, 'skip (new): warn already sent for this occurrence'),
      ]),
    )
    expect(lines).toEqual(['Ride home — warning sent'])
  })

  it('shows the latest reason when nothing was sent', () => {
    const lines = lastCheckLines(
      summary(
        [
          ride(WED_1600, 'skip (actionable): too early: 75 min to go (max 60)'),
          ride(WED_1615, 'skip (material): risk 0 is below the warn level 0.6'),
        ],
        0,
      ),
    )
    expect(lines).toEqual(['Ride home — quiet: risk 0 is below the warn level 0.6'])
  })

  it('cuts a long list to four lines and an ellipsis', () => {
    const decisions = ['A', 'B', 'C', 'D', 'E'].map((name) => ({
      at: WED_1615,
      routineLabel: name,
      decision: 'skip (material): risk 0 is below the warn level 0.6',
    }))
    expect(lastCheckLines(summary(decisions, 0))).toHaveLength(5)
    expect(lastCheckLines(summary(decisions, 0)).at(-1)).toBe('…')
  })
})
