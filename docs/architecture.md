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
code resolves placeRef → place      (core/places/resolve-place.ts, local postcode map)
code resolves timeRef  → time range (core/time/resolve.ts, Clock, Europe/London)
   │
   ▼
WeatherProvider.forecast(place, range)      (mock by default)
   │
   ▼
pure scorer (umbrella / route / best-window / generic) + merged thresholds
  (or, for bestTime, the best-time finder: core/activities/best-time.ts)
   │
   ▼
template answer (core/answer/templates.ts)
   │
   ▼
optional LLM rephrase: same facts, same numbers, or the template is used as-is
```

The allowed activity ids in the `Intent` schema are built per request: built-ins + the user's custom activities + `"other"`. For `"other"` the LLM fills bounded `customConditions`, and the generic scorer uses them. A custom activity row may carry `keywords` (other words for it); the keyword fallback matches those and the name before the built-in keywords.

Time words that name today ("this morning at 9", "tonight at 7", "today at 09:00") stay on today: if the time has passed while that part of the day is still under way, the answer covers the rest of it ("the rest of this morning (09:00 has passed)"); once it is over, the same time tomorrow ("tomorrow at 09:00 (this morning has passed)"). A bare "at 9" is the next 9 o'clock, as before.

### Replying to a notification

Delivered notifications are messages in the same thread (see the proactive path), so the user can answer them. The latest notification among the last few messages (`NOTIFICATION_CONTEXT_MESSAGES`, about three exchanges) is the conversation's context, loaded by code from the repository (`src/chat/conversation.ts`):

- **Feedback** ("didn't need that", "thanks, useful") rates that notification exactly like its 👍 / 👎 buttons (one rating per notification, a "Not needed" counted once), including the warn-level raise; when the level goes up, the reply says so ("I'll only warn you about cycling when rain is 70%+ likely"). With no notification in context, feedback is stored against the previous answer.
- **A follow-up** with no place and no other activity, and no time or only a departure time ("what if I leave at 16:30?", "what if I leave earlier?", "show the hourly forecast"), is about that routine's trip (`src/chat/ground-trip.ts`): its activity, its start place and route, and the occurrence's departure, moved to the time asked (`core/time/trip-time.ts`; "earlier"/"later" = 30 min). Its hourly strip shows the hours around the trip. Anything with a place, another activity or a day ("tomorrow") is a fresh question.

- **"When's best?"** ("what if I schedule it later?", "what time should I pick?", "can I move it?") is an `activity_check` with `bestTime: true` for that routine (`src/chat/ground-best-time.ts`): its activity, place(s) and length, searched over the rest of the occurrence's day (from the planned start for "later", else from now) up to 22:00, or the end of daylight for a daylight activity. The pure finder (`core/activities/best-time.ts`) slides the routine's length in 15-minute steps and picks the best slot; the template (`core/answer/best-time-templates.ts`) says "Best time for soccer today: 12:00–14:00 at Clapham Common, dry, 23°C, light wind. The rain (~90%) lasts until about 12:00. Also fine: …". The strip marks the slot's hours, and two chips follow: "Move my soccer to 12:00" (the usual change card, for the weekly routine) and "Show the hourly forecast". Without an alert, "best time for swimming tomorrow" searches the named day (else the rest of today) at the routine's place and length if there is one.

The LLM never sees a notification's text: `recentUserMessages` returns only the user's own messages (notifications are assistant messages). It gets one label line instead, "Context: the user just got a rain alert for their soccer at 09:00 today." (activity, time and day; no place or address), and the rest of the context is applied by code after the `Intent` comes back. If the LLM still answers `unsupported` to a follow-up that matches the follow-up words, code replaces it with the keyword fallback's reading in that context (trace: `context-fallback`).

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
deliver: mark it delivered + append it to the user's chat thread (one transaction)
```

The insert happens before delivery, so a repeated tick or a retry can never send the same alert twice. Delivery (`NOTIFY=feed`, the in-app channel) appends an assistant message of kind `notification` (`messages.notification_id`, title and body copied) in the same transaction that marks the row delivered, so every delivered notification is in the thread exactly once. The chat shows it as an amber 🔔 bubble with its simulated time, 👍 Useful / 👎 Not needed and two quick replies ("What if I leave earlier?", "Show the hourly forecast"), and polls every 3 s (plus a refetch after every demo action) so deliveries appear live. Every message is stamped with the simulated clock and the thread is ordered by insertion, which is the order things happened: alerts delivered during a time jump carry their own tick times and land before the next message. Deleting a routine deletes its notifications; their messages stay (`notification_id` set null) and show as words only.

Routines are added in the chat (saved only after a Yes, or Watch it on an offer card) and listed in the My routines tab, where they can be paused (`active = false`: the tick and the Today card skip them) or deleted together with their past alerts and feedback.

Places: the user's home and work are seeded (plus two saved places the seeded Soccer and Swimming routines use); more are saved as `saved` places in the My places tab or from the chat ("my gym is at SE1" → `save_place` intent → Save/Cancel card, inserted only after Save). Their location always comes from the local postcode map (outward code → approximate centroid and forecast region); there is no geocoding. A place can't be deleted while any routine (even a paused one) starts or ends there, and home and work can't be deleted at all. See ADR-007.

### Learning and changing routines in the chat

- **The offer.** After an `activity_check` is answered (or its place is unknown), `src/chat/routine-offers.ts` records the question in `activity_questions` (activity, start/end place ids, the local time it was about on a quarter hour, the weekday, the date it was asked) and asks `suggestRoutine` (`core/routines/suggest-routine.ts`, pure) whether to offer. The first time it is a soft footer under the answer ("Is this a regular thing? Tell me the days and time — I'll keep an eye on the weather and message you only when it changes." [Set it up] · Not now · Don't ask about cycling); the same activity, start place and time (±60 min) on two different days makes it strong (the card open, "You've asked about cycling around 17:00 on Mon and Tue."). Prefill: the asked weekday (Mon–Fri for a weekday commute: cycling, umbrella, home ↔ work; strong: the asked days, Mon–Fri when all were weekdays), the asked time rounded to 15 min (a day part's start: morning 08:00, afternoon 13:00, evening 18:00), 30 min for a ride and 60 otherwise, and the question's places (a commute with no place named: home → work before 15:00, work → home after). Guards: no offer when a routine (active or paused) covers the activity on that weekday ±60 min, while snoozed (Not now: 7 days), after Don't ask, or when the activity was already offered that day. An "other" activity ("school pickup") is offered as a new activity plus routine; Watch it saves both in one transaction. When the place was unknown, the card says 'Add the place first: tell me "my school is at SW9"' and waits for a place to be chosen.
- **Typed reply.** Right after the offer, "weekdays at 8:15" is that routine (`src/chat/offer-context.ts`): the keyword fallback reads repeating days + a clock time as `save_routine`, and the LLM is told only the offered activity's name ("Assistant just asked: is cycling a regular thing?"). The offer's activity and places are used, then the usual confirm card.
- **Changes.** `change_routine` intents pick their routine in code: the latest notification's routine (same activity or none named), else the user's routines for that activity: one → it, several → "Which one?" with the routines as chips, none → "You don't have a cycling routine…". `applyRoutineChange` (pure) applies days (replace) → removeDays → time (wins over a shift) → duration, refusing a change that leaves no days (offers Delete), a shift past midnight, or no change. The card shows the diff ("Ride home: Mon–Fri 17:00 → 16:00?"); stop offers Delete / Pause / Keep it. The routine is edited in place on confirm.
- **Re-check.** Every routine save or change from the chat runs one engine tick at the clock's now (`ChatDeps.recheck`, wired to `runDemoTick` in `src/server/deps.ts`), and the client announces `demo:changed`, so Today, My routines, the last-check line and the chat refresh.

## Weather model and the weather editor

The mock baseline is deliberately flat fair weather (22–24°C, dry, light wind; ADR-008). Every other weather is an event on top, applied in this order (later wins): active file scenarios (versions picked by issue time) → custom events drawn in the weather editor (`customWeather` in `data/demo-state.json`). The forecast, the engine, the Today tab, the chat and the editor all read the same layers on every request.

The Demo panel's "Start from scratch" buttons (`src/engine/demo-clears.ts`, scoped to the demo user) empty the world so a demo can build it up again: Clear weather (every custom event and scenario; ticks), Clear routines (all of them, active or paused, with their notifications and feedback in one transaction; custom activities and warn levels stay; ticks) and Clear places (saved places only: home and work are the profile the chat's "home"/"work" need, and a place a routine still uses is kept and named). Reset demo brings the seeded routines, places and default weather back.

The weather editor (below the main grid) shows one region's week like a calendar app: the effective numbers of every hour as tooltips, every block in effect as of the simulated now (scenario blocks locked and named by source; custom events created, moved and resized by dragging in 15-minute steps), a 📋 chip per scenario with its forecast version timeline, ⏳ ghost blocks for each scenario's next version, region tab badges, the user's routine bars and the now line. It is the one place to manage weather: Reset fills it with default weather from the scenario files (versioned ones locked, plain ones as editable events), × removes a scenario, and the Demo panel's "Clear weather" empties it. Every change (save, move, resize, delete, remove, clear) runs a tick at once, so the assistant reacts straight away. The hourly forecast takes every hour an event overlaps, even partly. Server functions: `src/server/weather-editor.ts`; logic: `src/engine/weather-week.ts`, `weather-events.ts`; pure maths: `src/lib` (calendar, drag, lanes, kinds, validation).

Alerts are explainable before saving: the event popover's "Effect on your routines" previews, live, what the draft (or a 🔒 block) does to each routine occurrence it touches (active and paused): "alert at 13:00 (rain 70%)" or one reason it stays quiet (not affected, paused, already started, 0 mm/h is no rain, below your alert level, already warned, daily cap, update limit). It uses the same rules: `explainEffect` (`src/core/notify`) runs `shouldNotify` at the first tick that may alert and words its skip code with the score's numbers; `src/engine/weather-effect.ts` scores with the draft in memory and the real notification history, and never writes, ticks or delivers.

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
| Notifications in the chat thread   | Web Push / APNs, opening the chat thread                                     |
| Single demo user                   | Auth                                                                         |
| Gemini free tier / Ollama          | Same `LlmAdapter`, provider per env; paid Gemini tier or other provider      |

The core and the provider interfaces stay the same; only the implementations behind them change.
