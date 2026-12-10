// Unit tests: colocated *.test.ts files, Node environment, no network.
// Evals (tests/evals) need a local Ollama model and run via `bun run test:evals`.
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    exclude: [...configDefaults.exclude, 'tests/evals/**'],
  },
})
