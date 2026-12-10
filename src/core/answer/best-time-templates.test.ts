import { describe, expect, it } from 'vitest'
import { type BestTime, findBestTime } from '../activities/best-time'
import { genericThresholds } from '../activities/generic'
import { type HourOverride, londonIso, makeForecast, windowOf } from '../activities/test-fixtures'
import { renderBestTimeAnswer } from './best-time-templates'
import { clockTime, roundedPercent } from './format'
import { numbersInText, timesInText } from './numbers-check'

const MONDAY = '2027-06-14'
const SOCCER = genericThresholds({
  maxRainProb: 0.5,
  minTempC: 5,
  maxWindMph: 25,
  needsDaylight: true,
})
const WARM_DAY: HourOverride = {
  from: `${MONDAY}T07:00`,
  to: `${MONDAY}T21:00`,
  set: { tempC: 23 },
}

function rain(from: string, to: string, rainProb = 0.9): HourOverride {
  return { from: `${MONDAY}T${from}`, to: `${MONDAY}T${to}`, set: { rainProb, rainMm: 1 } }
}

function bestTime(hours: HourOverride[], span = windowOf(`${MONDAY}T09:00`, `${MONDAY}T20:00`)) {
  const result = findBestTime({
    activityId: 'custom:user-sam:soccer',
    forecast: makeForecast({ start: `${MONDAY}T07:00`, hours: [WARM_DAY, ...hours] }),
    span,
    durationMin: 120,
    thresholds: SOCCER,
    now: londonIso(`${MONDAY}T08:00`),
    nearTo: londonIso(`${MONDAY}T09:00`),
  })
  if (result === null) throw new Error('No slot fits')
  return result
}

function render(result: BestTime): string {
  return renderBestTimeAnswer({
    activityName: 'soccer',
    where: 'at Clapham Common',
    dayLabel: 'today',
    result,
  })
}

/** Every number and time the finder's result can justify. */
function factsOf(result: BestTime): { numbers: Set<number>; times: Set<string> } {
  const slots = [result.best, ...result.alternatives]
  const spells = [result.rainBefore, result.rainAfter].filter((spell) => spell !== null)
  const windows = [...slots.map((slot) => slot.window), ...spells]
  const times = windows.flatMap((window) => [window.start, window.end]).map(clockTime)
  const percents = [...slots.map((slot) => slot.risk), ...spells.map((spell) => spell.risk)]
  const figures = slots.flatMap((slot) => Object.values(slot.numbers)).map(Math.round)
  return { numbers: new Set([...percents.map(roundedPercent), ...figures]), times: new Set(times) }
}

describe('renderBestTimeAnswer', () => {
  it('names the best slot, the rain it avoids and other good slots', () => {
    expect(render(bestTime([rain('08:00', '12:00')]))).toBe(
      'Best time for soccer today: 12:00–14:00 at Clapham Common, dry, 23°C, light wind. ' +
        'The rain (~90%) lasts until about 12:00. Also fine: 14:00–16:00 or 16:00–18:00.',
    )
  })

  it('says when the rain starts after the slot', () => {
    const text = render(bestTime([rain('11:00', '20:00')]))
    expect(text).toContain('Best time for soccer today: 09:00–11:00')
    expect(text).toContain('Rain from about 11:00 (~90%).')
    expect(text).not.toContain('Also fine')
  })

  it('admits there is no dry slot and gives the least bad one', () => {
    const text = render(bestTime([rain('07:00', '21:00'), rain('15:00', '17:00', 0.8)]))
    expect(text).toBe(
      'No dry slot for soccer today. The least bad: 15:00–17:00 at Clapham Common, ' +
        'rain from 15:00, ~80% chance.',
    )
  })

  it('cites only numbers and times from the finder (numbers-checked)', () => {
    for (const result of [bestTime([rain('08:00', '12:00')]), bestTime([rain('07:00', '21:00')])]) {
      const text = render(result)
      const facts = factsOf(result)
      for (const time of timesInText(text)) expect(facts.times).toContain(time)
      for (const value of numbersInText(text)) expect(facts.numbers).toContain(value)
    }
  })
})
