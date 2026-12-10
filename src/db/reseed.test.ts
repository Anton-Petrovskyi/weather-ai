// demo:reset clears and reseeds in place, so a connection opened before the reset still works.
import { describe, expect, it } from 'vitest'
import { adapterReturning, createChatWorld } from '@/chat/test-kit'
import { makeIntent } from '@/core/intent/test-intents'
import { reseed } from './reseed'
import { activities, messages, places, users } from './schema'

const DRIZZLE_OK_FOR_CYCLING = makeIntent({
  kind: 'save_preference',
  activity: 'cycling',
  preference: 'drizzle_ok',
})

describe('reseed', () => {
  it('leaves only the seeded demo world, on the same open connection', async () => {
    const world = createChatWorld(adapterReturning(DRIZZLE_OK_FOR_CYCLING))
    await world.say("I don't mind drizzle on the bike")
    const seededPlaces = world.db.select().from(places).all()

    reseed(world.db)

    expect(world.db.select().from(messages).all()).toEqual([])
    expect(world.db.select().from(users).all()).toHaveLength(1)
    expect(world.db.select().from(places).all()).toEqual(seededPlaces)
    // The three built-ins plus Sam's own Soccer and Swimming.
    expect(world.db.select().from(activities).all()).toHaveLength(5)
    const reply = await world.say("I don't mind drizzle on the bike")
    expect(reply.kind).toBe('preference_saved')
  })
})
