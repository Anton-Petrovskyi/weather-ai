// Changing a routine in words, with no LLM (keyword fallback): every change waits behind a
// confirm card that shows it, edits the routine in place, and asks the engine to re-check.
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import {
  NO_DAYS_LEFT_REPLY,
  ROUTINE_KEPT_REPLY,
  renderRoutineDeleted,
  renderRoutinePaused,
  renderRoutineUpdated,
  WHICH_ROUTINE_REPLY,
} from '@/core/answer/routine-templates'
import { routines } from '@/db/schema'
import { RIDE_HOME_ROUTINE_ID, SOCCER_ROUTINE_ID, SWIM_ROUTINE_ID } from '@/db/seed'
import type { ActionChoice } from '@/lib/action-choices'
import { respondToAction } from './actions'
import { adapterNotConfigured, type ChatWorld, createChatWorld, SAM } from './test-kit'

function samsWorld(): ChatWorld {
  return createChatWorld(adapterNotConfigured())
}

function answer(world: ChatWorld, messageId: string, choice: ActionChoice) {
  return respondToAction(world.deps, { userId: SAM, messageId, choice })
}

function routineRow(world: ChatWorld, routineId: string) {
  return world.db.select().from(routines).where(eq(routines.id, routineId)).get()
}

function allRoutines(world: ChatWorld) {
  return world.db.select().from(routines).all()
}

/** A second cycling routine, so "my ride" needs a "Which one?". */
function addRideToGym(world: ChatWorld): void {
  world.db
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
}

describe('changing a routine in the chat: the confirm cards', () => {
  it.each([
    ['I stopped cycling', 'Stop watching Ride home (Mon–Fri 17:00)?', 'stop'],
    ['I no longer cycle', 'Stop watching Ride home (Mon–Fri 17:00)?', 'stop'],
    ['I cycle 1h earlier now', 'Ride home: Mon–Fri 17:00 → 16:00?', 'update'],
    [
      'I cycle only on Tuesdays and Fridays at 18:00',
      'Ride home: Mon–Fri 17:00 → Tue, Fri 18:00?',
      'update',
    ],
    ['no more soccer on Fridays', 'Soccer: Mon–Fri → Mon–Thu 09:00?', 'update'],
    ['my swim takes 1 hour now', 'Swimming: 120 → 60 min?', 'update'],
    [
      'pause my cycling alerts',
      "Pause Ride home (Mon–Fri 17:00)? I won't check it until you resume it.",
      'pause',
    ],
  ])('"%s" → %s', async (message, text, plan) => {
    const world = samsWorld()
    const reply = await world.say(message)
    expect(reply).toMatchObject({
      kind: 'confirm_change',
      text,
      action: { type: 'change_routine', status: 'pending', plan },
    })
    expect(world.rechecks.count).toBe(0)
  })

  it('changes nothing before the user answers', async () => {
    const world = samsWorld()
    const before = allRoutines(world)
    await world.say('I cycle 1h earlier now')
    expect(allRoutines(world)).toEqual(before)
  })

  it('offers Delete when a change would leave no days', async () => {
    const world = samsWorld()
    const reply = await world.say('no more soccer on weekdays')
    expect(reply).toMatchObject({ text: NO_DAYS_LEFT_REPLY, action: { plan: 'delete' } })
  })

  it('says so when the change is already the routine', async () => {
    const world = samsWorld()
    const reply = await world.say('I cycle only on weekdays at 17:00')
    expect(reply).toMatchObject({
      kind: 'clarification',
      text: "That's already your routine: Ride home, Mon–Fri 17:00.",
      action: null,
    })
  })

  it('refuses a shift past midnight', async () => {
    const world = samsWorld()
    world.db
      .update(routines)
      .set({ rrule: 'FREQ=WEEKLY;BYDAY=MO;BYHOUR=23;BYMINUTE=30' })
      .where(eq(routines.id, SWIM_ROUTINE_ID))
      .run()
    const reply = await world.say('I swim 1 hour later now')
    expect(reply.text).toMatch(/past midnight/)
  })
})

describe('changing a routine in the chat: which routine', () => {
  it('asks "Which one?" with the routines as choices when several match', async () => {
    const world = samsWorld()
    addRideToGym(world)
    const reply = await world.say('I cycle 1h earlier now')
    expect(reply).toMatchObject({
      kind: 'clarification',
      text: WHICH_ROUTINE_REPLY,
      choices: ['Ride home Mon–Fri 17:00', 'Ride to gym Mon 18:00'],
    })
  })

  it("reads the chosen chip as the answer and shows that routine's card", async () => {
    const world = samsWorld()
    addRideToGym(world)
    await world.say('I cycle 1h earlier now')
    const reply = await world.say('Ride to gym Mon 18:00')
    expect(reply.text).toBe('Ride to gym: Mon 18:00 → 17:00?')
  })

  it('says there is nothing to change when the user has no routine for the activity', async () => {
    const world = samsWorld()
    world.db.delete(routines).where(eq(routines.id, RIDE_HOME_ROUTINE_ID)).run()
    const reply = await world.say('I stopped cycling')
    expect(reply.text).toBe(
      "You don't have a cycling routine. Tell me when you ride and I'll watch it.",
    )
  })
})

describe('changing a routine in the chat: applying it on confirm', () => {
  it('Update edits the routine in place (no duplicate) and re-checks', async () => {
    const world = samsWorld()
    const count = allRoutines(world).length
    const card = await world.say('I cycle only on Tuesdays and Fridays at 18:00')
    const result = await answer(world, card.messageId, 'accept')
    expect(result.text).toBe(renderRoutineUpdated('Ride home', 'Tue, Fri 18:00', 120))
    expect(routineRow(world, RIDE_HOME_ROUTINE_ID)?.rrule).toBe(
      'FREQ=WEEKLY;BYDAY=TU,FR;BYHOUR=18;BYMINUTE=0',
    )
    expect(allRoutines(world)).toHaveLength(count)
    expect(world.rechecks.count).toBe(1)
    expect(world.deps.repo.getMessage(SAM, card.messageId)?.action?.status).toBe('accepted')
  })

  it('a new length is saved as the duration', async () => {
    const world = samsWorld()
    const card = await world.say('my swim takes 1 hour now')
    await answer(world, card.messageId, 'accept')
    expect(routineRow(world, SWIM_ROUTINE_ID)?.durationMin).toBe(60)
  })

  it('Delete removes the routine; Pause only pauses it; Keep it changes nothing', async () => {
    const deleting = samsWorld()
    const stop = await deleting.say('I stopped cycling')
    expect((await answer(deleting, stop.messageId, 'accept')).text).toBe(
      renderRoutineDeleted('Ride home'),
    )
    expect(routineRow(deleting, RIDE_HOME_ROUTINE_ID)).toBeUndefined()

    const pausing = samsWorld()
    const pauseCard = await pausing.say('I stopped cycling')
    expect((await answer(pausing, pauseCard.messageId, 'alternative')).text).toBe(
      renderRoutinePaused('Ride home'),
    )
    expect(routineRow(pausing, RIDE_HOME_ROUTINE_ID)?.active).toBe(false)
    expect(pausing.deps.repo.getMessage(SAM, pauseCard.messageId)?.action?.status).toBe(
      'alternative',
    )

    const keeping = samsWorld()
    const keepCard = await keeping.say('I stopped cycling')
    expect((await answer(keeping, keepCard.messageId, 'decline')).text).toBe(ROUTINE_KEPT_REPLY)
    expect(routineRow(keeping, RIDE_HOME_ROUTINE_ID)?.active).toBe(true)
    expect(keeping.rechecks.count).toBe(0)
  })

  it('a paused routine can be resumed in words', async () => {
    const world = samsWorld()
    world.db.update(routines).set({ active: false }).where(eq(routines.id, SOCCER_ROUTINE_ID)).run()
    const card = await world.say('resume football')
    expect(card.text).toBe('Resume Soccer (Mon–Fri 09:00)?')
    await answer(world, card.messageId, 'accept')
    expect(routineRow(world, SOCCER_ROUTINE_ID)?.active).toBe(true)
  })

  it('a card answered once cannot be used again', async () => {
    const world = samsWorld()
    const card = await world.say('I cycle 1h earlier now')
    await answer(world, card.messageId, 'accept')
    await answer(world, card.messageId, 'accept')
    expect(routineRow(world, RIDE_HOME_ROUTINE_ID)?.rrule).toContain('BYHOUR=16')
    expect(world.rechecks.count).toBe(1)
  })
})
