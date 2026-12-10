# ADR-004: Bun for installs and scripts, Node as runtime

**Status:** Accepted

## Context

Bun installs packages fast and runs scripts well. But its runtime still differs from Node in places that matter here (native addons like better-sqlite3, Vite and Vitest internals), and Bun-only APIs would lock the code to Bun.

## Decision

- Bun 1.2 is the package manager and script runner: `bun install`, `bun run <script>`. `bun.lock` is committed.
- Node 22 LTS (≥ 22.12) runs the app, engine, tests and scripts. Bin shebangs are `#!/usr/bin/env node`, so `bun run dev` starts Vite on Node. TS scripts run via `tsx`.
- No Bun-only APIs (`bun:sqlite`, `Bun.serve`, Bun redis). Never `bun --bun`, which forces the Bun runtime.
- `"trustedDependencies": []` in package.json on purpose. better-sqlite3 13 ships prebuilt binaries for Node 22. If Bun runs its install script, it falls back to node-gyp, which broke on this machine.
- `bun run start` uses srvx to serve the build. TanStack Start's build emits a fetch handler, not a standalone server, so it needs a small host. srvx runs on Node (user approved).

## Consequences

- Fast installs, and runtime behaviour matches what production Node would do.
- Contributors need both Bun and Node installed.
- If better-sqlite3 has no prebuild for a platform, someone must build it by hand (or add it to `trustedDependencies` with a working toolchain).
- Copy-pasted scaffold commands with `bun --bun` must be removed.
