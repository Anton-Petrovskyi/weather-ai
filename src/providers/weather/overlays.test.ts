import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import type { ForecastHour } from '@/core/weather/types'
import { applyHourFields, applyOverlays, forecastIssuedAt, pickForecastVersion } from './overlays'
import type { Scenario } from './scenario-schema'

function londonTime(local: string): DateTime {
  return DateTime.fromISO(local, { zone: 'Europe/London' })
}

function versionAt(issuedAt: string) {
  return { issuedAt, overlays: [] }
}

const SCENARIO_WITH_UNSORTED_VERSIONS: Scenario = {
  id: 'test',
  description: 'versions listed out of order',
  regionId: 'london',
  overlays: [],
  versions: [versionAt('2027-06-15T15:00'), versionAt('2027-06-15T08:00')],
}

const CALM_HOUR: ForecastHour = {
  time: '2027-06-15T12:00:00+01:00',
  tempC: 20,
  rainProb: 0.1,
  rainMm: 0,
  windMph: 10,
  gustMph: 15,
  isDaylight: true,
}

describe('pickForecastVersion', () => {
  it('picks nothing before the first issue', () => {
    const asOf = londonTime('2027-06-15T07:59')
    expect(pickForecastVersion(SCENARIO_WITH_UNSORTED_VERSIONS, asOf)).toBeUndefined()
  })

  it('picks the latest issue at or before asOf, whatever the file order', () => {
    const picked = pickForecastVersion(
      SCENARIO_WITH_UNSORTED_VERSIONS,
      londonTime('2027-06-15T15:00'),
    )
    expect(picked?.issuedAt).toBe('2027-06-15T15:00')
  })
})

describe('forecastIssuedAt', () => {
  const halfPastIssue: Scenario = {
    ...SCENARIO_WITH_UNSORTED_VERSIONS,
    versions: [versionAt('2027-06-15T08:00'), versionAt('2027-06-15T16:30')],
  }

  function issuedAt(localAsOf: string): string {
    return forecastIssuedAt([halfPastIssue], 'london', londonTime(localAsOf))
  }

  it('reissues hourly even when the scenario content has not changed', () => {
    expect(issuedAt('2027-06-15T14:10')).toBe('2027-06-15T14:00:00+01:00')
  })

  it('keeps a half-past version issue time when it is newer than the hour', () => {
    expect(issuedAt('2027-06-15T16:45')).toBe('2027-06-15T16:30:00+01:00')
  })

  it('falls back to the hour when no version has been issued yet', () => {
    expect(issuedAt('2027-06-15T07:20')).toBe('2027-06-15T07:00:00+01:00')
  })
})

describe('applyHourFields', () => {
  it('keeps the gust-to-wind ratio when only the wind is set', () => {
    expect(applyHourFields(CALM_HOUR, { windMph: 20 }).gustMph).toBe(30)
  })

  it('uses explicit gusts when given', () => {
    expect(applyHourFields(CALM_HOUR, { windMph: 20, gustMph: 25 }).gustMph).toBe(25)
  })
})

describe('applyOverlays', () => {
  const fivePm = { ...CALM_HOUR, time: '2027-06-15T17:00:00+01:00' }
  const sixPm = { ...CALM_HOUR, time: '2027-06-15T18:00:00+01:00' }
  const shower = (from: string, to: string) => ({ from, to, set: { rainProb: 0.8 } })

  it('sets every hour a quarter-hour overlay overlaps, even partly', () => {
    const hours = applyOverlays([fivePm, sixPm], [shower('2027-06-15T17:15', '2027-06-15T17:45')])
    expect(hours.map((hour) => hour.rainProb)).toEqual([0.8, 0.1])
  })

  it('does not touch the hour an overlay ends at', () => {
    const hours = applyOverlays([fivePm, sixPm], [shower('2027-06-15T16:00', '2027-06-15T18:00')])
    expect(hours.map((hour) => hour.rainProb)).toEqual([0.8, 0.1])
  })
})
