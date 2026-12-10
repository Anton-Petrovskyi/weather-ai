// End-to-end story of Sam's ride home (Shoreditch → Clapham, weekdays 17:00–19:00) through the
// DB-backed engine, driven like the demo panel: runTicksBetween ticks at every 15-minute step,
// with the real scenarios, the simulated clock and an in-memory SQLite. No LLM.
import { describe, expect, it } from 'vitest'
import { DEMO_USER_ID, RIDE_HOME_ROUTINE_ID } from '@/db/seed'
import { runTicksBetween } from '@/engine/run-ticks'
import {
  at,
  chatNotificationKinds,
  createEngineWorld,
  notificationMessages,
  sentLines,
  storedNotifications,
  traceOf,
} from '@/engine/test-kit'
import { tick } from '@/engine/tick'

const MONDAY = '2027-06-14'
const TUESDAY_COMMUTE_RAIN = '2027-06-15'
const WEDNESDAY_FLIP_FLOP = '2027-06-16'
const SATURDAY = '2027-06-19'

async function rideAfternoon(date: string, until = '19:00') {
  const world = createEngineWorld(at(`${date}T14:00`))
  const summary = await runTicksBetween(world.engine, at(`${date}T14:00`), at(`${date}T${until}`))
  return { world, summary, trace: traceOf(summary) }
}

describe("Sam's ride home, end to end (scenarios → engine tick → notifications table → chat)", () => {
  it('warns exactly once on Tuesday when the 15:00 forecast brings rain for the ride', async () => {
    const { world, summary, trace } = await rideAfternoon(TUESDAY_COMMUTE_RAIN)
    expect(sentLines(summary), trace).toEqual(['16:00 sent warn'])
    expect(storedNotifications(world).map((row) => row.dedupKey)).toEqual([
      `${DEMO_USER_ID}:${RIDE_HOME_ROUTINE_ID}:${TUESDAY_COMMUTE_RAIN}:warn`,
    ])
  })

  it('puts the warning in the chat thread with the template text, at the simulated time', async () => {
    const { world } = await rideAfternoon(TUESDAY_COMMUTE_RAIN)
    const [warning] = storedNotifications(world)
    expect(notificationMessages(world, DEMO_USER_ID)).toEqual([
      expect.objectContaining({
        role: 'assistant',
        kind: 'notification',
        text: expect.stringContaining(
          'Rain likely during your 17:00 ride Shoreditch → Clapham (~90%).',
        ),
        createdAt: '2027-06-15T16:00:00+01:00',
        notification: {
          notificationId: warning?.id,
          activityId: 'cycling',
          title: 'Rain on your ride home',
          rating: null,
        },
      }),
    ])
  })

  it('inserts no row and no chat message when the same tick runs again', async () => {
    const { world } = await rideAfternoon(TUESDAY_COMMUTE_RAIN)
    const again = await tick(world.engine, at(`${TUESDAY_COMMUTE_RAIN}T16:00`))
    expect(again.sent).toBe(0)
    expect(storedNotifications(world)).toHaveLength(1)
    expect(notificationMessages(world, DEMO_USER_ID)).toHaveLength(1)
  })

  it('handles the Wednesday flip-flop: warn → all-clear → one update → silence', async () => {
    const { world, summary, trace } = await rideAfternoon(WEDNESDAY_FLIP_FLOP, '23:45')
    expect(sentLines(summary), trace).toEqual([
      '16:00 sent warn',
      '16:15 sent all_clear',
      '16:30 sent update',
    ])
    expect(chatNotificationKinds(world, DEMO_USER_ID)).toEqual(['warn', 'all_clear', 'update'])
  })

  it('stays silent on a dry Monday', async () => {
    const { summary, trace } = await rideAfternoon(MONDAY)
    expect(summary.sent, trace).toBe(0)
    expect(summary.decisions.length).toBeGreaterThan(0)
  })

  it('evaluates nothing on Saturday: there is no ride', async () => {
    const { world, summary } = await rideAfternoon(SATURDAY, '23:45')
    expect(summary.decisions).toEqual([])
    expect(storedNotifications(world)).toEqual([])
  })
})
