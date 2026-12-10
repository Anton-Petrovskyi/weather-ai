// End-to-end story of the weather editor: on a fair-weather Thursday (all weather cleared), Sam
// draws Rain over his 17:00 ride home in London; saving ticks, so the warning comes at once. He
// moves it away (or deletes it); that save ticks too and sends the all-clear. In-memory db,
// simulated clock, demo controls and editor writes as the server calls them.
import { describe, expect, it } from 'vitest'
import { DEMO_USER_ID, SOCCER_ROUTINE_ID } from '@/db/seed'
import {
  advanceDemoClock,
  jumpDemoClock,
  loadDemoState,
  resetDemoWorld,
} from '@/engine/demo-controls'
import {
  at,
  chatNotificationKinds,
  clearWeather,
  createEngineWorld,
  sentLines,
  storedNotifications,
  traceOf,
} from '@/engine/test-kit'
import {
  deleteCustomWeatherAndTick,
  saveCustomWeather,
  saveCustomWeatherAndTick,
} from '@/engine/weather-events'
import { presetFields } from '@/lib/weather-presets'

const THURSDAY_RAIN = {
  regionId: 'london',
  from: '2027-06-17T17:00',
  to: '2027-06-17T19:00',
  set: presetFields('rain'),
}

/** Thursday 16:00, all weather cleared: an hour before the ride home. */
function fairThursdayAt4pm() {
  const world = createEngineWorld(at('2027-06-17T16:00'))
  clearWeather(world)
  return world
}

function sentBy(state: Awaited<ReturnType<typeof loadDemoState>>): string[] {
  return state.lastTick ? sentLines(state.lastTick) : []
}

describe('custom weather drives the proactive engine', () => {
  it('warns as soon as Rain over Thursday’s ride home is saved, with no extra tick', async () => {
    const world = fairThursdayAt4pm()
    const state = await saveCustomWeatherAndTick(world.demo, THURSDAY_RAIN)
    expect(sentBy(state), state.lastTick ? traceOf(state.lastTick) : '').toEqual([
      '16:00 sent warn',
    ])
  })

  it('sends the all-clear as soon as the event is moved away to 21:00–22:00', async () => {
    const world = fairThursdayAt4pm()
    await saveCustomWeatherAndTick(world.demo, THURSDAY_RAIN)
    const [event] = world.demo.readWeatherState().customWeather
    const moved = {
      ...THURSDAY_RAIN,
      id: event?.id,
      from: '2027-06-17T21:00',
      to: '2027-06-17T22:00',
    }
    const state = await saveCustomWeatherAndTick(world.demo, moved)
    expect(sentBy(state)).toEqual(['16:00 sent all_clear'])
    expect(world.demo.readWeatherState().customWeather).toMatchObject([
      { id: event?.id, from: '2027-06-17T21:00' },
    ])
    expect(chatNotificationKinds(world, DEMO_USER_ID)).toEqual(['warn', 'all_clear'])
  })

  it('sends the all-clear as soon as the event is deleted', async () => {
    const world = fairThursdayAt4pm()
    await saveCustomWeatherAndTick(world.demo, THURSDAY_RAIN)
    const [event] = world.demo.readWeatherState().customWeather
    const state = await deleteCustomWeatherAndTick(world.demo, event?.id ?? '')
    expect(sentBy(state)).toEqual(['16:00 sent all_clear'])
  })

  it('warns for a 15-minute shower inside the ride: it makes the whole 17:00 hour rainy', async () => {
    const world = fairThursdayAt4pm()
    const shower = { ...THURSDAY_RAIN, from: '2027-06-17T17:15', to: '2027-06-17T17:30' }
    expect(sentBy(await saveCustomWeatherAndTick(world.demo, shower))).toEqual(['16:00 sent warn'])
  })

  it('stays silent on the same Thursday without the event', async () => {
    const world = createEngineWorld(at('2027-06-17T14:00'))
    clearWeather(world)
    expect((await advanceDemoClock(world.demo, 225)).lastTick?.sent).toBe(0)
  })
})

const THURSDAY_MORNING_RAIN = {
  regionId: 'london',
  from: '2027-06-17T08:00',
  to: '2027-06-17T12:00',
  set: presetFields('rain'),
}

describe('custom weather over Sam’s morning soccer', () => {
  async function thursdayMorningWithRain() {
    const world = createEngineWorld(at('2027-06-17T06:00'))
    clearWeather(world)
    saveCustomWeather(world.demo, THURSDAY_MORNING_RAIN)
    return world
  }

  it('warns about soccer once, an hour ahead, and stays silent for the dry swim and ride', async () => {
    const world = await thursdayMorningWithRain()
    const state = await advanceDemoClock(world.demo, 14 * 60)
    expect(
      state.lastTick && sentLines(state.lastTick),
      state.lastTick ? traceOf(state.lastTick) : '',
    ).toEqual(['08:00 sent warn'])
    expect(storedNotifications(world)).toMatchObject([
      {
        routineId: SOCCER_ROUTINE_ID,
        kind: 'warn',
        title: 'Rain during your soccer',
        body: 'Rain likely during your 09:00 soccer at Clapham Common (~80%). Consider moving it to a drier time.',
      },
    ])
  })

  it('says so on the Today card in the activity’s own words', async () => {
    const world = await thursdayMorningWithRain()
    await jumpDemoClock(world.demo, '2027-06-17T08:00')
    const soccer = (await loadDemoState(world.demo)).today.find(
      (routine) => routine.routineId === SOCCER_ROUTINE_ID,
    )
    expect(soccer).toMatchObject({
      label: 'Soccer · Clapham Common',
      status: 'heads_up_sent',
      detail: 'Rain likely during your soccer (~80%)',
    })
  })
})

describe('resetDemoWorld', () => {
  it('replaces drawn weather with the default events', async () => {
    const world = fairThursdayAt4pm()
    const drawn = saveCustomWeather(world.demo, THURSDAY_RAIN)
    await resetDemoWorld(world.demo)
    const ids = world.demo.readWeatherState().customWeather.map((event) => event.id)
    expect(ids).not.toContain(drawn.id)
    expect(ids).toContain('cw-fri-morning-showers-1')
  })
})
