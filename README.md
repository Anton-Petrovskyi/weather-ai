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

Before a demo: `bun run demo:reset` (clears and reseeds the db in place, so it is safe while the server runs; simulated clock back to Monday 08:00). `bun run db:reset` deletes the db file: stop the server first.

## Useful commands

- `bun run check`: typecheck, lint and unit tests
- `bun run test:evals`: intent evals against the active LLM
- `bun run build && bun run start`: production build and server

## More

- [CLAUDE.md](./CLAUDE.md): rules, commands and folder map
- [docs/architecture.md](./docs/architecture.md): how a request and a proactive alert flow
- [docs/decisions/](./docs/decisions/): architecture decision records
