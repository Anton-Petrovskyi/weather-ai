// Specs for the demo controls, driven as the panel and the calendar drive them: time travel,
// removing a scenario, the Today card's status and reset (the clears: demo-clears.test.ts).
// In-memory db, real scenarios, no LLM.
import { describe, expect, it } from 'vitest'
import { toIsoString } from '@/core/time/local-time'
import { RIDE_HOME_ROUTINE_ID } from '@/db/seed'
import type { DemoState } from '@/lib/proactive-types'
import type { Clock } from '@/providers/clock/clock'
import { DEMO_START } from '@/providers/clock/simulated-clock'
import { clearDemoWeather } from './demo-clears'
import {
  advanceDemoClock,
  jumpDemoClock,
  loadDemoState,
  removeDemoScenario,
  resetDemoWorld,
  setDemoScenarios,
} from './demo-controls'
import { at, createEngineWorld, rainOnRideHome, storedNotifications } from './test-kit'
import { saveCustomWeatherAndTick } from './weather-events'

describe('the Today card', () => {
  it('lists every routine today, soonest first, with its place', async () => {
    const world = createEngineWorld(at('2027-06-15T08:00'))
    expect((await loadDemoState(world.demo)).today).toMatchObject([
      { label: 'Soccer · Clapham Common', departTime: '09:00', status: 'watching' },
      { label: 'Swimming · London Fields Lido', departTime: '14:00', status: 'watching' },
      { label: 'Ride home · Shoreditch → Clapham', departTime: '17:00', status: 'watching' },
    ])
  })

  it('goes watching → heads-up sent → all clear → done through Tuesday', async () => {
    const world = createEngineWorld(at('2027-06-15T14:00'))
    const rideOf = (state: DemoState) =>
      state.today.find((routine) => routine.routineId === RIDE_HOME_ROUTINE_ID)

    expect(rideOf(await loadDemoState(world.demo))).toMatchObject({
      label: 'Ride home · Shoreditch → Clapham',
      departTime: '17:00',
      status: 'watching',
    })
    const warned = await advanceDemoClock(world.demo, 120)
    expect(rideOf(warned)).toMatchObject({
      status: 'heads_up_sent',
      detail: expect.stringContaining('Rain likely during the ride'),
    })
    await removeDemoScenario(world.demo, 'commute-rain')
    expect(rideOf(await loadDemoState(world.demo))?.status).toBe('all_clear')
    const departed = await advanceDemoClock(world.demo, 120)
    expect(rideOf(departed)).toMatchObject({ status: 'done', detail: 'Set off at 17:00' })
  })

  it('is empty on Saturday: no routines', async () => {
    const world = createEngineWorld(at('2027-06-19T10:00'))
    expect((await loadDemoState(world.demo)).today).toEqual([])
  })
})

describe('time travel', () => {
  it('advances the clock and ticks every crossed quarter hour', async () => {
    const world = createEngineWorld(at('2027-06-15T14:00'))
    const state = await advanceDemoClock(world.demo, 120)
    expect(state.now).toBe('2027-06-15T16:00:00+01:00')
    expect(state.lastTick).toMatchObject({ ticks: 8, sent: 1, at: '2027-06-15T16:00:00+01:00' })
  })

  it('jumps to a local time and runs one tick there', async () => {
    const world = createEngineWorld()
    const state = await jumpDemoClock(world.demo, '2027-06-15T16:00')
    expect(state.now).toBe('2027-06-15T16:00:00+01:00')
    expect(state.lastTick).toMatchObject({ ticks: 1, sent: 1 })
  })

  it('refuses to jump back in time and leaves the clock where it was', async () => {
    const world = createEngineWorld(at('2027-06-15T16:00'))
    await expect(jumpDemoClock(world.demo, '2027-06-15T15:00')).rejects.toThrow(
      'Reset the demo to go back in time.',
    )
    expect((await loadDemoState(world.demo)).now).toBe('2027-06-15T16:00:00+01:00')
  })
})

describe('setDemoScenarios', () => {
  it('turns the commute rain off, so Tuesday stays quiet', async () => {
    const world = createEngineWorld(at('2027-06-15T14:00'))
    const state = await setDemoScenarios(world.demo, ['flip-flop', 'no-such-scenario'])
    expect(state.activeScenarioIds).toEqual(['flip-flop'])
    expect((await advanceDemoClock(world.demo, 225)).lastTick?.sent).toBe(0)
  })
})

describe('removeDemoScenario', () => {
  it('takes commute-rain off the calendar and ticks, so Tuesday stays quiet', async () => {
    const world = createEngineWorld(at('2027-06-15T16:00'))
    const state = await removeDemoScenario(world.demo, 'commute-rain')
    expect(state.activeScenarioIds).toEqual(['flip-flop'])
    expect(state.lastTick).toMatchObject({ ticks: 1, sent: 0 })
  })
})

describe('resetDemoWorld', () => {
  it('clears notifications, rewinds the clock and restores the default weather', async () => {
    const world = createEngineWorld(at('2027-06-15T14:00'))
    await clearDemoWeather(world.demo)
    await saveCustomWeatherAndTick(world.demo, rainOnRideHome('2027-06-15'))
    await advanceDemoClock(world.demo, 120)

    const state = await resetDemoWorld(world.demo)
    expect(storedNotifications(world)).toEqual([])
    expect(state).toMatchObject({ now: toIsoString(DEMO_START), lastTick: null })
    expect(state.activeScenarioIds).toEqual(['commute-rain', 'flip-flop'])
    expect(world.demo.readWeatherState().customWeather.map((event) => event.id)).toContain(
      'cw-thu-afternoon-gale-1',
    )
  })

  it('touches nothing when the clock cannot be set (CLOCK=system)', async () => {
    const world = createEngineWorld(at('2027-06-14T16:00'))
    await saveCustomWeatherAndTick(world.demo, rainOnRideHome('2027-06-14'))
    const systemClock: Clock = { now: () => world.clock.now() }

    await expect(resetDemoWorld({ ...world.demo, clock: systemClock })).rejects.toThrow(
      'Time travel needs the simulated clock',
    )
    expect(storedNotifications(world)).toHaveLength(1)
    expect(world.demo.readWeatherState().customWeather.map((event) => event.from)).toContain(
      '2027-06-14T17:00',
    )
  })
})
