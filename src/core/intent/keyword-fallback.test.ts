import { describe, expect, it } from 'vitest'
import { keywordFallback } from './keyword-fallback'
import type { AllowedActivityIds } from './schema'

const ALLOWED: AllowedActivityIds = ['umbrella', 'cycling', 'beach']
const SAMS_PLACES = ['Clapham', 'Shoreditch', 'Brighton', 'Brighton seafront', 'home', 'work']

function parse(text: string) {
  return keywordFallback(text, ALLOWED, SAMS_PLACES)
}

describe('keywordFallback', () => {
  it('reads an umbrella question with a day', () => {
    expect(parse('Will I need an umbrella tomorrow?')).toMatchObject({
      kind: 'activity_check',
      activity: 'umbrella',
      timeRef: 'tomorrow',
      placeRef: null,
      needsClarification: false,
    })
  })

  it('treats rain words as an umbrella question', () => {
    expect(parse('is it going to rain this afternoon')).toMatchObject({
      activity: 'umbrella',
      timeRef: 'this afternoon',
    })
    expect(parse('will it drizzle tmrw')).toMatchObject({ activity: 'umbrella', timeRef: 'tmrw' })
  })

  it('reads a beach question with a weekday', () => {
    expect(parse('Is Saturday good for the beach?')).toMatchObject({
      activity: 'beach',
      timeRef: 'saturday',
    })
  })

  it('finds a known place, preferring the longest name', () => {
    expect(parse('seaside at Brighton seafront on Sunday')).toMatchObject({
      activity: 'beach',
      placeRef: 'Brighton seafront',
      timeRef: 'sunday',
    })
  })

  it('reads a cycling question with a bare clock hour', () => {
    expect(parse('can I cycle home at 6?')).toMatchObject({
      activity: 'cycling',
      placeRef: 'home',
      timeRef: 'at 6',
    })
  })

  it('prefers cycling over rain words when both appear', () => {
    expect(parse('will my bike ride be wet tonight')).toMatchObject({
      activity: 'cycling',
      timeRef: 'tonight',
    })
  })

  it('keeps a day and a clock time together, in order', () => {
    expect(parse('commute tomorrow at 6pm')).toMatchObject({ timeRef: 'tomorrow at 6pm' })
    expect(parse('ride on Friday 18:00')).toMatchObject({ timeRef: 'friday 18:00' })
  })

  it('understands UK slang for the afternoon', () => {
    expect(parse('bike ride this arvo?').timeRef).toBe('this arvo')
  })

  it('answers general weather questions as a forecast', () => {
    expect(parse("what's the weather like this weekend")).toMatchObject({
      kind: 'forecast',
      activity: null,
      timeRef: 'this weekend',
    })
    expect(parse('will it be windy in Shoreditch')).toMatchObject({
      kind: 'forecast',
      placeRef: 'Shoreditch',
      timeRef: null,
    })
  })

  it('gives up on typos it does not know', () => {
    expect(parse('need an umbrela tmrw?')).toMatchObject({ kind: 'unsupported', activity: null })
  })

  it('gives up on things that are not about the weather', () => {
    expect(parse('tell me a joke')).toMatchObject({
      kind: 'unsupported',
      activity: null,
      timeRef: null,
      placeRef: null,
    })
  })

  it('reads a departure question as a check with no activity, for the routine in context', () => {
    expect(parse('What if I leave at 16:30?')).toMatchObject({
      kind: 'activity_check',
      activity: null,
      timeRef: 'at 16:30',
    })
    expect(parse('What if I leave earlier?')).toMatchObject({
      kind: 'activity_check',
      timeRef: 'earlier',
    })
  })

  it('reads plain feedback on the last alert', () => {
    expect(parse("didn't need that")).toMatchObject({ kind: 'feedback', feedback: 'not_needed' })
    expect(parse('thanks, useful')).toMatchObject({ kind: 'feedback', feedback: 'useful' })
  })

  it('keeps a weather question with "thanks" a weather question', () => {
    expect(parse('thanks! will it rain tomorrow?')).toMatchObject({
      kind: 'activity_check',
      feedback: null,
    })
  })

  it('ignores activities that are not allowed for this request', () => {
    const intent = keywordFallback('beach on Saturday?', ['umbrella'], [])
    expect(intent).toMatchObject({ kind: 'unsupported', activity: null })
  })

  it("maps the user's own words to their custom activity, before the built-ins", () => {
    const soccer = { id: 'custom:user-sam:soccer', words: ['Soccer', 'football', 'footie'] }
    const swimming = { id: 'custom:user-sam:swimming', words: ['Swimming', 'swim', 'lido'] }
    const allowed: AllowedActivityIds = [...ALLOWED, soccer.id, swimming.id]
    const parseWithCustom = (text: string) =>
      keywordFallback(text, allowed, [...SAMS_PLACES, 'the lido'], [soccer, swimming])
    expect(parseWithCustom('Is it good for football tomorrow morning?')).toMatchObject({
      kind: 'activity_check',
      activity: soccer.id,
      timeRef: 'tomorrow morning',
    })
    expect(parseWithCustom('soccer on Friday?').activity).toBe(soccer.id)
    expect(parseWithCustom('Can I swim at the lido this afternoon?')).toMatchObject({
      activity: swimming.id,
      placeRef: 'the lido',
      timeRef: 'this afternoon',
    })
  })

  it('ignores a custom activity that is not allowed for this request', () => {
    const soccer = { id: 'custom:user-sam:soccer', words: ['football'] }
    expect(keywordFallback('football tomorrow?', ALLOWED, [], [soccer]).activity).toBeNull()
  })

  it('reads "my gym is at SE1" as saving a place', () => {
    expect(parse('My gym is at SE1')).toMatchObject({
      kind: 'save_place',
      place: { name: 'gym', postcode: 'SE1' },
      activity: null,
      placeRef: null,
    })
  })

  it('reads "my … is in" with a full postcode, with or without the space', () => {
    expect(parse('my climbing wall is in SW4 0AA').place).toEqual({
      name: 'climbing wall',
      postcode: 'SW4 0AA',
    })
    expect(parse('my gym is at sw40aa').place).toEqual({ name: 'gym', postcode: 'sw40aa' })
  })

  it('reads "save SE1 as gym" as saving a place', () => {
    expect(parse('save SE1 as gym')).toMatchObject({
      kind: 'save_place',
      place: { name: 'gym', postcode: 'SE1' },
    })
    expect(parse('Save EC2A 4NE as the studio.').place).toEqual({
      name: 'the studio',
      postcode: 'EC2A 4NE',
    })
  })

  it('does not mistake a time for a postcode', () => {
    expect(parse('my ride is at 6, will it rain?')).toMatchObject({
      kind: 'activity_check',
      place: null,
    })
  })
})
