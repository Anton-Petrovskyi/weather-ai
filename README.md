# weather-ai

A personal weather assistant for the UK. Ask in your own words ("Will I need an umbrella tomorrow?", "Is Saturday good for the beach?") and get an answer that fits your plans. It learns your routines and messages you first only when it matters.

This is a lean proof of concept: one Node process, SQLite, a mock weather provider and a local LLM (Ollama). After setup it runs fully offline.

## Prerequisites

- [Bun](https://bun.sh) 1.2+ (installs packages and runs scripts)
- Node.js 22.12+ (runs the app)
- [Ollama](https://ollama.com) (optional; without it the app falls back to keyword matching and templates)

## Quick start

```bash
brew install ollama && ollama serve   # optional, in another terminal
bun install
cp .env.example .env                  # then set OLLAMA_MODEL
bun run llm:pull
bun run setup                         # install check, db reset + seed, Ollama check
bun run dev                           # http://localhost:3000
```

Before a demo: `bun run demo:reset` (fresh db, simulated clock at Monday 08:00).

## Useful commands

- `bun run check`: typecheck, lint and unit tests
- `bun run test:evals`: intent evals against local Ollama
- `bun run build && bun run start`: production build and server

## More

- [CLAUDE.md](./CLAUDE.md): rules, commands and folder map
- [docs/architecture.md](./docs/architecture.md): how a request and a proactive alert flow
- [docs/decisions/](./docs/decisions/): architecture decision records
