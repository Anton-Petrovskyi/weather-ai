// Specs for the Demo panel's "Start from scratch" clears (weather, routines, places), that
// Reset brings everything back, and the demo story they are for: from nothing, add a place, a
// routine and rain, and a warning arrives. In-memory db, real scenarios, no LLM.
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { activities, feedback, places, routines, userActivitySettings } from '@/db/schema'
import {
  DEMO_USER_ID,
  SEEDED_ROUTINE_IDS,
  SOCCER_ACTIVITY_ID,
  SWIM_ROUTINE_ID,
  SWIMMING_ACTIVITY_ID,
} from '@/db/seed'
import { POSTCODE_MAP } from '@/providers/places/postcode-map'
import { defaultDemoState } from '@/providers/weather/demo-state'
import { clearDemoPlaces, clearDemoRoutines, clearDemoWeather } from './demo-clears'
import { jumpDemoClock, resetDemoWorld, runDemoTick } from './demo-controls'
import { addUserPlace } from './places'
import {
  at,
  createEngineWorld,
  type EngineWorld,
  rainOnRideHome,
  sentLines,
  storedNotifications,
} from './test-kit'
import { saveCustomWeatherAndTick } from './weather-events'
import { loadWeatherWeek } from './weather-week'

const SAM = DEMO_USER_ID
const RAISED_WARN_AT = 0.8
const GYM_RIDE_ID = 'routine-gym-ride'

function clearRoutines(world: EngineWorld) {
  return clearDemoRoutines(world.demo, world.routines, SAM)
}

function clearPlaces(world: EngineWorld) {
  return clearDemoPlaces(world.demo, world.places, SAM)
}

async function clearEverything(world: EngineWorld): Promise<void> {
  await clearDemoWeather(world.demo)
  await clearRoutines(world)
  await clearPlaces(world)
}

function addGym(world: EngineWorld): string {
  addUserPlace(world.places, SAM, { name: 'Gym', postcode: 'SE1' }, POSTCODE_MAP)
  const gym = world.places.userPlaces(SAM).find((place) => place.label === 'Gym')
  if (gym === undefined) throw new Error('expected the gym in Sam’s places')
  return gym.id
}

/** Sam cycles home from the gym, Mon–Fri 17:00, like a routine saved from the chat. */
function addRideHomeFromGym(world: EngineWorld, gymId: string): void {
  world.db
    .insert(routines)
    .values({
      id: GYM_RIDE_ID,
      userId: SAM,
      activityId: 'cycling',
      name: 'Gym ride home',
      rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=17;BYMINUTE=0',
      startPlaceId: gymId,
      endPlaceId: 'place-clapham',
      durationMin: 120,
    })
    .run()
}

function raiseCyclingWarnLevel(world: EngineWorld): void {
  world.db
    .insert(userActivitySettings)
    .values({ userId: SAM, activityId: 'cycling', overrides: {}, warnAt: RAISED_WARN_AT })
    .run()
}

function samsRoutineIds(world: EngineWorld): string[] {
  return world.routines.userRoutines(SAM).map((routine) => routine.id)
}

function samsPlaceLabels(world: EngineWorld): string[] {
  return world.places.userPlaces(SAM).map((place) => place.label)
}

describe('clearDemoWeather', () => {
  it('leaves every region sunny all week, runs a tick and counts what it cleared', async () => {
    const world = createEngineWorld(at('2027-06-14T08:00'))
    const { customWeather, activeScenarioIds } = world.demo.readWeatherState()
    const { state, outcome } = await clearDemoWeather(world.demo)
    expect(outcome).toEqual({
      cleared: 'weather',
      events: customWeather.length,
      scenarios: activeScenarioIds.length,
    })
    expect(state.activeScenarioIds).toEqual([])
    expect(state.lastTick).toMatchObject({ ticks: 1 })
    for (const regionId of ['london', 'brighton'] as const) {
      const view = loadWeatherWeek(world, SAM, { regionId, weekStart: '2027-06-14' })
      expect(view.events).toEqual([])
      expect(view.upcoming).toEqual([])
      expect(view.scenarios).toEqual([])
      expect(view.hours.every((hour) => hour.rainProb <= 0.05 && hour.tempC < 25)).toBe(true)
    }
  })

  it('sends the all-clear for a warning it takes back', async () => {
    const world = createEngineWorld(at('2027-06-15T16:00'))
    await runDemoTick(world.demo)
    expect(storedNotifications(world).map((row) => row.kind)).toEqual(['warn'])
    const { state } = await clearDemoWeather(world.demo)
    expect(state.lastTick && sentLines(state.lastTick)).toEqual(['16:00 sent all_clear'])
  })
})

describe('clearDemoRoutines', () => {
  it('removes every routine, active and paused, with its notifications and feedback', async () => {
    const world = createEngineWorld(at('2027-06-15T16:00'))
    await runDemoTick(world.demo)
    const [warning] = storedNotifications(world)
    if (warning === undefined) throw new Error('expected the Tuesday ride-home warning')
    world.chat.rateNotification({
      userId: SAM,
      notificationId: warning.id,
      rating: 'useful',
      at: '2027-06-15T16:05:00+01:00',
    })
    world.routines.setRoutineActive(SAM, SWIM_ROUTINE_ID, false)

    const { state, outcome } = await clearRoutines(world)

    expect(outcome).toEqual({ cleared: 'routines', routines: SEEDED_ROUTINE_IDS.length })
    expect(samsRoutineIds(world)).toEqual([])
    expect(storedNotifications(world)).toEqual([])
    expect(world.db.select().from(feedback).all()).toEqual([])
    expect(state.today).toEqual([])
    expect(state.lastTick).toMatchObject({ ticks: 1, sent: 0 })
  })

  it('keeps the custom activities and warn levels: they are preferences, not routines', async () => {
    const world = createEngineWorld()
    raiseCyclingWarnLevel(world)
    await clearRoutines(world)

    const activityIds = world.db.select({ id: activities.id }).from(activities).all()
    expect(activityIds.map((row) => row.id)).toEqual(
      expect.arrayContaining([SOCCER_ACTIVITY_ID, SWIMMING_ACTIVITY_ID]),
    )
    const settings = world.db
      .select()
      .from(userActivitySettings)
      .where(eq(userActivitySettings.userId, SAM))
      .all()
    expect(settings).toMatchObject([{ activityId: 'cycling', warnAt: RAISED_WARN_AT }])
  })
})

describe('clearDemoPlaces', () => {
  it('keeps home, work and the places routines use, removes the rest and says what it kept', async () => {
    const world = createEngineWorld()
    const publicBefore = world.places.publicPlaces(SAM)
    addGym(world)

    const { outcome } = await clearPlaces(world)

    expect(outcome).toEqual({
      cleared: 'places',
      places: 1,
      kept: [
        { label: 'Clapham Common', usedBy: ['Soccer'] },
        { label: 'London Fields Lido', usedBy: ['Swimming'] },
      ],
    })
    expect(samsPlaceLabels(world)).toEqual([
      'Clapham',
      'Shoreditch',
      'Clapham Common',
      'London Fields Lido',
    ])
    expect(world.places.publicPlaces(SAM)).toEqual(publicBefore)
  })

  it('removes every saved place but home and work once the routines are cleared', async () => {
    const world = createEngineWorld()
    const publicCount = world.places.publicPlaces(SAM).length
    addGym(world)
    await clearRoutines(world)

    const { outcome } = await clearPlaces(world)

    expect(outcome).toEqual({ cleared: 'places', places: 3, kept: [] })
    expect(world.places.userPlaces(SAM).map((place) => place.kind)).toEqual(['home', 'work'])
    expect(world.db.select().from(places).all()).toHaveLength(publicCount + 2)
  })
})

describe('resetDemoWorld after starting from scratch', () => {
  it('brings the routines, places and default weather back', async () => {
    const world = createEngineWorld()
    await clearEverything(world)

    await resetDemoWorld(world.demo)

    expect(samsRoutineIds(world).sort()).toEqual([...SEEDED_ROUTINE_IDS].sort())
    expect(samsPlaceLabels(world)).toEqual([
      'Clapham',
      'Shoreditch',
      'Clapham Common',
      'London Fields Lido',
    ])
    expect(world.demo.readWeatherState()).toEqual(defaultDemoState(world.demo.fileScenarios))
  })
})

describe('a demo from scratch', () => {
  it('warns about rain on a routine added to a place added after clearing everything', async () => {
    const world = createEngineWorld(at('2027-06-14T08:00'))
    await clearEverything(world)
    expect(samsRoutineIds(world)).toEqual([])

    addRideHomeFromGym(world, addGym(world))
    await saveCustomWeatherAndTick(world.demo, rainOnRideHome('2027-06-14'))
    const state = await jumpDemoClock(world.demo, '2027-06-14T16:00')

    expect(state.lastTick && sentLines(state.lastTick)).toEqual(['16:00 sent warn'])
    expect(storedNotifications(world)).toMatchObject([{ routineId: GYM_RIDE_ID, kind: 'warn' }])
    expect(state.today).toMatchObject([{ routineId: GYM_RIDE_ID, status: 'heads_up_sent' }])
  })
})
