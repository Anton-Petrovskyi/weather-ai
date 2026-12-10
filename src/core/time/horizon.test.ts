import { describe, expect, it } from 'vitest'
import { londonIso, makeForecast, windowOf } from '../activities/test-fixtures'
import { confidenceFor, horizonFor } from './horizon'

// Hourly points cover Thu 10 Dec 10:00 – Sat 12 Dec 10:00; daily points Thu 10 – Wed 16 Dec.
const forecast = makeForecast({ start: '2026-12-10T10:00' })
const NOW = londonIso('2026-12-10T10:00')

describe('horizonFor', () => {
  it('is hourly when the whole window lies within the hourly points', () => {
    expect(horizonFor(windowOf('2026-12-11T07:00', '2026-12-11T22:00'), forecast)).toBe('hourly')
  })

  it('is daily when the window runs past the hourly points', () => {
    expect(horizonFor(windowOf('2026-12-12T07:00', '2026-12-12T21:00'), forecast)).toBe('daily')
  })

  it('is daily for a window that starts before the first hourly point', () => {
    expect(horizonFor(windowOf('2026-12-10T08:00', '2026-12-10T12:00'), forecast)).toBe('daily')
  })

  it('is daily for day 4', () => {
    expect(horizonFor(windowOf('2026-12-13T07:00', '2026-12-13T21:00'), forecast)).toBe('daily')
  })

  it('is beyond for day 9', () => {
    expect(horizonFor(windowOf('2026-12-18T07:00', '2026-12-18T21:00'), forecast)).toBe('beyond')
  })
})

describe('confidenceFor', () => {
  it('is high for hourly answers up to 24 hours ahead', () => {
    expect(confidenceFor('hourly', NOW, londonIso('2026-12-11T10:00'))).toBe('high')
  })

  it('is medium for hourly answers 24–48 hours ahead', () => {
    expect(confidenceFor('hourly', NOW, londonIso('2026-12-11T11:00'))).toBe('medium')
  })

  it('is low for daily answers', () => {
    expect(confidenceFor('daily', NOW, londonIso('2026-12-13T07:00'))).toBe('low')
  })
})
