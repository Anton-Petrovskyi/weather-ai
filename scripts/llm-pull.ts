// Pulls the local Ollama model (OLLAMA_MODEL) via the `ollama` CLI, whatever LLM_PROVIDER is,
// so the local option can be fetched any time. Run: `bun run llm:pull`.
import { spawn } from 'node:child_process'
import { getEnv } from '@/config/env'
import { isPlaceholderModel, PLACEHOLDER_MODEL } from '@/providers/llm/ollama'

const env = getEnv()

if (isPlaceholderModel(env.OLLAMA_MODEL)) {
  console.log(`✗ OLLAMA_MODEL is still the placeholder (${PLACEHOLDER_MODEL}).`)
  console.log('  Set it in .env to a small model with structured-output support,')
  console.log(
    '  e.g. OLLAMA_MODEL=qwen3.5:9b, gemma4:e4b or ministral-3:8b, then re-run `bun run llm:pull`.',
  )
  process.exit(1)
}

console.log(`Pulling Ollama model ${env.OLLAMA_MODEL} ...`)
const child = spawn('ollama', ['pull', env.OLLAMA_MODEL], { stdio: 'inherit' })

child.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'ENOENT') {
    console.log('✗ Ollama not installed: brew install ollama (or https://ollama.com/download)')
  } else {
    console.log(`✗ Failed to run ollama: ${err.message}`)
  }
  process.exit(1)
})

child.on('exit', (code) => {
  if (code === 0) {
    console.log(`✓ ${env.OLLAMA_MODEL} is ready`)
    if (env.LLM_PROVIDER !== 'ollama') {
      console.log(
        `  The app uses LLM_PROVIDER=${env.LLM_PROVIDER}; set LLM_PROVIDER=ollama in .env to use it.`,
      )
    }
  }
  process.exit(code ?? 1)
})
