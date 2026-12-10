// Intent evals: the golden set in intent-golden.json run through extractIntent against the
// active LLM adapter (LLM_PROVIDER). Real calls cost credits, so cases run one at a time and
// the suite lives outside `bun run check`. Run with `bun run test:evals`.
// Fails only when kind accuracy drops below MIN_KIND_ACCURACY; activity accuracy is reported,
// and a case with an expected bestTime only shows ✓ when the model set it too.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { extractIntent } from '@/chat/llm/extract-intent'
import { getEnv } from '@/config/env'
import { BUILT_IN_ACTIVITIES, BUILT_IN_ACTIVITY_IDS } from '@/core/activities/built-ins'
import type { AlertContext } from '@/core/intent/prompt'
import type { Intent } from '@/core/intent/schema'
import { createLlmAdapter } from '@/providers/llm'

interface GoldenCase {
  text: string
  /** The user's earlier messages, for a reply that only makes sense in context. */
  recentUserMessages?: string[]
  /** Set when the case answers the assistant's "Is this a regular thing?" for this activity. */
  offeredActivity?: string
  /** Set when the case replies to an alert: the context label the chat sends. */
  alertContext?: AlertContext
  /** The user's own activities, besides the built-ins. */
  customActivities?: { id: string; name: string }[]
  expected: { kind: Intent['kind']; activity?: string; bestTime?: boolean }
}

interface EvalRow {
  golden: GoldenCase
  kind: string
  activity: string | null
  bestTime: boolean | null
  latencyMs: number
  tokens: number
  /** Set when the provider itself failed (quota, credit, outage) rather than the model. */
  providerError?: string
}

const MIN_KIND_ACCURACY = 0.8
/** Later cases would fail the same way; stopping saves credits and shows the real cause. */
const MAX_CONSECUTIVE_PROVIDER_ERRORS = 3
const SUITE_TIMEOUT_MS = 180_000

const golden = JSON.parse(
  readFileSync(new URL('./intent-golden.json', import.meta.url), 'utf8'),
) as GoldenCase[]

const adapter = createLlmAdapter(getEnv())

const BASE_INPUT = {
  today: 'Tuesday 15 June 2027, 16:05',
  placeLabels: ['home', 'work'],
  activities: BUILT_IN_ACTIVITY_IDS.map((id) => ({ id, name: BUILT_IN_ACTIVITIES[id].name })),
  recentUserMessages: [],
  allowedIds: BUILT_IN_ACTIVITY_IDS,
}

async function runCase(golden: GoldenCase): Promise<EvalRow> {
  const custom = golden.customActivities ?? []
  const result = await extractIntent(adapter, {
    ...BASE_INPUT,
    activities: [...BASE_INPUT.activities, ...custom],
    allowedIds: [...BASE_INPUT.allowedIds, ...custom.map((activity) => activity.id)],
    recentUserMessages: golden.recentUserMessages ?? [],
    offeredActivity: golden.offeredActivity ?? null,
    alertContext: golden.alertContext ?? null,
    message: golden.text,
  })
  const usage = result.usage
  const providerFailed = !result.ok && ['provider_error', 'rate_limited'].includes(result.reason)
  return {
    golden,
    kind: result.ok ? result.intent.kind : `error:${result.reason}`,
    activity: result.ok ? result.intent.activity : null,
    bestTime: result.ok ? result.intent.bestTime : null,
    latencyMs: Math.round(usage?.latencyMs ?? 0),
    tokens: (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0),
    providerError: providerFailed ? (result.error ?? result.reason) : undefined,
  }
}

/** One case at a time (no bursts against the rate limit). */
async function runAllCases(cases: GoldenCase[]): Promise<EvalRow[]> {
  const rows: EvalRow[] = []
  let consecutiveProviderErrors = 0
  for (const goldenCase of cases) {
    const row = await runCase(goldenCase)
    rows.push(row)
    consecutiveProviderErrors = row.providerError ? consecutiveProviderErrors + 1 : 0
    if (consecutiveProviderErrors >= MAX_CONSECUTIVE_PROVIDER_ERRORS) {
      throw new Error(`Stopped: the LLM provider keeps failing: ${row.providerError}`)
    }
  }
  return rows
}

const kindMatches = (row: EvalRow) => row.kind === row.golden.expected.kind
const activityMatches = (row: EvalRow) => row.activity === row.golden.expected.activity
const bestTimeMatches = (row: EvalRow) =>
  row.golden.expected.bestTime === undefined || row.bestTime === row.golden.expected.bestTime

function formatRow(row: EvalRow): string {
  const expected = `${row.golden.expected.kind}/${row.golden.expected.activity ?? '-'}`
  const got = `${row.kind}/${row.activity ?? '-'}`
  const activityOk = !row.golden.expected.activity || activityMatches(row)
  const passed = kindMatches(row) && activityOk && bestTimeMatches(row)
  const columns = [row.golden.text.padEnd(58), expected.padEnd(26), got.padEnd(26)]
  return `${columns.join(' | ')} | ${passed ? '✓' : '✗'} | ${row.latencyMs} ms | ${row.tokens}`
}

function accuracy(rows: EvalRow[], matches: (row: EvalRow) => boolean): number {
  return rows.length === 0 ? 1 : rows.filter(matches).length / rows.length
}

function printReport(rows: EvalRow[], kindAccuracy: number, activityAccuracy: number): void {
  const header = ['text'.padEnd(58), 'expected'.padEnd(26), 'got'.padEnd(26)].join(' | ')
  const percent = (value: number) => `${Math.round(value * 100)}%`
  console.log([`${header} | ok | latency | tokens`, ...rows.map(formatRow)].join('\n'))
  console.log(
    `kind accuracy ${percent(kindAccuracy)}, activity accuracy ${percent(activityAccuracy)}`,
  )
}

if (!adapter.isConfigured()) {
  console.warn(
    `Skipping intent evals: the ${adapter.id} LLM adapter is not configured (see bun run llm:check).`,
  )
}

describe.skipIf(!adapter.isConfigured())('intent extraction (golden set)', () => {
  it(
    `classifies at least ${MIN_KIND_ACCURACY * 100}% of kinds correctly`,
    async () => {
      const rows = await runAllCases(golden)
      const kindAccuracy = accuracy(rows, kindMatches)
      const withActivity = rows.filter((row) => row.golden.expected.activity !== undefined)
      const activityAccuracy = accuracy(withActivity, activityMatches)
      printReport(rows, kindAccuracy, activityAccuracy)
      expect(kindAccuracy).toBeGreaterThanOrEqual(MIN_KIND_ACCURACY)
    },
    SUITE_TIMEOUT_MS,
  )
})
