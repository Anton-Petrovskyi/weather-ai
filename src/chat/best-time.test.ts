// "When's best?" end to end: right after the alert about Sam's 09:00 soccer (rain 08:00–12:00),
// his own words "what if i schedule it later? waht time to pick ?" get the best slot, whether
// the keyword fallback reads it, the LLM misses it (the safety net), or the LLM reads it. Also
// the alert's own quick replies, the "Move my soccer" chip and a best time with no alert.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type HourOverride, makeForecast } from '@/core/activities/test-fixtures'
import type { Intent } from '@/core/intent/schema'
import { makeIntent } from '@/core/intent/test-intents'
import { parseLocalDateTime } from '@/core/time/local-time'
import { createEngineRepository } from '@/db/repositories/engine-repository'
import { DEMO_USER_ID, SOCCER_ACTIVITY_ID, SOCCER_ROUTINE_ID } from '@/db/seed'
import { mockAdapter, scriptedModel } from './llm/test-helpers'
import {
  adapterNotConfigured,
  adapterReturning,
  type ChatWorld,
  createChatWorld,
  SAM,
} from './test-kit'

const MONDAY_EIGHT = parseLocalDateTime('2027-06-14T08:00')
const USERS_TEXT = 'what if i schedule it later? waht time to pick ?'
const ALERT_TITLE = 'Rain during your soccer'
const ALERT_BODY =
  'Rain likely during your 09:00 soccer at Clapham Common (~90%). Consider moving it to a drier time.'
const BEST_TIME_REPLY =
  'Best time for soccer today: 12:00–14:00 at Clapham Common, dry, 23°C, light wind. ' +
  'The rain (~90%) lasts until about 12:00. Also fine: 14:00–16:00 or 16:00–18:00.'
const CONTEXT_LINE = 'Context: the user just got a rain alert for their soccer at 09:00 today.'

const WARM: HourOverride = { from: '2027-06-14T08:00', to: '2027-06-16T08:00', set: { tempC: 23 } }

function rain(from: string, to: string): HourOverride {
  return { from, to, set: { rainProb: 0.9, rainMm: 1 } }
}

/** Every place gets the same forecast: warm and dry (daylight 07–20) apart from `rainHours`. */
function stubForecast(world: ChatWorld, rainHours: HourOverride[]): void {
  const forecast = makeForecast({ start: '2027-06-14T08:00', hours: [WARM, ...rainHours] })
  vi.spyOn(world.deps.weather, 'getForecast').mockResolvedValue(forecast)
}

/** The engine's alert about today's 09:00 soccer, delivered into the chat at 08:00. */
function deliverSoccerAlert(world: ChatWorld): void {
  const notification = {
    id: 'notification-soccer',
    userId: DEMO_USER_ID,
    routineId: SOCCER_ROUTINE_ID,
    activityId: SOCCER_ACTIVITY_ID,
    occurrenceDate: '2027-06-14',
    kind: 'warn' as const,
    dedupKey: `${DEMO_USER_ID}:${SOCCER_ROUTINE_ID}:2027-06-14:warn`,
    title: ALERT_TITLE,
    body: ALERT_BODY,
    risk: 0.9,
    rainStartsAt: undefined,
    createdAt: '2027-06-14T08:00:00+01:00',
  }
  const engineRepo = createEngineRepository(world.db)
  engineRepo.insertNotificationIfNew(notification)
  engineRepo.deliverToChat(notification)
}

function worldAfterSoccerAlert(llm = adapterNotConfigured()): ChatWorld {
  const world = createChatWorld(llm, MONDAY_EIGHT)
  stubForecast(world, [rain('2027-06-14T08:00', '2027-06-14T12:00')])
  deliverSoccerAlert(world)
  return world
}

/** The per-request prompt the model got on its first call, line by line. */
function promptLines(model: ReturnType<typeof scriptedModel>): string[] {
  const messages = model.doGenerateCalls[0]?.prompt ?? []
  const userParts = messages.filter((message) => message.role === 'user')
  const texts = userParts.flatMap((message) =>
    message.content.map((part) => (part.type === 'text' ? part.text : '')),
  )
  return texts.join('\n').split('\n')
}

const SOCCER_LATER: Intent = makeIntent({
  kind: 'activity_check',
  activity: SOCCER_ACTIVITY_ID,
  timeRef: 'later',
  bestTime: true,
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('best time right after the soccer alert', () => {
  it("answers the user's own words from keywords, with chips to move it or see the hours", async () => {
    const world = worldAfterSoccerAlert()
    const reply = await world.say(USERS_TEXT)
    expect(reply.text).toBe(BEST_TIME_REPLY)
    expect(reply.choices).toEqual(['Move my soccer to 12:00', 'Show the hourly forecast'])
    expect(reply.trace).toMatchObject({
      intentSource: 'fallback',
      intent: { activity: SOCCER_ACTIVITY_ID, timeRef: 'later', bestTime: true },
      decision: 'answer:best_time',
      resolvedPlace: 'Clapham Common',
    })
  })

  it('shows the searched hours with the chosen slot marked', async () => {
    const reply = await worldAfterSoccerAlert().say(USERS_TEXT)
    expect(reply.strip[0]?.time).toBe('09:00')
    const chosen = reply.strip.filter((hour) => hour.chosen).map((hour) => hour.time)
    expect(chosen).toEqual(['12:00', '13:00'])
  })

  it('gives the same answer when the LLM says "unsupported" (the context safety net)', async () => {
    const world = worldAfterSoccerAlert(adapterReturning(makeIntent({ kind: 'unsupported' })))
    const reply = await world.say(USERS_TEXT)
    expect(reply.text).toBe(BEST_TIME_REPLY)
    expect(reply.trace?.intentSource).toBe('context-fallback')
  })

  it('gives the same answer when the LLM reads it as a best-time check', async () => {
    const world = worldAfterSoccerAlert(adapterReturning(SOCCER_LATER))
    const reply = await world.say(USERS_TEXT)
    expect(reply.text).toBe(BEST_TIME_REPLY)
    expect(reply.trace?.intentSource).toBe('llm')
  })

  it("sends the LLM only the context label and the user's own words, never the alert", async () => {
    const model = scriptedModel({ text: JSON.stringify(SOCCER_LATER) })
    const world = worldAfterSoccerAlert(mockAdapter(model))
    await world.say(USERS_TEXT)
    const lines = promptLines(model)
    const labelled = ['Today:', 'Saved places:', 'Activities:']
    const rest = lines.filter((line) => !labelled.some((label) => line.startsWith(label)))
    expect(rest).toEqual([CONTEXT_LINE, `Message: ${USERS_TEXT}`])
    const everything = JSON.stringify(model.doGenerateCalls[0]?.prompt)
    for (const leak of [ALERT_TITLE, 'Consider moving', '90%', '~']) {
      expect(everything).not.toContain(leak)
    }
  })

  it('turns "Move my soccer to 12:00" into the weekly routine change card', async () => {
    const world = worldAfterSoccerAlert()
    await world.say(USERS_TEXT)
    const card = await world.say('Move my soccer to 12:00')
    expect(card.text).toBe('Soccer: Mon–Fri 09:00 → 12:00?')
    expect(card.action).toEqual({ type: 'change_routine', status: 'pending', plan: 'update' })
  })
})

describe("the alert's own quick replies still work", () => {
  it('checks the soccer 30 min earlier for "What if I leave earlier?"', async () => {
    const reply = await worldAfterSoccerAlert().say('What if I leave earlier?')
    expect(reply.kind).toBe('answer')
    expect(reply.text).toContain('today at 08:30 (30 min earlier)')
    expect(reply.trace?.intent.bestTime).toBeNull()
  })

  it('reads it from keywords when the LLM says "unsupported"', async () => {
    const world = worldAfterSoccerAlert(adapterReturning(makeIntent({ kind: 'unsupported' })))
    const reply = await world.say('What if I leave earlier?')
    expect(reply.text).toContain('today at 08:30 (30 min earlier)')
    expect(reply.trace?.intentSource).toBe('context-fallback')
  })

  it('shows the hours around the soccer for "Show the hourly forecast"', async () => {
    const reply = await worldAfterSoccerAlert().say('Show the hourly forecast')
    expect(reply.kind).toBe('answer')
    expect(reply.strip.length).toBeGreaterThan(0)
    expect(reply.trace).toMatchObject({
      resolvedPlace: 'Clapham Common',
      decision: 'answer:generic',
    })
  })
})

describe('best time with no alert', () => {
  it('finds the best swim tomorrow at his lido, for as long as his swims last', async () => {
    const world = createChatWorld(adapterNotConfigured(), MONDAY_EIGHT)
    stubForecast(world, [rain('2027-06-15T07:00', '2027-06-15T10:00')])
    const reply = await world.say("what's the best time for swimming tomorrow?")
    expect(reply.text).toBe(
      'Best time for swimming tomorrow: 10:00–12:00 at London Fields Lido, dry, 23°C, light wind. ' +
        'The rain (~90%) lasts until about 10:00. Also fine: 12:00–14:00 or 14:00–16:00.',
    )
    expect(reply.choices).toEqual([])
    expect(reply.trace?.decision).toBe('answer:best_time')
  })

  it('says so when too little of the day is left', async () => {
    const lateEvening = parseLocalDateTime('2027-06-14T19:30')
    const world = createChatWorld(adapterReturning(SOCCER_LATER), lateEvening)
    stubForecast(world, [])
    const reply = await world.say('best time for soccer?')
    expect(reply.text).toBe(
      "There isn't a long enough slot left today for soccer — try another day.",
    )
    expect(world.deps.repo.lastAssistantMessage(SAM)?.quickReplies).toEqual([])
  })
})
