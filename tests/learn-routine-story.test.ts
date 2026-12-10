// End-to-end stories of the assistant learning what matters: from the first question (a soft
// "Is this a regular thing?" under the answer, set up from the card or by typing "weekdays at
// 8:15"), from a question repeated on two days (the card open, "You've asked about …"), and
// for a new activity at a new place ("school pickup"). Each saved routine is re-checked at
// once and later warned about; the last story then changes it in words. In-memory SQLite, the
// simulated clock, the demo controls as the server calls them, no LLM except a scripted one.
import { describe, expect, it } from 'vitest'
import { respondToAction } from '@/chat/actions'
import { handleMessage } from '@/chat/handle-message'
import { watchRoutineOffer } from '@/chat/routine-offer-actions'
import { adapterNotConfigured, adapterReturning } from '@/chat/test-kit'
import type { ChatDeps, ChatReply, RoutineOffer } from '@/chat/types'
import { ROUTINE_OFFER_TEXT } from '@/core/answer/routine-templates'
import { makeIntent } from '@/core/intent/test-intents'
import { activities, places, routines } from '@/db/schema'
import { DEMO_USER_ID } from '@/db/seed'
import { clearDemoRoutines, clearDemoWeather } from '@/engine/demo-clears'
import { advanceDemoClock, jumpDemoClock, runDemoTick } from '@/engine/demo-controls'
import {
  createEngineWorld,
  type EngineWorld,
  notificationMessages,
  rainOnRideHome,
} from '@/engine/test-kit'
import { saveCustomWeatherAndTick } from '@/engine/weather-events'
import type { ActionChoice } from '@/lib/action-choices'
import type { LlmAdapter } from '@/providers/llm'
import { POSTCODE_MAP } from '@/providers/places/postcode-map'

const SAM = DEMO_USER_ID

interface Story {
  world: EngineWorld
  deps: ChatDeps
  say: (text: string) => Promise<ChatReply>
}

/** Monday 08:00, every routine and all weather cleared; the chat re-checks like the server. */
async function startFromScratch(llm: LlmAdapter = adapterNotConfigured()): Promise<Story> {
  const world = createEngineWorld()
  await clearDemoRoutines(world.demo, world.routines, SAM)
  await clearDemoWeather(world.demo)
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

function offerOf(reply: ChatReply): RoutineOffer {
  if (reply.action?.type !== 'suggest_routine') throw new Error(`no offer: ${reply.text}`)
  return reply.action.offer
}

/** Watch it, with the card's fields as offered unless `set` changes them. */
function watchIt(story: Story, reply: ChatReply, set: Partial<RoutineOffer> = {}) {
  const offer = { ...offerOf(reply), ...set }
  return watchRoutineOffer(story.deps, {
    userId: SAM,
    messageId: reply.messageId,
    days: offer.days,
    time: offer.time,
    durationMin: offer.durationMin,
    startPlaceId: offer.startPlaceId ?? '',
    endPlaceId: offer.endPlaceId,
  })
}

function answer(story: Story, reply: ChatReply, choice: ActionChoice) {
  return respondToAction(story.deps, { userId: SAM, messageId: reply.messageId, choice })
}

function samsRoutines(story: Story) {
  return story.world.db.select().from(routines).all()
}

describe('learning a routine from the first question', () => {
  it('offers to watch it under the answer; Watch it saves it and the next rain warns', async () => {
    const story = await startFromScratch()
    const reply = await story.say('is it good for cycling this morning?')
    expect(reply.kind).toBe('answer')
    expect(offerOf(reply)).toMatchObject({
      strength: 'soft',
      invitation: ROUTINE_OFFER_TEXT,
      days: ['mon', 'tue', 'wed', 'thu', 'fri'],
      time: '08:00',
      durationMin: 30,
      startPlaceId: 'place-clapham',
      endPlaceId: 'place-shoreditch',
    })

    const watched = await watchIt(story, reply)
    expect(watched.text).toBe(
      "Watching cycling Mon–Fri 08:00 · Home → Work. I'll message you only if rain is likely.",
    )
    expect(samsRoutines(story)).toMatchObject([
      { activityId: 'cycling', rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=8;BYMINUTE=0' },
    ])
    expect(story.world.demo.session.lastTick?.at).toBe('2027-06-14T08:00:00+01:00')

    await saveCustomWeatherAndTick(story.world.demo, {
      regionId: 'london',
      from: '2027-06-15T08:00',
      to: '2027-06-15T10:00',
      set: { rainProb: 0.85, rainMm: 2.5, windMph: 14, gustMph: 26 },
    })
    await jumpDemoClock(story.world.demo, '2027-06-15T07:00')
    expect(notificationMessages(story.world, SAM)).toEqual([
      expect.objectContaining({ text: expect.stringContaining('08:00 ride Clapham → Shoreditch') }),
    ])
  })

  it('reads a typed "weekdays at 8:15" after the offer as that routine, behind a confirm card', async () => {
    const story = await startFromScratch()
    await story.say('is it good for cycling this morning?')
    const card = await story.say('weekdays at 8:15')
    expect(card).toMatchObject({
      kind: 'confirm_routine',
      text: "Save your ride Clapham → Shoreditch, Mon–Fri at 08:15? I'll message you only if the weather's worth knowing about.",
    })
    expect(samsRoutines(story)).toEqual([])

    await answer(story, card, 'accept')
    expect(samsRoutines(story)).toMatchObject([
      {
        activityId: 'cycling',
        rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=8;BYMINUTE=15',
        startPlaceId: 'place-clapham',
        endPlaceId: 'place-shoreditch',
      },
    ])
  })
})

describe('learning a routine from a question asked on two days', () => {
  it('opens the card on the second day, watches the ride, warns, then changes it in words', async () => {
    const story = await startFromScratch()
    const monday = await story.say('Can I cycle home at 5?')
    expect(offerOf(monday).strength).toBe('soft')

    await jumpDemoClock(story.world.demo, '2027-06-15T15:00')
    const tuesday = await story.say('Can I cycle home at 5?')
    expect(offerOf(tuesday)).toMatchObject({
      strength: 'strong',
      header: "You've asked about cycling around 17:00 on Mon and Tue.",
      days: ['mon', 'tue', 'wed', 'thu', 'fri'],
      time: '17:00',
      startPlaceId: 'place-shoreditch',
      endPlaceId: 'place-clapham',
    })

    await watchIt(story, tuesday)
    expect(samsRoutines(story)).toHaveLength(1)

    await saveCustomWeatherAndTick(story.world.demo, rainOnRideHome('2027-06-15'))
    await advanceDemoClock(story.world.demo, 60)
    const [warning] = notificationMessages(story.world, SAM)
    expect(warning?.createdAt).toBe('2027-06-15T16:00:00+01:00')

    const card = await story.say('I cycle only on Wednesdays now')
    expect(card.text).toBe('Cycling commute: Mon–Fri → Wed 17:00?')
    await answer(story, card, 'accept')
    expect(samsRoutines(story)).toMatchObject([
      { rrule: 'FREQ=WEEKLY;BYDAY=WE;BYHOUR=17;BYMINUTE=0' },
    ])
  })
})

describe('learning a routine for a new activity at a new place', () => {
  const SCHOOL_PICKUP = makeIntent({
    kind: 'activity_check',
    activity: 'other',
    activityText: 'school pickup',
    placeRef: 'school',
    timeRef: 'at 3:15',
    customConditions: { maxRainProb: 0.4, minTempC: null, maxWindMph: null, needsDaylight: null },
  })
  const SCHOOL_AT_SW9 = makeIntent({
    kind: 'save_place',
    place: { name: "kids' school", postcode: 'SW9' },
  })

  it('saves "School pickup" and its routine together, once the school is a known place', async () => {
    const story = await startFromScratch(adapterReturning(SCHOOL_PICKUP, SCHOOL_AT_SW9))
    const question = await story.say(
      'Is it going to rain when I pick up the kids from school at 3:15?',
    )
    expect(offerOf(question)).toMatchObject({
      activityId: null,
      newActivity: { name: 'School pickup' },
      time: '15:15',
      durationMin: 60,
      startPlaceId: null,
      endPlaceId: null,
      placeHint: 'Add the place first: tell me "my school is at SW9".',
    })
    const tooEarly = await watchIt(story, question, { startPlaceId: 'place-nowhere' })
    expect(tooEarly.text).toBe('Pick one of your places (or a public one) first.')

    const placeCard = await story.say("the kids' school is at SW9")
    await answer(story, placeCard, 'accept')
    const school = story.world.db
      .select()
      .from(places)
      .all()
      .find((place) => place.label === "Kids' school")
    if (school === undefined) throw new Error('expected the school to be saved')

    const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri'] as const
    const watched = await watchIt(story, question, { startPlaceId: school.id, days: [...weekdays] })
    expect(watched.text).toBe(
      "Watching School pickup Mon–Fri 15:15 · Kids' school. I'll message you only if rain is likely.",
    )
    const pickup = story.world.db
      .select()
      .from(activities)
      .all()
      .find((activity) => activity.name === 'School pickup')
    expect(pickup).toMatchObject({ ownerUserId: SAM, builtIn: false, scorer: 'generic' })
    expect(samsRoutines(story)).toMatchObject([
      { activityId: pickup?.id, startPlaceId: school.id, endPlaceId: null, durationMin: 60 },
    ])
  })
})
