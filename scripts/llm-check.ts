// Checks the local LLM is usable: model chosen, Ollama reachable, model pulled.
// Talks to localhost only; the app's default path never needs this. Run: `bun run llm:check`.
import { getEnv, isPlaceholderModel } from '@/config/env'

function fail(lines: string[]): never {
  for (const line of lines) console.log(line)
  process.exit(1)
}

const env = getEnv()

if (isPlaceholderModel(env.OLLAMA_MODEL)) {
  fail([
    '✗ OLLAMA_MODEL is still the placeholder (__choose_me__).',
    '  Pick a model in .env (e.g. OLLAMA_MODEL=qwen3.5:9b, gemma4:e4b or ministral-3:8b), then run `bun run llm:pull`.',
    '  Without an LLM, chat is designed to fall back to keyword parsing.',
  ])
}

const nativeBase = env.OLLAMA_BASE_URL.replace(/\/+$/, '').replace(/\/v1$/, '')

let tags: { models?: { name: string; model?: string }[] }
try {
  const res = await fetch(`${nativeBase}/api/tags`, { signal: AbortSignal.timeout(3000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  tags = (await res.json()) as typeof tags
} catch (err) {
  fail([
    `✗ Ollama is not reachable at ${nativeBase} (${(err as Error).message}).`,
    '  Start it with `ollama serve` (or open the Ollama app).',
    '  Not installed? brew install ollama (or https://ollama.com/download)',
  ])
}

const wanted = env.OLLAMA_MODEL
const names = (tags.models ?? []).flatMap((m) => [m.name, m.model ?? ''])
const present = names.some((n) => n === wanted || n === `${wanted}:latest`)
if (!present) {
  fail([`✗ Model ${wanted} is not pulled in Ollama.`, '  Run `bun run llm:pull`.'])
}

console.log(`✓ Ollama reachable at ${nativeBase} and model ${wanted} is available.`)
