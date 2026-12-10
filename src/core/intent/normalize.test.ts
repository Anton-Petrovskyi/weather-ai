import { describe, expect, it } from 'vitest'
import { normalizeIntent } from './normalize'
import type { AllowedActivityIds, CustomConditions, RoutineDraft } from './schema'
import { makeIntent } from './test-intents'

const ALLOWED: AllowedActivityIds = ['umbrella', 'cycling', 'beach', 'paddleboarding']

const WINDY_LIMIT: CustomConditions = {
  maxRainProb: null,
  minTempC: null,
  maxWindMph: 15,
  needsDaylight: true,
}

const COMMUTE_HOME: RoutineDraft = {
  fromPlace: 'work',
  toPlace: 'home',
  days: ['mon', 'tue', 'wed', 'thu', 'fri'],
  time: '17:45',
  durationMin: null,
}

describe('normalizeIntent', () => {
  it('keeps custom conditions for an "other" activity', () => {
    const intent = makeIntent({ activity: 'other', customConditions: WINDY_LIMIT })
    expect(normalizeIntent(intent, ALLOWED).customConditions).toEqual(WINDY_LIMIT)
  })

  it('drops custom conditions for any other activity', () => {
    const intent = makeIntent({ activity: 'cycling', customConditions: WINDY_LIMIT })
    expect(normalizeIntent(intent, ALLOWED).customConditions).toBeNull()
  })

  it('keeps "find the best time" only for an activity check', () => {
    const checking = makeIntent({ kind: 'activity_check', bestTime: true })
    const forecast = makeIntent({ kind: 'forecast', bestTime: true })
    const judging = makeIntent({ kind: 'activity_check', bestTime: false })
    expect(normalizeIntent(checking, ALLOWED).bestTime).toBe(true)
    expect(normalizeIntent(forecast, ALLOWED).bestTime).toBeNull()
    expect(normalizeIntent(judging, ALLOWED).bestTime).toBeNull()
  })

  it('keeps a trimmed place only when saving a place', () => {
    const place = { name: ' gym ', postcode: ' SE1 ' }
    const saving = makeIntent({ kind: 'save_place', place })
    const checking = makeIntent({ kind: 'activity_check', place })
    expect(normalizeIntent(saving, ALLOWED).place).toEqual({ name: 'gym', postcode: 'SE1' })
    expect(normalizeIntent(checking, ALLOWED).place).toBeNull()
  })

  it('drops a place with a blank name or postcode', () => {
    const blank = makeIntent({ kind: 'save_place', place: { name: 'gym', postcode: '  ' } })
    expect(normalizeIntent(blank, ALLOWED).place).toBeNull()
  })

  it('keeps a routine only when saving a routine', () => {
    const saving = makeIntent({ kind: 'save_routine', routine: COMMUTE_HOME })
    const checking = makeIntent({ kind: 'activity_check', routine: COMMUTE_HOME })
    expect(normalizeIntent(saving, ALLOWED).routine).toEqual(COMMUTE_HOME)
    expect(normalizeIntent(checking, ALLOWED).routine).toBeNull()
  })

  it('trims routine places and turns a blank destination into null', () => {
    const routine = { ...COMMUTE_HOME, fromPlace: '  work ', toPlace: '   ' }
    const intent = makeIntent({ kind: 'save_routine', routine })
    expect(normalizeIntent(intent, ALLOWED).routine).toMatchObject({
      fromPlace: 'work',
      toPlace: null,
    })
  })

  it('drops a routine whose starting place is blank', () => {
    const intent = makeIntent({
      kind: 'save_routine',
      routine: { ...COMMUTE_HOME, fromPlace: ' ' },
    })
    expect(normalizeIntent(intent, ALLOWED).routine).toBeNull()
  })

  it('keeps a preference only when saving a preference', () => {
    const saving = makeIntent({ kind: 'save_preference', preference: 'drizzle_ok' })
    const checking = makeIntent({ kind: 'activity_check', preference: 'drizzle_ok' })
    expect(normalizeIntent(saving, ALLOWED).preference).toBe('drizzle_ok')
    expect(normalizeIntent(checking, ALLOWED).preference).toBeNull()
  })

  it('keeps feedback only for a feedback intent', () => {
    const giving = makeIntent({ kind: 'feedback', feedback: 'useful' })
    const checking = makeIntent({ kind: 'forecast', feedback: 'useful' })
    expect(normalizeIntent(giving, ALLOWED).feedback).toBe('useful')
    expect(normalizeIntent(checking, ALLOWED).feedback).toBeNull()
  })

  it('trims free text and turns blank text into null', () => {
    const intent = makeIntent({ placeRef: '  Brighton ', timeRef: '   ', activityText: '' })
    expect(normalizeIntent(intent, ALLOWED)).toMatchObject({
      placeRef: 'Brighton',
      timeRef: null,
      activityText: null,
    })
  })

  it('keeps a clarification question only when clarification is needed', () => {
    const asking = makeIntent({ needsClarification: true, clarificationQuestion: ' Where? ' })
    const notAsking = makeIntent({ needsClarification: false, clarificationQuestion: 'Where?' })
    expect(normalizeIntent(asking, ALLOWED).clarificationQuestion).toBe('Where?')
    expect(normalizeIntent(notAsking, ALLOWED).clarificationQuestion).toBeNull()
  })

  it('turns an activity outside the allowed list into "other"', () => {
    const intent = makeIntent({ kind: 'activity_check', activity: 'skiing' })
    expect(normalizeIntent(intent, ALLOWED).activity).toBe('other')
  })

  it('leaves allowed activities, "other" and no activity alone', () => {
    expect(normalizeIntent(makeIntent({ activity: 'paddleboarding' }), ALLOWED).activity).toBe(
      'paddleboarding',
    )
    expect(normalizeIntent(makeIntent({ activity: 'other' }), ALLOWED).activity).toBe('other')
    expect(normalizeIntent(makeIntent({ activity: null }), ALLOWED).activity).toBeNull()
  })

  it('keeps a routine change only for change_routine, without the fields stop does not use', () => {
    const routineChange = {
      action: 'stop',
      days: ['mon'],
      removeDays: null,
      time: '08:00',
      shiftMinutes: 30,
      durationMin: null,
    } as const
    const stopping = makeIntent({
      kind: 'change_routine',
      routineChange: { ...routineChange, days: ['mon'] },
    })
    expect(normalizeIntent(stopping, ALLOWED).routineChange).toEqual({
      action: 'stop',
      days: null,
      removeDays: null,
      time: null,
      shiftMinutes: null,
      durationMin: null,
    })
    const checking = makeIntent({
      kind: 'activity_check',
      routineChange: { ...routineChange, days: ['mon'] },
    })
    expect(normalizeIntent(checking, ALLOWED).routineChange).toBeNull()
  })

  it('drops empty day lists and a zero shift from an update', () => {
    const intent = makeIntent({
      kind: 'change_routine',
      routineChange: {
        action: 'update',
        days: [],
        removeDays: ['fri'],
        time: ' ',
        shiftMinutes: 0,
        durationMin: 60,
      },
    })
    expect(normalizeIntent(intent, ALLOWED).routineChange).toEqual({
      action: 'update',
      days: null,
      removeDays: ['fri'],
      time: null,
      shiftMinutes: null,
      durationMin: 60,
    })
  })
})
