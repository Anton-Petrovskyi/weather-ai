import { describe, expect, it } from 'vitest'
import { fieldsFromForm, formValuesOf } from './event-form'

const EMPTY = { rainProb: '', rainMm: '', tempC: '', windMph: '', gustMph: '' }

describe('the event form fields', () => {
  it('shows the rain chance in % and leaves unset fields empty', () => {
    expect(formValuesOf({ rainProb: 0.85, rainMm: 2.5 })).toEqual({
      ...EMPTY,
      rainProb: '85',
      rainMm: '2.5',
    })
  })

  it('reads them back, an empty field meaning "keep the forecast"', () => {
    expect(fieldsFromForm({ ...EMPTY, rainProb: '55', tempC: ' -3 ' })).toEqual({
      fields: { rainProb: 0.55, tempC: -3 },
    })
  })

  it('refuses text that is not a number', () => {
    expect(fieldsFromForm({ ...EMPTY, windMph: 'lots' })).toEqual({
      problem: 'Wind (mph) must be a number.',
    })
  })
})
