import { describe, expect, it } from 'vitest'
import { routeLabel, routePhrase, routineLabel } from './routine-label'

describe('routine labels', () => {
  it('joins the start and end places with an arrow', () => {
    expect(routeLabel('Shoreditch', 'Clapham')).toBe('Shoreditch → Clapham')
  })

  it('shows only the start place for a routine that stays in one place', () => {
    expect(routeLabel('Clapham', null)).toBe('Clapham')
  })

  it('reads a route in a sentence as "at" its place when it stays in one place', () => {
    expect(routePhrase('Clapham Common', null)).toBe('at Clapham Common')
    expect(routePhrase('Shoreditch', 'Clapham')).toBe('Shoreditch → Clapham')
  })

  it('puts the name before the route', () => {
    expect(routineLabel('Ride home', 'Shoreditch → Clapham')).toBe(
      'Ride home · Shoreditch → Clapham',
    )
  })
})
