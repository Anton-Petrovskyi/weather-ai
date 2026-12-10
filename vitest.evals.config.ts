// Evals: intent golden set run against the real local Ollama model.
// Slow and non-deterministic, so kept out of `bun run test` / `bun run check`.
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    include: ['tests/evals/**/*.eval.ts'],
    testTimeout: 60_000,
  },
})
