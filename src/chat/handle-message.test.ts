// One chat turn end to end: in-memory SQLite, the simulated clock, mock weather with the real
// scenarios and a fake LLM that returns canned intents (or is down). No network.
import { eq } from 'drizzle-orm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ACTIVITY_CLARIFICATION_REPLY,
  ERROR_REPLY,
  renderAssumedPlace,
  TIME_CLARIFICATION_REPLY,
  UNSUPPORTED_REPLY,
} from '@/core/answer/reply-templates'
import type { Intent } from '@/core/intent/schema'
import { makeIntent } from '@/core/intent/test-intents'
import { feedback, messages, userActivitySettings } from '@/db/schema'
import { mockAdapter, scriptedModel } from './llm/test-helpers'
import {
  adapterDown,
  adapterNotConfigured,
  adapterReturning,
  type ChatWorld,
  createChatWorld,
  neverOfferRoutineFor,
  routinesSavedFromChat,
  SAM,
  TUESDAY_AFTERNOON,
} from './test-kit'

const RIDE_HOME_AT_SIX = makeIntent({
  kind: 'activity_check',
  activity: 'cycling',
  placeRef: 'home',
  timeRef: 'at 6',
})
const UMBRELLA_THIS_EVENING = makeIntent({
  kind: 'activity_check',
  activity: 'umbrella',
  timeRef: 'this evening',
})
const BEACH_ON_SUNDAY = makeIntent({ kind: 'activity_check', activity: 'beach', timeRef: 'Sunday' })
const UMBRELLA_SOMETIME = makeIntent({
  kind: 'activity_check',
  activity: 'umbrella',
  timeRef: 'sometime soonish',
})
const NO_IDEA = makeIntent({ kind: 'unsupported' })
const PADDLEBOARDING_TOMORROW = makeIntent({
  kind: 'activity_check',
  activity: 'other',
  activityText: 'paddleboarding',
  timeRef: 'tomorrow',
  customConditions: { maxRainProb: 0.3, minTempC: 14, maxWindMph: 12, needsDaylight: true },
})

const UMBRELLA_TOMORROW = makeIntent({
  kind: 'activity_check',
  activity: 'umbrella',
  timeRef: 'tomorrow',
})

function placeAnswer(placeRef: string): Intent {
  return makeIntent({ kind: 'unsupported', placeRef })
}

function cyclingCheck(set: Partial<Intent>): Intent {
  return makeIntent({ kind: 'activity_check', activity: 'cycling', ...set })
}

/** Labels of the places forecasts are fetched for, in order (a ride: its start, then its end). */
function watchForecastPlaces(world: ChatWorld): () => string[] {
  const places = world.deps.repo.loadUserContext(SAM).places
  const getForecast = vi.spyOn(world.deps.weather, 'getForecast')
  return () =>
    getForecast.mock.calls.map(
      ([request]) => places.find((place) => place.lat === request.lat)?.label ?? 'unknown',
    )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('handleMessage: weather questions', () => {
  it('answers "can I cycle home at 6?" for the ride from work, with a one-hour strip', async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_AT_SIX), TUESDAY_AFTERNOON)
    const forecastPlaces = watchForecastPlaces(world)
    const reply = await world.say('Can I cycle home at 6?')
    expect(forecastPlaces()).toEqual(['Shoreditch', 'Clapham'])
    expect(reply.kind).toBe('answer')
    expect(reply.text).toContain('cycling today at 18:00 in Clapham')
    expect(reply.text).toContain('take a jacket')
    expect(reply.strip).toHaveLength(1)
    expect(reply.trace).toMatchObject({
      intentSource: 'llm',
      decision: 'answer:route',
      resolvedPlace: 'Clapham',
      horizon: 'hourly',
      score: { verdict: 'bad' },
    })
  })

  it('tells Sam to take an umbrella this evening and highlights the rainy hours', async () => {
    const world = createChatWorld(adapterReturning(UMBRELLA_THIS_EVENING), TUESDAY_AFTERNOON)
    const reply = await world.say('Will I need an umbrella this evening?')
    for (const fragment of ['Take an umbrella', 'this evening', 'Clapham', 'rain from 18:00']) {
      expect(reply.text).toContain(fragment)
    }
    expect(reply.strip.length).toBeGreaterThan(0)
    expect(reply.strip.some((hour) => hour.highlight)).toBe(true)
  })

  it('answers a general forecast question with the rain outlook', async () => {
    const forecast = makeIntent({ kind: 'forecast', timeRef: 'this evening' })
    const world = createChatWorld(adapterReturning(forecast), TUESDAY_AFTERNOON)
    const reply = await world.say("What's the weather like this evening?")
    expect(reply.kind).toBe('answer')
    expect(reply.text).toContain('Take an umbrella')
    expect(reply.trace?.decision).toBe('answer:umbrella')
  })

  it('asks when, if the time cannot be understood', async () => {
    const world = createChatWorld(adapterReturning(UMBRELLA_SOMETIME))
    const reply = await world.say('umbrella sometime soonish?')
    expect(reply).toMatchObject({ kind: 'clarification', text: TIME_CLARIFICATION_REPLY })
  })

  it('reads the next message as the time it asked for', async () => {
    const tomorrow = makeIntent({ kind: 'unsupported', timeRef: 'tomorrow' })
    const world = createChatWorld(adapterReturning(UMBRELLA_SOMETIME, tomorrow))
    await world.say('umbrella sometime soonish?')
    const answer = await world.say('tomorrow')
    expect(answer.kind).toBe('answer')
    expect(answer.text).toContain('umbrella needed tomorrow in Clapham')
  })

  it('asks when only once: after the answer it assumes the place instead of asking again', async () => {
    const beachSometime = makeIntent({
      kind: 'activity_check',
      activity: 'beach',
      timeRef: 'sometime soonish',
    })
    const stillNoTime = makeIntent({ kind: 'unsupported', timeRef: 'whenever really' })
    const world = createChatWorld(adapterReturning(beachSometime, stillNoTime))
    const question = await world.say('beach sometime soonish?')
    expect(question.text).toBe(TIME_CLARIFICATION_REPLY)

    const answer = await world.say('whenever really')
    expect(answer.kind).toBe('answer')
    expect(answer.text).toContain(renderAssumedPlace('Brighton seafront'))
  })

  it('says honestly that it cannot see more than 7 days ahead', async () => {
    const farAhead = makeIntent({
      kind: 'activity_check',
      activity: 'umbrella',
      timeRef: '30 June',
    })
    const world = createChatWorld(adapterReturning(farAhead))
    const reply = await world.say('Will I need an umbrella on 30 June?')
    expect(reply.kind).toBe('beyond_forecast')
    expect(reply.text).toContain("can't say for Wednesday 30 June")
    expect(reply.strip).toEqual([])
    expect(reply.trace?.score).toBeUndefined()
  })
})

describe('handleMessage: asking which place', () => {
  it('asks which beach once, then answers for Brighton', async () => {
    const world = createChatWorld(adapterReturning(BEACH_ON_SUNDAY, placeAnswer('Brighton')))
    const question = await world.say('beach on sunday?')
    expect(question.kind).toBe('clarification')
    expect(question.text).toContain('Which beach did you mean — Brighton seafront')
    expect(world.deps.repo.getMessage(SAM, question.messageId)?.clarification).toMatchObject({
      awaiting: 'place',
      intent: { activity: 'beach', timeRef: 'Sunday' },
    })

    const answer = await world.say('Brighton')
    expect(answer.kind).toBe('answer')
    expect(answer.text).toContain('the beach on Sunday at Brighton seafront')
  })

  it('assumes the first candidate instead of asking twice', async () => {
    const world = createChatWorld(adapterReturning(BEACH_ON_SUNDAY, NO_IDEA))
    await world.say('beach on sunday?')
    const answer = await world.say('dunno')
    expect(answer.kind).toBe('answer')
    expect(answer.text.startsWith(renderAssumedPlace('Brighton seafront'))).toBe(true)
    expect(answer.text).toContain('Sunday at Brighton seafront')
  })

  it('treats a new question after "which beach?" as a new question', async () => {
    const world = createChatWorld(adapterReturning(BEACH_ON_SUNDAY, UMBRELLA_TOMORROW))
    await world.say('beach on sunday?')
    const reply = await world.say('Will I need an umbrella tomorrow?')
    expect(reply.text).toContain('tomorrow in Clapham')
  })
})

describe('handleMessage: things to save', () => {
  it('offers to remember an activity it does not know, without saving it yet', async () => {
    const world = createChatWorld(adapterReturning(PADDLEBOARDING_TOMORROW))
    neverOfferRoutineFor(world, 'other:paddleboarding')
    const reply = await world.say('paddleboarding tomorrow?')
    expect(reply.kind).toBe('offer_activity')
    expect(reply.text).toContain('paddleboarding tomorrow in Clapham')
    expect(reply.text).toContain('remember paddleboarding')
    expect(reply.action).toEqual({ type: 'save_custom_activity', status: 'pending' })
    expect(reply.trace?.decision).toBe('answer:generic+offer_activity')
    const activityIds = world.deps.repo.loadUserContext(SAM).activities.map(({ id }) => id)
    expect(activityIds).not.toContain('custom:user-sam:paddleboarding')
  })

  it('asks to confirm a routine and saves nothing before a Yes', async () => {
    const rideHome = makeIntent({
      kind: 'save_routine',
      activity: 'cycling',
      routine: {
        fromPlace: 'work',
        toPlace: 'home',
        days: ['mon', 'tue', 'wed', 'thu', 'fri'],
        time: '17:45',
        durationMin: null,
      },
    })
    const world = createChatWorld(adapterReturning(rideHome))
    const reply = await world.say('I cycle home from work weekdays at 17:45')
    expect(reply.kind).toBe('confirm_routine')
    expect(reply.text).toContain('Shoreditch → Clapham, Mon–Fri at 17:45')
    expect(reply.action).toEqual({ type: 'save_routine', status: 'pending' })
    expect(routinesSavedFromChat(world)).toEqual([])
  })

  it('saves a preference as a merged override for the activity', async () => {
    const drizzleOk = makeIntent({
      kind: 'save_preference',
      activity: 'cycling',
      preference: 'drizzle_ok',
    })
    const world = createChatWorld(adapterReturning(drizzleOk))
    const reply = await world.say("I don't mind drizzle on the bike")
    expect(reply.kind).toBe('preference_saved')
    for (const fragment of ['drizzle', '0.5 mm/h', 'cycling'])
      expect(reply.text).toContain(fragment)
    const settings = world.db.select().from(userActivitySettings).all()
    expect(settings).toMatchObject([
      { userId: SAM, activityId: 'cycling', overrides: { minRainMm: 0.5 } },
    ])
  })

  it('asks which activity a preference is for, then saves it', async () => {
    const noActivity = makeIntent({ kind: 'save_preference', preference: 'drizzle_ok' })
    const world = createChatWorld(adapterReturning(noActivity, NO_IDEA))
    const question = await world.say("I don't mind drizzle")
    expect(question).toMatchObject({ kind: 'clarification', text: ACTIVITY_CLARIFICATION_REPLY })

    const saved = await world.say('cycling')
    expect(saved.kind).toBe('preference_saved')
    const settings = world.db.select().from(userActivitySettings).all()
    expect(settings).toMatchObject([{ activityId: 'cycling' }])
  })

  it('treats a weather question after "which activity?" as a new question, saving nothing', async () => {
    const noActivity = makeIntent({ kind: 'save_preference', preference: 'drizzle_ok' })
    const world = createChatWorld(adapterReturning(noActivity, UMBRELLA_TOMORROW))
    await world.say("I don't mind drizzle")
    const reply = await world.say('Will I need an umbrella tomorrow?')
    expect(reply.kind).toBe('answer')
    expect(reply.text).toContain('tomorrow in Clapham')
    expect(world.db.select().from(userActivitySettings).all()).toEqual([])
  })

  it('records feedback against the previous answer', async () => {
    const notNeeded = makeIntent({ kind: 'feedback', feedback: 'not_needed' })
    const world = createChatWorld(adapterReturning(UMBRELLA_THIS_EVENING, notNeeded))
    const answer = await world.say('Will I need an umbrella this evening?')
    const thanks = await world.say("didn't need it")
    expect(thanks.kind).toBe('feedback_thanks')
    const rows = world.db.select().from(feedback).where(eq(feedback.userId, SAM)).all()
    expect(rows).toMatchObject([{ messageId: answer.messageId, rating: 'not_needed' }])
  })
})

describe('handleMessage: off-topic and LLM failures', () => {
  it('redirects off-topic messages', async () => {
    const world = createChatWorld(adapterReturning(NO_IDEA))
    const reply = await world.say('tell me a joke')
    expect(reply).toMatchObject({ kind: 'unsupported', text: UNSUPPORTED_REPLY })
  })

  it('answers from keywords when Gemini is down', async () => {
    const world = createChatWorld(adapterDown())
    const reply = await world.say('Will I need an umbrella tomorrow?')
    expect(reply.kind).toBe('answer')
    expect(reply.text).toContain('tomorrow in Clapham')
    expect(reply.trace).toMatchObject({
      intentSource: 'fallback',
      fallbackReason: 'provider_error',
    })
  })

  it('answers from keywords when no LLM is configured, without calling it', async () => {
    const world = createChatWorld(adapterNotConfigured(), TUESDAY_AFTERNOON)
    const reply = await world.say('Can I cycle home at 6?')
    expect(reply.text).toContain('cycling today at 18:00')
    expect(reply.trace).toMatchObject({
      intentSource: 'fallback',
      fallbackReason: 'not_configured',
      usage: null,
    })
  })
})

describe("handleMessage: Sam's own activities", () => {
  const SOCCER_ID = 'custom:user-sam:soccer'
  const SWIMMING_ID = 'custom:user-sam:swimming'

  it('offers the LLM his soccer and swimming besides the built-ins', async () => {
    const footballTomorrow = makeIntent({
      kind: 'activity_check',
      activity: SOCCER_ID,
      timeRef: 'tomorrow morning',
    })
    const model = scriptedModel({ text: JSON.stringify(footballTomorrow) })
    const world = createChatWorld(mockAdapter(model))
    const reply = await world.say('Is it good for football tomorrow morning?')
    const prompt = JSON.stringify(model.doGenerateCalls[0]?.prompt)
    expect(prompt).toContain(`${SOCCER_ID} (Soccer)`)
    expect(prompt).toContain(`${SWIMMING_ID} (Swimming)`)
    expect(reply.kind).toBe('answer')
    expect(reply.trace?.intent.activity).toBe(SOCCER_ID)
  })

  it('reads "football" as his soccer without the LLM', async () => {
    const world = createChatWorld(adapterDown())
    const reply = await world.say('Is it good for football tomorrow morning?')
    expect(reply.kind).toBe('answer')
    expect(reply.trace).toMatchObject({
      intentSource: 'fallback',
      intent: { activity: SOCCER_ID, timeRef: 'tomorrow morning' },
    })
  })

  it('reads "swim at the lido" as his swimming at London Fields Lido without the LLM', async () => {
    const world = createChatWorld(adapterDown(), TUESDAY_AFTERNOON)
    const reply = await world.say('Can I swim at the lido this afternoon?')
    expect(reply.kind).toBe('answer')
    expect(reply.trace).toMatchObject({
      intentSource: 'fallback',
      intent: { activity: SWIMMING_ID, placeRef: 'the lido' },
      resolvedPlace: 'London Fields Lido',
    })
  })
})

describe('handleMessage: conversation', () => {
  it('stores both sides of the turn, with the reply payload, for a reload', async () => {
    const world = createChatWorld(adapterReturning(UMBRELLA_THIS_EVENING), TUESDAY_AFTERNOON)
    const reply = await world.say('Will I need an umbrella this evening?')
    const stored = world.deps.repo.recentMessages(SAM, 10)
    expect(stored.map(({ role }) => role)).toEqual(['user', 'assistant'])
    expect(stored[1]).toMatchObject({ id: reply.messageId, kind: 'answer', strip: reply.strip })
  })

  it("sends the user's earlier messages to the LLM, but not the message twice", async () => {
    const model = scriptedModel({ text: JSON.stringify(UMBRELLA_THIS_EVENING) })
    const world = createChatWorld(mockAdapter(model), TUESDAY_AFTERNOON)
    await world.say('first question')
    await world.say('second question')
    const secondPrompt = JSON.stringify(model.doGenerateCalls[1]?.prompt)
    expect(secondPrompt).toContain('user: first question')
    expect(secondPrompt.match(/second question/g)).toHaveLength(1)
  })

  it("never sends the assistant's answers (places, percentages) to the LLM", async () => {
    const model = scriptedModel(
      { text: JSON.stringify(RIDE_HOME_AT_SIX) },
      { text: JSON.stringify(UMBRELLA_THIS_EVENING) },
    )
    const world = createChatWorld(mockAdapter(model), TUESDAY_AFTERNOON)
    const firstAnswer = await world.say('Can I cycle home at 6?')
    expect(firstAnswer.text).toContain('Clapham')
    await world.say('and an umbrella this evening?')

    const secondPrompt = JSON.stringify(model.doGenerateCalls[1]?.prompt)
    expect(secondPrompt).toContain('Can I cycle home at 6?')
    // "Clapham Common" is one of Sam's saved place labels, which the prompt lists by design.
    expect(secondPrompt).not.toMatch(/Clapham(?! Common)|Shoreditch|%/)
  })
})

describe('handleMessage: rides with no place named', () => {
  it('reads "can I cycle?" in the morning as the ride to work', async () => {
    const world = createChatWorld(adapterReturning(cyclingCheck({})))
    const forecastPlaces = watchForecastPlaces(world)
    await world.say('Can I cycle?')
    expect(forecastPlaces()).toEqual(['Clapham', 'Shoreditch'])
  })

  it('reads "can I cycle at 6?" in the evening as the ride home', async () => {
    const world = createChatWorld(
      adapterReturning(cyclingCheck({ timeRef: 'at 6' })),
      TUESDAY_AFTERNOON,
    )
    const forecastPlaces = watchForecastPlaces(world)
    await world.say('Can I cycle at 6?')
    expect(forecastPlaces()).toEqual(['Shoreditch', 'Clapham'])
  })

  it('rides home → work for "cycle to work", even in the evening', async () => {
    const toWork = cyclingCheck({ placeRef: 'work', timeRef: 'at 6' })
    const world = createChatWorld(adapterReturning(toWork), TUESDAY_AFTERNOON)
    const forecastPlaces = watchForecastPlaces(world)
    await world.say('Can I cycle to work at 6?')
    expect(forecastPlaces()).toEqual(['Clapham', 'Shoreditch'])
  })
})

describe('handleMessage: unexpected errors', () => {
  it('saves and returns a plain apology when the weather cannot be fetched', async () => {
    const world = createChatWorld(adapterReturning(UMBRELLA_THIS_EVENING), TUESDAY_AFTERNOON)
    vi.spyOn(world.deps.weather, 'getForecast').mockRejectedValue(new Error('weather down'))
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

    const reply = await world.say('Will I need an umbrella this evening?')

    expect(reply).toMatchObject({ kind: 'error', text: ERROR_REPLY, strip: [], action: null })
    expect(logged).toHaveBeenCalledOnce()
    const stored = world.db.select().from(messages).all()
    expect(stored.map(({ role }) => role)).toEqual(['user', 'assistant'])
    expect(stored[1]).toMatchObject({ id: reply.messageId, kind: 'error' })
  })
})
