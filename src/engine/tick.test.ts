// Specs for one engine tick against the real (in-memory) database: the daily cap shared by all
// of a user's routines, concurrent ticks for the same instant, and the cap's day when the
// look-ahead crosses midnight. Real scenarios and presets, no LLM.
import { describe, expect, it } from 'vitest'
import { routines } from '@/db/schema'
import { DEMO_USER_ID } from '@/db/seed'
import { advanceDemoClock } from './demo-controls'
import {
  at,
  createEngineWorld,
  type EngineWorld,
  rainOnRideHome,
  sentLines,
  storedNotifications,
} from './test-kit'
import { tick } from './tick'
import { saveCustomWeatherAndTick } from './weather-events'

const SAM = DEMO_USER_ID
const EVERY_NIGHT_AT_0030 = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA,SU;BYHOUR=0;BYMINUTE=30'

/** Adds a cycling routine for Sam, Shoreditch → Clapham, like one accepted in chat. */
function addRide(world: EngineWorld, id: string, rrule: string): void {
  world.db
    .insert(routines)
    .values({
      id,
      userId: SAM,
      activityId: 'cycling',
      name: id,
      rrule,
      startPlaceId: 'place-shoreditch',
      endPlaceId: 'place-clapham',
      durationMin: 35,
    })
    .run()
}

describe('tick', () => {
  it('sends at most two warnings a day across routines: the third rainy ride is capped', async () => {
    const world = createEngineWorld(at('2027-06-14T16:00'))
    addRide(world, 'ride-1645', 'FREQ=WEEKLY;BYDAY=MO;BYHOUR=16;BYMINUTE=45')
    addRide(world, 'ride-1715', 'FREQ=WEEKLY;BYDAY=MO;BYHOUR=17;BYMINUTE=15')

    const saved = await saveCustomWeatherAndTick(world.demo, rainOnRideHome('2027-06-14'))
    const later = await advanceDemoClock(world.demo, 15)

    expect(saved.lastTick && sentLines(saved.lastTick)).toEqual([
      '16:00 sent warn',
      '16:00 sent warn',
    ])
    expect(later.lastTick?.decisions).toContainEqual(
      expect.objectContaining({ decision: expect.stringMatching(/^skip \(allowed\)/) }),
    )
    expect(storedNotifications(world).filter((row) => row.kind === 'warn')).toHaveLength(2)
  })

  it('stores exactly one row when two ticks run for the same instant at once', async () => {
    const world = createEngineWorld(at('2027-06-15T16:00'))
    const [first, second] = await Promise.all([
      tick(world.engine, at('2027-06-15T16:00')),
      tick(world.engine, at('2027-06-15T16:00')),
    ])
    expect((first?.sent ?? 0) + (second?.sent ?? 0)).toBe(1)
    expect(storedNotifications(world)).toHaveLength(1)
  })

  it('counts the cap on the day of sending when a 00:30 ride is due after midnight', async () => {
    const world = createEngineWorld(at('2027-06-14T23:30'))
    addRide(world, 'late-ride', EVERY_NIGHT_AT_0030)
    const askedDates: string[] = []
    const countWarnings = world.engine.repo.warningsSentToday
    world.engine.repo.warningsSentToday = (userId, localDate) => {
      askedDates.push(localDate)
      return countWarnings(userId, localDate)
    }

    const result = await tick(world.engine, at('2027-06-14T23:30'))

    expect(result.decisions.map((line) => line.routineLabel)).toEqual([
      expect.stringMatching(/^late-ride/),
    ])
    expect(askedDates).toEqual(['2027-06-14'])
  })
})

describe('warningsSentToday', () => {
  it("counts a warning sent at 23:15 for a 00:30 ride on the sending day, not the ride's", () => {
    const world = createEngineWorld()
    addRide(world, 'late-ride', EVERY_NIGHT_AT_0030)
    world.engine.repo.insertNotificationIfNew({
      id: 'late-warning',
      userId: SAM,
      routineId: 'late-ride',
      activityId: 'cycling',
      occurrenceDate: '2027-06-15',
      kind: 'warn',
      dedupKey: `${SAM}:late-ride:2027-06-15:warn`,
      title: 'Rain on your late ride',
      body: 'Rain likely during your 00:30 ride',
      risk: 0.8,
      rainStartsAt: undefined,
      createdAt: '2027-06-14T23:15:00+01:00',
    })

    expect(world.engine.repo.warningsSentToday(SAM, '2027-06-14')).toBe(1)
    expect(world.engine.repo.warningsSentToday(SAM, '2027-06-15')).toBe(0)
  })
})
