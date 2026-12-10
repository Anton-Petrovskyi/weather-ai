import { describe, expect, it } from 'vitest'
import { bestTimeSearchSpan, type SearchSpanInput } from './best-time-span'
import { londonIso, makeForecast, windowOf } from './test-fixtures'

// The fixture has daylight from 07:00 to 20:00.
const MONDAY = '2027-06-14'
const HOURS = makeForecast({ start: `${MONDAY}T06:00` }).hours

function at(time: string): string {
  return londonIso(`${MONDAY}T${time}`)
}

function span(set: Partial<SearchSpanInput>) {
  return bestTimeSearchSpan({
    date: MONDAY,
    now: at('06:00'),
    notBefore: null,
    hours: HOURS,
    needsDaylight: false,
    ...set,
  })
}

describe('bestTimeSearchSpan', () => {
  it('runs from 07:00 to 22:00 for an activity that may run into the dark', () => {
    expect(span({})).toEqual(windowOf(`${MONDAY}T07:00`, `${MONDAY}T22:00`))
  })

  it('ends with the daylight for a daylight activity', () => {
    expect(span({ needsDaylight: true })).toEqual(windowOf(`${MONDAY}T07:00`, `${MONDAY}T20:00`))
  })

  it('starts now once the day is under way', () => {
    expect(span({ now: at('10:20') })?.start).toBe(at('10:20'))
  })

  it('starts at the planned time when the user asks for later', () => {
    expect(span({ now: at('08:00'), notBefore: at('09:00') })?.start).toBe(at('09:00'))
  })

  it('is null when the day is over', () => {
    expect(span({ now: at('20:30'), needsDaylight: true })).toBeNull()
  })
})
