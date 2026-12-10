# ADR-002: The LLM only parses intent

**Status:** Accepted

> Amended by ADR-005: the LLM is now a pluggable adapter with Gemini as the default; Ollama is optional, and evals run against the active adapter.

## Context

LLMs are good at understanding loose phrasing ("good for the beach on Saturday?") and bad at being consistent with numbers. A weather assistant that hallucinates a rain chance or a threshold is worse than useless. A small local model (Ollama) is also slower and less reliable than a hosted one.

## Decision

- The LLM turns user text into an `Intent` validated by Zod, via `generateText({ output: Output.object({ schema }) })`.
- Closed enums for anything that drives code: `kind`, and the activity id from a list built per request (built-ins + the user's custom activities + `"other"`).
- Free text for `placeRef` and `timeRef`; code resolves them (places provider, chrono-node, Luxon).
- For `"other"`, bounded `customConditions` (`maxRainProb` 0–1, `minTempC` −10–35, `maxWindMph` 0–60, `needsDaylight`).
- Pure scorers and `shouldNotify` in `src/core` make every weather decision. Templates write the answer.
- The LLM may rephrase a template. The rephrase may not change facts or numbers; if in doubt, use the template.
- If the LLM fails or is down, a keyword fallback builds the `Intent`.

## Consequences

- Answers are reproducible and unit-testable without a model.
- The app works with Ollama stopped.
- Tests mock the model with `MockLanguageModelV4`; an eval suite (`bun run test:evals`) checks intent quality against the real local model.
- Less "chatty" flexibility: questions outside the schema get a polite template, not a free-form answer.
