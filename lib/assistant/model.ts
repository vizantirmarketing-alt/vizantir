import 'server-only'

/**
 * The assistant's model calls. Same SDK, API key and model as the briefing's
 * client (lib/briefing/model.ts), which is not changed and is not used here:
 * the briefing keeps its own client, its 45 second timeout and its one SDK
 * retry, with no per-call options.
 *
 * Each assistant call is given a time limit by the request's deadline
 * (run.ts). The limit is passed per call: the SDK's timeout for each attempt,
 * and an abort signal over the whole call, so the SDK's one retry of a
 * temporary error can never take the call past its limit.
 */

import Anthropic from '@anthropic-ai/sdk'

import { BRIEFING_MODEL } from '@/lib/briefing/model'

import type { AssistantCallModel } from '@/lib/assistant/run'

const MAX_TOKENS = 1024

/** The SDK options for one assistant call with this many milliseconds. */
export function assistantCallOptions(timeoutMs: number): { timeout: number; maxRetries: number; signal: AbortSignal } {
  return { timeout: timeoutMs, maxRetries: 1, signal: AbortSignal.timeout(timeoutMs) }
}

/** Null when ANTHROPIC_API_KEY is not set. */
export function createAssistantModel(): AssistantCallModel | null {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey) return null
  const client = new Anthropic({ apiKey })

  return async ({ system, user }, { timeoutMs }) => {
    try {
      const message = await client.messages.create(
        { model: BRIEFING_MODEL, max_tokens: MAX_TOKENS, system, messages: [{ role: 'user', content: user }] },
        assistantCallOptions(timeoutMs),
      )
      if (message.stop_reason === 'max_tokens') return { ok: false, reason: 'model_output_truncated' }
      const text = message.content
        .flatMap((block) => (block.type === 'text' ? [block.text] : []))
        .join('\n')
        .trim()
      return text.length > 0 ? { ok: true, text } : { ok: false, reason: 'model_output_empty' }
    } catch (error) {
      if (error instanceof Anthropic.APIError && typeof error.status === 'number') return { ok: false, reason: `model_call_failed (HTTP ${error.status})` }
      return { ok: false, reason: 'model_call_failed' }
    }
  }
}
