# ADR-006: Proactive notification rules

**Status:** Accepted (2026-12-10).

## Context

The engine re-scores every watched routine on each clock tick. Forecasts change their mind, ticks repeat and the process can restart, yet users must get few, useful messages and never the same one twice.

## Decision

- `shouldNotify` (pure, `src/core/notify`) checks five rules in order; the first failure is the skip reason: **relevant** (active watch, occurrence still ahead, fresh hourly forecast) → **material** (risk crosses a level) → **new** (differs from what was sent) → **actionable** (lead time 20–120 min) → **allowed** (quiet hours, daily cap).
- Hysteresis per occurrence: warn at risk ≥ 0.6 (user-adjustable); all-clear below 0.3, only after a warning; at most one update (risk moved ≥ 0.2 or rain start moved ≥ 30 min, or rain back after an all-clear).
- Only `warn` counts toward the daily cap of 2. Updates and all-clears are exempt: they correct a message we already sent.
- Stale forecasts (> 180 min old) and daily-horizon data never alert.
- The DB's unique `dedup_key` `user:routine:date:kind` (date = the occurrence's London date) is the final never-twice guard: the row is inserted before delivery.

## Consequences

- A flip-flopping forecast ends in silence, not a ping-pong: after warn → all-clear → update, a later drop stays silent because the max-one-update rule wins. The user's last message may then be "rain is back" while the newest forecast is dry; accepted for the POC.
- The mock's baseline drizzle (chance capped at 25%) can reach the umbrella's "maybe" band (20–40%) in wetter regions (Manchester, Edinburgh), so chat may say "maybe pack one". It never alerts: that is far below the 0.6 warn level.
- Every skip carries a short reason, so the demo feed can explain why nothing was sent.
