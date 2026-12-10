# weather-ai

A personal weather assistant for the UK. Ask in your own words ("Will I need an umbrella tomorrow?", "Is Saturday good for the beach?") and get an answer that fits your plans. It learns your routines and messages you first only when it matters.

This is a lean proof of concept: one Node process, SQLite, a mock weather provider and a pluggable LLM (Gemini by default, Ollama as a local option). Everything runs locally except the call to Gemini; with Ollama it runs fully offline. With no LLM at all it falls back to keyword matching and templates.

## Prerequisites

- [Bun](https://bun.sh) 1.2+ (installs packages and runs scripts)
- Node.js 22.12+ (runs the app)
- A Gemini API key (free tier is fine; see below)
- [Ollama](https://ollama.com) (optional, only for a local LLM)

## Quick start

```bash
bun install
cp .env.example .env                  # then set GEMINI_API_KEY
bun run setup                         # install check, db reset + seed, LLM check
bun run dev                           # http://localhost:3000
```

### Get a Gemini API key

1. Go to https://aistudio.google.com/apikey and sign in with a Google account (the UK is a supported region).
2. Accept the terms and click **Create API key**. New users get a default Google Cloud project; existing Cloud users may need to import or select one.
3. Copy the key into `.env`: `GEMINI_API_KEY=...` (and `LLM_PROVIDER=gemini`). Never commit `.env`.
4. Run `bun run llm:check`. It should print ✓.

There is a free tier; rate limits are shown in AI Studio. Note: on the free tier your chat text goes to Google and may be used to improve its products. Fine for a local demo; revisit for production (see ADR-005).

### Use Ollama instead (optional, fully offline)

```bash
brew install ollama && ollama serve   # or: brew services start ollama
# in .env: OLLAMA_MODEL=<model>, LLM_PROVIDER=ollama
bun run llm:pull
bun run llm:check
```

Before a demo: `bun run demo:reset` (clears and reseeds the db in place, so it is safe while the server runs; simulated clock back to Monday 08:00; default weather back). `bun run db:reset` deletes the db file: stop the server first.

The **Demo controls** panel has the clock (+15 min, +1 h, Jump to) with the last check under it (what was sent, and why each other routine stayed quiet), then **Start from scratch**: Clear weather, Clear routines, Clear places and Reset demo. Clear weather makes every region sunny all week; Clear routines deletes every routine (active or paused) with its notifications and feedback, but keeps custom activities and warn levels; Clear places deletes your saved places but keeps home, work and any place a routine still uses (clear routines first to remove them all). Each asks first and says what it cleared. To demo from nothing: clear all three, add a place (chat or My places), a routine (chat) and a rain block in the weather editor, then move the clock. Reset demo brings the default routines, places and weather back.

The **Weather editor** at the bottom of the page starts with a different kind of weather on each day of the demo week: Mon ⛅ cloudy and cool, Tue rain for the ride home (commute-rain), Wed a forecast that flips (flip-flop), Thu 💨 a squally gale over the 14:00 swim and 🌧 rain over the 17:00 ride home, Fri 🌦 showers over the 09:00 soccer, Sat 🌡 heat, Sun ⛈ thunderstorms (Brighton: a sunny Saturday, a showery Sunday). Drag to create, move or resize weather in 15-minute steps; saving applies at once and the assistant re-checks your routines. 🔒 blocks come from versioned scenarios: click their 📋 chip for the forecast versions, × removes one. The Demo panel's Clear weather makes the whole week sunny; Reset demo brings the defaults back.

Notification timeline with the defaults (heads-ups come 20–60 min ahead): Mon nothing; Tue 16:00 rain warning for the ride home; Wed 16:00 warning, 16:15 all-clear, 16:30 "rain is back"; Thu 13:00 swim warning and 16:00 ride-home warning (delete or move Thursday's evening rain in the calendar and the all-clear follows at once); Fri 08:00 soccer warning. They arrive in the chat as 🔔 bubbles: rate them (👍 / 👎), tap a quick reply, or just answer ("didn't need that", "what if I leave at 16:30?").

## Useful commands

- `bun run check`: typecheck, lint and unit tests
- `bun run test:evals`: intent evals against the active LLM
- `bun run build && bun run start`: production build and server

## More

- [CLAUDE.md](./CLAUDE.md): rules, commands and folder map
- [docs/architecture.md](./docs/architecture.md): how a request and a proactive alert flow
- [docs/decisions/](./docs/decisions/): architecture decision records
