import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, it } from 'node:test'

import { createMemoryUsageStore, type UsageRow } from './memory-store'
import { MICROS_PER_DOLLAR, costMicros, dollarsFieldText, formatDollars, formatMoney, parseDollars, sumMicros } from './money'
import { periodOf } from './period'
import {
  NO_LIMITS,
  ZERO_TOKENS,
  attemptWorstCase,
  budgetChangeSchema,
  callWorstCase,
  createRequestBudget,
  decideCall,
  largestCallWorstCase,
  settledCost,
  tokensCost,
  type BudgetCaps,
  type BudgetLimits,
  type CallReservation,
  type ModelPrice,
  type OpenRequest,
  type RequestUsage,
  type TokenCounts,
} from './usage'

const LA = 'America/Los_Angeles'
const CAPS: BudgetCaps = { maxModelCalls: 3, maxAttemptsPerCall: 2, maxOperations: 1, deadlineMs: 165_000, maxInputTokensPerAttempt: 1000, maxOutputTokensPerAttempt: 100 }
/** $3 per million input tokens, $15 per million output, no cache prices. */
const PRICE: ModelPrice = { model: 'test-model', input: 3_000_000, output: 15_000_000, cacheRead: null, cacheCreation: null, setAt: null }

describe('the budget core imports nothing outside itself and zod', () => {
  it('no file in lib/budget imports a business directory, the app or any other module', () => {
    const dir = new URL('./', import.meta.url)
    const files = readdirSync(dir).filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
    assert.ok(files.length >= 4, files.join(', '))
    for (const name of files) {
      const text = readFileSync(new URL(name, dir), 'utf8')
      const specifiers = [...text.matchAll(/(?:^|\n)\s*(?:import|export)\b[^'"]*?from\s+['"]([^'"]+)['"]/g), ...text.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]/g), ...text.matchAll(/\brequire\s*\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!)
      for (const specifier of specifiers) {
        assert.ok(specifier === 'zod' || /^\.\/[a-z-]+$/.test(specifier), `${name} imports ${specifier}`)
        assert.doesNotMatch(specifier, /prospects|intel|briefing|outreach|clients|reports|app\//, `${name} imports ${specifier}`)
      }
    }
  })
})

describe('micro-dollars: whole numbers, rounded up, no drift', () => {
  it('tokens times a price per million are rounded up to a whole micro-dollar, as the database does', () => {
    // The same figures as scripts/dev/usage-budget-pg-check.sh checks against PostgreSQL.
    assert.equal(costMicros(1_234_567, 3_000_000) + costMicros(7, 150_000), 3_703_703)
    assert.equal(costMicros(7, 150_000), 2, '1.05 micro-dollars rounds up to 2')
    assert.equal(costMicros(0, 15_000_000), 0)
    assert.equal(tokensCost({ input: 0, output: 0, cacheRead: 10, cacheCreation: 10 }, { ...PRICE, output: 15_000_000 }), 60, 'cache with no price of its own: the input price')
    assert.equal(tokensCost({ input: 0, output: 0, cacheRead: 10, cacheCreation: 10 }, { ...PRICE, cacheRead: 300_000, cacheCreation: 3_750_000 }), 41)
  })

  it('a million rows add up exactly, where floating point dollars drift', () => {
    const rows = Array.from({ length: 1_000_000 }, (_, i) => costMicros(1 + (i % 7) * 13, 3_000_000))
    const exact = rows.reduce((total, value) => total + BigInt(value), BigInt(0))
    assert.equal(BigInt(sumMicros(rows)), exact)
    let dollars = 0
    for (const value of rows) dollars += value / MICROS_PER_DOLLAR
    assert.notEqual(dollars * MICROS_PER_DOLLAR, Number(exact), 'the float sum would have drifted')
    // Shown and read back without losing a micro-dollar.
    assert.equal(parseDollars(formatDollars(sumMicros(rows)).split(',').join('')), sumMicros(rows))
  })

  it('amounts typed in dollars are read digit by digit, never through floating point', () => {
    assert.equal(parseDollars('0.1'), 100_000)
    assert.equal(parseDollars('0.1')! + parseDollars('0.2')!, parseDollars('0.3'))
    assert.equal(parseDollars('$12.345678'), 12_345_678)
    assert.equal(parseDollars('3'), 3_000_000)
    for (const bad of ['', '-1', '1.2345678', '1e3', 'abc', '1,000', '0x10']) assert.equal(parseDollars(bad), null, bad)
    assert.equal(formatDollars(1_500_000), '$1.50')
    assert.equal(formatDollars(12_345), '$0.012345')
    assert.equal(formatDollars(0), '$0.00')
    assert.throws(() => sumMicros([1.5]))
    assert.throws(() => costMicros(-1, 1))
  })

  it('the display formatter: "$0.00" for nothing, four decimals below ten cents, cents from ten cents up', () => {
    // Zero.
    assert.equal(formatMoney(0), '$0.00')
    // Below ten cents: four decimals, rounded half up.
    assert.equal(formatMoney(8_799), '$0.0088')
    assert.equal(formatMoney(4_500), '$0.0045')
    assert.equal(formatMoney(150), '$0.0002')
    assert.equal(formatMoney(149), '$0.0001')
    assert.equal(formatMoney(99_949), '$0.0999')
    assert.equal(formatMoney(49), 'under $0.0001', 'more than nothing never reads as nothing')
    assert.equal(formatMoney(1), 'under $0.0001')
    // At ten cents and just above: two decimals.
    assert.equal(formatMoney(100_000), '$0.10')
    assert.equal(formatMoney(104_999), '$0.10')
    assert.equal(formatMoney(105_000), '$0.11')
    assert.equal(formatMoney(524_328), '$0.52')
    // Above a dollar.
    assert.equal(formatMoney(1_000_000), '$1.00')
    assert.equal(formatMoney(5_000_000), '$5.00')
    assert.equal(formatMoney(15_995_000), '$16.00')
    // Large values, with thousands separators, up to the largest limit and beyond.
    assert.equal(formatMoney(1_234_567_890), '$1,234.57')
    assert.equal(formatMoney(10_000_000_000), '$10,000.00')
    assert.equal(formatMoney(123_456_789_994_999), '$123,456,789.99')
    assert.throws(() => formatMoney(-1))
    assert.throws(() => formatMoney(0.5))
    // The exact figure stays available for a title attribute, and a field opens with plain dollars that read back exactly.
    assert.equal(formatDollars(8_799), '$0.008799')
    assert.equal(dollarsFieldText(1_234_567_890), '1234.56789')
    assert.equal(dollarsFieldText(2_500_000), '2.50')
    for (const micros of [0, 1, 8_799, 2_500_000, 1_234_567_890]) assert.equal(parseDollars(dollarsFieldText(micros)), micros)
  })
})

describe('a request belongs to the Los Angeles day and month of its reservation', () => {
  const cases: [string, string, string, string][] = [
    ['23:59:59 PST on Nov 30', '2026-12-01T07:59:59Z', '2026-11-30', '2026-11-01'],
    ['midnight PST on Dec 1', '2026-12-01T08:00:00Z', '2026-12-01', '2026-12-01'],
    ['the last second of a month', '2026-02-01T07:59:59Z', '2026-01-31', '2026-01-01'],
    ['spring forward day, 23:59:59 PDT', '2026-03-09T06:59:59Z', '2026-03-08', '2026-03-01'],
    ['spring forward day, the skipped hour', '2026-03-08T10:30:00Z', '2026-03-08', '2026-03-01'],
    ['fall back day, 23:59:59 PST', '2026-11-02T07:59:59Z', '2026-11-01', '2026-11-01'],
    ['fall back day, the repeated hour', '2026-11-01T09:30:00Z', '2026-11-01', '2026-11-01'],
    ['the day before fall back, 23:59:59 PDT', '2026-11-01T06:59:59Z', '2026-10-31', '2026-10-01'],
    ['leap day, first second', '2028-02-29T08:00:00Z', '2028-02-29', '2028-02-01'],
    ['leap day, last second', '2028-03-01T07:59:59Z', '2028-02-29', '2028-02-01'],
  ]
  for (const [name, at, day, month] of cases) {
    it(name, () => assert.deepEqual(periodOf(new Date(at), LA), { day, month }))
  }

  it('a request opened at 23:59:59, whose call is reserved and settled after midnight, stays on its day and month', async () => {
    let now = Date.parse('2027-01-01T07:59:59Z')
    const usage = createMemoryUsageStore({ now: () => now, limits: { ...NO_LIMITS, perDay: 1_000_000 }, prices: [PRICE] })
    const id = await open(usage)
    now = Date.parse('2027-01-01T08:00:02Z')
    assert.equal((await usage.store.reserveCall(call(id))).kind, 'reserved')
    now = Date.parse('2027-01-01T08:00:05Z')
    assert.equal(await usage.store.settle({ id, command: 'top_prospects', usage: createRequestBudget(CAPS).usage(), model: 'test-model' }), 'settled')
    assert.deepEqual([usage.rows[0]!.day, usage.rows[0]!.month, usage.rows[0]!.state], ['2026-12-31', '2026-12-01', 'settled'])
  })
})

const USED_NOTHING: RequestUsage = createRequestBudget(CAPS).usage()
/** One call with a 500 token prompt: 2 x (500 in + 100 out) = 1000 in, 200 out = $0.003 + $0.003 = 6,000 micro-dollars. */
const CALL_500 = callWorstCase(CAPS, 500)

function openRequest(over: Partial<OpenRequest> = {}): OpenRequest {
  return { owner: 'owner-1', confirm: false, model: 'test-model', timeZone: LA, abandonAfterSeconds: 600, ...over }
}

function call(id: string, over: Partial<CallReservation> = {}): CallReservation {
  return { id, used: USED_NOTHING, next: CALL_500, abandonAfterSeconds: 600, ...over }
}

async function open(usage: ReturnType<typeof createMemoryUsageStore>, over: Partial<OpenRequest> = {}): Promise<string> {
  const opened = await usage.store.open(openRequest(over))
  assert.equal(opened.kind, 'opened')
  return (opened as { id: string }).id
}

describe('the caps of one request', () => {
  it('one call reserves its own prompt and the output cap, times the attempts one call may make', () => {
    assert.deepEqual(attemptWorstCase(CAPS, 500), { input: 500, output: 100, cacheRead: 0, cacheCreation: 0 })
    assert.deepEqual(callWorstCase(CAPS, 500), { input: 1000, output: 200, cacheRead: 0, cacheCreation: 0 })
    assert.equal(tokensCost(CALL_500, PRICE), 6_000)
    assert.deepEqual(largestCallWorstCase(CAPS), { input: 2000, output: 200, cacheRead: 0, cacheCreation: 0 }, 'the hard bound, every attempt made')
  })

  it('a prompt over the hard bound is refused before it is sent; one at the bound fits', () => {
    const budget = createRequestBudget(CAPS)
    assert.deepEqual(budget.checkCall(1001), { ok: false, refusal: 'input_cap' })
    assert.deepEqual(budget.checkCall(1000), { ok: true, worst: { input: 2000, output: 200, cacheRead: 0, cacheCreation: 0 } })
    assert.deepEqual(budget.checkCall(-1), { ok: false, refusal: 'input_cap' })
    assert.equal(budget.usage().calls, 0, 'checking counts nothing')
  })

  it('a model call past the cap is refused, and is not counted', () => {
    const budget = createRequestBudget(CAPS)
    for (let i = 0; i < 3; i++) assert.deepEqual(budget.beginCall(), { ok: true })
    assert.deepEqual(budget.beginCall(), { ok: false, refusal: 'call_cap' })
    assert.deepEqual(budget.checkCall(10), { ok: false, refusal: 'call_cap' })
    assert.equal(budget.usage().calls, 3)
  })

  it('an operation past the cap of one is refused', () => {
    const budget = createRequestBudget(CAPS)
    assert.deepEqual(budget.beginOperation(), { ok: true })
    assert.deepEqual(budget.beginOperation(), { ok: false, refusal: 'operation_cap' })
  })

  it('an attempt with no usage reported is counted at the worst case of the prompt it sent, never zero; one not sent counts nothing', () => {
    const budget = createRequestBudget(CAPS)
    budget.record([{ kind: 'unaccounted' }, { kind: 'reported', model: 'reported-model', tokens: { input: 40, output: 5, cacheRead: 2, cacheCreation: 1 } }], 300)
    budget.record([{ kind: 'not_sent' }], 900)
    budget.record([{ kind: 'unaccounted' }], 700)
    const usage = budget.usage()
    assert.equal(usage.attempts, 3)
    assert.equal(usage.unaccountedAttempts, 2)
    // 300 and 700 token prompts, each with the 100 token output cap: not the 1000 token hard bound.
    assert.deepEqual(usage.unaccounted, { input: 1000, output: 200, cacheRead: 0, cacheCreation: 0 })
    assert.deepEqual(usage.reported, { input: 40, output: 5, cacheRead: 2, cacheCreation: 1 })
    assert.equal(usage.reportedModel, 'reported-model')
  })

  it('reported and unaccounted are priced apart, at the reported and the requested model, and summed for enforcement', () => {
    const budget = createRequestBudget(CAPS)
    budget.record([{ kind: 'unaccounted' }, { kind: 'reported', model: 'reported-model', tokens: { input: 1_000_000, output: 0, cacheRead: 0, cacheCreation: 0 } }], 1000)
    const other: ModelPrice = { ...PRICE, model: 'reported-model', input: 1_000_000 }
    assert.deepEqual(settledCost(budget.usage(), { reported: other, requested: PRICE }), { reported: 1_000_000, unaccounted: 3000 + 1500, total: 1_004_500 })
    assert.deepEqual(settledCost(budget.usage(), { reported: null, requested: PRICE }), { reported: null, unaccounted: 4500, total: null }, 'a model with no price is not estimated')
  })

  it('the tokens and prices an owner may set are bounded', () => {
    assert.ok(budgetChangeSchema.safeParse({ kind: 'limit', limit: 'day', micros: 5_000_000 }).success)
    assert.ok(budgetChangeSchema.safeParse({ kind: 'limit', limit: 'day', micros: null }).success)
    assert.ok(!budgetChangeSchema.safeParse({ kind: 'limit', limit: 'day', micros: 0 }).success)
    assert.ok(!budgetChangeSchema.safeParse({ kind: 'limit', limit: 'day', micros: 10_000_000_001 }).success)
    assert.ok(!budgetChangeSchema.safeParse({ kind: 'price', model: 'm', field: 'input', micros: 1_000_000_001 }).success)
    assert.ok(!budgetChangeSchema.safeParse({ kind: 'price', model: 'bad model', field: 'input', micros: 1 }).success)
    assert.ok(!budgetChangeSchema.safeParse({ kind: 'limit', limit: 'week', micros: 1 }).success)
  })
})

describe('the per-call reservation rule', () => {
  const others = { day: 0, month: 0 }
  /** Used so far: 1000 in, 100 out reported = 4,500 micro-dollars. */
  const used: RequestUsage = { ...USED_NOTHING, calls: 1, attempts: 1, reportedModel: 'test-model', reported: { input: 1000, output: 100, cacheRead: 0, cacheCreation: 0 } }
  const rule = (limits: BudgetLimits, over: Partial<Parameters<typeof decideCall>[0]> = {}) => decideCall({ limits, price: PRICE, reportedPrice: PRICE, used, next: CALL_500, others, ...over })

  it('with no limit and no price, a call is allowed and not estimated', () => {
    assert.deepEqual(rule(NO_LIMITS, { price: null, reportedPrice: null }), { ok: true, committed: null })
  })

  it('a dollar limit with no price for the model in use is refused', () => {
    assert.deepEqual(rule({ ...NO_LIMITS, perMonth: 1 }, { price: null }), { ok: false, refusal: 'price_missing' })
  })

  it('the committed amount is what was used so far plus the next call, and each limit refuses one that would pass it', () => {
    assert.deepEqual(rule(NO_LIMITS), { ok: true, committed: 10_500 })
    assert.deepEqual(rule({ ...NO_LIMITS, perRequest: 10_499 }), { ok: false, refusal: 'request_limit' })
    assert.deepEqual(rule({ ...NO_LIMITS, perRequest: 10_500 }), { ok: true, committed: 10_500 })
    assert.deepEqual(rule({ ...NO_LIMITS, perDay: 20_000 }, { others: { day: 9_501, month: 9_501 } }), { ok: false, refusal: 'day_limit' })
    assert.deepEqual(rule({ ...NO_LIMITS, perDay: 20_000 }, { others: { day: 9_500, month: 9_500 } }), { ok: true, committed: 10_500 })
    assert.deepEqual(rule({ ...NO_LIMITS, perMonth: 20_000 }, { others: { day: 0, month: 9_501 } }), { ok: false, refusal: 'month_limit' })
  })

  it('the first call of a request reserves only that call', () => {
    assert.deepEqual(rule({ ...NO_LIMITS, perRequest: 6_000 }, { used: USED_NOTHING }), { ok: true, committed: 6_000 })
    assert.deepEqual(rule({ ...NO_LIMITS, perRequest: 5_999 }, { used: USED_NOTHING }), { ok: false, refusal: 'request_limit' })
  })
})

type CallCase = {
  name: string
  limits: BudgetLimits
  priced: boolean
  price?: Omit<ModelPrice, 'model' | 'setAt'>
  target: 'open' | 'settled' | 'abandoned' | 'unknown' | 'confirm'
  used: RequestUsage
  next: { input: number; output: number }
  others: { state: 'settled' | 'reserved'; micros: number | null; day: 'today' | 'other_day' | 'last_month'; ageSeconds: number; reported?: TokenCounts }[]
  expect: string
}
const CALL_CASES = JSON.parse(readFileSync(new URL('./call-cases.json', import.meta.url), 'utf8')) as {
  defaultPrice: Omit<ModelPrice, 'model' | 'setAt'>
  otherModelPrice: Omit<ModelPrice, 'model' | 'setAt'>
  cases: CallCase[]
}

/** Another day of the same month as day ('YYYY-MM-DD'), the rule the PostgreSQL check uses too. */
function otherDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const other = d === 1 ? 2 : d! - 1
  return `${y}-${String(m).padStart(2, '0')}-${String(other).padStart(2, '0')}`
}

function lastMonthDay(month: string): { day: string; month: string } {
  const [y, m] = month.split('-').map(Number)
  const at = new Date(Date.UTC(y!, m! - 1, 0))
  return { day: at.toISOString().slice(0, 10), month: `${at.toISOString().slice(0, 7)}-01` }
}

/** Runs one shared case against the in-memory store, and says what happened as the PostgreSQL check does. */
async function runCallCase(c: CallCase): Promise<string> {
  const now = Date.parse('2026-12-15T20:00:00Z')
  const prices: ModelPrice[] = [{ model: 'other-model', ...CALL_CASES.otherModelPrice, setAt: null }]
  if (c.priced) prices.push({ model: 'test-model', ...(c.price ?? CALL_CASES.defaultPrice), setAt: null })
  const usage = createMemoryUsageStore({ now: () => now, limits: c.limits, prices })
  const { day, month } = periodOf(new Date(now), LA)
  for (const [index, other] of c.others.entries()) {
    const period = other.day === 'today' ? { day, month } : other.day === 'other_day' ? { day: otherDay(day), month } : lastMonthDay(month)
    usage.rows.push({
      id: `other-${index}`,
      owner: 'other',
      command: 'explain_score',
      state: other.state,
      createdAt: now - other.ageSeconds * 1000,
      settledAt: other.state === 'settled' ? now : null,
      day: period.day,
      month: period.month,
      model: 'test-model',
      reportedModel: other.reported === undefined ? null : 'test-model',
      calls: 1,
      attempts: 1,
      reserved: ZERO_TOKENS,
      reservedCost: other.state === 'reserved' ? other.micros : null,
      reported: other.reported ?? ZERO_TOKENS,
      unaccountedAttempts: 0,
      unaccounted: ZERO_TOKENS,
      reportedCost: other.state === 'settled' ? other.micros : null,
      unaccountedCost: other.state === 'settled' && other.micros !== null ? 0 : null,
      settledCost: other.state === 'settled' ? other.micros : null,
    } satisfies UsageRow)
  }
  let id = 'unknown-request'
  if (c.target !== 'unknown') id = await open(usage, { confirm: c.target === 'confirm' })
  if (c.target === 'settled') await usage.store.settle({ id, command: 'none', usage: USED_NOTHING, model: 'test-model' })
  if (c.target === 'abandoned') usage.rows.find((row) => row.id === id)!.createdAt = now - 601_000
  const before = structuredClone(usage.rows.find((row) => row.id === id))
  const result = await usage.store.reserveCall({ id, used: c.used, next: { ...c.next, cacheRead: 0, cacheCreation: 0 }, abandonAfterSeconds: 600 })
  const after = usage.rows.find((row) => row.id === id)
  if (result.kind !== 'reserved' && c.target !== 'abandoned') assert.deepEqual(after, before, `${c.name}: a refusal changes nothing`)
  if (result.kind === 'reserved') return `reserved:${result.committed === null ? 'null' : result.committed}`
  if (result.kind === 'refused') return `refused:${result.refusal}`
  return result.kind
}

describe('the shared case table (call-cases.json): the in-memory store decides as the database function does', () => {
  it('has the cases the PostgreSQL check runs too', () => assert.ok(CALL_CASES.cases.length >= 20))
  for (const c of CALL_CASES.cases) {
    it(c.name, async () => assert.equal(await runCallCase(c), c.expect))
  }
})

describe('the store rules (in memory; the real lock is checked on PostgreSQL by scripts/dev/usage-budget-pg-check.sh)', () => {
  const limited = () => createMemoryUsageStore({ limits: { ...NO_LIMITS, perDay: 10_000 }, prices: [PRICE] })

  it('opening a request records its row and reserves nothing, with or without limits', async () => {
    const usage = createMemoryUsageStore({ limits: { perRequest: 1, perDay: 1, perMonth: 1 } })
    await open(usage)
    assert.deepEqual([usage.rows.length, usage.rows[0]!.state, usage.rows[0]!.reservedCost, usage.rows[0]!.calls], [1, 'reserved', 0, 0])
  })

  it('two calls of two requests at once that together pass a limit: exactly one is reserved', async () => {
    for (let trial = 0; trial < 20; trial++) {
      const usage = limited()
      const [a, b] = [await open(usage), await open(usage, { owner: 'owner-2' })]
      const results = await Promise.all([usage.store.reserveCall(call(a)), usage.store.reserveCall(call(b))])
      assert.deepEqual(results.map((result) => result.kind).sort(), ['refused', 'reserved'])
    }
  })

  it('without the lock both would pass: the race the lock prevents is real', async () => {
    const usage = createMemoryUsageStore({ lock: false, limits: { ...NO_LIMITS, perDay: 10_000 }, prices: [PRICE] })
    const [a, b] = [await open(usage), await open(usage, { owner: 'owner-2' })]
    const results = await Promise.all([usage.store.reserveCall(call(a)), usage.store.reserveCall(call(b))])
    assert.deepEqual(results.map((result) => result.kind), ['reserved', 'reserved'])
  })

  it('a second call on the same request counts what the first used, not its own earlier reservation', async () => {
    const usage = createMemoryUsageStore({ limits: { ...NO_LIMITS, perRequest: 10_500 }, prices: [PRICE] })
    const id = await open(usage)
    assert.deepEqual(await usage.store.reserveCall(call(id)), { kind: 'reserved', committed: 6_000 })
    const used: RequestUsage = { ...USED_NOTHING, attempts: 1, reportedModel: 'test-model', reported: { input: 1000, output: 100, cacheRead: 0, cacheCreation: 0 } }
    assert.deepEqual(await usage.store.reserveCall(call(id, { used })), { kind: 'reserved', committed: 10_500 })
    // The used-so-far figures are on the row, and the totals read them.
    assert.deepEqual([usage.rows[0]!.calls, usage.rows[0]!.reported, usage.rows[0]!.reservedCost], [1, used.reported, 10_500])
    assert.deepEqual([usage.totals({}).reported, usage.totals({}).outstandingCalls, usage.totals({}).outstandingCost], [used.reported, 1, 10_500])
    // One more token of output used so far takes it over.
    const more: RequestUsage = { ...used, reported: { ...used.reported, output: 101 } }
    assert.deepEqual(await usage.store.reserveCall(call(id, { used: more })), { kind: 'refused', refusal: 'request_limit' })
    assert.equal(usage.rows[0]!.reservedCost, 10_500, 'a refusal changes nothing')
  })

  it('settle writes once; a second settle changes nothing', async () => {
    const usage = limited()
    const id = await open(usage)
    await usage.store.reserveCall(call(id))
    const budget = createRequestBudget(CAPS)
    budget.record([{ kind: 'reported', model: 'test-model', tokens: { input: 100, output: 10, cacheRead: 0, cacheCreation: 0 } }], 500)
    assert.equal(await usage.store.settle({ id, command: 'explain_score', usage: budget.usage(), model: 'test-model' }), 'settled')
    const first = structuredClone(usage.rows[0])
    budget.record([{ kind: 'unaccounted' }], 500)
    assert.equal(await usage.store.settle({ id, command: 'top_prospects', usage: budget.usage(), model: 'test-model' }), 'unchanged')
    assert.deepEqual(usage.rows[0], first)
    assert.equal(first!.settledCost, 300 + 150)
    assert.deepEqual(await usage.store.reserveCall(call(id)), { kind: 'closed' }, 'a settled request takes no more reservations')
  })

  it('an abandoned request keeps counting at its committed amount, and is never settled', async () => {
    let now = Date.parse('2026-12-08T18:00:00Z')
    const usage = createMemoryUsageStore({ now: () => now, limits: { ...NO_LIMITS, perDay: 10_000 }, prices: [PRICE] })
    const stale = await open(usage)
    assert.equal((await usage.store.reserveCall(call(stale))).kind, 'reserved')
    now += 601_000
    const fresh = await open(usage)
    assert.equal(usage.rows[0]!.state, 'abandoned')
    assert.deepEqual(await usage.store.reserveCall(call(fresh)), { kind: 'refused', refusal: 'day_limit' })
    assert.deepEqual(await usage.store.reserveCall(call(stale)), { kind: 'closed' })
    assert.equal(await usage.store.settle({ id: stale, command: 'none', usage: USED_NOTHING, model: 'test-model' }), 'unchanged')
    const totals = usage.totals({ day: '2026-12-08' })
    assert.deepEqual([totals.abandoned, totals.abandonedCost], [1, 6_000])
  })

  it('with no limit set, every request is still recorded and every call allowed', async () => {
    const usage = createMemoryUsageStore()
    const id = await open(usage)
    assert.deepEqual(await usage.store.reserveCall(call(id)), { kind: 'reserved', committed: null })
    assert.equal(usage.rows.length, 1)
    assert.equal(usage.rows[0]!.reservedCost, null, 'not estimated: no price set')
  })

  it('a settled row with no estimate still counts against a limit set later, at the current price', async () => {
    const usage = createMemoryUsageStore()
    const id = await open(usage)
    const budget = createRequestBudget(CAPS)
    budget.record([{ kind: 'unaccounted' }], 1000)
    await usage.store.settle({ id, command: 'explain_score', usage: budget.usage(), model: 'test-model' })
    assert.equal(usage.rows[0]!.settledCost, null)
    usage.setPrice(PRICE)
    usage.setLimits({ ...NO_LIMITS, perDay: 6_000 + 4_499 })
    // The unaccounted attempt (1000 in, 100 out = 4,500) counts: 4,500 + 6,000 is over 10,499.
    assert.deepEqual(await usage.store.reserveCall(call(await open(usage))), { kind: 'refused', refusal: 'day_limit' })
  })

  it('a confirm click is recorded and never takes a reservation', async () => {
    const usage = createMemoryUsageStore({ limits: { perRequest: 1, perDay: 1, perMonth: 1 } })
    const id = await open(usage, { confirm: true })
    assert.deepEqual([usage.rows[0]!.command, usage.rows[0]!.reservedCost], ['confirm', 0])
    assert.deepEqual(await usage.store.reserveCall(call(id)), { kind: 'closed' })
  })

  it('open and reserveCall fail closed with their own kinds', async () => {
    const usage = createMemoryUsageStore()
    const id = await open(usage)
    for (const [failing, kind] of [
      ['missing', 'missing'],
      ['settings', 'settings_unreadable'],
      ['usage', 'error'],
    ] as const) {
      if (failing === 'missing') usage.state.missing = true
      else usage.state.failing = failing
      assert.deepEqual(await usage.store.open(openRequest()), { kind })
      assert.deepEqual(await usage.store.reserveCall(call(id)), { kind })
      usage.state.missing = false
      usage.state.failing = false
    }
  })
})
