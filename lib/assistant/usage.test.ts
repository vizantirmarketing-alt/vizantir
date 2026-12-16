import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import Anthropic from '@anthropic-ai/sdk'

import type { BudgetChange } from '@/lib/budget/usage'
import type { CallModel } from '@/lib/briefing/narrative'

import { ANSWER_LENGTHS, writeAnswer } from './answer'
import { COMMANDS, INSTRUCTION_MAX, type CommandName } from './catalog'
import { CONTEXT_MAX_CHARS } from './context'
import { ANSWER_HISTORY_REPLY_CHARS, HISTORY_ASKED_MAX, HISTORY_MAX_TURNS, HISTORY_RECORDS_MAX, HISTORY_RECORD_LABEL_MAX, HISTORY_UNDERSTOOD_MAX, type HistoryTurn } from './history'
import { interpretInstruction } from './interpret'
import { MEMORY_BLOCK_MEANING, MEMORY_IN_ANSWER_MAX_CHARS, MEMORY_IN_ANSWER_MAX_ITEMS, type MemoryBlock } from './memory'
import { ASSISTANT_CAPS } from './run'
import {
  ABANDON_AFTER_SECONDS,
  ASSISTANT_ATTEMPTS_PER_CALL,
  ASSISTANT_MAX_MODEL_CALLS,
  ASSISTANT_MAX_OPERATIONS,
  ASSISTANT_MAX_OUTPUT_TOKENS,
  BUDGET_AMOUNT_INVALID,
  BUDGET_FAILED,
  BUDGET_INVALID,
  BUDGET_LIMIT_RANGE,
  BUDGET_PRICE_RANGE,
  LIMIT_MESSAGES,
  MAX_INPUT_TOKENS_PER_ATTEMPT,
  requestLimitMessage,
  PROMPT_MAX_CHARS,
  TOKENS_PER_CHAR,
  USAGE_MISSING_VIEW,
  USAGE_REFUSALS,
  USAGE_SCOPE,
  USAGE_UNREADABLE_VIEW,
  changeBudget,
  displayEstimate,
  localMidnightIso,
  periodFigures,
  promptTokens,
  recordedBeforePriceNote,
  refusedText,
  usageView,
  type StoredPrice,
  type UnestimatedRow,
  type UsageAdminStore,
  type UsageSummaryRead,
} from './usage'

describe('the caps and bounds, set in code', () => {
  it('three model calls (routing, an answer and its one retry), two attempts each, one operation, the existing deadline', () => {
    assert.deepEqual([ASSISTANT_MAX_MODEL_CALLS, ASSISTANT_ATTEMPTS_PER_CALL, ASSISTANT_MAX_OPERATIONS, ASSISTANT_MAX_OUTPUT_TOKENS], [3, 2, 1, 1024])
    assert.deepEqual(ASSISTANT_CAPS, {
      maxModelCalls: 3,
      maxAttemptsPerCall: 2,
      maxOperations: 1,
      deadlineMs: 165_000,
      maxInputTokensPerAttempt: MAX_INPUT_TOKENS_PER_ATTEMPT,
      maxOutputTokensPerAttempt: 1024,
    })
    assert.equal(TOKENS_PER_CHAR, 1)
    assert.ok(ABANDON_AFTER_SECONDS * 1000 > 180_000, 'abandoned only well after the page maximum')
    assert.equal(MAX_INPUT_TOKENS_PER_ATTEMPT, promptTokens(PROMPT_MAX_CHARS))
  })

  it('the bound follows the constants it is built from', () => {
    // The data cap alone, the instruction and the earlier turns are each inside the bound, not a copied number.
    assert.ok(PROMPT_MAX_CHARS > CONTEXT_MAX_CHARS + 2 * INSTRUCTION_MAX + 2 * 4 * (HISTORY_ASKED_MAX + ANSWER_HISTORY_REPLY_CHARS) + 2 * MEMORY_IN_ANSWER_MAX_CHARS)
    const source = readFileSync(new URL('./usage.ts', import.meta.url), 'utf8')
    for (const name of ['CONTEXT_MAX_CHARS', 'INSTRUCTION_MAX', 'ANSWER_HISTORY_TURNS', 'HISTORY_MAX_TURNS', 'MEMORY_IN_ANSWER_MAX_CHARS', 'INTERPRET_SYSTEM_PROMPT', 'answerSystemPrompt(', 'TASKS']) assert.ok(source.includes(name), name)
  })
})

/** Every call's prompt, as the client would send it. */
function capture(replies: string[]): { callModel: CallModel; prompts: { system: string; user: string }[] } {
  const prompts: { system: string; user: string }[] = []
  const callModel: CallModel = async (input) => {
    prompts.push(input)
    return { ok: true, text: replies[prompts.length - 1] ?? replies.at(-1)! }
  }
  return { callModel, prompts }
}

// Quotes are the worst JSON escaping the bound allows: each becomes two characters.
const fill = (n: number) => '"'.repeat(n)

function maxHistory(): HistoryTurn[] {
  return Array.from({ length: HISTORY_MAX_TURNS }, () => ({
    asked: fill(HISTORY_ASKED_MAX),
    understoodAs: fill(HISTORY_UNDERSTOOD_MAX),
    reply: fill(4000),
    records: Array.from({ length: HISTORY_RECORDS_MAX }, () => fill(HISTORY_RECORD_LABEL_MAX)),
  }))
}

describe('the largest prompts the pipeline can build fit under the hard bound on one attempt', () => {
  it('routing, with the longest instruction and the most earlier turns', async () => {
    const { callModel, prompts } = capture(['{"command": "current_time", "params": {}}'])
    await interpretInstruction(callModel, fill(INSTRUCTION_MAX), maxHistory())
    await interpretInstruction(callModel, fill(INSTRUCTION_MAX), [])
    for (const prompt of prompts) assert.ok(prompt.system.length + prompt.user.length <= PROMPT_MAX_CHARS, String(prompt.system.length + prompt.user.length))
  })

  it('every answering command, with the largest data, earlier turns, memory and a retry', async () => {
    const data = { blob: fill((CONTEXT_MAX_CHARS - 12) / 2) }
    assert.ok(JSON.stringify(data).length <= CONTEXT_MAX_CHARS)
    const memory: MemoryBlock = {
      meaning: MEMORY_BLOCK_MEANING,
      items: Array.from({ length: MEMORY_IN_ANSWER_MAX_ITEMS }, () => ({ saved: 'September 30, 2026', text: fill(MEMORY_IN_ANSWER_MAX_CHARS / MEMORY_IN_ANSWER_MAX_ITEMS), old: true })),
      notSent: 30,
    }
    // A first reply the checks refuse, quoting as much of the model's text as a retry can.
    const refused = JSON.stringify({ answer: `Not a suggestion. ${'word '.repeat(1500)}` })
    let largest = 0
    for (const command of Object.keys(ANSWER_LENGTHS) as CommandName[]) {
      const { callModel, prompts } = capture([refused, refused])
      await writeAnswer(callModel, command, fill(INSTRUCTION_MAX), data, undefined, maxHistory(), new Date('2026-09-30T19:00:00Z'), memory, [1])
      for (const prompt of prompts) {
        const chars = prompt.system.length + prompt.user.length
        largest = Math.max(largest, chars)
        assert.ok(chars <= PROMPT_MAX_CHARS, `${command}: ${chars} > ${PROMPT_MAX_CHARS}`)
        assert.ok(promptTokens(chars) <= MAX_INPUT_TOKENS_PER_ATTEMPT)
      }
    }
    assert.ok(largest > CONTEXT_MAX_CHARS, 'the largest prompt was really built')
  })
})

/* ---------- The Usage tab ---------- */

const ZERO = { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }
function totals(over: Partial<UsageSummaryRead['today']> = {}): UsageSummaryRead['today'] {
  return {
    requests: 0,
    modelCalls: 0,
    attempts: 0,
    reported: ZERO,
    unaccountedAttempts: 0,
    unaccounted: ZERO,
    reportedCost: 0,
    unaccountedCost: 0,
    outstanding: 0,
    outstandingCalls: 0,
    outstandingCost: 0,
    abandoned: 0,
    abandonedCost: 0,
    notEstimated: 0,
    ...over,
  }
}
function summary(over: Partial<UsageSummaryRead> = {}): UsageSummaryRead {
  return {
    day: '2026-12-08',
    month: '2026-12-01',
    today: totals(),
    thisMonth: totals(),
    limits: { perRequest: null, perDay: null, perMonth: null },
    prices: [],
    reportedModels: [],
    unestimated: [],
    refused: { today: 0, thisMonth: 0 },
    ...over,
  }
}
const caps = ASSISTANT_CAPS
const PRICE: StoredPrice = { model: 'test-model', input: 3_000_000, output: 15_000_000, cacheRead: null, cacheCreation: null, setAt: '2026-12-08T18:00:00Z' }
const NO_TOKENS = { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }
const unestimatedRow = (over: Partial<UnestimatedRow> = {}): UnestimatedRow => ({
  model: 'test-model',
  day: '2026-12-08',
  settled: true,
  reported: { input: 2_000, output: 200, cacheRead: 0, cacheCreation: 0 },
  unaccounted: NO_TOKENS,
  reserved: NO_TOKENS,
  ...over,
})

describe('the Usage tab', () => {
  it('with no price set at all, tokens and calls show and every cost cell reads "No price set"', () => {
    const view = usageView({ ok: true, summary: summary({ today: totals({ requests: 2, modelCalls: 4, reported: { input: 1200, output: 300, cacheRead: 0, cacheCreation: 0 }, notEstimated: 2 }) }) }, 'test-model', caps)
    assert.ok(view.ok)
    assert.deepEqual(view.summary[0], { period: 'Today, December 8, 2026', requests: '2', refused: null, modelCalls: '4', input: '1,200', output: '300', cost: { text: 'No price set', exact: null } })
    assert.equal(view.summary[1]!.period, 'This month, December 2026')
    assert.equal(view.summary[1]!.cost.text, 'No price set')
    assert.equal(view.caption, 'Tokens are provider-reported. Costs are estimates from those tokens and your prices.')
    assert.equal(view.scope, USAGE_SCOPE)
    assert.equal(view.inFlight, null, 'no in-flight line when nothing is running')
    assert.equal(view.limits[0]!.used.text, 'Applies to each request', 'no line states a per request worst case')
    assert.ok(view.howItWorks.includes('The largest single model call cannot be shown in dollars until test-model has input and output prices.'))
    assert.deepEqual(view.limits.map((limit) => [limit.label, limit.value.text, limit.fieldText]), [['Per request limit', 'Not set', ''], ['Daily limit', 'Not set', ''], ['Monthly limit', 'Not set', '']])
    assert.deepEqual(view.prices.map((price) => [price.model, price.inUse, price.text, price.isSet]), [['test-model', true, 'test-model: no price set.', false]])
    assert.deepEqual(view.prices[0]!.fields.map((field) => [field.label, field.hint, field.fieldText]), [
      ['Input, per million tokens', null, ''],
      ['Output, per million tokens', null, ''],
      ['Cache read, per million tokens', 'Leave empty to use the input price.', ''],
      ['Cache creation, per million tokens', 'Leave empty to use the input price.', ''],
    ])
    for (const text of [...view.notes, ...view.howItWorks, view.caption]) assert.doesNotMatch(text, /not estimated|—|agency/i)
  })

  it('with prices and limits: one cost per period, running and abandoned requests at their committed amount, each limit as "used of limit"', () => {
    const today = totals({ requests: 3, modelCalls: 5, attempts: 6, reported: { input: 1000, output: 100, cacheRead: 0, cacheCreation: 0 }, unaccountedAttempts: 1, unaccounted: { input: 9, output: 9, cacheRead: 0, cacheCreation: 0 }, reportedCost: 4_500, unaccountedCost: 1_000, outstanding: 1, outstandingCalls: 2, outstandingCost: 2_000, abandoned: 1, abandonedCost: 3_000 })
    const view = usageView(
      { ok: true, summary: summary({ today, thisMonth: today, limits: { perRequest: 5_000_000, perDay: 1_000_000, perMonth: null }, prices: [PRICE], reportedModels: ['other-model'] }) },
      'test-model',
      caps,
    )
    assert.ok(view.ok)
    assert.deepEqual(view.summary[0]!.cost, { text: '$0.0055', exact: '$0.0055' }, 'reported and unaccounted together: 4,500 + 1,000 micro-dollars')
    assert.deepEqual(view.notes, [
      'This month includes 1 attempt with no usage reported, counted at the most its prompt could use.',
      '1 request this month never finished and still counts at what it had reserved, $0.0030.',
    ])
    assert.equal(view.inFlight, '1 request in flight, with 2 model calls reserved, committed at $0.0020.')
    assert.deepEqual(view.limits[1]!.used, { text: '$0.0105 of $1.00', exact: '$0.0105 of $1.00' })
    assert.deepEqual(view.limits[2]!.used, { text: '$0.0105 so far', exact: '$0.0105 so far' })
    assert.deepEqual([view.limits[0]!.value, view.limits[0]!.fieldText], [{ text: '$5.00', exact: '$5.00' }, '5.00'])
    // The hard bound at $3 and $15 per million: 2 x 82,268 input and 2 x 1,024 output tokens, $0.524328 exactly.
    assert.equal(MAX_INPUT_TOKENS_PER_ATTEMPT, 82_268)
    assert.ok(
      view.howItWorks.includes(
        'The largest single model call reserves $0.52 at the current prices (2 attempts, each with a prompt of up to 82,268 input tokens and 1,024 output tokens), so a per request limit of at least $0.52 never refuses a first call.',
      ),
    )
    assert.match(view.howItWorks[0]!, /^Before each model call, OLDIN reserves what the request has used so far plus the most that call could cost/)
    assert.ok(view.howItWorks.includes('A call that would go over a limit is not sent, and the request stops there.'))
    assert.ok(view.howItWorks.includes('When a request finishes, it settles to the tokens the provider reported.'))
    assert.ok(view.howItWorks.includes('A request that never finishes is abandoned after 10 minutes and still counts at what it had reserved.'))
    assert.doesNotMatch(view.howItWorks.join(' '), /493,608|up to 3 model calls/, 'no per request worst case')
    assert.deepEqual(view.prices.map((price) => price.model), ['test-model', 'other-model'])
    assert.equal(view.prices[0]!.text, 'test-model: $3.00 input and $15.00 output per million tokens. Set Dec 8, 2026.')
    assert.deepEqual(view.prices[0]!.fields.map((field) => field.fieldText), ['3.00', '15.00', '', ''])
    assert.equal(view.prices[1]!.text, 'other-model: no price set.')
  })

  it('a price line names cache prices only when set, and a price with only one side set says which is missing', () => {
    const view = usageView({ ok: true, summary: summary({ prices: [{ ...PRICE, cacheRead: 300_000 }, { model: 'half', input: 1_000_000, output: null, cacheRead: null, cacheCreation: null, setAt: null }] }) }, 'test-model', caps)
    assert.ok(view.ok)
    assert.equal(view.prices[0]!.text, 'test-model: $3.00 input and $15.00 output per million tokens. Cache reads at $0.30 and cache creation at the input price. Set Dec 8, 2026.')
    assert.equal(view.prices[1]!.text, 'half: $1.00 input and output not set per million tokens.')
  })

  it('a request recorded before a price was set is shown at the current price, with one note under the table', () => {
    // 2,000 input and 200 output at $3 and $15 per million: 6,000 + 3,000 micro-dollars.
    const row = unestimatedRow()
    assert.equal(displayEstimate(row, [PRICE], 'test-model'), 9_000)
    // While not settled, the call it reserved counts too, as the limits count it.
    assert.equal(displayEstimate(unestimatedRow({ settled: false, reserved: { input: 1_000, output: 0, cacheRead: 0, cacheCreation: 0 } }), [PRICE], 'test-model'), 12_000)
    // A model with no price of its own is shown at the price of the model OLDIN uses; no price at all, none.
    assert.equal(displayEstimate(unestimatedRow({ model: 'old-model' }), [PRICE], 'test-model'), 9_000)
    assert.equal(displayEstimate(row, [], 'test-model'), null)

    const today = totals({ requests: 3, reportedCost: 4_500, notEstimated: 1 })
    const view = usageView({ ok: true, summary: summary({ today, thisMonth: today, prices: [PRICE], limits: { perRequest: null, perDay: 1_000_000, perMonth: null }, unestimated: [row] }) }, 'test-model', caps)
    assert.ok(view.ok)
    assert.deepEqual(view.summary[0]!.cost, { text: '$0.0135', exact: '$0.0135' })
    assert.equal(view.limits[1]!.used.text, '$0.0135 of $1.00')
    assert.deepEqual(view.notes, ['Includes 1 request recorded before a price was set, shown at the current price.'])
    assert.equal(recordedBeforePriceNote(0), null)
    assert.equal(recordedBeforePriceNote(2), 'Includes 2 requests recorded before a price was set, shown at the current price.')

    // A row from an earlier day this month counts in This month only.
    const month = totals({ requests: 4, reportedCost: 4_500, notEstimated: 1 })
    const earlier = usageView({ ok: true, summary: summary({ today: totals(), thisMonth: month, prices: [PRICE], unestimated: [unestimatedRow({ day: '2026-12-02' })] }) }, 'test-model', caps)
    assert.ok(earlier.ok)
    assert.deepEqual([earlier.summary[0]!.cost.text, earlier.summary[1]!.cost.text], ['$0.00', '$0.0135'])

    // The rows could not be read: the figure says so rather than leaving them out.
    const unread = usageView({ ok: true, summary: summary({ today, thisMonth: today, prices: [PRICE], unestimated: null }) }, 'test-model', caps)
    assert.ok(unread.ok)
    assert.equal(unread.summary[0]!.cost.text, 'Not available just now')
    assert.deepEqual(periodFigures(totals({ reportedCost: 10 }), null, [PRICE], 'test-model'), { cost: 10, committed: 10, included: 0 }, 'nothing missing, nothing unavailable')
  })

  it('requests refused for a limit are their own figure, only when there are any', () => {
    assert.equal(refusedText(0), null)
    assert.equal(refusedText(null), null)
    assert.equal(refusedText(1), '1 refused for a limit')
    assert.equal(refusedText(1200), '1,200 refused for a limit')
    const view = usageView({ ok: true, summary: summary({ today: totals({ requests: 3 }), thisMonth: totals({ requests: 5 }), refused: { today: 1, thisMonth: 2 } }) }, 'test-model', caps)
    assert.ok(view.ok)
    assert.deepEqual(view.summary.map((row) => [row.requests, row.refused]), [['3', '1 refused for a limit'], ['5', '2 refused for a limit']])
    const unread = usageView({ ok: true, summary: summary({ refused: null }) }, 'test-model', caps)
    assert.ok(unread.ok)
    assert.equal(unread.summary[0]!.refused, null)
  })

  it('local midnight for the refusal counts, across daylight saving changes', () => {
    assert.equal(localMidnightIso('2026-12-15', 'America/Los_Angeles'), '2026-12-15T08:00:00.000Z')
    assert.equal(localMidnightIso('2026-07-01', 'America/Los_Angeles'), '2026-07-01T07:00:00.000Z')
    // Daylight saving starts at 2 AM on March 8, 2026 and ends at 2 AM on November 1: midnight is still before the change.
    assert.equal(localMidnightIso('2026-03-08', 'America/Los_Angeles'), '2026-03-08T08:00:00.000Z')
    assert.equal(localMidnightIso('2026-11-01', 'America/Los_Angeles'), '2026-11-01T07:00:00.000Z')
  })

  it('not set up and unreadable say so', () => {
    assert.deepEqual(usageView({ ok: false, missing: true }, 'm', caps), { ok: false, message: USAGE_MISSING_VIEW })
    assert.deepEqual(usageView({ ok: false, missing: false }, 'm', caps), { ok: false, message: USAGE_UNREADABLE_VIEW })
  })

  it('states the scope of the limits in one line on the tab', () => {
    assert.equal(
      USAGE_SCOPE,
      "These limits cover the estimated spending of OLDIN's own model calls. They are not a limit on the Anthropic account, and they do not cover the daily briefing, outreach drafting, report analysis, the public site chat or any other service.",
    )
    const tab = readFileSync(new URL('../../app/intel/_components/assistant/AssistantUsage.tsx', import.meta.url), 'utf8')
    assert.ok(tab.includes('view.scope'))
  })

  it('a budget refusal names its limit and the Usage tab, with no em dash anywhere', () => {
    assert.match(LIMIT_MESSAGES.day, /daily spending limit/)
    assert.match(LIMIT_MESSAGES.month, /monthly spending limit/)
    assert.equal(requestLimitMessage(0), 'This request reached the per request spending limit after no model calls, so nothing more ran. You can change the limit on the Usage tab.')
    assert.equal(requestLimitMessage(1), 'This request reached the per request spending limit after 1 model call, so nothing more ran. You can change the limit on the Usage tab.')
    assert.equal(requestLimitMessage(2), 'This request reached the per request spending limit after 2 model calls, so nothing more ran. You can change the limit on the Usage tab.')
    // Every count a request can reach is a refusal the conversation does not save.
    for (let calls = 0; calls <= ASSISTANT_MAX_MODEL_CALLS; calls++) assert.ok(USAGE_REFUSALS.includes(requestLimitMessage(calls)))
    for (const message of [...USAGE_REFUSALS, USAGE_SCOPE]) {
      assert.match(message, /\S/)
      assert.doesNotMatch(message, /—|agency/i)
    }
    for (const message of Object.values(LIMIT_MESSAGES)) assert.match(message, /Usage tab/)
  })
})

/* ---------- The owner's changes ---------- */

function adminStore() {
  const writes: { change: BudgetChange; actor: { id: string; email: string } }[] = []
  let failing: false | 'missing' | 'error' = false
  const store: UsageAdminStore = {
    async readSummary() {
      return { ok: true, summary: summary() }
    },
    async setBudget(change, actor) {
      if (failing) return { ok: false, missing: failing === 'missing' }
      writes.push({ change, actor })
      return { ok: true }
    },
  }
  return { store, writes, fail: (how: 'missing' | 'error') => (failing = how) }
}
const OWNER = { id: 'user-1', email: 'owner@example.com' }

describe("the owner's limits and prices: set or cleared on the Usage tab only", () => {
  it('a limit in dollars is stored in micro-dollars, and cleared with nothing', async () => {
    const t = adminStore()
    const logs: string[] = []
    const deps = { authorize: async () => OWNER, store: t.store, log: (line: string) => logs.push(line) }
    assert.deepEqual(await changeBudget(deps, { kind: 'limit', limit: 'day', dollars: '2.50' }), { ok: true, message: 'The daily limit is set to $2.50.' })
    assert.deepEqual(await changeBudget(deps, { kind: 'limit', limit: 'month', dollars: null }), { ok: true, message: 'The monthly limit is cleared.' })
    assert.deepEqual(await changeBudget(deps, { kind: 'price', model: 'claude-sonnet-4-6', field: 'cacheRead', dollars: '0.30' }), { ok: true, message: 'The cache read price for claude-sonnet-4-6 is set to $0.30 per million tokens.' })
    assert.deepEqual(t.writes.map((write) => write.change), [
      { kind: 'limit', limit: 'day', micros: 2_500_000 },
      { kind: 'limit', limit: 'month', micros: null },
      { kind: 'price', model: 'claude-sonnet-4-6', field: 'cacheRead', micros: 300_000 },
    ])
    assert.deepEqual(logs.map((line) => line.replace(/^\[assistant-audit\] /, '')), [
      'actor=user-1 tool=budget:limit_day class=owner phase=control outcome=changed reason=value_set',
      'actor=user-1 tool=budget:limit_month class=owner phase=control outcome=changed reason=value_cleared',
      'actor=user-1 tool=budget:price_cache_read class=owner phase=control outcome=changed reason=value_set',
    ])
    for (const line of logs) assert.doesNotMatch(line, /\d+\.\d|2500000/, 'no amount in the audit line')
  })

  it('out of bounds, malformed or unknown changes are refused and write nothing', async () => {
    const t = adminStore()
    const deps = { authorize: async () => OWNER, store: t.store, log: () => {} }
    assert.deepEqual(await changeBudget(deps, { kind: 'limit', limit: 'day', dollars: '0' }), { ok: false, error: BUDGET_LIMIT_RANGE })
    assert.deepEqual(await changeBudget(deps, { kind: 'limit', limit: 'day', dollars: '10000.01' }), { ok: false, error: BUDGET_LIMIT_RANGE })
    assert.deepEqual(await changeBudget(deps, { kind: 'limit', limit: 'day', dollars: '-1' }), { ok: false, error: BUDGET_AMOUNT_INVALID })
    assert.deepEqual(await changeBudget(deps, { kind: 'limit', limit: 'day', dollars: '1.0000001' }), { ok: false, error: BUDGET_AMOUNT_INVALID })
    assert.deepEqual(await changeBudget(deps, { kind: 'price', model: 'm', field: 'input', dollars: '1000.01' }), { ok: false, error: BUDGET_PRICE_RANGE })
    assert.deepEqual(await changeBudget(deps, { kind: 'price', model: 'two words', field: 'input', dollars: '1' }), { ok: false, error: BUDGET_INVALID })
    assert.deepEqual(await changeBudget(deps, { kind: 'limit', limit: 'week', dollars: '1' }), { ok: false, error: BUDGET_INVALID })
    assert.deepEqual(await changeBudget(deps, { kind: 'cap', calls: 9 }), { ok: false, error: BUDGET_INVALID })
    assert.equal(t.writes.length, 0)
  })

  it('a change that cannot be saved says so; signed out never gets past authorize', async () => {
    const t = adminStore()
    t.fail('missing')
    assert.deepEqual(await changeBudget({ authorize: async () => OWNER, store: t.store, log: () => {} }, { kind: 'limit', limit: 'day', dollars: '1' }), { ok: false, error: BUDGET_FAILED })
    const signedOut = adminStore()
    await assert.rejects(changeBudget({ authorize: async () => Promise.reject(new Error('NEXT_REDIRECT')), store: signedOut.store, log: () => {} }, { kind: 'limit', limit: 'day', dollars: '1' }))
    assert.equal(signedOut.writes.length, 0)
  })

  it('the catalog has no command that reaches a limit, a price or a cap', () => {
    for (const command of COMMANDS) assert.doesNotMatch(command, /budget|limit|price|usage|cap/)
    const run = readFileSync(new URL('./run.ts', import.meta.url), 'utf8')
    assert.doesNotMatch(run, /from '@\/lib\/assistant\/usage-store'|\.setBudget\(|changeBudget\(|set_assistant_budget/)
  })
})

/* ---------- The model client's attempts ---------- */

async function withStubbedCreate(responses: (() => unknown)[], run: (seen: { maxRetries: unknown; options: { maxRetries: number } }[]) => Promise<void>) {
  const original = Anthropic.Messages.prototype.create
  const key = process.env.ANTHROPIC_API_KEY
  process.env.ANTHROPIC_API_KEY = 'test-key'
  const seen: { maxRetries: unknown; options: { maxRetries: number } }[] = []
  Anthropic.Messages.prototype.create = function (this: { _client: { maxRetries: unknown } }, ...args: unknown[]) {
    seen.push({ maxRetries: this._client.maxRetries, options: args[1] as { maxRetries: number } })
    const next = responses[seen.length - 1]!
    try {
      return Promise.resolve(next()) as never
    } catch (error) {
      return Promise.reject(error) as never
    }
  } as typeof original
  try {
    await run(seen)
  } finally {
    Anthropic.Messages.prototype.create = original
    if (key === undefined) delete process.env.ANTHROPIC_API_KEY
    else process.env.ANTHROPIC_API_KEY = key
  }
}

const OK = (usage: object | null = { input_tokens: 120, output_tokens: 30, cache_read_input_tokens: 5, cache_creation_input_tokens: null }) => () => ({
  model: 'claude-sonnet-4-6',
  stop_reason: 'end_turn',
  content: [{ type: 'text', text: 'ok' }],
  usage,
})
const headers = (entries: Record<string, string> = {}) => new Headers(entries)

describe("the model client: the SDK's retries off, one retry in its own code, every attempt observed", () => {
  it('reports the provider usage of an answered attempt, every category, with the model it reported', async () => {
    await withStubbedCreate([OK()], async (seen) => {
      const { createAssistantModel } = await import('./model')
      const result = await createAssistantModel()!({ system: 's', user: 'u' }, { timeoutMs: 30_000 })
      assert.deepEqual(result, { ok: true, text: 'ok', attempts: [{ kind: 'reported', model: 'claude-sonnet-4-6', tokens: { input: 120, output: 30, cacheRead: 5, cacheCreation: 0 } }] })
      assert.deepEqual([seen[0]!.maxRetries, seen[0]!.options.maxRetries], [0, 0])
    })
  })

  it('a connection error is retried once, and both attempts are recorded: the first unaccounted, never zero', async () => {
    await withStubbedCreate(
      [
        () => {
          throw new Anthropic.APIConnectionError({ message: 'reset' })
        },
        OK(),
      ],
      async (seen) => {
        const { createAssistantModel } = await import('./model')
        const result = await createAssistantModel()!({ system: 's', user: 'u' }, { timeoutMs: 30_000 })
        assert.ok(result.ok)
        assert.deepEqual(result.attempts?.map((attempt) => attempt.kind), ['unaccounted', 'reported'])
        assert.equal(seen.length, 2)
      },
    )
  })

  it('a 529 with retry-after 0 is retried; a 400 is not; two failures stop at two attempts', async () => {
    await withStubbedCreate(
      [
        () => {
          throw Anthropic.APIError.generate(529, { type: 'error' }, 'overloaded', headers({ 'retry-after': '0' }))
        },
        OK(null),
      ],
      async () => {
        const { createAssistantModel } = await import('./model')
        const result = await createAssistantModel()!({ system: 's', user: 'u' }, { timeoutMs: 30_000 })
        assert.deepEqual(result, { ok: true, text: 'ok', attempts: [{ kind: 'unaccounted' }, { kind: 'unaccounted' }] }, 'a response with no usage is unaccounted too')
      },
    )
    await withStubbedCreate(
      [
        () => {
          throw Anthropic.APIError.generate(400, { type: 'error' }, 'bad request', headers())
        },
      ],
      async (seen) => {
        const { createAssistantModel } = await import('./model')
        assert.deepEqual(await createAssistantModel()!({ system: 's', user: 'u' }, { timeoutMs: 30_000 }), { ok: false, reason: 'model_call_failed (HTTP 400)', attempts: [{ kind: 'unaccounted' }] })
        assert.equal(seen.length, 1)
      },
    )
    const fail = () => {
      throw Anthropic.APIError.generate(500, { type: 'error' }, 'down', headers({ 'retry-after-ms': '0' }))
    }
    await withStubbedCreate([fail, fail, fail], async (seen) => {
      const { createAssistantModel } = await import('./model')
      const result = await createAssistantModel()!({ system: 's', user: 'u' }, { timeoutMs: 30_000 })
      assert.deepEqual(result, { ok: false, reason: 'model_call_failed (HTTP 500)', attempts: [{ kind: 'unaccounted' }, { kind: 'unaccounted' }] })
      assert.equal(seen.length, 2, 'never a third attempt')
    })
  })

  it('no retry is started when the wait would not leave time in the call', async () => {
    await withStubbedCreate(
      [
        () => {
          throw Anthropic.APIError.generate(429, { type: 'error' }, 'slow down', headers({ 'retry-after': '60' }))
        },
      ],
      async (seen) => {
        const { createAssistantModel } = await import('./model')
        const result = await createAssistantModel()!({ system: 's', user: 'u' }, { timeoutMs: 30_000 })
        assert.deepEqual(result.attempts, [{ kind: 'unaccounted' }])
        assert.equal(seen.length, 1)
      },
    )
  })

  it('a truncated or empty reply still reports its usage', async () => {
    await withStubbedCreate([() => ({ ...OK()(), stop_reason: 'max_tokens' })], async () => {
      const { createAssistantModel } = await import('./model')
      const result = await createAssistantModel()!({ system: 's', user: 'u' }, { timeoutMs: 30_000 })
      assert.equal(result.ok, false)
      assert.equal(result.attempts?.[0]?.kind, 'reported')
    })
  })
})
