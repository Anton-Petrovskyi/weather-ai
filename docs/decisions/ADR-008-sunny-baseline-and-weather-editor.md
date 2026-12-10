# ADR-008: Sunny baseline and the weather editor

**Status:** Accepted (2026-12-10). Amends ADR-003 (seeded baseline) and the baseline note in ADR-006.

## Context

The seeded baseline used to drizzle a little (rain chance up to 25%, light wind, monthly temperature normals). That made plain days hard to read in a demo ("why does Tuesday say 18%?") and made it unclear which weather came from a scenario. The demo also needed a way to set up any situation by hand, without writing a scenario file.

## Decision

- **The baseline is fair weather, deliberately unrealistic: a flat, fair default so that every change is an explicit event.** Every region, every hour, day and night: 22–24°C (23°C plus ±0.9°C seeded noise), rain chance ≤ 5% and 0 mm, wind 3–8 mph, gusts ≤ 12 mph (`providers/weather/climate.ts`). Regions and the seed stay; per-region wetness and monthly normals are gone.
- **Everything that changes it is an event on top**, layered in this order (later wins where they overlap): active file scenarios → custom events.
- **Custom events** (`{ id, regionId, from, to, set }`, local quarter hours, 15 min to 7 days, at most 50, bounded fields) live in `data/demo-state.json` as `customWeather`. A missing field parses as `[]`, so old files keep working. They become one version-less scenario per region, so they apply whatever the forecast's issue time.
- **The forecast stays hourly: an event sets every hour it overlaps, even partly** (`overlayCoversHour` in `providers/weather/overlays.ts`). A 17:15–17:45 shower makes the 17:00 hour rainy. File scenarios use whole hours, where this is the same as before, so one rule serves both.
- **Default weather comes from the scenario files, split by kind.** Reset (and `bun run demo:reset`, and the first run) makes every plain scenario (no `versions`) editable custom events (`cw-<scenario>-<n>`) and keeps only the versioned scenarios (commute-rain, flip-flop) active: their forecast changing over time is the hysteresis demo, so they stay locked. The London week has its own weather each day: Mon ⛅ cloudy-cool, Tue commute-rain, Wed flip-flop, Thu 💨 squally gale and 🌧 rain over the ride home, Fri 🌦 showers, Sat 🌡 heat, Sun ⛈ thunderstorm; Brighton has its sunny Saturday and showery Sunday. The demo panel has no scenario checkboxes any more: the calendar is the one place to see and edit weather (× removes a scenario, Reset brings the defaults back). Emptying it is the Demo panel's "Clear weather", next to Clear routines and Clear places, so every "start from scratch" action sits in one place (the calendar's own "Clear all weather" button moved there). The Forecast "Publish" presets are gone: the Thursday ride-home rain is a plain default event instead, and deleting or moving it shows the all-clear.
- **The weather editor** (full-width section under the main grid) shows a region's week like a calendar app's week view: every block in effect as of the simulated now (scenario blocks locked, striped and named by source, "🔒 commute-rain"; custom events draggable and resizable in 15-minute steps), a 📋 chip per scenario in the day headers that opens its forecast version timeline (past / ← current / next), dashed ⏳ ghost blocks for each scenario's next version (never part of the effective weather), region tab badges counting the week's weather changes, the effective numbers of every hour in tooltips, the routine bars and the now line. Blocks are named by a pure classifier (`lib/weather-kinds.ts`). Every change ticks at once, so the assistant reacts straight away.

## Consequences

- No block on the calendar means sunny; anything else is visible and explains itself.
- Plain days are now dry, so the chat says "dry" where it used to say "maybe pack one" in Manchester or Edinburgh. Scenario stories are unchanged.
- Validation is one pure check (`lib/custom-weather.ts`) shared by the browser, the server and the stored-state schema.
