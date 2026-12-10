// Specs for the weather editor's effect preview, starting from a real user's confusion: Monday
// 11:00–16:00 set to rain 33% with 0 mm/h, and no alert for the 14:00 swim at London Fields Lido.
// In-memory db, real scenarios, simulated clock, no LLM.
import { describe, expect, it } from 'vitest'
import { DEMO_USER_ID, SWIM_ROUTINE_ID } from '@/db/seed'
import type { CustomWeatherFields } from '@/lib/custom-weather'
import type { EffectDraft, RoutineEffectView } from '@/lib/weather-editor-types'
import { advanceDemoClock } from './demo-controls'
import { at, createEngineWorld, type EngineWorld, storedNotifications } from './test-kit'
import { previewWeatherEffect } from './weather-effect'
import { saveCustomWeather } from './weather-events'

const MONDAY = '2027-06-14'

function draftOn(set: CustomWeatherFields, from = '11:00', to = '16:00'): EffectDraft {
  return { regionId: 'london', from: `${MONDAY}T${from}`, to: `${MONDAY}T${to}`, set }
}

async function effectsOf(world: EngineWorld, draft: EffectDraft): Promise<RoutineEffectView[]> {
  const preview = await previewWeatherEffect(world.demo, DEMO_USER_ID, draft)
  if ('problem' in preview) throw new Error(preview.problem)
  return preview.effects
}

async function swimEffect(world: EngineWorld, draft: EffectDraft) {
  const swim = (await effectsOf(world, draft)).find((view) => view.routineId === SWIM_ROUTINE_ID)
  if (swim === undefined) throw new Error('Swimming is not listed')
  return swim.effect
}

describe('previewWeatherEffect', () => {
  const lightChance = { rainProb: 0.33, rainMm: 0 }

  it('says the swim already started at 14:15', async () => {
    const world = createEngineWorld(at(`${MONDAY}T14:15`))
    expect(await swimEffect(world, draftOn(lightChance))).toEqual({
      outcome: 'quiet',
      code: 'too_late',
      reason: 'already started (now 14:15)',
    })
  })

  it('says 0 mm/h is no rain at 12:30', async () => {
    const world = createEngineWorld(at(`${MONDAY}T12:30`))
    expect(await swimEffect(world, draftOn(lightChance))).toMatchObject({
      code: 'no_counted_rain',
      reason: '0 mm/h means no rain falls (needs ≥ 0.2 mm/h)',
    })
  })

  it('says 33% is below the alert level with 1 mm/h', async () => {
    const world = createEngineWorld(at(`${MONDAY}T12:30`))
    expect(await swimEffect(world, draftOn({ rainProb: 0.33, rainMm: 1 }))).toMatchObject({
      code: 'below_alert_level',
      reason: 'rain 33% is below your 60% alert level',
    })
  })

  it('alerts at 13:00 with 70% and 1 mm/h', async () => {
    const world = createEngineWorld(at(`${MONDAY}T12:30`))
    expect(await swimEffect(world, draftOn({ rainProb: 0.7, rainMm: 1 }))).toEqual({
      outcome: 'alert',
      kind: 'warn',
      at: `${MONDAY}T13:00`,
      risk: 0.7,
    })
  })

  it('lists only the occurrences the event touches, with their local departure', async () => {
    const world = createEngineWorld(at(`${MONDAY}T12:30`))
    const effects = await effectsOf(world, draftOn(lightChance))
    expect(effects.map((view) => `${view.name} ${view.departAt}`)).toEqual([
      `Swimming ${MONDAY}T14:00`,
    ])
  })

  it('lists the untouched occurrences of the day when the event touches none', async () => {
    const world = createEngineWorld(at(`${MONDAY}T08:00`))
    const effects = await effectsOf(world, draftOn(lightChance, '12:00', '13:00'))
    expect(effects.map((view) => view.effect)).toContainEqual({
      outcome: 'quiet',
      code: 'not_affected',
      reason: 'not affected (event ends 13:00)',
    })
    expect(effects).toHaveLength(3)
  })

  it('lists nothing where the user has no routine (Brighton)', async () => {
    const world = createEngineWorld(at(`${MONDAY}T08:00`))
    expect(await effectsOf(world, { ...draftOn(lightChance), regionId: 'brighton' })).toEqual([])
  })

  it('explains a paused routine', async () => {
    const world = createEngineWorld(at(`${MONDAY}T12:30`))
    world.routines.setRoutineActive(DEMO_USER_ID, SWIM_ROUTINE_ID, false)
    expect(await swimEffect(world, draftOn({ rainProb: 0.7, rainMm: 1 }))).toMatchObject({
      code: 'paused',
    })
  })

  it('previews an edit in place of the saved event, not on top of it', async () => {
    const world = createEngineWorld(at(`${MONDAY}T12:30`))
    const saved = saveCustomWeather(world.demo, draftOn({ rainProb: 0.7, rainMm: 1 }))
    const shortDryEdit = { ...draftOn({ rainProb: 0, rainMm: 0 }, '14:00', '15:00'), id: saved.id }
    expect(await swimEffect(world, shortDryEdit)).toMatchObject({ outcome: 'quiet' })
  })

  it('uses the real history: after the 13:00 warning the same draft says already warned', async () => {
    const world = createEngineWorld(at(`${MONDAY}T12:30`))
    const rain = draftOn({ rainProb: 0.7, rainMm: 1 })
    saveCustomWeather(world.demo, rain)
    await advanceDemoClock(world.demo, 30)
    expect(await swimEffect(world, rain)).toMatchObject({ code: 'already_warned' })
  })

  it('never writes: no notification, the demo state unchanged', async () => {
    const world = createEngineWorld(at(`${MONDAY}T13:00`))
    const stateBefore = world.demo.readWeatherState()
    const effect = await swimEffect(world, draftOn({ rainProb: 0.9, rainMm: 2 }))
    expect(effect).toMatchObject({ outcome: 'alert', at: `${MONDAY}T13:00` })
    expect(storedNotifications(world)).toHaveLength(0)
    expect(world.demo.readWeatherState()).toBe(stateBefore)
    expect(world.demo.session.lastTick).toBeNull()
  })

  it('previews a 🔒 scenario block as it is, from its times only', async () => {
    const world = createEngineWorld(at('2027-06-15T15:30'))
    const block: EffectDraft = {
      regionId: 'london',
      from: '2027-06-15T17:00',
      to: '2027-06-15T19:00',
      set: {},
      locked: true,
    }
    const effects = await effectsOf(world, block)
    expect(effects.map((view) => view.name)).toEqual(['Ride home'])
  })

  it('returns the save validation message for an invalid draft', async () => {
    const world = createEngineWorld(at(`${MONDAY}T08:00`))
    const preview = await previewWeatherEffect(world.demo, DEMO_USER_ID, draftOn({ rainProb: 2 }))
    expect(preview).toEqual({ problem: 'Rain chance must be 0–100%.' })
  })
})
