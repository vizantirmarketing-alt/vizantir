import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, it } from 'node:test'

import { createMemoryUsageStore } from './memory-store'
import { MICROS_PER_DOLLAR, costMicros, formatDollars, parseDollars, sumMicros } from './money'
import { periodOf } from './period'
import {
  NO_LIMITS,
  ZERO_TOKENS,
  attemptWorstCase,
  budgetChangeSchema,
  createRequestBudget,
  decideReservation,
  requestWorstCase,
  settledCost,
  tokensCost,
  type BudgetCaps,
  type ModelPrice,
  type ReserveRequest,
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

  it('a reservation at 23:59:59 settled after midnight stays on its day and month', async () => {
    let now = Date.parse('2027-01-01T07:59:59Z')
    const usage = createMemoryUsageStore({ now: () => now })
    const reserved = await usage.store.reserve(request())
    assert.equal(reserved.kind, 'reserved')
    now = Date.parse('2027-01-01T08:00:05Z')
    assert.equal(await usage.store.settle({ id: (reserved as { id: string }).id, command: 'top_prospects', usage: createRequestBudget(CAPS).usage(), model: 'test-model' }), 'settled')
    assert.deepEqual([usage.rows[0]!.day, usage.rows[0]!.month, usage.rows[0]!.state], ['2026-12-31', '2026-12-01', 'settled'])
  })
})

function request(over: Partial<ReserveRequest> = {}): ReserveRequest {
  return { owner: 'owner-1', calls: 3, worst: requestWorstCase(CAPS), model: 'test-model', timeZone: LA, abandonAfterSeconds: 600, ...over }
}

describe('the caps of one request', () => {
  it('the worst case is the call cap, times the attempts per call, times one attempt', () => {
    assert.deepEqual(attemptWorstCase(CAPS), { input: 1000, output: 100, cacheRead: 0, cacheCreation: 0 })
    assert.deepEqual(requestWorstCase(CAPS), { input: 6000, output: 600, cacheRead: 0, cacheCreation: 0 })
    assert.deepEqual(requestWorstCase(CAPS, 0), ZERO_TOKENS)
  })

  it('a model call past the cap is refused, and is not counted', () => {
    const budget = createRequestBudget(CAPS)
    for (let i = 0; i < 3; i++) assert.deepEqual(budget.beginCall(), { ok: true })
    assert.deepEqual(budget.beginCall(), { ok: false, refusal: 'call_cap' })
    assert.equal(budget.usage().calls, 3)
  })

  it('an operation past the cap of one is refused', () => {
    const budget = createRequestBudget(CAPS)
    assert.deepEqual(budget.beginOperation(), { ok: true })
    assert.deepEqual(budget.beginOperation(), { ok: false, refusal: 'operation_cap' })
  })

  it('an attempt with no usage reported is counted at its worst case, never zero; one not sent counts nothing', () => {
    const budget = createRequestBudget(CAPS)
    budget.record([{ kind: 'unaccounted' }, { kind: 'reported', model: 'reported-model', tokens: { input: 40, output: 5, cacheRead: 2, cacheCreation: 1 } }])
    budget.record([{ kind: 'not_sent' }])
    const usage = budget.usage()
    assert.equal(usage.attempts, 2)
    assert.equal(usage.unaccountedAttempts, 1)
    assert.deepEqual(usage.unaccounted, { input: 1000, output: 100, cacheRead: 0, cacheCreation: 0 })
    assert.deepEqual(usage.reported, { input: 40, output: 5, cacheRead: 2, cacheCreation: 1 })
    assert.equal(usage.reportedModel, 'reported-model')
  })

  it('reported and unaccounted are priced apart, at the reported and the requested model, and summed for enforcement', () => {
    const budget = createRequestBudget(CAPS)
    budget.record([{ kind: 'unaccounted' }, { kind: 'reported', model: 'reported-model', tokens: { input: 1_000_000, output: 0, cacheRead: 0, cacheCreation: 0 } }])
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

describe('the reservation rule', () => {
  const worst = requestWorstCase(CAPS) // 6000 in, 600 out: $0.018 + $0.009 = 27,000 micro-dollars
  const committed = { day: 0, month: 0 }

  it('with no limit and no price, a request is reserved and not estimated', () => {
    assert.deepEqual(decideReservation({ limits: NO_LIMITS, price: null, worst, calls: 3, committed }), { ok: true, reserved: null })
  })

  it('a dollar limit with no price for the model in use is refused', () => {
    assert.deepEqual(decideReservation({ limits: { ...NO_LIMITS, perMonth: 1 }, price: null, worst, calls: 3, committed }), { ok: false, refusal: 'price_missing' })
  })

  it('each limit refuses a worst case that would pass it, and names it', () => {
    assert.equal(tokensCost(worst, PRICE), 27_000)
    assert.deepEqual(decideReservation({ limits: { ...NO_LIMITS, perRequest: 26_999 }, price: PRICE, worst, calls: 3, committed }), { ok: false, refusal: 'request_limit' })
    assert.deepEqual(decideReservation({ limits: { ...NO_LIMITS, perRequest: 27_000 }, price: PRICE, worst, calls: 3, committed }), { ok: true, reserved: 27_000 })
    assert.deepEqual(decideReservation({ limits: { ...NO_LIMITS, perDay: 50_000 }, price: PRICE, worst, calls: 3, committed: { day: 23_001, month: 23_001 } }), { ok: false, refusal: 'day_limit' })
    assert.deepEqual(decideReservation({ limits: { ...NO_LIMITS, perMonth: 50_000 }, price: PRICE, worst, calls: 3, committed: { day: 0, month: 23_001 } }), { ok: false, refusal: 'month_limit' })
  })

  it('a confirm click makes no model call and is never refused for money', () => {
    assert.deepEqual(decideReservation({ limits: { perRequest: 1, perDay: 1, perMonth: 1 }, price: null, worst: ZERO_TOKENS, calls: 0, committed: { day: 99, month: 99 } }), { ok: true, reserved: 0 })
  })
})

describe('the store rules (in memory; the real lock is checked on PostgreSQL by scripts/dev/usage-budget-pg-check.sh)', () => {
  const limited = () => createMemoryUsageStore({ limits: { ...NO_LIMITS, perDay: 40_000 }, prices: [PRICE] })

  it('two reservations at once that together pass a limit: exactly one succeeds', async () => {
    for (let trial = 0; trial < 20; trial++) {
      const usage = limited()
      const results = await Promise.all([usage.store.reserve(request()), usage.store.reserve(request({ owner: 'owner-2' }))])
      assert.deepEqual(results.map((result) => result.kind).sort(), ['refused', 'reserved'])
    }
  })

  it('without the lock both would pass: the race the lock prevents is real', async () => {
    const usage = createMemoryUsageStore({ lock: false, limits: { ...NO_LIMITS, perDay: 40_000 }, prices: [PRICE] })
    const results = await Promise.all([usage.store.reserve(request()), usage.store.reserve(request({ owner: 'owner-2' }))])
    assert.deepEqual(results.map((result) => result.kind), ['reserved', 'reserved'])
  })

  it('settle writes once; a second settle changes nothing', async () => {
    const usage = limited()
    const reserved = (await usage.store.reserve(request())) as { kind: 'reserved'; id: string }
    const budget = createRequestBudget(CAPS)
    budget.record([{ kind: 'reported', model: 'test-model', tokens: { input: 100, output: 10, cacheRead: 0, cacheCreation: 0 } }])
    assert.equal(await usage.store.settle({ id: reserved.id, command: 'explain_score', usage: budget.usage(), model: 'test-model' }), 'settled')
    const first = structuredClone(usage.rows[0])
    budget.record([{ kind: 'unaccounted' }])
    assert.equal(await usage.store.settle({ id: reserved.id, command: 'top_prospects', usage: budget.usage(), model: 'test-model' }), 'unchanged')
    assert.deepEqual(usage.rows[0], first)
    assert.equal(first!.settledCost, 300 + 150)
  })

  it('an abandoned reservation keeps counting at its reserved estimate, and is never settled', async () => {
    let now = Date.parse('2026-12-08T18:00:00Z')
    const usage = createMemoryUsageStore({ now: () => now, limits: { ...NO_LIMITS, perDay: 40_000 }, prices: [PRICE] })
    const stale = (await usage.store.reserve(request())) as { kind: 'reserved'; id: string }
    now += 601_000
    assert.deepEqual(await usage.store.reserve(request()), { kind: 'refused', refusal: 'day_limit' })
    assert.equal(usage.rows[0]!.state, 'abandoned')
    assert.equal(await usage.store.settle({ id: stale.id, command: 'none', usage: createRequestBudget(CAPS).usage(), model: 'test-model' }), 'unchanged')
    const totals = usage.totals({ day: '2026-12-08' })
    assert.deepEqual([totals.abandoned, totals.abandonedCost], [1, 27_000])
  })

  it('with no limit set, every request is still recorded', async () => {
    const usage = createMemoryUsageStore()
    assert.equal((await usage.store.reserve(request())).kind, 'reserved')
    assert.equal(usage.rows.length, 1)
    assert.equal(usage.rows[0]!.reservedCost, null, 'not estimated: no price set')
  })

  it('a settled row with no estimate still counts against a limit set later, at the current price', async () => {
    const usage = createMemoryUsageStore()
    const reserved = (await usage.store.reserve(request())) as { kind: 'reserved'; id: string }
    const budget = createRequestBudget(CAPS)
    budget.record([{ kind: 'unaccounted' }])
    await usage.store.settle({ id: reserved.id, command: 'explain_score', usage: budget.usage(), model: 'test-model' })
    assert.equal(usage.rows[0]!.settledCost, null)
    usage.setPrice(PRICE)
    usage.setLimits({ ...NO_LIMITS, perDay: 27_000 + 4_499 })
    // The unaccounted attempt (1000 in, 100 out = 4,500) counts: 4,500 + 27,000 is over 31,499.
    assert.deepEqual(await usage.store.reserve(request()), { kind: 'refused', refusal: 'day_limit' })
  })
})
