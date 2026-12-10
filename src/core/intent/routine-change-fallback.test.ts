// The keyword fallback's routine sentences: changes to a routine and a bare repeating schedule.
import { describe, expect, it } from 'vitest'
import { keywordFallback } from './keyword-fallback'
import type { AllowedActivityIds, RoutineChange } from './schema'

const SOCCER = 'custom:user-sam:soccer'
const SWIMMING = 'custom:user-sam:swimming'
const ALLOWED: AllowedActivityIds = ['umbrella', 'cycling', 'beach', SOCCER, SWIMMING]
const CUSTOM = [
  { id: SOCCER, words: ['Soccer', 'football'] },
  { id: SWIMMING, words: ['Swimming', 'swim', 'lido'] },
]

function parse(text: string) {
  return keywordFallback(text, ALLOWED, ['home', 'work', 'Clapham'], CUSTOM)
}

function update(set: Partial<RoutineChange>): RoutineChange {
  return {
    action: 'update',
    days: null,
    removeDays: null,
    time: null,
    shiftMinutes: null,
    durationMin: null,
    ...set,
  }
}

describe('keywordFallback: changing a routine', () => {
  it.each(['I no longer cycle', 'I stopped cycling', "I don't cycle anymore"])(
    'reads "%s" as stopping the cycling routine',
    (text) => {
      expect(parse(text)).toMatchObject({
        kind: 'change_routine',
        activity: 'cycling',
        routineChange: { action: 'stop' },
      })
    },
  )

  it('reads "pause" and "resume"', () => {
    expect(parse('pause my cycling alerts').routineChange?.action).toBe('pause')
    expect(parse('resume my ride').routineChange?.action).toBe('resume')
  })

  it('reads hours and minutes earlier or later as a shift', () => {
    expect(parse('I cycle 1h earlier now').routineChange).toEqual(update({ shiftMinutes: -60 }))
    expect(parse('I ride 2 hours later now').routineChange).toEqual(update({ shiftMinutes: 120 }))
    expect(parse('I cycle 30 min later these days').routineChange).toEqual(
      update({ shiftMinutes: 30 }),
    )
  })

  it('leaves a shift beyond 3 hours alone', () => {
    expect(parse('I cycle 5 hours earlier now').kind).not.toBe('change_routine')
  })

  it('reads a departure question as a question, not a change', () => {
    expect(parse('what if I leave 1 hour earlier?').kind).not.toBe('change_routine')
    expect(parse('has the rain stopped?').kind).not.toBe('change_routine')
  })

  it('reads "only on <days> at <time>" as new days (replacing the old ones) and time', () => {
    expect(parse('I cycle only on Tuesdays and Fridays at 18:00')).toMatchObject({
      activity: 'cycling',
      routineChange: update({ days: ['tue', 'fri'], time: '18:00' }),
    })
    expect(parse('I cycle only on Wednesdays now').routineChange).toEqual(update({ days: ['wed'] }))
  })

  it('reads "no more <activity> on <day>" as removing that day', () => {
    expect(parse('no more soccer on Fridays')).toMatchObject({
      kind: 'change_routine',
      activity: SOCCER,
      routineChange: update({ removeDays: ['fri'] }),
    })
  })

  it('reads "takes N hours/min" as a new length', () => {
    expect(parse('my swim takes 1 hour now')).toMatchObject({
      activity: SWIMMING,
      routineChange: update({ durationMin: 60 }),
    })
    expect(parse('the ride takes 45 mins now').routineChange).toEqual(update({ durationMin: 45 }))
  })
})

describe('keywordFallback: a repeating schedule is a routine', () => {
  it('reads "weekdays at 8:15" with no activity (the chat adds the offer\'s)', () => {
    expect(parse('weekdays at 8:15')).toMatchObject({
      kind: 'save_routine',
      activity: null,
      routine: {
        fromPlace: 'home',
        toPlace: null,
        days: ['mon', 'tue', 'wed', 'thu', 'fri'],
        time: '08:15',
      },
    })
  })

  it('reads listed and plural days, and pm times', () => {
    expect(parse('every Tuesday and Thursday at 15:15').routine).toMatchObject({
      days: ['tue', 'thu'],
      time: '15:15',
    })
    expect(parse('tuesdays and thursdays 3:15pm').routine).toMatchObject({
      days: ['tue', 'thu'],
      time: '15:15',
    })
    expect(parse('Mon-Fri at 9').routine?.days).toEqual(['mon', 'tue', 'wed', 'thu', 'fri'])
  })

  it('keeps the activity, route and length of a full routine sentence', () => {
    expect(parse('I cycle to work every weekday at 8:15, takes about 25 mins')).toMatchObject({
      kind: 'save_routine',
      activity: 'cycling',
      routine: { fromPlace: 'home', toPlace: 'work', time: '08:15', durationMin: 25 },
    })
  })

  it('leaves a one-off day and time as a question', () => {
    expect(parse('Can I cycle home at 5 on Tuesday?').kind).toBe('activity_check')
  })
})
