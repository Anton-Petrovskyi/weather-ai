// Environment configuration: one Zod schema for every variable the app reads.
// `getEnv()` loads ./.env once (Node's built-in loader, no dotenv) and caches the result;
// `parseEnv()` is pure so scripts and tests can validate any record.
// Nothing here does IO at import time.
import { existsSync } from 'node:fs'
import { z } from 'zod'
import { LLM_PROVIDER_IDS } from '@/providers/llm/adapter'
import { PLACEHOLDER_MODEL } from '@/providers/llm/ollama'

export const EnvSchema = z.object({
  LLM_PROVIDER: z.enum(LLM_PROVIDER_IDS).default('gemini'),
  // Optional on purpose: without a key the Gemini adapter reports "not configured" and chat
  // uses the keyword fallback. An empty value counts as missing.
  GEMINI_API_KEY: z
    .string()
    .optional()
    .transform((v) => v?.trim() || undefined),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  OLLAMA_BASE_URL: z.url().default('http://localhost:11434/v1'),
  OLLAMA_MODEL: z.string().min(1).default(PLACEHOLDER_MODEL),
  // Off by default: answers are the deterministic templates. 'true' lets the LLM reword them
  // (numbers are checked against the template; any mismatch keeps the template).
  LLM_REPHRASE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  WEATHER_PROVIDER: z.enum(['mock']).default('mock'),
  CLOCK: z.enum(['simulated', 'system']).default('simulated'),
  // The in-app channel: delivered notifications go into the chat thread (src/engine/deliver.ts).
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

let cached: Env | undefined

/** Load ./.env (if present, without overriding already-set vars) once, validate, and cache. */
export function getEnv(): Env {
  if (cached) return cached
  const envPath = './.env'
  if (existsSync(envPath)) process.loadEnvFile(envPath)
  cached = parseEnv(process.env)
  return cached
}
