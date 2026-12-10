// The default demo week (what Reset fills the calendar with): each London day has its own kind
// of weather, shown with its intended emoji by the same classifier the calendar uses. The two
// versioned scenarios stay locked scenarios; every plain one becomes editable custom events.
import { describe, expect, it } from 'vitest'
import { classifyWeather, WEATHER_KIND_INFO } from '@/lib/weather-kinds'
import { hasVersions } from './demo-state'
import { applyOverlays } from './overlays'
import { loadScenario } from './scenario-loader'

function scenario(id: string) {
  return loadScenario(`scenarios/${id}.json`)
}

const PLAIN_LONDON_DAYS = [
  { id: 'mon-cloudy-cool', icon: '⛅', hours: '2027-06-14 11:00–16:00' },
  { id: 'thu-afternoon-gale', icon: '💨', hours: '2027-06-17 13:00–16:00' },
  { id: 'thu-rain-on-ride-home', icon: '🌧', hours: '2027-06-17 17:00–19:00' },
  { id: 'fri-morning-showers', icon: '🌦', hours: '2027-06-18 08:00–11:00' },
  { id: 'sat-heatwave', icon: '🌡', hours: '2027-06-19 12:00–17:00' },
  { id: 'sun-thunderstorm', icon: '⛈', hours: '2027-06-20 15:00–18:00' },
]

describe('the default London week', () => {
  it.each(PLAIN_LONDON_DAYS)('$id is one plain $icon overlay, $hours', ({ id, icon, hours }) => {
    const loaded = scenario(id)
    expect(loaded.regionId).toBe('london')
    expect(hasVersions(loaded)).toBe(false)
    expect(loaded.overlays).toHaveLength(1)
    const [overlay] = loaded.overlays
    expect(WEATHER_KIND_INFO[classifyWeather(overlay?.set ?? {})].icon).toBe(icon)
    expect(
      `${overlay?.from.slice(0, 10)} ${overlay?.from.slice(11)}–${overlay?.to.slice(11)}`,
    ).toBe(hours)
  })

  it('keeps Tuesday and Wednesday as versioned scenarios over the 17:00 ride home', () => {
    expect(hasVersions(scenario('commute-rain'))).toBe(true)
    expect(hasVersions(scenario('flip-flop'))).toBe(true)
  })

  it('puts a gale over the Thursday 14:00 swim and showers over the Friday 09:00 soccer', () => {
    const hour = (time: string) => ({
      time,
      tempC: 23,
      rainProb: 0.03,
      rainMm: 0,
      windMph: 5,
      gustMph: 7,
      isDaylight: true,
    })
    const [swim] = applyOverlays(
      [hour('2027-06-17T14:00:00+01:00')],
      scenario('thu-afternoon-gale').overlays,
    )
    const [soccer] = applyOverlays(
      [hour('2027-06-18T09:00:00+01:00')],
      scenario('fri-morning-showers').overlays,
    )
    expect(swim?.windMph).toBeGreaterThan(15)
    expect(soccer?.rainProb).toBeGreaterThan(0.5)
  })
})

describe('the default Brighton weekend', () => {
  it('is a plain scenario of back-to-back blocks: a dry Saturday, a showery Sunday', () => {
    const brighton = scenario('sunny-saturday-brighton')
    const kinds = brighton.overlays.map((overlay) => classifyWeather(overlay.set))
    expect(hasVersions(brighton)).toBe(false)
    expect(kinds).toEqual(['sunny', 'sunny', 'sunny', 'sunny', 'sunny', 'showers'])
    const saturday = brighton.overlays.slice(0, 5)
    saturday.slice(1).forEach((overlay, index) => {
      expect(overlay.from).toBe(saturday[index]?.to)
    })
  })
})
