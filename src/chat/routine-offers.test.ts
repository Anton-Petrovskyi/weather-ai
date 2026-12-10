// "Is this a regular thing?" after an activity question, with no LLM (keyword fallback): when
// it is offered, the nag guards, the typed reply ("weekdays at 8:15") and the card's answers.
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { ROUTINE_OFFER_TEXT } from '@/core/answer/routine-templates'
import { activityQuestions, routineOfferDismissals, routines } from '@/db/schema'
import { respondToAction } from './actions'
import { UNKNOWN_PLACE_REPLY, watchRoutineOffer } from './routine-offer-actions'
import {
  adapterNotConfigured,
  type ChatWorld,
  createChatWorld,
  routinesSavedFromChat,
  SAM,
} from './test-kit'
import type { ChatReply, RoutineOffer } from './types'

const UMBRELLA_QUESTION = 'Will I need an umbrella tomorrow?'

function samsWorld(): ChatWorld {
  return createChatWorld(adapterNotConfigured())
}

function offerOf(reply: ChatReply): RoutineOffer {
  if (reply.action?.type !== 'suggest_routine') throw new Error('expected a routine offer')
  return reply.action.offer
}

function watch(
  world: ChatWorld,
  reply: ChatReply,
  set: Partial<Parameters<typeof watchRoutineOffer>[1]> = {},
) {
  const offer = offerOf(reply)
  return watchRoutineOffer(world.deps, {
    userId: SAM,
    messageId: reply.messageId,
    days: offer.days,
    time: offer.time,
    durationMin: offer.durationMin,
    startPlaceId: offer.startPlaceId ?? '',
    endPlaceId: offer.endPlaceId,
    ...set,
  })
}

describe('the routine offer after a question', () => {
  it('adds a soft offer under a first umbrella answer: Mon–Fri 08:00, home → work', async () => {
    const world = samsWorld()
    const reply = await world.say(UMBRELLA_QUESTION)
    expect(reply.kind).toBe('answer')
    expect(reply.trace?.decision).toBe('answer:umbrella+offer_routine:soft')
    expect(offerOf(reply)).toEqual({
      strength: 'soft',
      activityKey: 'umbrella',
      activityId: 'umbrella',
      activityName: 'umbrella checks',
      newActivity: null,
      invitation: ROUTINE_OFFER_TEXT,
      header: null,
      days: ['mon', 'tue', 'wed', 'thu', 'fri'],
      time: '08:00',
      durationMin: 60,
      startPlaceId: 'place-clapham',
      endPlaceId: 'place-shoreditch',
      placeHint: null,
    })
  })

  it('records the question with place ids and the time asked about', async () => {
    const world = samsWorld()
    await world.say(UMBRELLA_QUESTION)
    expect(world.db.select().from(activityQuestions).all()).toEqual([
      expect.objectContaining({
        activityKey: 'umbrella',
        startPlaceId: 'place-clapham',
        targetTime: '08:00',
        weekday: 'tue',
        localDate: '2027-06-15',
        offered: true,
      }),
    ])
  })

  it('makes no offer when a routine already covers the question (the 17:00 ride home)', async () => {
    const world = samsWorld()
    const reply = await world.say('Can I cycle home at 5?')
    expect(reply).toMatchObject({ kind: 'answer', action: null })
  })

  it('offers once a day per activity: a second question gets a plain answer', async () => {
    const world = samsWorld()
    await world.say(UMBRELLA_QUESTION)
    const again = await world.say('Will I need an umbrella this evening?')
    expect(again.action).toBeNull()
  })

  it('"Not now" snoozes the offer for that activity', async () => {
    const world = samsWorld()
    const reply = await world.say(UMBRELLA_QUESTION)
    const result = await respondToAction(world.deps, {
      userId: SAM,
      messageId: reply.messageId,
      choice: 'decline',
    })
    expect(result.text).toBe("OK — I won't ask about umbrella checks for a week.")
    expect(world.db.select().from(routineOfferDismissals).all()).toEqual([
      expect.objectContaining({ activityKey: 'umbrella', kind: 'snooze' }),
    ])
  })

  it('"Don\'t ask about …" stops the offer for good', async () => {
    const world = samsWorld()
    const reply = await world.say(UMBRELLA_QUESTION)
    const result = await respondToAction(world.deps, {
      userId: SAM,
      messageId: reply.messageId,
      choice: 'alternative',
    })
    expect(result.text).toBe("OK — I won't ask about umbrella checks again.")
    expect(world.deps.repo.getMessage(SAM, reply.messageId)?.action?.status).toBe('alternative')
    expect(world.db.select().from(routineOfferDismissals).all()).toEqual([
      expect.objectContaining({ activityKey: 'umbrella', kind: 'never', until: null }),
    ])
  })
})

describe('answering the offer', () => {
  it('Watch it saves the routine as the card was left, then re-checks', async () => {
    const world = samsWorld()
    const reply = await world.say(UMBRELLA_QUESTION)
    const result = await watch(world, reply, {
      days: ['mon', 'wed'],
      time: '07:45',
      durationMin: 45,
    })
    expect(result.text).toBe(
      "Watching umbrella checks Mon, Wed 07:45 · Home → Work. I'll message you only if rain is likely.",
    )
    expect(routinesSavedFromChat(world)).toMatchObject([
      {
        activityId: 'umbrella',
        rrule: 'FREQ=WEEKLY;BYDAY=MO,WE;BYHOUR=7;BYMINUTE=45',
        startPlaceId: 'place-clapham',
        endPlaceId: 'place-shoreditch',
        durationMin: 45,
      },
    ])
    expect(world.rechecks.count).toBe(1)
    expect(world.deps.repo.getMessage(SAM, reply.messageId)?.action?.status).toBe('accepted')
  })

  it("refuses a place that is not the user's or public, and saves nothing", async () => {
    const world = samsWorld()
    const reply = await world.say(UMBRELLA_QUESTION)
    const result = await watch(world, reply, { startPlaceId: 'place-someone-elses' })
    expect(result.text).toBe(UNKNOWN_PLACE_REPLY)
    expect(routinesSavedFromChat(world)).toEqual([])
  })

  it('cannot be used twice', async () => {
    const world = samsWorld()
    const reply = await world.say(UMBRELLA_QUESTION)
    await watch(world, reply)
    await watch(world, reply)
    expect(routinesSavedFromChat(world)).toHaveLength(1)
  })

  it('reads a typed "weekdays at 8:15" as the offered routine, behind a confirm card', async () => {
    const world = samsWorld()
    await world.say(UMBRELLA_QUESTION)
    const card = await world.say('weekdays at 8:15')
    expect(card).toMatchObject({
      kind: 'confirm_routine',
      text: "Save your umbrella checks Clapham → Shoreditch, Mon–Fri at 08:15? I'll message you only if the weather's worth knowing about.",
      action: { type: 'save_routine', status: 'pending' },
    })
    expect(routinesSavedFromChat(world)).toEqual([])
    await respondToAction(world.deps, { userId: SAM, messageId: card.messageId, choice: 'accept' })
    expect(routinesSavedFromChat(world)).toMatchObject([
      { activityId: 'umbrella', rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=8;BYMINUTE=15' },
    ])
    expect(world.rechecks.count).toBe(1)
  })

  it('makes no offer once a routine covers the activity at that time', async () => {
    const world = samsWorld()
    const reply = await world.say(UMBRELLA_QUESTION)
    await watch(world, reply)
    world.db.delete(activityQuestions).run()
    const later = await world.say(UMBRELLA_QUESTION)
    expect(later.action).toBeNull()
    expect(
      world.db.select().from(routines).where(eq(routines.activityId, 'umbrella')).all(),
    ).toHaveLength(1)
  })
})
