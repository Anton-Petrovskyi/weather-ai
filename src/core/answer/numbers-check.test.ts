import { describe, expect, it } from 'vitest'
import { numbersInText, rephraseIsFaithful, timesInText } from './numbers-check'

const TEMPLATE = 'Take an umbrella: 80% chance of rain from 17:40, about 3.2 mm. 14°C, wind 12 mph.'

describe('numbersInText', () => {
  it('reads percentages, temperatures, speeds, amounts and bare counts', () => {
    expect(numbersInText('80% rain, 14°C, 12 mph, 3.2 mm, 2 showers')).toEqual([80, 14, 12, 3.2, 2])
  })

  it('leaves times out of the numbers', () => {
    expect(numbersInText('rain from 17:40 until 6pm')).toEqual([])
  })

  it('reads negative temperatures but not ranges', () => {
    expect(numbersInText('-2°C overnight, 10-12 mph')).toEqual([-2, 10, 12])
  })
})

describe('timesInText', () => {
  it('normalises 24h and 12h times to HH:mm', () => {
    const times = timesInText('from 8:15 to 17:40, dry by 6pm, 7:30 am, 7:30pm')
    expect(times.sort()).toEqual(['07:30', '08:15', '17:40', '18:00', '19:30'])
  })
})

describe('rephraseIsFaithful', () => {
  it('rejects a rephrase that invents a number', () => {
    const rephrased = 'Grab a brolly, there is a 90% chance of rain from 17:40.'
    expect(rephraseIsFaithful(rephrased, TEMPLATE)).toBe(false)
  })

  it('rejects a rephrase that invents a time', () => {
    const rephrased = 'Rain likely (80%) from 18:10, so take an umbrella.'
    expect(rephraseIsFaithful(rephrased, TEMPLATE)).toBe(false)
  })

  it('accepts a rephrase that reorders the numbers', () => {
    const rephrased = "It's 14°C with 12 mph wind, but from 17:40 there's an 80% chance of 3.2 mm."
    expect(rephraseIsFaithful(rephrased, TEMPLATE)).toBe(true)
  })

  it('accepts a rephrase that drops a number', () => {
    const rephrased = 'Pack an umbrella: 80% chance of rain from 17:40.'
    expect(rephraseIsFaithful(rephrased, TEMPLATE)).toBe(true)
  })

  it('accepts the same time written as 12h', () => {
    const template = 'Rain likely from 18:00.'
    expect(rephraseIsFaithful('Expect rain from 6pm.', template)).toBe(true)
  })

  it('rejects an empty rephrase', () => {
    expect(rephraseIsFaithful('  ', TEMPLATE)).toBe(false)
  })
})
