# weather-ai

A personal weather assistant for the UK. Users ask in their own words ("Will I need an umbrella tomorrow?", "Is Saturday good for the beach?"). It answers to fit their plans, learns their routines, and messages them first only when it matters (for example, rain just before their usual cycle home). This repo is a lean home-assignment POC ("Plan A"): one monolith, one Node process, SQLite. Everything runs locally except the LLM call (Gemini by default; Ollama for fully offline).

More detail: `docs/architecture.md`, `docs/decisions/`.

## Architecture rules (non-negotiable)

- **The LLM only turns user text into a Zod `Intent`** (and may rephrase a template answer). It never decides weather outcomes and never invents numbers.
- **Intent schema:** closed enums for anything that drives code: `kind`, and the activity id from an allowed list built per request (built-ins + the user's custom activities + `"other"`). Free text for `placeRef` and `timeRef`; code resolves them. For `"other"`, bounded `customConditions`: `maxRainProb` 0–1, `minTempC` −10–35, `maxWindMph` 0–60, `needsDaylight`.
- **All weather decisions are pure functions in `src/core`:** the scorers and `shouldNotify`.
- **`src/chat` orchestrates** (deps injected via `src/server/deps.ts`); `src/core` stays pure.
- **`src/core` has no IO:** no `Date.now()`, no `fetch`, no db, no `ai`. Time comes from the injected `Clock`. Biome `noRestrictedImports` enforces the import boundary.
- **Every external dependency** (weather, clock, places/geocoding, push, LLM) sits behind an interface in `src/providers`. The mock or local implementation is the default, except the LLM: it is an `LlmAdapter` (`src/providers/llm/adapter.ts`), Gemini by default, Ollama switchable via `LLM_PROVIDER`. Callers only see `LlmAdapter`.
- **Templates come first.** The app must still answer with no LLM (no key, provider down, bad output): keyword fallback + templates.
- **Notifications:** insert the row with a unique `dedup_key` _before_ delivering. Never send twice. `shouldNotify` checks that the alert is relevant, material, new, actionable and allowed. Hysteresis: warn at ≥ 0.6, all-clear below 0.3, at most one update per occurrence.
- **Activities:** built-ins have their own scorers. Thresholds = shared defaults (`activities`) merged with per-user overrides (`user_activity_settings`). Custom activities are per-user rows that use the generic scorer, saved only after the user confirms. Nothing ever adds to the global list automatically.
- **Network:** weather, clock, places, notifications, db and tests stay local/offline (mocks are the default). The ONLY outbound call on the default path is the LLM adapter (Gemini → Google) when `GEMINI_API_KEY` is set. With `LLM_PROVIDER=ollama` the app is fully offline. No CDN fonts, no telemetry, no other external APIs. Send the LLM only the user message + the allowed activity list, never stored personal data (home/work addresses).

## Tooling

- **Bun 1.2** is the package manager and script runner only (`bun install`, `bun run <script>`). `bun.lock` is committed.
- **Node 22 LTS (≥ 22.12)** is the runtime for the app, engine, tests and scripts. TS scripts run via `tsx`.
- No Bun-only APIs (`bun:sqlite`, `Bun.serve`, Bun redis). Never use `bun --bun`: it would swap Node for Bun at runtime.
- `"trustedDependencies": []` in package.json is on purpose. better-sqlite3 ships prebuilt binaries; letting Bun run its install script triggers node-gyp, which broke on this machine.
- Stack: TanStack Start 1.170 (React 19, Vite 8), Tailwind 4, Zod 4, Drizzle + better-sqlite3, Vercel AI SDK 7 + `@ai-sdk/google` (Gemini, default) + `@ai-sdk/openai-compatible` (Ollama), Luxon (Europe/London), rrule, chrono-node, Vitest, Biome 2, TypeScript 6 strict.
- Server functions: `createServerFn().validator(zodSchema).handler(...)` (note `.validator`, not `.inputValidator`).
- Structured LLM output: `generateText({ model: adapter.model(), providerOptions: adapter.providerOptions, output: Output.object({ schema }) })`. `generateObject` is deprecated. Unit tests never hit the network: adapter tests cover selection/config only; LLM behaviour is mocked with `MockLanguageModelV4` from `ai/test`.

## Commands (all `bun run <name>`)

| Script                                                | What it does                                                           |
| ----------------------------------------------------- | ---------------------------------------------------------------------- |
| `dev`                                                 | Vite dev server on :3000                                               |
| `build` / `start`                                     | Production build; `start` serves `dist/` with srvx                     |
| `typecheck` / `lint` / `format`                       | `tsc --noEmit` / `biome check .` / `biome check --write .`             |
| `test` / `test:watch`                                 | Vitest unit tests (excludes `tests/evals`)                             |
| `test:evals`                                          | Intent golden set vs the active LLM (~21 real calls; run manually)     |
| `check`                                               | typecheck + lint + test (definition of done)                           |
| `db:generate` / `db:migrate` / `db:seed` / `db:reset` | Drizzle migrations; `db:reset` = delete db, migrate, seed              |
| `llm:pull`                                            | `ollama pull $OLLAMA_MODEL`, whatever `LLM_PROVIDER` is                |
| `llm:check`                                           | Active adapter: key/model + a 1-token generation probe                 |
| `setup`                                               | install check → `db:reset` → `llm:check`                               |
| `demo:reset`                                          | clear + reseed the db in place (safe while the server runs) + sim clock to Mon 14 Jun 2027 08:00 |

Fresh clone: `bun install` → `cp .env.example .env` → add `GEMINI_API_KEY` to `.env` (the user does this; never commit it, never read `.env`) → `bun run setup` → `bun run dev` → open http://localhost:3000. Optional: `bun run demo:reset` before a demo. `setup` ends with `llm:check`, which fails with a clear message if the key is missing/invalid; the app still works without it. Ollama is optional: `brew install ollama` → `ollama serve` → set `OLLAMA_MODEL` → `bun run llm:pull` → `LLM_PROVIDER=ollama`.

Env (`.env`, validated by Zod in `src/config/env.ts`, fails fast): `LLM_PROVIDER` (`gemini` | `ollama`), `GEMINI_API_KEY` (may be empty → keyword fallback), `GEMINI_MODEL`, `LLM_REPHRASE` (default false: optional Gemini rephrase of template answers, numbers-checked), `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `WEATHER_PROVIDER`, `CLOCK`, `NOTIFY`, `DATABASE_URL`, `TZ_DEFAULT`. See `.env.example`.

## Folder map

```
src/routes       TanStack routes (index = chat + feed + demo panel)
src/components   React UI
src/server       server functions: chat.ts, feed.ts, demo.ts
src/chat         application layer: understand → ground → decide → speak, actions; uses injected
                 deps; src/core never imports it
src/core         PURE logic: intent/ (schema, keyword-fallback), time/resolve.ts,
                 activities/ (umbrella, route, best-window, generic scorers, thresholds.ts),
                 notify/ (should-notify, dedup-key, templates), places/ (place resolution),
                 routines/ (weekly rule + occurrences), preferences/ (preference → threshold
                 overrides), answer/ (answer/reply templates, hourly strip, numbers check),
                 lib/ (tiny numeric helpers)
src/engine       tick.ts: evaluates active routines on each clock tick
src/providers    clock/ (System, Simulated), weather/ (Mock: regions + baseline + scenarios),
                 llm/ (adapters: gemini (default), ollama; registry in index.ts), places/ (seeded + postcodes)
src/db           schema, client, migrate, seed, reset, migrations/
src/config       env.ts
scripts/         install-check, llm-pull, llm-check, demo-reset
scenarios/       weather scenario JSON (commute-rain, sunny-saturday-brighton, flip-flop)
tests/evals      intent golden set (needs the active LLM)
data/            gitignored: app.db, sim-clock.json
```

Tables: users, places, routines, activities, user_activity_settings, notifications (`dedup_key` UNIQUE), feedback, messages. Seed: demo user "Sam" (home Clapham, work Shoreditch); built-in activities umbrella, cycling, beach.

## Conventions

- TypeScript strict. Named exports. Small files. Import via the `@/` alias (`@/*` → `src/*`).
- Zod at every boundary: LLM output, server function input, scenario files, env.
- Tests sit next to the code as `*.test.ts`.
- Don't add dependencies without asking the user.
- New LLM provider: add `src/providers/llm/<name>.ts` implementing `LlmAdapter`, register it in `index.ts` and `LLM_PROVIDER_IDS`,
  add its env vars to `src/config/env.ts` and `.env.example`. Ask the user before adding the SDK package.
- Git: the user runs git write commands (add, commit, push) themselves. Claude only reads git state (status, diff, log) and suggests commands.

## Code style (readability first)

- Short functions (aim ≤ 20 lines) that do one thing; name them for what they return or decide (`pickForecastVersion`, `isInQuietHours`).
- Descriptive names, no abbreviations; named constants instead of magic numbers (`MIN_LEAD_MIN = 20`, not `20`).
- Early returns over nested `if`/`else`; no clever one-liners. Prefer plain data + pure functions over classes (classes only for stateful adapters like clocks/providers).
- One idea per file; a 2–5 line header comment says what the module is for. Comment the *why*, not the *what*.
- Tests read like specs: `describe` the unit, `it('warns when rain starts 40 min before the ride')`; small builders/fixtures over copy-pasted objects.
- Simplest thing that works: no speculative abstractions or options nobody uses yet.

## Definition of done

- `bun run check` passes.
- New logic in `src/core` has unit tests.
- If a decision changed, update or add an ADR in `docs/decisions/`.

## Out of scope for the POC

Auth, real push, Postgres/Redis/queues, H3 geo-indexing, real geocoding, a real weather API. These are the production path, described in `docs/architecture.md`.
