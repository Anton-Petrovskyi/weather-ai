# ADR-001: Single monolith with SQLite

**Status:** Accepted

## Context

This is a home-assignment POC. It has to run on one laptop, set up in minutes, work offline, and be easy to review. There is one demo user and a small amount of data.

## Decision

- One Node process: TanStack Start serves the UI, the server functions and the proactive engine.
- SQLite via better-sqlite3 and Drizzle ORM. The db file is `./data/app.db`; migrations live in `src/db/migrations`.
- The engine runs in-process on clock ticks. No queue, no cache, no separate worker.
- `bun run db:reset` rebuilds the db from migrations and seed data.

## Consequences

- No services to install or run besides the app (and optional Ollama).
- Reviewers can reset to a known state in one command.
- Not horizontally scalable; SQLite has a single writer. Fine for a POC.
- Drizzle keeps the schema portable, so moving to Postgres is mostly a driver and migration change.
- The `dedup_key` UNIQUE constraint gives "never send twice" without a distributed lock.
- Production path (Postgres, Redis + BullMQ) is described in `docs/architecture.md`.
