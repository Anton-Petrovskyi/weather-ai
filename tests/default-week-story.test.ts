// End-to-end story of the default demo week (what Reset gives) with the 20–60 min lead window:
// Monday stays quiet; on Thursday the squall warns the 14:00 swim at 13:00 and the default rain
// event warns the 17:00 ride at 16:00 (two warnings: exactly the daily cap), and deleting that
// event in the calendar sends the all-clear at once; the Friday showers warn the 09:00 soccer at
// 08:00. Tuesday and Wednesday are in commute-story.test.ts. No LLM.
import { describe, expect, it } from 'vitest'
import { DEMO_USER_ID, RIDE_HOME_ROUTINE_ID, SOCCER_ROUTINE_ID, SWIM_ROUTINE_ID } from '@/db/seed'
import { runTicksBetween } from '@/engine/run-ticks'
import {
  at,
  createEngineWorld,
  notificationMessages,
  sentLines,
  storedNotifications,
  traceOf,
} from '@/engine/test-kit'
import { deleteCustomWeatherAndTick } from '@/engine/weather-events'

async function ticksOn(date: string, from: string, to: string) {
  const world = createEngineWorld(at(`${date}T${from}`))
  const summary = await runTicksBetween(world.engine, at(`${date}T${from}`), at(`${date}T${to}`))
  world.clock.set(at(`${date}T${to}`))
  return { world, summary, trace: traceOf(summary) }
}

/** Whole days of 15-minute ticks: ~2 s alone, more when the suite runs files in parallel. */
const WHOLE_DAY_TIMEOUT_MS = 20_000

describe('the default demo week', { timeout: WHOLE_DAY_TIMEOUT_MS }, () => {
  it('sends nothing on Monday: the clouds are cool but dry', async () => {
    const { summary, trace } = await ticksOn('2027-06-14', '08:00', '19:00')
    expect(sentLines(summary), trace).toEqual([])
  })

  it('warns the Thursday swim at 13:00 and the ride home at 16:00: the daily cap of two', async () => {
    const { world, summary, trace } = await ticksOn('2027-06-17', '07:00', '16:00')
    expect(sentLines(summary), trace).toEqual(['13:00 sent warn', '16:00 sent warn'])
    expect(storedNotifications(world).map((row) => row.routineId)).toEqual([
      SWIM_ROUTINE_ID,
      RIDE_HOME_ROUTINE_ID,
    ])
  })

  it('sends the ride all-clear as soon as the Thursday rain event is deleted', async () => {
    const { world } = await ticksOn('2027-06-17', '15:45', '16:00')
    const state = await deleteCustomWeatherAndTick(world.demo, 'cw-thu-rain-on-ride-home-1')
    expect(state.lastTick && sentLines(state.lastTick)).toEqual(['16:00 sent all_clear'])
  })

  it('warns the Friday soccer at 08:00, an hour ahead of the showers', async () => {
    const { world, summary, trace } = await ticksOn('2027-06-18', '07:00', '09:00')
    expect(sentLines(summary), trace).toEqual(['08:00 sent warn'])
    expect(notificationMessages(world, DEMO_USER_ID)).toMatchObject([
      { kind: 'notification', notification: { title: 'Rain during your soccer' } },
    ])
    expect(storedNotifications(world)[0]?.routineId).toBe(SOCCER_ROUTINE_ID)
  })
})
