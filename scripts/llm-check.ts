// Checks the ACTIVE LLM adapter (LLM_PROVIDER): Gemini key + model, or Ollama reachable + model pulled.
// May call the network (Google or localhost). Run: `bun run llm:check`.
import { getEnv } from '@/config/env'
import { createLlmAdapter } from '@/providers/llm'

const adapter = createLlmAdapter(getEnv())
const result = await adapter.check()

if (result.ok) {
  console.log(`✓ [${adapter.id}] ${result.message}`)
} else {
  console.log(`✗ [${adapter.id}] ${result.message}`)
  for (const line of result.fix) console.log(`  ${line}`)
  console.log('  Without a working LLM, chat falls back to keyword parsing + templates.')
  process.exit(1)
}
