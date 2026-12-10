// Pre-flight check for a fresh clone: Node version (and not Bun), deps installed,
// better-sqlite3 native module loads, .env present and valid. Run: `bun run setup` (step 1).
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { parseEnv } from '@/config/env'

let failed = false
const ok = (msg: string) => console.log(`✓ ${msg}`)
const fail = (msg: string) => {
  failed = true
  console.log(`✗ ${msg}`)
}

// 1. Node, not Bun
if (typeof (globalThis as { Bun?: unknown }).Bun !== 'undefined') {
  fail('Running under Bun. Use `bun run <script>` (not `bun --bun`) so scripts run on Node.')
} else {
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number)
  if (major > 22 || (major === 22 && minor >= 12)) ok(`Node ${process.versions.node}`)
  else fail(`Node ${process.versions.node} found; need >= 22.12 (e.g. \`nvm install 22\`).`)
}

// 2. Dependencies installed
if (existsSync('node_modules')) ok('node_modules present')
else fail('node_modules missing: run `bun install`.')

// 3. better-sqlite3 native binding
try {
  const require = createRequire(import.meta.url)
  const Database = require('better-sqlite3') as typeof import('better-sqlite3')
  new Database(':memory:').close()
  ok('better-sqlite3 loads')
} catch (err) {
  fail(`better-sqlite3 failed to load: ${(err as Error).message}`)
}

// 4. .env exists and parses
if (!existsSync('.env')) {
  fail('.env missing: run `cp .env.example .env`.')
} else {
  try {
    process.loadEnvFile('.env')
    parseEnv(process.env)
    ok('.env valid')
  } catch (err) {
    fail((err as Error).message)
  }
}

if (failed) {
  console.log('\nInstall check failed. Fix the ✗ items above and re-run.')
  process.exit(1)
}
console.log('\nInstall check passed.')
