import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import { nextForecastVersion } from './overlays'
import type { Scenario } from './scenario-schema'
import {
  scenarioDays,
  summarizeScenario,
  upcomingOverlays,
  versionTimeline,
} from './scenario-timeline'

function londonTime(local: string): DateTime {
  return DateTime.fromISO(local, { zone: 'Europe/London' })
}

function versionAt(issuedAt: string, rainProb: number) {
  return {
    issuedAt,
    overlays: [{ from: '2027-06-16T17:00', to: '2027-06-16T19:00', set: { rainProb } }],
  }
}

/** Like flip-flop, listed out of order: rain at 15:30, dry at 16:00, rain at 16:30. */
const FLIPPING: Scenario = {
  id: 'flipping',
  description: 'the forecast changes its mind',
  regionId: 'london',
  overlays: [],
  versions: [
    versionAt('2027-06-16T16:30', 0.65),
    versionAt('2027-06-16T15:30', 0.7),
    versionAt('2027-06-16T16:00', 0.15),
  ],
}

const WEEKEND: Scenario = {
  id: 'weekend',
  description: 'plain overlays, no versions',
  regionId: 'brighton',
  overlays: [
    { from: '2027-06-19T07:00', to: '2027-06-19T21:00', set: { rainProb: 0.05 } },
    { from: '2027-06-20T22:00', to: '2027-06-21T00:00', set: { rainProb: 0.6 } },
  ],
}

const WEEK = ['2027-06-14', '2027-06-15', '2027-06-16', '2027-06-17', '2027-06-18', '2027-06-19']

function statuses(scenario: Scenario, localAsOf: string): string[] {
  return versionTimeline(scenario, londonTime(localAsOf)).map(
    (row) => `${row.issuedAt?.slice(11) ?? 'always'} ${row.status}`,
  )
}

describe('nextForecastVersion', () => {
  it('is the first version before the first issue', () => {
    const next = nextForecastVersion(FLIPPING, londonTime('2027-06-14T08:00'))
    expect(next?.issuedAt).toBe('2027-06-16T15:30')
  })

  it('is the following issue between issues, whatever the file order', () => {
    const next = nextForecastVersion(FLIPPING, londonTime('2027-06-16T16:10'))
    expect(next?.issuedAt).toBe('2027-06-16T16:30')
  })

  it('treats a version issued exactly now as current, not next', () => {
    const next = nextForecastVersion(FLIPPING, londonTime('2027-06-16T16:00'))
    expect(next?.issuedAt).toBe('2027-06-16T16:30')
  })

  it('is nothing after the last issue, and for a scenario without versions', () => {
    expect(nextForecastVersion(FLIPPING, londonTime('2027-06-16T16:30'))).toBeUndefined()
    expect(nextForecastVersion(WEEKEND, londonTime('2027-06-14T08:00'))).toBeUndefined()
  })
})

describe('versionTimeline', () => {
  it('marks only the next version before the first issue', () => {
    expect(statuses(FLIPPING, '2027-06-14T08:00')).toEqual([
      '15:30 next',
      '16:00 later',
      '16:30 later',
    ])
  })

  it('marks past, current and next between issues', () => {
    expect(statuses(FLIPPING, '2027-06-16T16:10')).toEqual([
      '15:30 past',
      '16:00 current',
      '16:30 next',
    ])
  })

  it('has no next version after the last issue', () => {
    expect(statuses(FLIPPING, '2027-06-16T17:00')).toEqual([
      '15:30 past',
      '16:00 past',
      '16:30 current',
    ])
  })

  it('shows plain overlays as one "always" row', () => {
    const rows = versionTimeline(WEEKEND, londonTime('2027-06-14T08:00'))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ issuedAt: null, status: 'always' })
    expect(rows[0]?.overlays).toHaveLength(2)
  })
})

describe('upcomingOverlays', () => {
  it('gives the next version only, tagged with its scenario and issue time', () => {
    const upcoming = upcomingOverlays(FLIPPING, londonTime('2027-06-16T16:10'))
    expect(upcoming).toEqual([
      {
        scenarioId: 'flipping',
        issuedAt: '2027-06-16T16:30',
        overlay: { from: '2027-06-16T17:00', to: '2027-06-16T19:00', set: { rainProb: 0.65 } },
      },
    ])
  })

  it('gives nothing after the last issue', () => {
    expect(upcomingOverlays(FLIPPING, londonTime('2027-06-16T18:00'))).toEqual([])
  })
})

describe('scenarioDays', () => {
  it('lists the days any version touches', () => {
    expect(scenarioDays(FLIPPING, WEEK)).toEqual(['2027-06-16'])
  })

  it('does not count an overlay ending at midnight as touching the next day', () => {
    expect(scenarioDays(WEEKEND, [...WEEK, '2027-06-20', '2027-06-21'])).toEqual([
      '2027-06-19',
      '2027-06-20',
    ])
  })
})

describe('summarizeScenario', () => {
  it('summarizes a scenario touching the week', () => {
    const summary = summarizeScenario(FLIPPING, WEEK, londonTime('2027-06-14T08:00'))
    expect(summary).toMatchObject({ id: 'flipping', days: ['2027-06-16'] })
  })

  it('is null for a scenario outside the week', () => {
    expect(summarizeScenario(WEEKEND, WEEK.slice(0, 5), londonTime('2027-06-14T08:00'))).toBe(null)
  })
})
