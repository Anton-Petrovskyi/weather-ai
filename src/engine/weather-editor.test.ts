// Specs for the weather editor's engine side: the week view (hours, blocks, routines, tabs) and
// saving / deleting custom events. In-memory db, real scenarios, simulated clock, no LLM.
import { describe, expect, it } from 'vitest'
import { DEMO_USER_ID } from '@/db/seed'
import type { CustomWeatherInput } from '@/lib/custom-weather'
import { removeDemoScenario } from './demo-controls'
import { at, clearWeather, createEngineWorld, type EngineWorld } from './test-kit'
import { deleteCustomWeather, saveCustomWeather } from './weather-events'
import { loadWeatherWeek } from './weather-week'

const RAIN_TUESDAY_EVENING: CustomWeatherInput = {
  regionId: 'london',
  from: '2027-06-15T18:00',
  to: '2027-06-15T20:00',
  set: { rainProb: 0.75, rainMm: 1.5 },
}
/** Index of Tuesday 18:00 in the 7 × 24 hours of the demo week. */
const TUESDAY_18 = 24 + 18

/** No default weather: the custom events in a test are the only ones. */
function fairWorld(): EngineWorld {
  const world = createEngineWorld()
  clearWeather(world)
  return world
}

function weekOf(world: EngineWorld, regionId: 'london' | 'brighton' = 'london') {
  return loadWeatherWeek(world, DEMO_USER_ID, { regionId, weekStart: '2027-06-16' })
}

describe('loadWeatherWeek', () => {
  it('starts on the Monday of the asked week and has 7 × 24 hours', () => {
    const view = weekOf(createEngineWorld(at('2027-06-15T16:15')))
    expect(view).toMatchObject({ weekStart: '2027-06-14', nowLocal: '2027-06-15T16:15' })
    expect(view.hours).toHaveLength(168)
  })

  it('shows the commute-rain overlays as read-only blocks, as issued at the simulated now', () => {
    const morning = weekOf(createEngineWorld(at('2027-06-15T09:00')))
    const afternoon = weekOf(createEngineWorld(at('2027-06-15T15:30')))
    const commuteBlocks = (view: typeof morning) =>
      view.events.filter((event) => event.id.startsWith('commute-rain#'))
    expect(commuteBlocks(morning).map((event) => event.set.rainProb)).toEqual([0.1])
    expect(commuteBlocks(afternoon).map((event) => event.set.rainProb)).toEqual([0.1, 0.65, 0.85])
    expect(commuteBlocks(afternoon)[0]?.source).toEqual({
      kind: 'scenario',
      scenarioId: 'commute-rain',
    })
  })

  it('puts custom events on the top layer with their own id, and in the hours', () => {
    const world = createEngineWorld(at('2027-06-15T15:30'))
    const saved = saveCustomWeather(world.demo, { ...RAIN_TUESDAY_EVENING, set: { tempC: 6 } })
    const view = weekOf(world)
    const last = view.events.at(-1)
    expect(last).toMatchObject({ id: saved.id, source: { kind: 'custom' } })
    expect(last?.layer).toBe(Math.max(...view.events.map((event) => event.layer)))
    expect(view.hours[TUESDAY_18]).toMatchObject({ tempC: 6, rainProb: 0.85 })
  })

  it('lists the weekday routines in London only', () => {
    const world = createEngineWorld(at('2027-06-15T09:00'))
    const departures = (label: string) =>
      weekOf(world)
        .routines.filter((routine) => routine.label === label)
        .map((routine) => routine.departAt)
    expect(departures('Ride home')).toEqual([
      '2027-06-14T17:00',
      '2027-06-15T17:00',
      '2027-06-16T17:00',
      '2027-06-17T17:00',
      '2027-06-18T17:00',
    ])
    expect(departures('Soccer')).toHaveLength(5)
    expect(departures('Swimming')).toHaveLength(5)
    const mondayOf = (label: string) =>
      weekOf(world).routines.find((routine) => routine.label === label)
    expect(mondayOf('Ride home')).toMatchObject({ arriveAt: '2027-06-14T19:00' })
    expect(mondayOf('Soccer')).toMatchObject({
      departAt: '2027-06-14T09:00',
      arriveAt: '2027-06-14T11:00',
    })
    expect(mondayOf('Swimming')).toMatchObject({
      departAt: '2027-06-14T14:00',
      arriveAt: '2027-06-14T16:00',
    })
    expect(weekOf(world, 'brighton').routines).toEqual([])
  })

  it('names the user places in each region tab', () => {
    const tabs = weekOf(createEngineWorld()).regions
    expect(tabs.find((tab) => tab.id === 'london')?.places).toEqual([
      'Home',
      'Work',
      'Clapham Common',
      'London Fields Lido',
    ])
    expect(tabs.map((tab) => tab.name)).toEqual(['London', 'Brighton', 'Manchester', 'Edinburgh'])
  })
})

describe('loadWeatherWeek scenarios and default weather', () => {
  const blocksOf = (view: ReturnType<typeof weekOf>, scenarioId: string) =>
    view.events.filter((event) => event.id.startsWith(`${scenarioId}#`))
  const ghostsOf = (view: ReturnType<typeof weekOf>, scenarioId: string) =>
    view.upcoming.filter((block) => block.scenarioId === scenarioId)
  const customIds = (view: ReturnType<typeof weekOf>) =>
    view.events.filter((event) => event.source.kind === 'custom').map((event) => event.id)

  it('at Mon 08:00 shows the versioned scenarios as chips and ghosts, the rest as editable events', () => {
    const view = weekOf(createEngineWorld(at('2027-06-14T08:00')))
    expect(view.scenarios.map(({ id, days }) => ({ id, days }))).toEqual([
      { id: 'commute-rain', days: ['2027-06-15'] },
      { id: 'flip-flop', days: ['2027-06-16'] },
    ])
    expect(ghostsOf(view, 'commute-rain')).toMatchObject([
      { issuedAt: '2027-06-15T08:00', from: '2027-06-15T16:00', set: { rainProb: 0.1 } },
    ])
    expect(ghostsOf(view, 'flip-flop')).toMatchObject([
      { issuedAt: '2027-06-16T16:00', from: '2027-06-16T17:00', set: { rainProb: 0.7 } },
    ])
    expect(customIds(view)).toEqual([
      'cw-fri-morning-showers-1',
      'cw-mon-cloudy-cool-1',
      'cw-sat-heatwave-1',
      'cw-sun-thunderstorm-1',
      'cw-thu-afternoon-gale-1',
      'cw-thu-rain-on-ride-home-1',
    ])
  })

  it('at Wed 16:20 shows the 16:15 dry flip-flop block and the 16:30 rain as its ghost', () => {
    const view = weekOf(createEngineWorld(at('2027-06-16T16:20')))
    expect(blocksOf(view, 'flip-flop').map((event) => event.set.rainProb)).toEqual([0.15])
    expect(ghostsOf(view, 'flip-flop')).toMatchObject([
      { issuedAt: '2027-06-16T16:30', set: { rainProb: 0.65 } },
    ])
    expect(ghostsOf(view, 'commute-rain')).toEqual([])
    const flipFlop = view.scenarios.find((scenario) => scenario.id === 'flip-flop')
    expect(flipFlop?.versions.map((row) => row.status)).toEqual([
      'past',
      'current',
      'next',
      'later',
      'later',
    ])
  })

  it('never lets a ghost change the effective weather of an hour', () => {
    const view = weekOf(createEngineWorld(at('2027-06-16T16:20')))
    const wednesday17 = 2 * 24 + 17
    expect(view.hours[wednesday17]?.rainProb).toBe(0.15)
  })

  it('drops the blocks, ghosts and chip of a removed scenario', async () => {
    const world = createEngineWorld(at('2027-06-15T15:30'))
    await removeDemoScenario(world.demo, 'commute-rain')
    const view = weekOf(world)
    expect(blocksOf(view, 'commute-rain')).toEqual([])
    expect(ghostsOf(view, 'commute-rain')).toEqual([])
    expect(view.scenarios.map((scenario) => scenario.id)).toEqual(['flip-flop'])
  })

  it('counts the weather changes of each region on its tab', () => {
    const world = createEngineWorld(at('2027-06-14T08:00'))
    saveCustomWeather(world.demo, RAIN_TUESDAY_EVENING)
    const changeCount = (id: string) =>
      weekOf(world).regions.find((tab) => tab.id === id)?.changeCount
    expect(changeCount('london')).toBe(2 + 6 + 1)
    expect(changeCount('brighton')).toBe(6)
    expect(changeCount('manchester')).toBe(0)
  })

  it('shows the Brighton weekend as editable events on the Brighton tab', () => {
    const view = weekOf(createEngineWorld(at('2027-06-14T08:00')), 'brighton')
    expect(view.scenarios).toEqual([])
    expect(view.upcoming).toEqual([])
    expect(customIds(view)).toHaveLength(6)
    expect(view.events.map((event) => event.from.slice(0, 10))).toEqual([
      '2027-06-19',
      '2027-06-19',
      '2027-06-19',
      '2027-06-19',
      '2027-06-19',
      '2027-06-20',
    ])
  })
})

describe('saveCustomWeather', () => {
  it('updates an event in place when given its id', () => {
    const world = fairWorld()
    const saved = saveCustomWeather(world.demo, RAIN_TUESDAY_EVENING)
    saveCustomWeather(world.demo, { ...RAIN_TUESDAY_EVENING, id: saved.id, to: '2027-06-15T22:00' })
    expect(world.demo.readWeatherState().customWeather).toEqual([
      { ...saved, to: '2027-06-15T22:00' },
    ])
  })

  it.each([
    [{ set: { windMph: 30, gustMph: 20 } }, 'Gusts must be at least the wind speed.'],
    [{ to: '2027-06-23T18:00' }, 'An event can last at most 7 days.'],
    [{ from: '2027-06-15T18:20' }, 'The start must be on a quarter hour'],
    [{ regionId: 'paris' }, 'Unknown region "paris".'],
    [{ id: 'cw-missing' }, 'No custom weather event "cw-missing".'],
  ])('refuses %o', (change, message) => {
    const world = fairWorld()
    expect(() => saveCustomWeather(world.demo, { ...RAIN_TUESDAY_EVENING, ...change })).toThrow(
      message,
    )
    expect(world.demo.readWeatherState().customWeather).toEqual([])
  })

  it('keeps at most 50 events', () => {
    const world = fairWorld()
    for (let count = 0; count < 50; count++) saveCustomWeather(world.demo, RAIN_TUESDAY_EVENING)
    expect(() => saveCustomWeather(world.demo, RAIN_TUESDAY_EVENING)).toThrow('At most 50')
  })
})

describe('deleteCustomWeather', () => {
  it('removes the event, and refuses an unknown id', () => {
    const world = fairWorld()
    const saved = saveCustomWeather(world.demo, RAIN_TUESDAY_EVENING)
    deleteCustomWeather(world.demo, saved.id)
    expect(world.demo.readWeatherState().customWeather).toEqual([])
    expect(() => deleteCustomWeather(world.demo, saved.id)).toThrow('No custom weather event')
  })
})
