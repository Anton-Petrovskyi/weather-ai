# weather-ai

A personal weather assistant for the UK. Users ask in their own words ("Will I need an umbrella tomorrow?", "Is Saturday good for the beach?"). It answers to fit their plans, learns their routines, and messages them first only when it matters (for example, rain just before their usual cycle home). This repo is a lean home-assignment POC ("Plan A"): one monolith, one Node process, SQLite, and it runs fully offline after setup.

More detail: `docs/architecture.md`, `docs/decisions/`.

## Architecture rules (non-negotiable)

- **The LLM only turns user text into a Zod `Intent`** (and may rephrase a template answer). It never decides weather outcomes and never invents numbers.
- **Intent schema:** closed enums for anything that drives code: `kind`, and the activity id from an allowed list built per request (built-ins + the user's custom activities + `"other"`). Free text for `placeRef` and `timeRef`; code resolves them. For `"other"`, bounded `customConditions`: `maxRainProb` 0–1, `minTempC` −10–35, `maxWindMph` 0–60, `needsDaylight`.
- **All weather decisions are pure functions in `src/core`:** the scorers and `shouldNotify`.
- **`src/core` has no IO:** no `Date.now()`, no `fetch`, no db, no `ai`. Time comes from the injected `Clock`. Biome `noRestrictedImports` enforces the import boundary.
- **Every external dependency** (weather, clock, places/geocoding, push, LLM) sits behind an interface in `src/providers`. The mock or local implementation is the default.
- **Templates come first.** The app must still answer when Ollama is down (keyword fallback + templates).
- **Notifications:** insert the row with a unique `dedup_key` _before_ delivering. Never send twice. `shouldNotify` checks that the alert is relevant, material, new, actionable and allowed. Hysteresis: warn at ≥ 0.6, all-clear below 0.3, at most one update per occurrence.
- **Activities:** built-ins have their own scorers. Thresholds = shared defaults (`activities`) merged with per-user overrides (`user_activity_settings`). Custom activities are per-user rows that use the generic scorer, saved only after the user confirms. Nothing ever adds to the global list automatically.
- **No network calls on the default path:** no CDN fonts, no telemetry, no external APIs. Ollama runs on localhost.

## Tooling

- **Bun 1.2** is the package manager and script runner only (`bun install`, `bun run <script>`). `bun.lock` is committed.
- **Node 22 LTS (≥ 22.12)** is the runtime for the app, engine, tests and scripts. TS scripts run via `tsx`.
- No Bun-only APIs (`bun:sqlite`, `Bun.serve`, Bun redis). Never use `bun --bun`: it would swap Node for Bun at runtime.
- `"trustedDependencies": []` in package.json is on purpose. better-sqlite3 ships prebuilt binaries; letting Bun run its install script triggers node-gyp, which broke on this machine.
- Stack: TanStack Start 1.170 (React 19, Vite 8), Tailwind 4, Zod 4, Drizzle + better-sqlite3, Vercel AI SDK 7 + `@ai-sdk/openai-compatible` → Ollama, Luxon (Europe/London), rrule, chrono-node, Vitest, Biome 2, TypeScript 6 strict.
- Server functions: `createServerFn().validator(zodSchema).handler(...)` (note `.validator`, not `.inputValidator`).
- Structured LLM output: `generateText({ output: Output.object({ schema }) })`. `generateObject` is deprecated. Unit tests mock the model with `MockLanguageModelV4` from `ai/test`.

## Commands (all `bun run <name>`)

| Script                                                | What it does                                                           |
| ----------------------------------------------------- | ---------------------------------------------------------------------- |
| `dev`                                                 | Vite dev server on :3000                                               |
| `build` / `start`                                     | Production build; `start` serves `dist/` with srvx                     |
| `typecheck` / `lint` / `format`                       | `tsc --noEmit` / `biome check .` / `biome check --write .`             |
| `test` / `test:watch`                                 | Vitest unit tests (excludes `tests/evals`)                             |
| `test:evals`                                          | Intent golden set against local Ollama                                 |
| `check`                                               | typecheck + lint + test (definition of done)                           |
| `db:generate` / `db:migrate` / `db:seed` / `db:reset` | Drizzle migrations; `db:reset` = delete db, migrate, seed              |
| `llm:pull` / `llm:check`                              | `ollama pull $OLLAMA_MODEL` / check Ollama is up and the model exists  |
| `setup`                                               | install check → `db:reset` → `llm:check`                               |
| `demo:reset`                                          | db reset + simulated clock set to Monday 08:00 (`data/sim-clock.json`) |

Fresh clone: install Ollama (`brew install ollama`, start it) → `bun install` → `cp .env.example .env` → set `OLLAMA_MODEL` in `.env` → `bun run llm:pull` → `bun run setup` → `bun run dev` → open http://localhost:3000. Optional: `bun run demo:reset` before a demo. `setup` ends with `llm:check`, which fails with a clear message if Ollama is not running; the app still works without it.

Env (`.env`, validated by Zod in `src/config/env.ts`, fails fast): `LLM_PROVIDER`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `WEATHER_PROVIDER`, `CLOCK`, `NOTIFY`, `DATABASE_URL`, `TZ_DEFAULT`. See `.env.example`.

## Folder map

```
src/routes       TanStack routes (index = chat + feed + demo panel)
src/components   React UI
src/server       server functions: chat.ts, feed.ts, demo.ts
src/core         PURE logic: intent/ (schema, keyword-fallback), time/resolve.ts,
                 activities/ (umbrella, route, best-window, generic scorers, thresholds.ts),
                 notify/ (should-notify, dedup-key, templates), answer/templates.ts
src/engine       tick.ts: evaluates active routines on each clock tick
src/providers    clock/ (System, Simulated), weather/ (Mock: regions + baseline + scenarios),
                 llm/ (getModel: ollama wired; openai/anthropic stubs), places/ (seeded + postcodes)
src/db           schema, client, migrate, seed, reset, migrations/
src/config       env.ts
scripts/         install-check, llm-pull, llm-check, demo-reset
scenarios/       weather scenario JSON (commute-rain, sunny-saturday-brighton, flip-flop)
tests/evals      intent golden set (needs Ollama)
data/            gitignored: app.db, sim-clock.json
```

Tables: users, places, routines, activities, user_activity_settings, notifications (`dedup_key` UNIQUE), feedback, messages. Seed: demo user "Sam" (home Clapham, work Shoreditch); built-in activities umbrella, cycling, beach.

## Conventions

- TypeScript strict. Named exports. Small files. Import via the `@/` alias (`@/*` → `src/*`).
- Zod at every boundary: LLM output, server function input, scenario files, env.
- Tests sit next to the code as `*.test.ts`.
- Don't add dependencies without asking the user.
- Git: the user runs git write commands (add, commit, push) themselves. Claude only reads git state (status, diff, log) and suggests commands.

## Definition of done

- `bun run check` passes.
- New logic in `src/core` has unit tests.
- If a decision changed, update or add an ADR in `docs/decisions/`.

## Out of scope for the POC

Auth, real push, Postgres/Redis/queues, H3 geo-indexing, real geocoding, a real weather API. These are the production path, described in `docs/architecture.md`.
