# ADR-006: Proactive notification rules

**Status:** Accepted (2026-12-10).

## Context

The engine re-scores every watched routine on each clock tick. Forecasts change their mind, ticks repeat and the process can restart, yet users must get few, useful messages and never the same one twice.

## Decision

- `shouldNotify` (pure, `src/core/notify`) checks five rules in order; the first failure is the skip reason: **relevant** (active watch, occurrence still ahead, fresh hourly forecast) → **material** (risk crosses a level) → **new** (differs from what was sent) → **actionable** (lead time 20–60 min) → **allowed** (quiet hours, daily cap).
- Hysteresis per occurrence: warn at risk ≥ 0.6 (user-adjustable); all-clear below 0.3, only after a warning; at most one update (risk moved ≥ 0.2 or rain start moved ≥ 30 min, or rain back after an all-clear).
- The warn level learns from feedback: every second "Not needed" for the same activity raises it by 0.1, capped at 0.9 (`core/notify/warn-level.ts`); it is never lowered automatically. The assistant says so in the chat when it changes ("I'll only warn you about cycling when rain is 70%+ likely").
- The max lead is 60 min (it was 120): a heads-up an hour before is still actionable, and an hour-old forecast is less likely to flip again than a two-hour-old one. With 15-minute ticks a 17:00 ride is checked at 16:00, 16:15 and 16:30 (16:45 is under the 20-min min lead).
- Only `warn` counts toward the daily cap of 2. Updates and all-clears are exempt: they correct a message we already sent.
- Stale forecasts (> 180 min old) and daily-horizon data never alert.
- The DB's unique `dedup_key` `user:routine:date:kind` (date = the occurrence's London date) is the final never-twice guard: the row is inserted before delivery.
- Delivery is in-chat: marking the row delivered and appending it to the user's chat thread (an assistant message of kind `notification`) happen in one transaction, so a notification is in the thread exactly once. Its order is insertion order, its time the simulated clock. We chose this over merging the notifications table into the history query by time: one ordered thread is simpler to read, page and reply to, and keeps the true order under time travel.
- Replying to a notification: the latest one in the last few messages is the conversation's context. Feedback by text ("didn't need that") rates it like its buttons (same warn-level rule); a follow-up with no place or other activity ("what if I leave at 16:30?") is about its routine's trip. Code applies the context; the LLM still sees only the user's own messages.

## Consequences

- A flip-flopping forecast ends in silence, not a ping-pong: after warn → all-clear → update, a later drop stays silent because the max-one-update rule wins. The user's last message may then be "rain is back" while the newest forecast is dry; accepted for the POC.
- The mock's baseline is fair weather (rain chance ≤ 5%, ADR-008), so a plain day never reaches the umbrella's "maybe" band or the 0.6 warn level; only events (scenarios, custom weather) do.
- The risk the rules compare is rain risk, so proactive warnings are about rain: wind or cold alone shows in chat answers and on the calendar but never pings. The default Thursday gale is squally (65% rain) for that reason.
- Every skip carries a short reason and a code, so the demo panel can explain why nothing was sent.
- Alerts are explainable before they happen: the weather editor previews each routine's decision for an unsaved event with the same rules (`explainEffect` calls `shouldNotify` at the first tick that may alert, with the real history), so "why no alert?" is answered on screen ("0 mm/h means no rain falls", "33% is below your 60% alert level", "already started").
- The engine ticks every 15 minutes (`CLOCK=system`: a timer; simulated clock: the demo panel runs one tick per 15-minute step crossed), looking 60 min ahead (the max lead). Every weather change made in the demo also ticks at once: saving, moving, resizing or deleting a custom event, removing a scenario and clearing all weather. Notification `created_at` is simulated time.
- Demo time travel only moves forward (going back would leave notifications "from the future"; reset to go back). "Jump to" runs one tick at the target time; "+15 min" / "+1 h" tick every quarter hour crossed.
