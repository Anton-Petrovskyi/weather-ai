// The Yes/No on confirm and offer cards: what gets saved, and that nothing is saved on No.
import { isNull } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import {
  ACTION_DECLINED_REPLY,
  NOTHING_TO_ANSWER_REPLY,
  renderCustomActivitySaved,
} from '@/core/answer/reply-templates'
import { makeIntent } from '@/core/intent/test-intents'
import { activities, routines, users } from '@/db/schema'
import { customActivityId, respondToAction } from './actions'
import { adapterReturning, type ChatWorld, createChatWorld, SAM } from './test-kit'

const RIDE_HOME_ROUTINE = makeIntent({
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
const PADDLEBOARDING_TOMORROW = makeIntent({
  kind: 'activity_check',
  activity: 'other',
  activityText: 'paddleboarding',
  timeRef: 'tomorrow',
  customConditions: { maxRainProb: 0.3, minTempC: 14, maxWindMph: 12, needsDaylight: true },
})
const PADDLEBOARDING_SATURDAY = makeIntent({
  kind: 'activity_check',
  activity: 'custom:user-sam:paddleboarding',
  timeRef: 'Saturday',
})

const ALEX = 'user-alex'

function answer(world: ChatWorld, messageId: string, accept: boolean, userId = SAM) {
  return respondToAction(world.deps, { userId, messageId, accept })
}

function addAlex(world: ChatWorld): void {
  world.db.insert(users).values({ id: ALEX, name: 'Alex' }).run()
}

describe('respondToAction: routines', () => {
  it('saves the routine only after Yes', async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    const offer = await world.say('I cycle home from work weekdays at 17:45')
    const result = answer(world, offer.messageId, true)

    expect(result.kind).toBe('action_done')
    expect(result.text).toMatch(/^Saved/)
    expect(world.db.select().from(routines).all()).toMatchObject([
      {
        userId: SAM,
        activityId: 'cycling',
        rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=17;BYMINUTE=45',
        startPlaceId: 'place-shoreditch',
        endPlaceId: 'place-clapham',
        durationMin: 30,
      },
    ])
    expect(world.deps.repo.getMessage(SAM, offer.messageId)?.action?.status).toBe('accepted')
  })

  it('saves nothing after No', async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    const offer = await world.say('I cycle home from work weekdays at 17:45')
    const result = answer(world, offer.messageId, false)

    expect(result.text).toBe(ACTION_DECLINED_REPLY)
    expect(world.db.select().from(routines).all()).toEqual([])
    expect(world.deps.repo.getMessage(SAM, offer.messageId)?.action?.status).toBe('declined')
  })

  it('saves once when the same card gets Yes twice, and says there is nothing left to do', async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    const offer = await world.say('I cycle home from work weekdays at 17:45')
    answer(world, offer.messageId, true)
    const second = answer(world, offer.messageId, true)
    expect(second).toMatchObject({ kind: 'action_done', text: NOTHING_TO_ANSWER_REPLY })
    expect(world.db.select().from(routines).all()).toHaveLength(1)
  })

  it("does not let another user answer Sam's card", async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    addAlex(world)
    const offer = await world.say('I cycle home from work weekdays at 17:45')
    const result = answer(world, offer.messageId, true, ALEX)
    expect(result).toMatchObject({ kind: 'action_done', text: NOTHING_TO_ANSWER_REPLY })
    expect(world.db.select().from(routines).all()).toEqual([])
    expect(world.deps.repo.getMessage(SAM, offer.messageId)?.action?.status).toBe('pending')
  })

  it('answers a Yes on an unknown message without saving anything', () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    const result = answer(world, 'no-such-message', true)
    expect(result).toMatchObject({ kind: 'action_done', text: NOTHING_TO_ANSWER_REPLY })
    expect(world.db.select().from(routines).all()).toEqual([])
  })

  it('leaves the card pending when saving the routine fails (one transaction)', async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    const offer = await world.say('I cycle home from work weekdays at 17:45')
    world.db.delete(activities).run()
    expect(() => answer(world, offer.messageId, true)).toThrow()
    expect(world.deps.repo.getMessage(SAM, offer.messageId)?.action?.status).toBe('pending')
  })
})

describe('respondToAction: custom activities', () => {
  it("adds the activity to Sam's own list, not the global one", async () => {
    const world = createChatWorld(
      adapterReturning(PADDLEBOARDING_TOMORROW, PADDLEBOARDING_SATURDAY),
    )
    const offer = await world.say('paddleboarding tomorrow?')
    const result = answer(world, offer.messageId, true)
    expect(result.text).toBe(renderCustomActivitySaved('paddleboarding'))

    const saved = world.db
      .select()
      .from(activities)
      .all()
      .find(({ id }) => id === 'custom:user-sam:paddleboarding')
    expect(saved).toMatchObject({
      ownerUserId: SAM,
      scorer: 'generic',
      builtIn: false,
      defaultThresholds: { maxRainProb: 0.3, minTempC: 14, maxWindMph: 12, needsDaylight: true },
    })
    const globalActivities = world.db
      .select()
      .from(activities)
      .where(isNull(activities.ownerUserId))
    expect(globalActivities.all()).toHaveLength(3)
  })

  it('answers about the saved activity next time, without offering it again', async () => {
    const world = createChatWorld(
      adapterReturning(PADDLEBOARDING_TOMORROW, PADDLEBOARDING_SATURDAY),
    )
    const offer = await world.say('paddleboarding tomorrow?')
    answer(world, offer.messageId, true)

    const reply = await world.say('paddleboarding on Saturday?')
    expect(reply.kind).toBe('answer')
    expect(reply.text).toContain('paddleboarding on Saturday')
    expect(reply.action).toBeNull()
  })
})

describe('customActivityId', () => {
  it("makes a readable id from the user's id and words", () => {
    expect(customActivityId(SAM, 'Paddle boarding')).toBe('custom:user-sam:paddle-boarding')
    expect(customActivityId(SAM, '!!!')).toBe('custom:user-sam:activity')
  })

  it('gives two users with the same activity name different ids', () => {
    expect(customActivityId('user-alex', 'Paddleboarding')).not.toBe(
      customActivityId(SAM, 'Paddleboarding'),
    )
  })
})
