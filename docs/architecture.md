# Architecture

One Node process (TanStack Start) with SQLite. Two paths share the same pure core: the **chat path** answers questions, and the **proactive path** decides when to message the user first.

## The rule: code decides, the LLM talks

The LLM turns user text into a typed `Intent` (validated by Zod), and may rephrase a finished answer. It never decides whether it will rain, never picks a threshold and never invents a number. Every weather decision is a pure function in `src/core` with unit tests. If the LLM is unavailable (no key, provider down, bad output), a keyword fallback builds the `Intent` and templates write the answer.

The LLM sits behind an `LlmAdapter` (`src/providers/llm`). Gemini is the default; Ollama is a local option, picked with `LLM_PROVIDER`. Every adapter gets the same Zod `Intent` schema and validation.

## Chat path

```
user text
   │
   ▼
LlmAdapter → Intent (Zod)  ──fails / no LLM──►  keyword fallback → Intent
(Gemini default, Ollama option)
   │
   ▼
code resolves placeRef → place      (providers/places)
code resolves timeRef  → time range (core/time/resolve.ts, Clock, Europe/London)
   │
   ▼
WeatherProvider.forecast(place, range)      (mock by default)
   │
   ▼
pure scorer (umbrella / route / best-window / generic) + merged thresholds
   │
   ▼
template answer (core/answer/templates.ts)
   │
   ▼
optional LLM rephrase: same facts, same numbers, or the template is used as-is
```

The allowed activity ids in the `Intent` schema are built per request: built-ins + the user's custom activities + `"other"`. For `"other"` the LLM fills bounded `customConditions`, and the generic scorer uses them.

## Proactive path

```
Clock tick (SimulatedClock in the demo)
   │
   ▼
engine/tick.ts: for each active routine, find next occurrences in the look-ahead (rrule)
   │
   ▼
forecast for the routine's place + time ──► scorer ──► score
   │
   ▼
shouldNotify: relevant? material? new? actionable? allowed (quiet hours, prefs)?
              hysteresis: warn at ≥ 0.6, all-clear < 0.3, max one update per occurrence
   │
   ▼
INSERT notification with UNIQUE dedup_key  ──conflict──►  stop (already sent)
   │
   ▼
deliver to the in-app feed
```

The insert happens before delivery, so a repeated tick or a retry can never send the same alert twice.

## Boundaries

- `src/core`: pure, no IO, no `Date.now()`, no `fetch`. Biome blocks imports of db, providers, server, engine, `ai`, drizzle, better-sqlite3 and fs.
- `src/providers`: interfaces for clock, weather, places, LLM (and push later). Mock or local implementations are the default, except the LLM (Gemini adapter).
- `src/server` and `src/engine`: wire providers, db and core together.
- Network: weather, clock, places, notifications, db and tests are local/offline. The only outbound call on the default path is the LLM adapter (Gemini, to Google) when a key is set; it gets only the user message and the allowed activity list, never stored personal data. With `LLM_PROVIDER=ollama` the app is fully offline. No CDN fonts, no telemetry.

## Production path (not built in the POC)

| POC                                | Production                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| SQLite                             | Postgres                                                                     |
| Engine tick in-process             | Redis + BullMQ: scheduled tick jobs, one job per region/time bucket          |
| Mock weather provider              | Real API (Met Office DataHub or Open-Meteo), cached per cell                 |
| Seeded places + small postcode map | Real geocoding (postcodes.io)                                                |
| One region per place               | H3 cells to group users by location, so one forecast fetch serves many users |
| In-app feed                        | Web Push / APNs                                                              |
| Single demo user                   | Auth                                                                         |
| Gemini free tier / Ollama          | Same `LlmAdapter`, provider per env; paid Gemini tier or other provider      |

The core and the provider interfaces stay the same; only the implementations behind them change.
