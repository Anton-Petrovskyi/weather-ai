// Environment configuration: one Zod schema for every variable the app reads.
// `getEnv()` loads ./.env once (Node's built-in loader, no dotenv) and caches the result;
// `parseEnv()` is pure so scripts and tests can validate any record.
// Nothing here does IO at import time.
import { existsSync } from 'node:fs'
import { z } from 'zod'

export const PLACEHOLDER_MODEL = '__choose_me__'

export const EnvSchema = z.object({
  LLM_PROVIDER: z.enum(['ollama', 'openai', 'anthropic']).default('ollama'),
  OLLAMA_BASE_URL: z.url().default('http://localhost:11434/v1'),
  OLLAMA_MODEL: z.string().min(1),
  WEATHER_PROVIDER: z.enum(['mock']).default('mock'),
  CLOCK: z.enum(['simulated', 'system']).default('simulated'),
  NOTIFY: z.enum(['feed']).default('feed'),
  DATABASE_URL: z.string().min(1).default('./data/app.db'),
  TZ_DEFAULT: z.string().min(1).default('Europe/London'),
})

export type Env = z.infer<typeof EnvSchema>

/** Validate a raw env record. Throws a readable, multi-line Error listing every bad variable. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = EnvSchema.safeParse(source)
  if (result.success) return result.data
  const lines = result.error.issues.map((issue) => {
    const path = issue.path.join('.') || '(root)'
    return `  - ${path}: ${issue.message}`
  })
  throw new Error(
    [
      'Invalid environment configuration:',
      ...lines,
      'Hint: copy .env.example to .env (cp .env.example .env) and fill in the values.',
    ].join('\n'),
  )
}

/** True when OLLAMA_MODEL still has the .env.example placeholder. */
export function isPlaceholderModel(model: string): boolean {
  return model === PLACEHOLDER_MODEL
}

let cached: Env | undefined

/** Load ./.env (if present, without overriding already-set vars) once, validate, and cache. */
export function getEnv(): Env {
  if (cached) return cached
  const envPath = './.env'
  if (existsSync(envPath)) process.loadEnvFile(envPath)
  cached = parseEnv(process.env)
  return cached
}
