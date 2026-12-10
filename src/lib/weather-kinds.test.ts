import { describe, expect, it } from 'vitest'
import { classifyWeather, keyNumbers, weatherSummary, worstKind } from './weather-kinds'
import { WEATHER_PRESETS } from './weather-presets'

describe('classifyWeather', () => {
  it.each(WEATHER_PRESETS.map((preset) => [preset.label, preset.kind, preset.set] as const))(
    'classifies the %s preset as %s',
    (_label, kind, set) => {
      expect(classifyWeather(set)).toBe(kind)
    },
  )

  it('reads the fair-weather baseline (and no fields at all) as sunny', () => {
    expect(classifyWeather({})).toBe('sunny')
    expect(classifyWeather({ rainProb: 0.04, rainMm: 0, tempC: 23, windMph: 6, gustMph: 9 })).toBe(
      'sunny',
    )
  })

  it.each([
    [{ rainProb: 0.1, rainMm: 0 }, 'cloudy'],
    [{ rainProb: 0.65, rainMm: 0.6, windMph: 12, gustMph: 22 }, 'showers'],
    [{ rainProb: 0.85, rainMm: 2.5, windMph: 14, gustMph: 26 }, 'rain'],
    [{ rainMm: 2 }, 'rain'],
    [{ rainProb: 0.75, gustMph: 45 }, 'storm'],
    [{ gustMph: 45 }, 'wind'],
    [{ windMph: 26 }, 'wind'],
    [{ tempC: 8 }, 'cold'],
    [{ tempC: 31 }, 'heat'],
  ] as const)('reads %o as %s', (fields, kind) => {
    expect(classifyWeather(fields)).toBe(kind)
  })
})

describe('worstKind', () => {
  it('picks the most severe hour of a day', () => {
    expect(worstKind([{ rainProb: 0.02 }, { rainProb: 0.55 }, { tempC: 5 }])).toBe('showers')
    expect(worstKind([])).toBe('sunny')
  })
})

describe('event text', () => {
  it('shows the kind and its key numbers', () => {
    expect(weatherSummary({ rainProb: 0.85, rainMm: 2.5, windMph: 14, gustMph: 26 })).toBe(
      '🌧 Rain · 85% · 2.5 mm/h',
    )
    expect(weatherSummary({ windMph: 30, gustMph: 50 })).toBe(
      '💨 Strong wind · wind 30 mph · gusts 50 mph',
    )
    expect(weatherSummary({ tempC: 6 })).toBe('🥶 Cold · 6°C')
  })

  it('falls back to every set number when the key ones are missing', () => {
    expect(keyNumbers({ windMph: 10 })).toBe('wind 10 mph')
    expect(weatherSummary({})).toBe('☀️ Sunny')
  })
})
