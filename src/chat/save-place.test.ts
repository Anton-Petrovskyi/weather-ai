// Saving a place from the chat ("my gym is at SE1"): the Save/Cancel card, unknown postcodes,
// names already in use, and that a saved place then works in routines and blocks its own
// deletion while a routine uses it. In-memory SQLite, scripted LLM or keyword fallback.
import { and, eq, notInArray } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { ACTION_DECLINED_REPLY, renderUnknownPlace } from '@/core/answer/reply-templates'
import type { Intent } from '@/core/intent/schema'
import { makeIntent } from '@/core/intent/test-intents'
import { createPlaceRepository } from '@/db/repositories/place-repository'
import { createRoutineRepository } from '@/db/repositories/routine-repository'
import { places } from '@/db/schema'
import { deleteUserPlace } from '@/engine/places'
import { SEEDED_PLACES } from '@/providers/places/places'
import { respondToAction } from './actions'
import {
  adapterNotConfigured,
  adapterReturning,
  type ChatWorld,
  createChatWorld,
  routinesSavedFromChat,
  SAM,
} from './test-kit'

const GYM_AT_SE1 = savePlace('gym', 'SE1')
const GYM_ROUTINE = makeIntent({
  kind: 'save_routine',
  activity: 'cycling',
  routine: {
    fromPlace: 'work',
    toPlace: 'the gym',
    days: ['mon'],
    time: '18:00',
    durationMin: null,
  },
})

function savePlace(name: string, postcode: string): Intent {
  return makeIntent({ kind: 'save_place', place: { name, postcode } })
}

const SEEDED_PLACE_IDS = SEEDED_PLACES.map((place) => place.id)

/** Sam's saved places other than the seeded ones (the pitch and the lido). */
function savedPlaces(world: ChatWorld) {
  const fromChat = and(
    eq(places.userId, SAM),
    eq(places.kind, 'saved'),
    notInArray(places.id, SEEDED_PLACE_IDS),
  )
  return world.db.select().from(places).where(fromChat).all()
}

function answer(world: ChatWorld, messageId: string, accept: boolean) {
  return respondToAction(world.deps, {
    userId: SAM,
    messageId,
    choice: accept ? 'accept' : 'decline',
  })
}

/** Says "my gym is at SE1" and answers Save; returns the new place's id. */
async function saveGym(world: ChatWorld): Promise<string> {
  const offer = await world.say('my gym is at SE1')
  await answer(world, offer.messageId, true)
  const [gym] = savedPlaces(world)
  if (gym === undefined) throw new Error('expected the gym to be saved')
  return gym.id
}

describe('saving a place from the chat', () => {
  it('asks to save "Gym" at SE1 with its area, and saves nothing yet', async () => {
    const world = createChatWorld(adapterReturning(GYM_AT_SE1))
    const reply = await world.say('my gym is at SE1')
    expect(reply).toMatchObject({
      kind: 'confirm_place',
      text: 'Save "Gym" at SE1 (Southwark)?',
      action: { type: 'save_place', status: 'pending' },
    })
    expect(savedPlaces(world)).toEqual([])
  })

  it('saves the place after Save, located from the postcode map, with its name as an alias', async () => {
    const world = createChatWorld(adapterReturning(GYM_AT_SE1))
    const offer = await world.say('my gym is at SE1')
    const result = await answer(world, offer.messageId, true)
    expect(result.text).toMatch(/^Saved "Gym"/)
    expect(savedPlaces(world)).toMatchObject([
      { label: 'Gym', aliases: ['gym'], postcode: 'SE1', regionId: 'london', lat: 51.498 },
    ])
  })

  it('saves nothing after Cancel', async () => {
    const world = createChatWorld(adapterReturning(GYM_AT_SE1))
    const offer = await world.say('my gym is at SE1')
    expect((await answer(world, offer.messageId, false)).text).toBe(ACTION_DECLINED_REPLY)
    expect(savedPlaces(world)).toEqual([])
  })

  it('keeps a full postcode typed without the LLM, and shows it in the question', async () => {
    const world = createChatWorld(adapterNotConfigured())
    const offer = await world.say('my gym is at sw40aa')
    expect(offer.text).toBe('Save "Gym" at SW4 0AA (Clapham)?')
    await answer(world, offer.messageId, true)
    expect(savedPlaces(world)).toMatchObject([{ label: 'Gym', postcode: 'SW4 0AA' }])
  })

  it('lists a few known postcodes for one it does not know', async () => {
    const world = createChatWorld(adapterReturning(savePlace('gym', 'ZZ9 9ZZ')))
    const reply = await world.say('my gym is at ZZ9 9ZZ')
    expect(reply.kind).toBe('clarification')
    expect(reply.action).toBeNull()
    expect(reply.text).toBe(
      "I don't know ZZ9 9ZZ yet. I can save places at postcodes I know, e.g. SW4, E1, EC2A, BN1, M1, SE1.",
    )
  })

  it('refuses a name already used for one of the places', async () => {
    const world = createChatWorld(adapterReturning(savePlace('office', 'E1')))
    const reply = await world.say('my office is at E1')
    expect(reply.text).toBe('You already have a place called "office". Pick another name.')
    expect(reply.action).toBeNull()
  })

  it('refuses a second gym, and a Save on an older card once the name is taken', async () => {
    const world = createChatWorld(adapterReturning(GYM_AT_SE1))
    const olderOffer = await world.say('my gym is at SE1')
    await saveGym(world)

    expect((await world.say('my gym is at SE1')).text).toContain('already have a place called')
    const late = await answer(world, olderOffer.messageId, true)
    expect(late.text).toContain('already have a place called "Gym"')
    expect(world.deps.repo.getMessage(SAM, olderOffer.messageId)?.action?.status).toBe('declined')
    expect(savedPlaces(world)).toHaveLength(1)
  })

  it('hints how to save a place when asked about one it does not know', async () => {
    const umbrellaAtTheGym = makeIntent({
      kind: 'activity_check',
      activity: 'umbrella',
      placeRef: 'the gym',
      timeRef: 'tomorrow',
    })
    const world = createChatWorld(adapterReturning(umbrellaAtTheGym))
    const reply = await world.say('umbrella at the gym tomorrow?')
    expect(reply.text).toBe(renderUnknownPlace('the gym'))
    expect(reply.text).toContain('tell me "my gym is at SE1"')
  })
})

describe('a place saved from the chat, used by a routine', () => {
  it('resolves "the gym" in a routine, and cannot be deleted until that routine is', async () => {
    const world = createChatWorld(adapterReturning(GYM_AT_SE1, GYM_ROUTINE))
    const placesPanel = createPlaceRepository(world.db)
    const routinesPanel = createRoutineRepository(world.db)
    const gymId = await saveGym(world)

    const offer = await world.say('I cycle from work to the gym every Monday at 18:00')
    expect(offer.text).toContain('Shoreditch → Gym, Mon at 18:00')
    await answer(world, offer.messageId, true)
    const [routine] = routinesSavedFromChat(world)
    expect(routine).toMatchObject({ startPlaceId: 'place-shoreditch', endPlaceId: gymId })
    if (routine === undefined) throw new Error('expected the gym routine')

    const refusal = 'Gym is used by "Cycling commute". Delete that routine first.'
    expect(() => deleteUserPlace(placesPanel, SAM, gymId)).toThrow(refusal)
    routinesPanel.setRoutineActive(SAM, routine.id, false)
    expect(() => deleteUserPlace(placesPanel, SAM, gymId)).toThrow(refusal)

    routinesPanel.deleteRoutine(SAM, routine.id)
    deleteUserPlace(placesPanel, SAM, gymId)
    expect(savedPlaces(world)).toEqual([])
  })
})
