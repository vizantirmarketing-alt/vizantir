import 'server-only'

/**
 * OLDIN's model calls. Same SDK, API key and model as the briefing's client
 * (lib/briefing/model.ts), which is not changed and is not used here: the
 * briefing keeps its own client, its 45 second timeout and its one SDK
 * retry, with no per-call options.
 *
 * Each call is given a time limit by the request's deadline (run.ts), with an
 * abort signal over the whole call. The SDK's own retries are off
 * (maxRetries 0): the one retry of a temporary failure is made here, inside
 * the same time limit, so every attempt is observed and its usage recorded.
 * The SDK does not report how many attempts it made for a call, so its own
 * retry could not be counted. The retry follows the SDK's rule: a connection
 * error or timeout, or a 408, 409, 429 or 5xx status (or what an
 * x-should-retry header says), after the wait a retry-after header asks for
 * or about half a second, and only when that leaves time in the call's limit.
 *
 * Every call returns its attempts (lib/budget/usage.ts AttemptUsage):
 * reported, with the provider's input, output, cache read and cache creation
 * tokens and the model name it reported; or unaccounted, for an attempt that
 * may have reached the provider without usage coming back (a timeout, an
 * abort, a connection error, an error status, or a response with no usage).
 * Unaccounted is never zero: run.ts settles it at the worst case of one
 * attempt.
 */

import Anthropic from '@anthropic-ai/sdk'

import type { AttemptUsage } from '@/lib/budget/usage'
import { BRIEFING_MODEL } from '@/lib/briefing/model'

import type { AssistantCallModel, AssistantModelResult } from '@/lib/assistant/run'
import { ASSISTANT_ATTEMPTS_PER_CALL, ASSISTANT_MAX_OUTPUT_TOKENS } from '@/lib/assistant/usage'

/** The model OLDIN calls; its price applies to the budget. */
export const ASSISTANT_MODEL = BRIEFING_MODEL

/** A retry is not started with less than this left in the call's time limit. */
export const RETRY_MIN_LEFT_MS = 2_000
const RETRY_DEFAULT_MS = 500

/** The SDK options for one attempt with this many milliseconds left. Its own retries are off; the retry is made here. */
export function assistantCallOptions(timeoutMs: number, signal: AbortSignal = AbortSignal.timeout(timeoutMs)): { timeout: number; maxRetries: number; signal: AbortSignal } {
  return { timeout: timeoutMs, maxRetries: 0, signal }
}

const count = (value: unknown): number => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0)

/** What an answered attempt used. No usage in the response: unaccounted, never zero. */
export function answeredAttempt(message: { model?: unknown; usage?: unknown }): AttemptUsage {
  const usage = message.usage as { input_tokens?: unknown; output_tokens?: unknown; cache_read_input_tokens?: unknown; cache_creation_input_tokens?: unknown } | null | undefined
  if (usage === null || usage === undefined || typeof usage.input_tokens !== 'number' || typeof usage.output_tokens !== 'number') return { kind: 'unaccounted' }
  return {
    kind: 'reported',
    model: typeof message.model === 'string' && /^[A-Za-z0-9._:-]{1,100}$/.test(message.model) ? message.model : ASSISTANT_MODEL,
    tokens: { input: count(usage.input_tokens), output: count(usage.output_tokens), cacheRead: count(usage.cache_read_input_tokens), cacheCreation: count(usage.cache_creation_input_tokens) },
  }
}

/** Milliseconds to wait before retrying after this error, or null when it is not one the SDK would retry. */
export function retryDelayMs(error: unknown): number | null {
  if (error instanceof Anthropic.APIUserAbortError) return null
  if (error instanceof Anthropic.APIConnectionError) return RETRY_DEFAULT_MS
  if (!(error instanceof Anthropic.APIError) || typeof error.status !== 'number') return null
  const headers = error.headers
  const should = headers?.get('x-should-retry')
  if (should === 'false') return null
  if (should !== 'true' && !(error.status === 408 || error.status === 409 || error.status === 429 || error.status >= 500)) return null
  const afterMs = Number.parseFloat(headers?.get('retry-after-ms') ?? '')
  if (Number.isFinite(afterMs) && afterMs >= 0) return afterMs
  const afterSeconds = Number.parseFloat(headers?.get('retry-after') ?? '')
  if (Number.isFinite(afterSeconds) && afterSeconds >= 0) return afterSeconds * 1000
  return RETRY_DEFAULT_MS * (1 - Math.random() * 0.25)
}

function failure(error: unknown): string {
  return error instanceof Anthropic.APIError && typeof error.status === 'number' ? `model_call_failed (HTTP ${error.status})` : 'model_call_failed'
}

/** Null when ANTHROPIC_API_KEY is not set. */
export function createAssistantModel(): AssistantCallModel | null {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey) return null
  const client = new Anthropic({ apiKey, maxRetries: 0 })

  return async ({ system, user }, { timeoutMs }): Promise<AssistantModelResult> => {
    const endsAt = Date.now() + timeoutMs
    const signal = AbortSignal.timeout(timeoutMs)
    const attempts: AttemptUsage[] = []
    for (let attempt = 1; ; attempt += 1) {
      try {
        const message = await client.messages.create(
          { model: ASSISTANT_MODEL, max_tokens: ASSISTANT_MAX_OUTPUT_TOKENS, system, messages: [{ role: 'user', content: user }] },
          assistantCallOptions(Math.max(1, endsAt - Date.now()), signal),
        )
        attempts.push(answeredAttempt(message))
        if (message.stop_reason === 'max_tokens') return { ok: false, reason: 'model_output_truncated', attempts }
        const text = message.content
          .flatMap((block) => (block.type === 'text' ? [block.text] : []))
          .join('\n')
          .trim()
        return text.length > 0 ? { ok: true, text, attempts } : { ok: false, reason: 'model_output_empty', attempts }
      } catch (error) {
        // It may have reached the provider; no usage came back.
        attempts.push({ kind: 'unaccounted' })
        const wait = retryDelayMs(error)
        if (attempt >= ASSISTANT_ATTEMPTS_PER_CALL || wait === null || endsAt - Date.now() - wait < RETRY_MIN_LEFT_MS || signal.aborted) return { ok: false, reason: failure(error), attempts }
        await new Promise((resolve) => setTimeout(resolve, wait))
        if (signal.aborted) return { ok: false, reason: failure(error), attempts }
      }
    }
  }
}
