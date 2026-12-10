# ADR-003: Mock weather provider with scenarios

**Status:** Accepted

## Context

A real weather API needs a network, an API key and returns data we can't control. Demos need specific situations on cue (rain just before the cycle home, a sunny Saturday in Brighton, a forecast that flips). Tests need the same data every run.

## Decision

- `WeatherProvider` is an interface in `src/providers/weather`; forecasts are validated by a Zod schema.
- `MockWeatherProvider` is the default (`WEATHER_PROVIDER=mock`). It has:
  - **Regions**: each place maps to a region.
  - **Seeded baseline**: deterministic hourly weather per region and time, so the same inputs always give the same forecast. Since ADR-008 it is flat fair weather (22–24°C, dry, light wind).
  - **Scenario overlays**: JSON files in `scenarios/` (validated by `ScenarioSchema`) that override the baseline for a region and time window. The weather editor's custom events are layered on top the same way (ADR-008).
  - **Forecast versions by issue time**: a scenario can list `versions` keyed by `issuedAt`, so the forecast can change as the simulated clock moves (used by `flip-flop` to test hysteresis).
  - **Daily points summarise the daytime**: like a Met Office day forecast, a day's rain, wind and gusts come from the hours 07:00–21:00 local (`aggregate-days.ts`), so breezy night hours on the coast don't make a calm, sunny day look poor. Min/max temperature cover the whole calendar date.
  - **Hourly reissue**: `issuedAt` is the later of the picked version's issue time and asOf floored to the hour. A real API reissues every few minutes even when nothing changes, so an unchanged forecast must not look stale to `shouldNotify`.

## Consequences

- Demos and tests are reproducible and fully offline.
- New situations are a JSON file, not code (see the `add-scenario` skill).
- The mock is not real UK weather; it only has to be plausible.
- Swapping in Met Office or Open-Meteo means a new provider behind the same interface.
