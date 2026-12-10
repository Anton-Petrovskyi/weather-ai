import { describe, expect, it } from 'vitest'
import { londonIso, windowOf } from '../activities/test-fixtures'
import { resolveTimeRef } from './resolve'

// Thursday 10 December 2026, 10:00 in London (GMT, +00:00).
const THURSDAY_10AM = londonIso('2026-12-10T10:00')

function resolveAt(timeRef: string | null, nowLocal: string) {
  return resolveTimeRef(timeRef, londonIso(nowLocal))
}

describe('resolveTimeRef', () => {
  describe('no time given', () => {
    it('looks at the next 12 hours', () => {
      const resolved = resolveTimeRef(null, THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-10T10:00', '2026-12-10T22:00'))
      expect(resolved?.label).toBe('the next 12 hours')
    })

    it('treats blank text like no time', () => {
      expect(resolveTimeRef('   ', THURSDAY_10AM)?.label).toBe('the next 12 hours')
    })
  })

  describe('today and parts of the day', () => {
    it('reads "today" as now until the end of the waking day (22:00)', () => {
      const resolved = resolveTimeRef('today', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-10T10:00', '2026-12-10T22:00'))
      expect(resolved?.granularity).toBe('day')
    })

    it('reads "tonight" as 18:00–23:00 today', () => {
      const resolved = resolveTimeRef('tonight', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-10T18:00', '2026-12-10T23:00'))
      expect(resolved?.label).toBe('tonight')
      expect(resolved?.granularity).toBe('part_of_day')
    })

    it('starts "this morning" at now while the morning is under way', () => {
      const resolved = resolveAt('this morning', '2026-12-10T08:30')
      expect(resolved?.window).toEqual(windowOf('2026-12-10T08:30', '2026-12-10T12:00'))
    })

    it('understands "this arvo" as this afternoon, 12:00–18:00', () => {
      const resolved = resolveTimeRef('this arvo', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-10T12:00', '2026-12-10T18:00'))
      expect(resolved?.label).toBe('this afternoon')
    })

    it('reads "evening" as 18:00–22:00', () => {
      const resolved = resolveTimeRef('evening', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-10T18:00', '2026-12-10T22:00'))
    })

    it('moves a part of the day that is already over to tomorrow', () => {
      const resolved = resolveAt('morning', '2026-12-10T15:00')
      expect(resolved?.window).toEqual(windowOf('2026-12-11T07:00', '2026-12-11T12:00'))
      expect(resolved?.label).toBe('tomorrow morning')
    })
  })

  describe('tomorrow', () => {
    it('covers tomorrow 07:00–22:00', () => {
      const resolved = resolveTimeRef('tomorrow', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-11T07:00', '2026-12-11T22:00'))
      expect(resolved?.label).toBe('tomorrow')
    })

    it.each(['tmrw', 'tmr', 'tomoz', 'Tomorrow?'])('understands "%s" as tomorrow', (slang) => {
      const resolved = resolveTimeRef(slang, THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-11T07:00', '2026-12-11T22:00'))
    })

    it('means the coming daytime (same calendar date) when asked at 00:30', () => {
      const resolved = resolveAt('tomorrow', '2026-12-11T00:30')
      expect(resolved?.window).toEqual(windowOf('2026-12-11T07:00', '2026-12-11T22:00'))
      expect(resolved?.label).toBe('tomorrow')
    })

    it('means the next calendar date again from 04:00', () => {
      const resolved = resolveAt('tomorrow', '2026-12-11T04:00')
      expect(resolved?.window.start).toBe(londonIso('2026-12-12T07:00'))
    })

    it('combines with a part of the day', () => {
      const resolved = resolveTimeRef('tomorrow morning', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-11T07:00', '2026-12-11T12:00'))
      expect(resolved?.label).toBe('tomorrow morning')
    })

    it('gets BST offsets right on the day the clocks go forward', () => {
      const resolved = resolveTimeRef('tomorrow', londonIso('2027-03-27T10:00'))
      expect(resolved?.window).toEqual({
        start: '2027-03-28T07:00:00+01:00',
        end: '2027-03-28T22:00:00+01:00',
      })
    })

    it('gets GMT offsets right on the day the clocks go back', () => {
      const resolved = resolveTimeRef('tomorrow', londonIso('2027-10-30T10:00'))
      expect(resolved?.window).toEqual({
        start: '2027-10-31T07:00:00+00:00',
        end: '2027-10-31T22:00:00+00:00',
      })
    })

    it('uses London time whatever offset "now" is written in', () => {
      // 08:00 on Saturday in Tokyo is still 23:00 on Friday in London.
      const resolved = resolveTimeRef('tomorrow', '2027-03-27T08:00:00+09:00')
      expect(resolved?.window.start).toBe('2027-03-27T07:00:00+00:00')
    })
  })

  describe('weekdays and weekends', () => {
    it('reads "Saturday" as the coming Saturday, 07:00–21:00', () => {
      const resolved = resolveTimeRef('Saturday', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-12T07:00', '2026-12-12T21:00'))
      expect(resolved?.label).toBe('Saturday')
    })

    it('reads "Saturday" on a Saturday morning as the rest of today', () => {
      const resolved = resolveAt('Saturday', '2026-12-12T10:00')
      expect(resolved?.window).toEqual(windowOf('2026-12-12T10:00', '2026-12-12T21:00'))
    })

    it('reads "Saturday" on a Saturday evening as next week', () => {
      const resolved = resolveAt('Saturday', '2026-12-12T19:00')
      expect(resolved?.window.start).toBe(londonIso('2026-12-19T07:00'))
    })

    it('reads "next Saturday" as the first Saturday after today', () => {
      const resolved = resolveTimeRef('next Saturday', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-12T07:00', '2026-12-12T21:00'))
    })

    it('reads "next Saturday" on a Saturday morning as next week', () => {
      const resolved = resolveAt('next Saturday', '2026-12-12T10:00')
      expect(resolved?.window.start).toBe(londonIso('2026-12-19T07:00'))
    })

    it('reads "Saturday afternoon" as 12:00–18:00 that day', () => {
      const resolved = resolveTimeRef('Saturday afternoon', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-12T12:00', '2026-12-12T18:00'))
      expect(resolved?.label).toBe('Saturday afternoon')
    })

    it('reads "this weekend" as Saturday 07:00 to Sunday 21:00', () => {
      const resolved = resolveTimeRef('this weekend', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-12T07:00', '2026-12-13T21:00'))
      expect(resolved?.granularity).toBe('days')
    })

    it('reads "weekend" on a Sunday as the rest of this weekend', () => {
      const resolved = resolveAt('weekend', '2026-12-13T10:00')
      expect(resolved?.window).toEqual(windowOf('2026-12-13T10:00', '2026-12-13T21:00'))
    })
  })

  describe('explicit clock times', () => {
    it('reads "at 6" mid-morning as 18:00 today, for one hour', () => {
      const resolved = resolveTimeRef('at 6', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-10T18:00', '2026-12-10T19:00'))
      expect(resolved?.granularity).toBe('hour')
      expect(resolved?.label).toBe('today at 18:00')
    })

    it('reads "at 6" before dawn as 06:00 today', () => {
      const resolved = resolveAt('at 6', '2026-12-10T05:00')
      expect(resolved?.window.start).toBe(londonIso('2026-12-10T06:00'))
    })

    it('reads "6pm" after 6pm as tomorrow at 18:00', () => {
      const resolved = resolveAt('6pm', '2026-12-10T19:00')
      expect(resolved?.window.start).toBe(londonIso('2026-12-11T18:00'))
    })

    it('reads "18:00" as today at 18:00', () => {
      const resolved = resolveTimeRef('18:00', THURSDAY_10AM)
      expect(resolved?.window.start).toBe(londonIso('2026-12-10T18:00'))
    })

    it('reads "tomorrow at 8am" as 08:00–09:00 tomorrow', () => {
      const resolved = resolveTimeRef('tomorrow at 8am', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-11T08:00', '2026-12-11T09:00'))
      expect(resolved?.label).toBe('tomorrow at 08:00')
    })

    it('reads a bare hour in the evening as pm ("this evening at 7")', () => {
      const resolved = resolveTimeRef('this evening at 7', THURSDAY_10AM)
      expect(resolved?.window.start).toBe(londonIso('2026-12-10T19:00'))
    })

    it('reads a bare hour in the morning as am ("this morning at 9")', () => {
      const resolved = resolveAt('this morning at 9', '2026-12-10T07:00')
      expect(resolved?.window.start).toBe(londonIso('2026-12-10T09:00'))
    })

    it('reads "this morning at 9" asked at 10:00 as the rest of this morning, never 21:00', () => {
      const resolved = resolveTimeRef('this morning at 9', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-10T10:00', '2026-12-10T12:00'))
      expect(resolved?.label).toBe('the rest of this morning (09:00 has passed)')
      expect(resolved?.granularity).toBe('part_of_day')
    })

    it('moves "this morning at 9" asked at 15:00 to 09:00 tomorrow: the morning is over', () => {
      const resolved = resolveAt('this morning at 9', '2026-12-10T15:00')
      expect(resolved?.window).toEqual(windowOf('2026-12-11T09:00', '2026-12-11T10:00'))
      expect(resolved?.label).toBe('tomorrow at 09:00 (this morning has passed)')
    })

    it('reads "today at 9" asked at 10:00 as 21:00: a bare hour that is still ahead as pm', () => {
      const resolved = resolveTimeRef('today at 9', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-10T21:00', '2026-12-10T22:00'))
      expect(resolved?.label).toBe('today at 21:00')
    })

    it('reads "today at 09:00" asked at 10:00 as the rest of today', () => {
      const resolved = resolveTimeRef('today at 09:00', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-10T10:00', '2026-12-10T22:00'))
      expect(resolved?.label).toBe('the rest of today (09:00 has passed)')
      expect(resolved?.granularity).toBe('day')
    })

    it('keeps a bare "at 9" asked at 10:00 as the next one: 21:00 today', () => {
      const resolved = resolveTimeRef('at 9', THURSDAY_10AM)
      expect(resolved?.window.start).toBe(londonIso('2026-12-10T21:00'))
      expect(resolved?.label).toBe('today at 21:00')
    })

    it('reads "this evening at 7" asked at 20:00 as the rest of this evening', () => {
      const resolved = resolveAt('this evening at 7', '2026-12-10T20:00')
      expect(resolved?.window).toEqual(windowOf('2026-12-10T20:00', '2026-12-10T22:00'))
      expect(resolved?.label).toBe('the rest of this evening (19:00 has passed)')
    })

    it('moves "tonight at 9" asked at 23:30 to tomorrow at 21:00: tonight is over', () => {
      const resolved = resolveAt('tonight at 9', '2026-12-10T23:30')
      expect(resolved?.window.start).toBe(londonIso('2026-12-11T21:00'))
      expect(resolved?.label).toBe('tomorrow at 21:00 (tonight has passed)')
    })

    it('keeps "this evening at 7" asked at 10:00 as today at 19:00', () => {
      expect(resolveTimeRef('this evening at 7', THURSDAY_10AM)?.label).toBe('today at 19:00')
    })

    it('reads "07:30" with a leading zero as 24-hour time, not 19:30', () => {
      const resolved = resolveTimeRef('07:30', THURSDAY_10AM)
      expect(resolved?.window.start).toBe(londonIso('2026-12-11T07:30'))
    })

    it('reads "19:30" as today at 19:30', () => {
      const resolved = resolveTimeRef('19:30', THURSDAY_10AM)
      expect(resolved?.window.start).toBe(londonIso('2026-12-10T19:30'))
    })

    it('reads "Saturday at 3" as 15:00, like a bare "at 3"', () => {
      const resolved = resolveTimeRef('Saturday at 3', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-12T15:00', '2026-12-12T16:00'))
      expect(resolved?.label).toBe('Saturday at 15:00')
    })

    it('reads "Saturday at 9" as 09:00 (a waking-hours morning)', () => {
      const resolved = resolveTimeRef('Saturday at 9', THURSDAY_10AM)
      expect(resolved?.window.start).toBe(londonIso('2026-12-12T09:00'))
    })

    it('reads "at 9:30" asked at 10:00 as the next occurrence, 21:30 today', () => {
      const resolved = resolveTimeRef('at 9:30', THURSDAY_10AM)
      expect(resolved?.window).toEqual(windowOf('2026-12-10T21:30', '2026-12-10T22:30'))
    })

    it('still reads "at 10" asked at 10:20 as this hour', () => {
      const resolved = resolveAt('at 10', '2026-12-10T10:20')
      expect(resolved?.window.start).toBe(londonIso('2026-12-10T10:00'))
    })
  })

  describe('text it cannot understand', () => {
    it.each(['garbage', 'whenever really', 'asdf'])('returns null for "%s"', (text) => {
      expect(resolveTimeRef(text, THURSDAY_10AM)).toBeNull()
    })
  })
})
