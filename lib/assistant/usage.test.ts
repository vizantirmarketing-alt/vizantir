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
  promptTokens,
  usageView,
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
  return { day: '2026-12-08', month: '2026-12-01', today: totals(), thisMonth: totals(), limits: { perRequest: null, perDay: null, perMonth: null }, prices: [], reportedModels: [], ...over }
}
const caps = ASSISTANT_CAPS

describe('the Usage tab', () => {
  it('with no price, tokens and calls show and cost reads not estimated; every figure says what it is', () => {
    const view = usageView({ ok: true, summary: summary({ today: totals({ requests: 2, modelCalls: 4, reported: { input: 1200, output: 300, cacheRead: 0, cacheCreation: 0 }, notEstimated: 2 }) }) }, 'test-model', caps)
    assert.ok(view.ok)
    const lines = Object.fromEntries(view.today.lines.map((line) => [line.label, line.value]))
    assert.deepEqual(lines, {
      Requests: '2',
      'Model calls': '4',
      'Input tokens (provider-reported)': '1,200',
      'Output tokens (provider-reported)': '300',
      'Estimated cost of reported usage': 'Not estimated: no price set',
    })
    assert.equal(view.today.heading, 'Today, December 8, 2026')
    assert.equal(view.month.heading, 'This month, December 2026')
    assert.equal(view.scope, USAGE_SCOPE)
    assert.equal(view.limits[0]!.used, null, 'no line states a per request worst case')
    assert.equal(view.largestCall, 'The largest single model call cannot be shown in dollars until test-model has input and output prices set.')
    assert.deepEqual(view.limits.map((limit) => [limit.label, limit.value]), [['Per request limit', 'No limit set'], ['Daily limit', 'No limit set'], ['Monthly limit', 'No limit set']])
    assert.deepEqual(view.prices.map((price) => [price.model, price.inUse, price.fields.map((field) => field.value)]), [['test-model', true, ['Not set', 'Not set', 'Not set: priced at the input price', 'Not set: priced at the input price']]])
  })

  it('with prices and limits: reported and unaccounted apart, running and abandoned requests at their committed amount, each limit with how much is used', () => {
    const today = totals({ requests: 3, modelCalls: 5, attempts: 6, reported: { input: 1000, output: 100, cacheRead: 0, cacheCreation: 0 }, unaccountedAttempts: 1, unaccounted: { input: 9, output: 9, cacheRead: 0, cacheCreation: 0 }, reportedCost: 4_500, unaccountedCost: 1_000, outstanding: 1, outstandingCalls: 2, outstandingCost: 2_000, abandoned: 1, abandonedCost: 3_000 })
    const view = usageView(
      { ok: true, summary: summary({ today, thisMonth: today, limits: { perRequest: 5_000_000, perDay: 1_000_000, perMonth: null }, prices: [{ model: 'test-model', input: 3_000_000, output: 15_000_000, cacheRead: null, cacheCreation: null, setAt: '2026-12-08T18:00:00Z' }], reportedModels: ['other-model'] }) },
      'test-model',
      caps,
    )
    assert.ok(view.ok)
    const lines = Object.fromEntries(view.today.lines.map((line) => [line.label, line.value]))
    assert.equal(lines['Estimated cost of reported usage'], '$0.0045')
    assert.equal(lines['Attempts with no usage reported'], '1, estimated at the worst case of the prompt sent: $0.001')
    assert.equal(lines['Abandoned requests (never settled)'], '1, still counted at their committed amount: $0.003')
    assert.equal(view.outstanding, '1 request is still running, with 2 model calls reserved so far, committed at $0.002.')
    assert.equal(view.limits[1]!.used, '$0.0105 of $1.00 estimated so far')
    assert.equal(view.limits[0]!.used, null, 'no line states a per request worst case')
    // The hard bound at $3 and $15 per million: 2 x 82,268 input and 2 x 1,024 output tokens.
    assert.equal(MAX_INPUT_TOKENS_PER_ATTEMPT, 82_268)
    assert.equal(
      view.largestCall,
      'The largest single model call OLDIN can make (2 attempts, each with a prompt at the bound of 82,268 input tokens and 1,024 output tokens) reserves $0.524328 at the current prices. A per request limit of at least that amount never refuses a request at its first call.',
    )
    assert.match(view.reservation, /^Before each model call, OLDIN reserves what the request has used so far plus that call's worst case/)
    assert.doesNotMatch(view.reservation, /\$|493,608|up to 3 model calls/, 'no per request worst case')
    assert.deepEqual(view.prices.map((price) => price.model), ['test-model', 'other-model'])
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
