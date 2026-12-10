# ADR-005: Pluggable LLM adapters, Gemini by default

**Status:** Accepted (2026-12-10). Amends ADR-002.

## Context

The POC used a local 7–8B model through Ollama. It was slow and its intent parsing was weaker than a hosted model's. We want better, faster intent parsing by default, keep a fully local option, and make it cheap to try other providers (OpenAI, Anthropic) later.

## Decision

- The LLM sits behind an adapter interface in `src/providers/llm/adapter.ts`: `LlmAdapter { id; modelId; isConfigured(); model(): LanguageModel; providerOptions?; check(): Promise<LlmCheckResult> }`, plus `LlmNotConfiguredError`.
- One file per provider:
  - `gemini.ts` (`createGeminiAdapter`): `@ai-sdk/google` 4.0.137 (approved by the user), `GEMINI_MODEL=gemini-3.5-flash-lite`, `thinkingLevel: 'minimal'` for speed. **Default.**
  - `ollama.ts` (`createOllamaAdapter`): `@ai-sdk/openai-compatible` → `http://localhost:11434/v1`.
- `index.ts` holds a registry (`Record<LlmProviderId, (env) => LlmAdapter>`) and `createLlmAdapter(env)`. The old `getModel()` / `model.ts` is removed.
- Callers only see `LlmAdapter`. The intent code calls `generateText({ model: adapter.model(), providerOptions: adapter.providerOptions, output: Output.object({ schema }) })`, so every provider gets the same Zod `Intent` schema and validation. ADR-002's rule (the LLM only parses intent) is unchanged.
- Pick the provider with `LLM_PROVIDER=gemini|ollama` in `.env`.
- A missing `GEMINI_API_KEY` is not an env error: the adapter reports `isConfigured() === false` and chat uses the keyword fallback + templates.
- `bun run llm:check` checks the active adapter. Gemini: `GET https://generativelanguage.googleapis.com/v1beta/models/<model>` with the `x-goog-api-key` header (metadata only, no tokens); reports a missing/invalid key or unknown model. Ollama: reachable and model pulled.
- `bun run llm:pull` always pulls `OLLAMA_MODEL`, whatever `LLM_PROVIDER` is, and hints to set `LLM_PROVIDER=ollama` to use it.
- `bun run test:evals` runs against the active adapter. Unit tests never hit the network: adapter tests cover selection and config; LLM behaviour is mocked with `MockLanguageModelV4`.
- Adding a provider: a new `src/providers/llm/<name>.ts` implementing `LlmAdapter`, an entry in the registry and `LLM_PROVIDER_IDS`, env vars in `src/config/env.ts` and `.env.example`. Ask the user before adding the SDK package.

## Consequences

- **Network rule changes.** Before: no network calls on the default path. Now: weather, clock, places, notifications, db and tests stay local/offline with mocks as defaults; the only outbound call on the default path is the LLM adapter (Gemini, to Google) when a key is set. With `LLM_PROVIDER=ollama` the app is fully offline again. Still no CDN fonts, no telemetry, no other external APIs.
- **Data and terms.** Users' raw chat text goes to Google. On Gemini's free tier, Google may use prompts to improve its products (paid-tier data terms apply to UK/EEA/CH use), and Google's terms say apps offered to users in the UK/EEA/CH must use paid services. Fine for a local POC/demo; revisit for production (paid tier or another provider). Keep prompts minimal: the user message and the allowed activity list only, never stored personal data such as home or work addresses.
- **Setup.** A fresh clone needs a Gemini API key (from AI Studio) in `.env`; Ollama is optional. The key is never committed (`.env` is gitignored) and Claude does not read `.env`.
- **Resilience unchanged.** With no key, an invalid key or a provider outage, the app still answers via the keyword fallback and templates.
- **Switching back to Ollama:** `brew install ollama` → `ollama serve` (or `brew services start ollama`) → set `OLLAMA_MODEL` → `bun run llm:pull` → set `LLM_PROVIDER=ollama` → `bun run llm:check`.
- Eval results now depend on which adapter is active; compare runs only for the same provider and model.
