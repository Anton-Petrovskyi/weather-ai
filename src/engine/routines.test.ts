// Specs for the "Your routines" panel: the rows it shows, pause/resume (the engine and the
// Today card only watch active routines), delete with the routine's history, and that another
// user's routine can't be touched. In-memory db, real scenarios, no LLM.
import { describe, expect, it } from 'vitest'
import { toIsoString } from '@/core/time/local-time'
import { feedback, routines, users } from '@/db/schema'
import { RIDE_HOME_ROUTINE_ID, SOCCER_ROUTINE_ID, SWIM_ROUTINE_ID } from '@/db/seed'
import { loadDemoState } from './demo-controls'
import { deleteUserRoutine, listRoutineViews, setUserRoutineActive } from './routines'
import {
  at,
  createEngineWorld,
  type EngineWorld,
  notificationMessages,
  rainOnRideHome,
  storedNotifications,
} from './test-kit'
import { tick } from './tick'
import { saveCustomWeatherAndTick } from './weather-events'

const SAM = 'user-sam'
const ALEX = 'user-alex'
const ALEX_SWIM_ID = 'routine-alex-swim'

function samsRoutines(world: EngineWorld) {
  return listRoutineViews(world.routines, SAM, toIsoString(world.clock.now()))
}

function samsRide(world: EngineWorld) {
  return samsRoutines(world).find((routine) => routine.id === RIDE_HOME_ROUTINE_ID)
}

async function todayRoutineIds(world: EngineWorld): Promise<string[]> {
  return (await loadDemoState(world.demo)).today.map((ride) => ride.routineId)
}

async function evaluatedAt(world: EngineWorld, localTime: string): Promise<number> {
  return (await tick(world.engine, at(localTime))).evaluated
}

function addAlexWithRoutine(world: EngineWorld): void {
  world.db.insert(users).values({ id: ALEX, name: 'Alex' }).run()
  world.db
    .insert(routines)
    .values({
      id: ALEX_SWIM_ID,
      userId: ALEX,
      activityId: 'beach',
      rrule: 'FREQ=WEEKLY;BYDAY=SA;BYHOUR=10;BYMINUTE=0',
      startPlaceId: 'place-brighton-seafront',
      durationMin: 60,
    })
    .run()
}

describe('listRoutineViews', () => {
  it("shows Sam's routines soonest first, his ride home with every detail", () => {
    const world = createEngineWorld(at('2027-06-14T08:00'))
    const views = samsRoutines(world)
    expect(views.map((routine) => routine.id)).toEqual([
      SOCCER_ROUTINE_ID,
      SWIM_ROUTINE_ID,
      RIDE_HOME_ROUTINE_ID,
    ])
    expect(views[2]).toEqual({
      id: RIDE_HOME_ROUTINE_ID,
      name: 'Ride home',
      active: true,
      activity: 'Cycling commute',
      schedule: 'Mon–Fri 17:00',
      duration: '120 min',
      route: 'Work (Shoreditch) → Home (Clapham)',
      next: 'Next: Mon 14 Jun 17:00',
      alerts:
        'Counts as bad: rain chance over 30%, below 2°C, wind over 20 mph · Heads-up if rain is ≥ 60% likely during the trip',
    })
  })

  it('shows the soccer and swim routines at their one place, with their own thresholds', () => {
    const [soccer, swim] = samsRoutines(createEngineWorld(at('2027-06-14T08:00')))
    expect(soccer).toMatchObject({
      name: 'Soccer',
      activity: 'Soccer',
      schedule: 'Mon–Fri 09:00',
      duration: '120 min',
      route: 'Clapham Common',
      next: 'Next: Mon 14 Jun 09:00',
      alerts: expect.stringContaining('rain chance over 50%, below 5°C, wind over 25 mph'),
    })
    expect(swim).toMatchObject({
      name: 'Swimming',
      schedule: 'Mon–Fri 14:00',
      route: 'London Fields Lido',
      alerts: expect.stringContaining('rain chance over 30%, below 18°C, wind over 15 mph'),
    })
  })

  it('moves the next departure past the weekend after Friday’s ride', () => {
    const world = createEngineWorld(at('2027-06-18T18:00'))
    expect(samsRide(world)?.next).toBe('Next: Mon 21 Jun 17:00')
  })
})

describe('setUserRoutineActive', () => {
  it('pausing stops the engine and the Today card watching the ride; resuming brings it back', async () => {
    const world = createEngineWorld(at('2027-06-15T16:00'))

    setUserRoutineActive(world.routines, SAM, RIDE_HOME_ROUTINE_ID, false)
    expect(samsRide(world)).toMatchObject({ active: false, next: null })
    expect(await evaluatedAt(world, '2027-06-15T16:00')).toBe(0)
    expect(await todayRoutineIds(world)).not.toContain(RIDE_HOME_ROUTINE_ID)

    setUserRoutineActive(world.routines, SAM, RIDE_HOME_ROUTINE_ID, true)
    expect(samsRide(world)).toMatchObject({ active: true, next: 'Next: Tue 15 Jun 17:00' })
    expect(await evaluatedAt(world, '2027-06-15T16:00')).toBe(1)
    expect(await todayRoutineIds(world)).toContain(RIDE_HOME_ROUTINE_ID)
  })

  it('lists paused routines after active ones', () => {
    const world = createEngineWorld(at('2027-06-14T08:00'))
    world.db
      .insert(routines)
      .values({
        id: 'routine-morning-ride',
        userId: SAM,
        activityId: 'cycling',
        rrule: 'FREQ=WEEKLY;BYDAY=MO;BYHOUR=8;BYMINUTE=15',
        startPlaceId: 'place-clapham',
        endPlaceId: 'place-shoreditch',
        durationMin: 35,
      })
      .run()

    setUserRoutineActive(world.routines, SAM, 'routine-morning-ride', false)
    expect(samsRoutines(world).map((routine) => routine.id)).toEqual([
      SOCCER_ROUTINE_ID,
      SWIM_ROUTINE_ID,
      RIDE_HOME_ROUTINE_ID,
      'routine-morning-ride',
    ])
  })
})

describe('deleteUserRoutine', () => {
  it('deletes the routine with its past alerts and their feedback', async () => {
    const world = createEngineWorld(at('2027-06-14T16:00'))
    await saveCustomWeatherAndTick(world.demo, rainOnRideHome('2027-06-14'))
    const [warning] = storedNotifications(world)
    if (warning === undefined) throw new Error('expected a warning')
    world.chat.rateNotification({
      userId: SAM,
      notificationId: warning.id,
      rating: 'useful',
      at: toIsoString(world.clock.now()),
    })

    deleteUserRoutine(world.routines, SAM, RIDE_HOME_ROUTINE_ID)

    expect(samsRide(world)).toBeUndefined()
    expect(storedNotifications(world)).toEqual([])
    expect(world.db.select().from(feedback).all()).toEqual([])
    expect(await evaluatedAt(world, '2027-06-14T16:15')).toBe(0)
  })

  it('keeps the warning in the chat thread, as words only', async () => {
    const world = createEngineWorld(at('2027-06-14T16:00'))
    await saveCustomWeatherAndTick(world.demo, rainOnRideHome('2027-06-14'))

    deleteUserRoutine(world.routines, SAM, RIDE_HOME_ROUTINE_ID)

    expect(notificationMessages(world, SAM)).toEqual([
      expect.objectContaining({
        text: expect.stringContaining('Rain likely during your 17:00 ride'),
        notification: {
          notificationId: null,
          activityId: null,
          title: 'Rain on your ride home',
          rating: null,
        },
      }),
    ])
  })
})

describe("another user's routine", () => {
  it('can be neither paused nor deleted by Sam', () => {
    const world = createEngineWorld()
    addAlexWithRoutine(world)

    expect(() => setUserRoutineActive(world.routines, SAM, ALEX_SWIM_ID, false)).toThrow(
      'No routine "routine-alex-swim" in your routines.',
    )
    expect(() => deleteUserRoutine(world.routines, SAM, ALEX_SWIM_ID)).toThrow('No routine')
    expect(listRoutineViews(world.routines, ALEX, toIsoString(world.clock.now()))).toMatchObject([
      { id: ALEX_SWIM_ID, active: true },
    ])
  })

  it('refuses an id that does not exist', () => {
    const world = createEngineWorld()
    expect(() => deleteUserRoutine(world.routines, SAM, 'routine-nope')).toThrow('No routine')
  })
})
