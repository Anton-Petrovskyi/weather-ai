// The Yes/No on confirm and offer cards: what gets saved, and that nothing is saved on No.
import { isNull } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import {
  ACTION_DECLINED_REPLY,
  NOTHING_TO_ANSWER_REPLY,
  renderCustomActivitySaved,
} from '@/core/answer/reply-templates'
import { makeIntent } from '@/core/intent/test-intents'
import { createRoutineRepository } from '@/db/repositories/routine-repository'
import { activities, routines, users } from '@/db/schema'
import { customActivityId, respondToAction } from './actions'
import {
  adapterReturning,
  type ChatWorld,
  createChatWorld,
  neverOfferRoutineFor,
  routinesSavedFromChat,
  SAM,
} from './test-kit'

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
  return respondToAction(world.deps, { userId, messageId, choice: accept ? 'accept' : 'decline' })
}

/** Says the ride and answers Yes; returns the id of the routine it saved. */
async function saveRideFromChat(world: ChatWorld): Promise<string> {
  const before = new Set(routinesSavedFromChat(world).map((routine) => routine.id))
  const offer = await world.say('I cycle home from work weekdays at 17:45')
  await answer(world, offer.messageId, true)
  const saved = routinesSavedFromChat(world).find((routine) => !before.has(routine.id))
  if (saved === undefined) throw new Error('expected a new routine')
  return saved.id
}

function addAlex(world: ChatWorld): void {
  world.db.insert(users).values({ id: ALEX, name: 'Alex' }).run()
}

describe('respondToAction: routines', () => {
  it('saves the routine only after Yes', async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    const offer = await world.say('I cycle home from work weekdays at 17:45')
    const result = await answer(world, offer.messageId, true)

    expect(result.kind).toBe('action_done')
    expect(result.text).toMatch(/^Saved/)
    expect(routinesSavedFromChat(world)).toMatchObject([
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
    const result = await answer(world, offer.messageId, false)

    expect(result.text).toBe(ACTION_DECLINED_REPLY)
    expect(routinesSavedFromChat(world)).toEqual([])
    expect(world.deps.repo.getMessage(SAM, offer.messageId)?.action?.status).toBe('declined')
  })

  it('saves once when the same card gets Yes twice, and says there is nothing left to do', async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    const offer = await world.say('I cycle home from work weekdays at 17:45')
    await answer(world, offer.messageId, true)
    const second = await answer(world, offer.messageId, true)
    expect(second).toMatchObject({ kind: 'action_done', text: NOTHING_TO_ANSWER_REPLY })
    expect(routinesSavedFromChat(world)).toHaveLength(1)
  })

  it("does not let another user answer Sam's card", async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    addAlex(world)
    const offer = await world.say('I cycle home from work weekdays at 17:45')
    const result = await answer(world, offer.messageId, true, ALEX)
    expect(result).toMatchObject({ kind: 'action_done', text: NOTHING_TO_ANSWER_REPLY })
    expect(routinesSavedFromChat(world)).toEqual([])
    expect(world.deps.repo.getMessage(SAM, offer.messageId)?.action?.status).toBe('pending')
  })

  it('answers a Yes on an unknown message without saving anything', async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    const result = await answer(world, 'no-such-message', true)
    expect(result).toMatchObject({ kind: 'action_done', text: NOTHING_TO_ANSWER_REPLY })
    expect(routinesSavedFromChat(world)).toEqual([])
  })

  it('leaves the card pending when saving the routine fails (one transaction)', async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    const offer = await world.say('I cycle home from work weekdays at 17:45')
    world.db.delete(routines).run()
    world.db.delete(activities).run()
    await expect(answer(world, offer.messageId, true)).rejects.toThrow()
    expect(world.deps.repo.getMessage(SAM, offer.messageId)?.action?.status).toBe('pending')
  })
})

describe('respondToAction: saving a routine again', () => {
  it('saves a new active routine while the same one is paused, leaving the paused one alone', async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    const panel = createRoutineRepository(world.db)
    const pausedId = await saveRideFromChat(world)
    panel.setRoutineActive(SAM, pausedId, false)

    const newId = await saveRideFromChat(world)
    const activeById = new Map(routinesSavedFromChat(world).map((row) => [row.id, row.active]))
    expect(activeById).toEqual(
      new Map([
        [pausedId, false],
        [newId, true],
      ]),
    )
  })

  it('saves it again after it was deleted', async () => {
    const world = createChatWorld(adapterReturning(RIDE_HOME_ROUTINE))
    const panel = createRoutineRepository(world.db)
    panel.deleteRoutine(SAM, await saveRideFromChat(world))

    const newId = await saveRideFromChat(world)
    expect(routinesSavedFromChat(world)).toMatchObject([{ id: newId, active: true }])
  })
})

/** Paddleboarding with the routine offer turned off, so the answer asks "remember it?". */
function paddleboardingWorld(): ChatWorld {
  const world = createChatWorld(adapterReturning(PADDLEBOARDING_TOMORROW, PADDLEBOARDING_SATURDAY))
  neverOfferRoutineFor(world, 'other:paddleboarding')
  neverOfferRoutineFor(world, 'custom:user-sam:paddleboarding')
  return world
}

describe('respondToAction: custom activities', () => {
  it("adds the activity to Sam's own list, not the global one", async () => {
    const world = paddleboardingWorld()
    const offer = await world.say('paddleboarding tomorrow?')
    const result = await answer(world, offer.messageId, true)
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
    const world = paddleboardingWorld()
    const offer = await world.say('paddleboarding tomorrow?')
    await answer(world, offer.messageId, true)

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
