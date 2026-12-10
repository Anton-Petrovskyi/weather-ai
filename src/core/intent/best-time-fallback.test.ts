// The keyword fallback's best-time questions: follow-ups in an alert's context ("what time to
// pick?") and "best time for <activity> <day>" anywhere. A moved departure stays a trip check.
import { describe, expect, it } from 'vitest'
import { isContextFollowUp } from './follow-up-words'
import { keywordFallback } from './keyword-fallback'
import type { AllowedActivityIds } from './schema'

const SOCCER = 'custom:user-sam:soccer'
const SWIMMING = 'custom:user-sam:swimming'
const ALLOWED: AllowedActivityIds = ['umbrella', 'cycling', 'beach', SOCCER, SWIMMING]
const CUSTOM = [
  { id: SOCCER, words: ['Soccer', 'football'] },
  { id: SWIMMING, words: ['Swimming', 'swim', 'lido'] },
]
const USERS_TEXT = 'what if i schedule it later? waht time to pick ?'

/** As if the message came right after an alert about Sam's soccer. */
function afterSoccerAlert(text: string) {
  return keywordFallback(text, ALLOWED, ['home', 'work'], CUSTOM, SOCCER)
}

function withoutContext(text: string) {
  return keywordFallback(text, ALLOWED, ['home', 'work'], CUSTOM)
}

describe('keywordFallback: best time after an alert', () => {
  it("reads the user's own words as the best time later for the alert's activity", () => {
    expect(afterSoccerAlert(USERS_TEXT)).toMatchObject({
      kind: 'activity_check',
      activity: SOCCER,
      timeRef: 'later',
      bestTime: true,
    })
  })

  it.each([
    "when's best then?",
    'what time should I pick?',
    'can I move it to the afternoon?',
    'reschedule?',
    'another time maybe?',
  ])('reads "%s" as a best-time question', (text) => {
    expect(afterSoccerAlert(text)).toMatchObject({ activity: SOCCER, bestTime: true })
  })

  it('keeps "what if I leave earlier?" a check of the moved departure', () => {
    expect(afterSoccerAlert('What if I leave earlier?')).toMatchObject({
      kind: 'activity_check',
      activity: null,
      timeRef: 'earlier',
      bestTime: null,
    })
  })

  it('keeps "Show the hourly forecast" a forecast', () => {
    expect(afterSoccerAlert('Show the hourly forecast')).toMatchObject({
      kind: 'forecast',
      bestTime: null,
    })
  })

  it('reads "move my soccer to 12:00" as moving the routine, not a question', () => {
    expect(afterSoccerAlert('Move my soccer to 12:00')).toMatchObject({
      kind: 'change_routine',
      activity: SOCCER,
      routineChange: { action: 'update', time: '12:00' },
    })
  })

  it('needs the context: "later?" alone is not a question about anything', () => {
    expect(withoutContext('later?')).toMatchObject({ kind: 'unsupported', bestTime: null })
  })
})

describe('keywordFallback: best time for a named activity', () => {
  it('reads "best time for swimming tomorrow" with the day to search', () => {
    expect(withoutContext("what's the best time for swimming tomorrow?")).toMatchObject({
      kind: 'activity_check',
      activity: SWIMMING,
      timeRef: 'tomorrow',
      bestTime: true,
    })
  })

  it('keeps a plain activity question a plain check', () => {
    expect(withoutContext('can I swim tomorrow?')).toMatchObject({ bestTime: null })
  })
})

describe('isContextFollowUp', () => {
  it('spots follow-ups about another time, and moved departures', () => {
    for (const text of [USERS_TEXT, "when's best then?", 'what if i leave earlier?']) {
      expect(isContextFollowUp(text)).toBe(true)
    }
    expect(isContextFollowUp('tell me a joke')).toBe(false)
  })
})
