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

  it('ignores activities that are not allowed for this request', () => {
    const intent = keywordFallback('beach on Saturday?', ['umbrella'], [])
    expect(intent).toMatchObject({ kind: 'unsupported', activity: null })
  })
})
