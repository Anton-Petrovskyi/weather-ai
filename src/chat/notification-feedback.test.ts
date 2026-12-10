// Specs for 👍 Useful / 👎 Not needed on a notification bubble: two "Not needed" for cycling
// raise the warn level by 0.1 (capped at 0.9), the assistant says so in the chat thread, and
// the engine then honours the new level.
import { describe, expect, it } from 'vitest'
import type { FeedbackRating } from '@/core/intent/schema'
import { DEMO_USER_ID, RIDE_HOME_ROUTINE_ID } from '@/db/seed'
import {
  at,
  chatThread,
  createEngineWorld,
  type EngineWorld,
  rainOnRideHome,
} from '@/engine/test-kit'
import { saveCustomWeatherAndTick } from '@/engine/weather-events'
import { rateFromButton } from './notification-feedback'

const SAM = DEMO_USER_ID
const SEVENTY_PERCENT_NOTICE = "Got it — I'll only warn you about cycling when rain is 70%+ likely."

/** Delivers one warning a day from 1 June, like past rainy rides; returns their ids. */
function deliverWarnings(world: EngineWorld, count: number): string[] {
  return Array.from({ length: count }, (_, index) => {
    const date = `2027-06-${String(1 + index).padStart(2, '0')}`
    const notification = {
      id: `notification-${index}`,
      userId: SAM,
      routineId: RIDE_HOME_ROUTINE_ID,
      activityId: 'cycling',
      occurrenceDate: date,
      kind: 'warn' as const,
      dedupKey: `${SAM}:${RIDE_HOME_ROUTINE_ID}:${date}:warn`,
      title: 'Rain on your ride home',
      body: 'Rain from 17:45 (~70%)',
      risk: 0.7,
      rainStartsAt: undefined,
      createdAt: `${date}T16:00:00+01:00`,
    }
    world.engine.repo.insertNotificationIfNew(notification)
    world.engine.repo.deliverToChat(notification)
    return notification.id
  })
}

function rate(world: EngineWorld, notificationId: string, rating: FeedbackRating = 'not_needed') {
  const deps = { clock: world.clock, repo: world.chat }
  return rateFromButton(deps, { userId: SAM, notificationId, rating })
}

function warnAtForCycling(world: EngineWorld): number {
  const [rideHome] = world.engine.repo.activeRoutines()
  if (!rideHome) throw new Error('Sam has no ride home')
  return world.engine.repo.routineContext(rideHome).warnAt
}

describe('rating a notification from its buttons', () => {
  it('raises cycling to 70% after two "Not needed" and says so in the chat', () => {
    const world = createEngineWorld()
    const [first = '', second = ''] = deliverWarnings(world, 2)

    expect(rate(world, first).notice).toBeNull()
    const result = rate(world, second)

    expect(result.notice).toMatchObject({
      kind: 'warn_level_changed',
      text: SEVENTY_PERCENT_NOTICE,
    })
    expect(warnAtForCycling(world)).toBe(0.7)
    expect(chatThread(world, SAM).at(-1)).toMatchObject({
      role: 'assistant',
      kind: 'warn_level_changed',
      text: SEVENTY_PERCENT_NOTICE,
    })
  })

  it('shows the rating on the notification message', () => {
    const world = createEngineWorld()
    const [only = ''] = deliverWarnings(world, 1)
    rate(world, only, 'useful')
    expect(chatThread(world, SAM)[0]?.notification?.rating).toBe('useful')
  })

  it('needs two more "Not needed" for the next raise', () => {
    const world = createEngineWorld()
    const notices = deliverWarnings(world, 4).map((id) => rate(world, id).notice?.text ?? null)
    expect(notices).toEqual([null, SEVENTY_PERCENT_NOTICE, null, expect.stringMatching(/80%\+/)])
    expect(warnAtForCycling(world)).toBe(0.8)
  })

  it('stops raising at 90%', () => {
    const world = createEngineWorld()
    const notices = deliverWarnings(world, 8).map((id) => rate(world, id).notice)
    expect(notices.filter((notice) => notice !== null)).toHaveLength(3)
    expect(warnAtForCycling(world)).toBe(0.9)
  })

  it('keeps one rating per notification and does not count the same "Not needed" twice', () => {
    const world = createEngineWorld()
    const [only = ''] = deliverWarnings(world, 1)
    rate(world, only, 'useful')
    rate(world, only)
    const again = rate(world, only)
    expect(again).toEqual({ rating: 'not_needed', notice: null })
    expect(warnAtForCycling(world)).toBe(0.6)
  })

  it('counts a "Not needed" once when it is flipped to "Useful" and back', () => {
    const world = createEngineWorld()
    const [first = '', second = ''] = deliverWarnings(world, 2)
    rate(world, first)
    rate(world, first, 'useful')

    expect(rate(world, first).notice).toBeNull()
    expect(warnAtForCycling(world)).toBe(0.6)
    expect(rate(world, second).notice?.text).toBe(SEVENTY_PERCENT_NOTICE)
  })

  it('leaves the warn level alone for "Useful"', () => {
    const world = createEngineWorld()
    for (const id of deliverWarnings(world, 2)) rate(world, id, 'useful')
    expect(warnAtForCycling(world)).toBe(0.6)
  })

  it('sends nothing on an 85% rain day once the level is at 90%', async () => {
    const world = createEngineWorld(at('2027-06-14T16:00'))
    for (const id of deliverWarnings(world, 6)) rate(world, id)
    expect(warnAtForCycling(world)).toBe(0.9)

    const state = await saveCustomWeatherAndTick(world.demo, rainOnRideHome('2027-06-14'))
    expect(state.lastTick?.sent).toBe(0)
    expect(state.lastTick?.decisions[0]?.decision).toMatch(/^skip \(material\)/)
  })
})
