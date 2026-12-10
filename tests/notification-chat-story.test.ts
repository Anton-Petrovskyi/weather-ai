// End-to-end story of proactive notifications in the chat thread: the engine delivers Sam's
// ride-home warning into the chat (driven like the demo panel, on the simulated clock), and Sam
// replies to it: feedback by text rates that notification, and a follow-up with no place or
// time is about that ride. In-memory SQLite, the real scenarios, a scripted LLM. No network.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { handleMessage } from '@/chat/handle-message'
import { chatHistory } from '@/chat/history'
import { mockAdapter, scriptedModel } from '@/chat/llm/test-helpers'
import { adapterNotConfigured } from '@/chat/test-kit'
import type { ChatDeps, ChatReply } from '@/chat/types'
import type { Intent } from '@/core/intent/schema'
import { makeIntent } from '@/core/intent/test-intents'
import { feedback, routines } from '@/db/schema'
import { DEMO_USER_ID, RIDE_HOME_ROUTINE_ID } from '@/db/seed'
import { advanceDemoClock, jumpDemoClock, runDemoTick } from '@/engine/demo-controls'
import { deleteUserRoutine } from '@/engine/routines'
import {
  chatThread,
  createEngineWorld,
  type EngineWorld,
  notificationMessages,
  storedNotifications,
} from '@/engine/test-kit'
import { tick } from '@/engine/tick'
import type { LlmAdapter } from '@/providers/llm'
import { POSTCODE_MAP } from '@/providers/places/postcode-map'

const SAM = DEMO_USER_ID
const TUESDAY_WARNING_AT = '2027-06-15T16:00'
const WARNING_TITLE = 'Rain on your ride home'
const WARNING_BODY =
  'Rain likely during your 17:00 ride Shoreditch → Clapham (~90%). Leave earlier or pack a waterproof.'
const SEVENTY_PERCENT_NOTICE = "Got it — I'll only warn you about cycling when rain is 70%+ likely."

interface Story {
  world: EngineWorld
  deps: ChatDeps
  say: (text: string) => Promise<ChatReply>
}

/** Sam's world on Monday 08:00, with the chat on the same database, clock and weather. */
function startStory(llm: LlmAdapter = adapterNotConfigured()): Story {
  const world = createEngineWorld()
  const deps: ChatDeps = {
    clock: world.clock,
    weather: world.engine.weather,
    llm,
    repo: world.chat,
    postcodes: POSTCODE_MAP,
    rephrase: false,
    recheck: async () => {
      await runDemoTick(world.demo)
    },
  }
  return { world, deps, say: (text) => handleMessage(deps, { userId: SAM, text }) }
}

/** Time travel to Tuesday 16:00: the commute-rain forecast warns about the 17:00 ride. */
async function travelToTuesdayWarning(story: Story): Promise<void> {
  const state = await jumpDemoClock(story.world.demo, TUESDAY_WARNING_AT)
  expect(state.lastTick?.sent).toBe(1)
}

function threadSummary(story: Story): string[] {
  return chatThread(story.world, SAM).map(
    (message) => `${message.createdAt.slice(5, 16)} ${message.role} ${message.kind ?? 'text'}`,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('delivering a notification into the chat', () => {
  it('appends exactly one assistant message, and none when the same tick runs again', async () => {
    const story = await startStory()
    await travelToTuesdayWarning(story)
    await tick(story.world.engine, story.world.clock.now())

    expect(storedNotifications(story.world)).toHaveLength(1)
    expect(notificationMessages(story.world, SAM)).toEqual([
      expect.objectContaining({
        role: 'assistant',
        kind: 'notification',
        text: WARNING_BODY,
        notification: expect.objectContaining({ title: WARNING_TITLE }),
      }),
    ])
  })

  it('shows it as a bubble with its simulated time, feedback and quick replies', async () => {
    const story = await startStory()
    await travelToTuesdayWarning(story)
    const [warning] = storedNotifications(story.world)

    expect(chatHistory(story.deps.repo, SAM)).toEqual([
      {
        role: 'assistant',
        kind: 'notification',
        messageId: expect.any(String),
        notificationId: warning?.id,
        title: WARNING_TITLE,
        text: WARNING_BODY,
        sentAt: '2027-06-15T16:00:00+01:00',
        feedback: null,
        quickReplies: ['What if I leave earlier?', 'Show the hourly forecast'],
      },
    ])
  })

  it('keeps the bubble, without buttons, after its routine is deleted', async () => {
    const story = await startStory()
    await travelToTuesdayWarning(story)
    deleteUserRoutine(story.world.routines, SAM, RIDE_HOME_ROUTINE_ID)

    expect(chatHistory(story.deps.repo, SAM)).toEqual([
      expect.objectContaining({
        kind: 'notification',
        notificationId: null,
        title: WARNING_TITLE,
        text: WARNING_BODY,
        quickReplies: [],
      }),
    ])
    const followUp = await story.say('Show the hourly forecast')
    expect(followUp.trace?.resolvedPlace).toBe('Clapham')
  })
})

describe('the thread under time travel', () => {
  it('orders messages as they happened, stamped with the simulated clock', async () => {
    const story = await startStory()
    await story.say('Will I need an umbrella tomorrow?')
    await travelToTuesdayWarning(story)
    await story.say("didn't need that")

    expect(threadSummary(story)).toEqual([
      '06-14T08:00 user text',
      '06-14T08:00 assistant answer',
      '06-15T16:00 assistant notification',
      '06-15T16:00 user text',
      '06-15T16:00 assistant feedback_thanks',
    ])
  })

  it('puts alerts delivered during a jump at their own tick times, before the next message', async () => {
    const story = await startStory()
    await jumpDemoClock(story.world.demo, '2027-06-16T15:45')
    await story.say('Will I need an umbrella tomorrow?')
    await advanceDemoClock(story.world.demo, 75)
    await story.say('Show the hourly forecast')

    expect(threadSummary(story)).toEqual([
      '06-16T15:45 user text',
      '06-16T15:45 assistant answer',
      '06-16T16:00 assistant notification',
      '06-16T16:15 assistant notification',
      '06-16T16:30 assistant notification',
      '06-16T17:00 user text',
      '06-16T17:00 assistant answer',
    ])
  })
})

describe('replying to a notification', () => {
  it('rates the notification when the reply is feedback, like its 👎 button', async () => {
    const story = await startStory()
    await travelToTuesdayWarning(story)

    const reply = await story.say("didn't need that")

    expect(reply).toMatchObject({ kind: 'feedback_thanks' })
    const [warning] = storedNotifications(story.world)
    expect(story.world.db.select().from(feedback).all()).toEqual([
      expect.objectContaining({
        notificationId: warning?.id,
        messageId: null,
        rating: 'not_needed',
      }),
    ])
    expect(notificationMessages(story.world, SAM)[0]?.notification?.rating).toBe('not_needed')
  })

  it('rates the latest notification and says when the warn level goes up', async () => {
    const story = await startStory()
    await travelToTuesdayWarning(story)
    await story.say("didn't need that")
    await jumpDemoClock(story.world.demo, '2027-06-16T16:00')

    const reply = await story.say('not needed, thanks')

    expect(reply).toMatchObject({ kind: 'warn_level_changed', text: SEVENTY_PERCENT_NOTICE })
    const ratings = notificationMessages(story.world, SAM).map(
      (message) => message.notification?.rating,
    )
    expect(ratings).toEqual(['not_needed', 'not_needed'])
  })

  it('reads "what if I leave at 16:30?" as the ride home (2 h) leaving at 16:30', async () => {
    const story = await startStory()
    await travelToTuesdayWarning(story)
    const forecastPlaces = watchForecastPlaces(story)

    const reply = await story.say('What if I leave at 16:30?')

    expect(reply.trace).toMatchObject({
      decision: 'answer:route',
      resolvedPlace: 'Shoreditch',
      resolvedWindow: {
        label: 'today at 16:30',
        start: '2027-06-15T16:30:00+01:00',
        end: '2027-06-15T18:30:00+01:00',
      },
    })
    expect(forecastPlaces()).toEqual(['Shoreditch', 'Clapham'])
    expect(reply.text).toBe(
      'Not great for cycling today at 16:30 in Shoreditch: rain from 17:00, ~90% chance, heavy at times — take a jacket.',
    )
  })

  it('reads the "leave earlier" chip as the ride half an hour earlier', async () => {
    const story = await startStory()
    await travelToTuesdayWarning(story)

    const reply = await story.say('What if I leave earlier?')

    expect(reply.trace?.resolvedWindow?.label).toBe('today at 16:30 (30 min earlier)')
  })

  it('reads the "hourly forecast" chip as the ride as planned, with the hours around it', async () => {
    const story = await startStory()
    await travelToTuesdayWarning(story)

    const reply = await story.say('Show the hourly forecast')

    expect(reply.trace?.resolvedWindow).toMatchObject({
      label: 'today at 17:00',
      start: '2027-06-15T17:00:00+01:00',
    })
    expect(reply.strip.map((hour) => hour.time)).toEqual(['16:00', '17:00', '18:00', '19:00'])
  })

  it('stops reading replies in its context after a few exchanges', async () => {
    const story = await startStory()
    await travelToTuesdayWarning(story)
    for (const question of ['Show the hourly forecast', 'thanks', 'Will I need an umbrella?']) {
      await story.say(question)
    }

    const reply = await story.say('Show the hourly forecast')

    expect(reply.trace?.resolvedPlace).toBe('Clapham')
    expect(reply.trace?.resolvedWindow?.label).toBe('the next 12 hours')
  })

  it('answers a question about another place as asked', async () => {
    const brightonTomorrow = makeIntent({ kind: 'forecast', placeRef: 'Brighton', timeRef: null })
    const story = await startStory(adapterFor(brightonTomorrow))
    await travelToTuesdayWarning(story)

    const reply = await story.say('And in Brighton?')

    expect(reply.trace?.resolvedPlace).toBe('Brighton seafront')
    expect(reply.trace?.resolvedWindow?.label).toBe('the next 12 hours')
  })
})

describe('privacy', () => {
  it('sends the LLM only what Sam wrote, never the notification', async () => {
    const leaveAtHalfFour = makeIntent({ kind: 'activity_check', timeRef: 'at 16:30' })
    const model = scriptedModel({ text: JSON.stringify(leaveAtHalfFour) })
    const story = await startStory(mockAdapter(model))
    await story.say('Will I need an umbrella tomorrow?')
    await travelToTuesdayWarning(story)

    await story.say('What if I leave at 16:30?')

    expect(story.deps.repo.recentUserMessages(SAM, 10)).toEqual([
      'Will I need an umbrella tomorrow?',
      'What if I leave at 16:30?',
    ])
    const prompt = JSON.stringify(model.doGenerateCalls.at(-1)?.prompt)
    expect(prompt).toContain('What if I leave at 16:30?')
    expect(prompt).toContain('Will I need an umbrella tomorrow?')
    expect(prompt).not.toContain(WARNING_TITLE)
    expect(prompt).not.toContain('Rain likely during')
    expect(prompt).not.toContain('Shoreditch')
  })
})

function adapterFor(intent: Intent): LlmAdapter {
  return mockAdapter(scriptedModel({ text: JSON.stringify(intent) }))
}

/** Labels of the places forecasts are fetched for, in order. */
function watchForecastPlaces(story: Story): () => string[] {
  const places = story.deps.repo.loadUserContext(SAM).places
  const getForecast = vi.spyOn(story.deps.weather, 'getForecast')
  return () =>
    getForecast.mock.calls.map(
      ([request]) => places.find((place) => place.lat === request.lat)?.label ?? 'unknown',
    )
}

describe('changing a routine right after its notification', () => {
  it('reads a routine change right after it as about its routine, even with two rides', async () => {
    const story = await startStory()
    story.world.db
      .insert(routines)
      .values({
        id: 'routine-ride-to-gym',
        userId: SAM,
        activityId: 'cycling',
        name: 'Ride to gym',
        rrule: 'FREQ=WEEKLY;BYDAY=MO;BYHOUR=18;BYMINUTE=0',
        startPlaceId: 'place-clapham',
        endPlaceId: null,
        durationMin: 30,
      })
      .run()
    await travelToTuesdayWarning(story)

    const reply = await story.say('I cycle 1h earlier now')

    expect(reply).toMatchObject({
      kind: 'confirm_change',
      text: 'Ride home: Mon–Fri 17:00 → 16:00?',
    })
  })
})
