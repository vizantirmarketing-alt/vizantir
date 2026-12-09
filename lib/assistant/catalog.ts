/**
 * The command center's catalog (Phase 3, docs/intel/PLAN.md section 8): the
 * only things an instruction can become. Pure; safe for client components.
 *
 * Each command reads data the application already stores, except
 * find_prospects and research_prospect, which each queue one research run
 * after the owner confirms it (research.ts): an ordinary run, or a targeted
 * run that researches one saved prospect again; and remember, which saves one
 * note to the owner's memory after the owner confirms the exact text
 * (memory.ts). There is no command to edit or delete memory: those are the
 * owner's own clicks on the Memory panel. Prospect references are the owner's words (a name or a domain); code
 * resolves them against the database and never trusts an id from the model.
 */

import { z } from 'zod'

import { DECISION_CATEGORIES, DECISION_CONFIDENCES, DECISION_STATUSES } from '@/lib/intel/decision-params'
import { PROSPECT_REVIEW_STATUSES, PROSPECT_SORTS, RUN_TARGET_COUNT_MAX, RUN_TEXT_MAX } from '@/lib/prospects/params'
import { CONFIDENCE_LEVELS, PROSPECT_FACTORS, PROSPECT_RATINGS } from '@/lib/prospects/rubric'
import {
  PROSPECT_COUNT_GROUPS,
  findingsFilterPhrases,
  prospectCountsLabel,
  prospectListLabel,
  type ProspectFilter,
  type StoredGroup,
} from '@/lib/assistant/records'

export const COMMANDS = [
  'summarize_briefing',
  'explain_score',
  'compare_prospects',
  'review_inquiries',
  'summarize_findings',
  'find_prospects',
  'research_prospect',
  'current_time',
  'research_status',
  'outreach_status',
  'top_prospects',
  'list_clients',
  'client_summary',
  'remember',
  'recall_memory',
  'prospect_counts',
] as const
export type CommandName = (typeof COMMANDS)[number]

/** Commands recognized but not run from this page yet. */
export const NOT_AVAILABLE_COMMANDS: readonly CommandName[] = []

/** Longest instruction accepted, in characters. */
export const INSTRUCTION_MAX = 500
/** Longest prospect reference, in characters. */
export const PROSPECT_REF_MAX = 200
/** Longest client reference, in characters. */
export const CLIENT_REF_MAX = 200
/**
 * Longest note the routing call may propose, in characters. Deliberately the
 * instruction's own limit: the note's real limit (MEMORY_TEXT_MAX in
 * memory.ts) is checked in code, so a long proposal gets a plain reason
 * instead of being read as unsupported.
 */
export const REMEMBER_TEXT_MAX = INSTRUCTION_MAX
export const COMPARE_MIN = 2
export const COMPARE_MAX = 5
export const FINDINGS_LIMIT_MAX = 20
export const FINDINGS_LIMIT_DEFAULT = 10
/** top_prospects: how many to list, at most. Enough for "compare my five strongest" and a little more. */
export const TOP_PROSPECTS_MAX = 10
export const TOP_PROSPECTS_DEFAULT = 5
/** Instructions per signed-in user per hour. */
export const ASSISTANT_MAX_PER_HOUR = 30
export const ASSISTANT_RATE_LIMIT_KEY = 'intel-assistant'

const prospectRef = z.string().trim().min(1).max(PROSPECT_REF_MAX)
const text = z.string().trim().min(1).max(RUN_TEXT_MAX)
/** A review status, or every status. */
const reviewOrAll = z.enum([...PROSPECT_REVIEW_STATUSES, 'all'])
const score = z.number().int().min(0).max(100)

/**
 * top_prospects' filters. industry and market are the owner's own words,
 * matched against stored values in code before any load (records.ts); every
 * other value is an enum or a bounded number. A factor needs a rating and a
 * rating needs a factor.
 */
const topProspectsParams = z
  .strictObject({
    review: reviewOrAll.optional(),
    industry: text.optional(),
    market: text.optional(),
    sort: z.enum(PROSPECT_SORTS).optional(),
    count: z.number().int().min(1).max(TOP_PROSPECTS_MAX).optional(),
    minFit: score.optional(),
    minOpportunity: score.optional(),
    confidence: z.enum(CONFIDENCE_LEVELS).optional(),
    factor: z.enum(PROSPECT_FACTORS).optional(),
    rating: z.enum(PROSPECT_RATINGS).optional(),
  })
  .refine((params) => (params.factor === undefined) === (params.rating === undefined), { message: 'factor and rating go together' })

/** Every command with its validated parameters. Unknown keys refuse. */
export const commandSchema = z.discriminatedUnion('command', [
  z.strictObject({ command: z.literal('summarize_briefing'), params: z.strictObject({}).default({}) }),
  z.strictObject({ command: z.literal('explain_score'), params: z.strictObject({ prospect: prospectRef }) }),
  z.strictObject({
    command: z.literal('compare_prospects'),
    params: z.strictObject({ prospects: z.array(prospectRef).min(COMPARE_MIN).max(COMPARE_MAX) }),
  }),
  z.strictObject({ command: z.literal('review_inquiries'), params: z.strictObject({}).default({}) }),
  z.strictObject({
    command: z.literal('summarize_findings'),
    params: z
      .strictObject({
        limit: z.number().int().min(1).max(FINDINGS_LIMIT_MAX).optional(),
        category: z.enum(DECISION_CATEGORIES).optional(),
        confidence: z.enum(DECISION_CONFIDENCES).optional(),
        status: z.enum(DECISION_STATUSES).optional(),
      })
      .default({}),
  }),
  z.strictObject({
    command: z.literal('find_prospects'),
    params: z.strictObject({ market: text, industry: text, count: z.number().int().min(1).max(RUN_TARGET_COUNT_MAX) }),
  }),
  z.strictObject({ command: z.literal('research_prospect'), params: z.strictObject({ prospect: prospectRef }) }),
  z.strictObject({ command: z.literal('current_time'), params: z.strictObject({}).default({}) }),
  z.strictObject({ command: z.literal('research_status'), params: z.strictObject({}).default({}) }),
  z.strictObject({ command: z.literal('outreach_status'), params: z.strictObject({}).default({}) }),
  z.strictObject({
    command: z.literal('top_prospects'),
    params: topProspectsParams.default({}),
  }),
  z.strictObject({ command: z.literal('list_clients'), params: z.strictObject({}).default({}) }),
  z.strictObject({ command: z.literal('client_summary'), params: z.strictObject({ client: z.string().trim().min(1).max(CLIENT_REF_MAX) }) }),
  z.strictObject({ command: z.literal('remember'), params: z.strictObject({ text: z.string().trim().min(1).max(REMEMBER_TEXT_MAX) }) }),
  z.strictObject({ command: z.literal('recall_memory'), params: z.strictObject({}).default({}) }),
  z.strictObject({
    command: z.literal('prospect_counts'),
    params: z.strictObject({ by: z.enum(PROSPECT_COUNT_GROUPS), review: reviewOrAll.optional() }),
  }),
])
export type Command = z.infer<typeof commandSchema>

/**
 * Why the routing call declined an instruction: one of these codes, never free
 * text. The reply is written in code from the code (declineMessage).
 */
export const DECLINE_REASONS = [
  // A list or count limited by a condition no parameter expresses.
  'no_matching_filter',
  // More than one request at once.
  'several_requests',
  // Asks to change, send, delete, publish or buy something.
  'changes_something',
  // Asks to forget, change or delete a remembered note.
  'memory_change',
  // A required value is missing.
  'missing_value',
  // Anything else.
  'other',
] as const
export type DeclineReason = (typeof DECLINE_REASONS)[number]

/**
 * What the interpreting call may return: one command, or unsupported with an
 * optional reason code. A reason outside the enum, or any other key, fails the
 * schema like any malformed reply, and is answered as unsupported with the
 * general reason (interpret.ts readInterpretation); it is never repaired.
 */
export const interpretationSchema = z.union([commandSchema, z.strictObject({ command: z.literal('unsupported'), reason: z.enum(DECLINE_REASONS).optional() })])
export type Interpretation = z.infer<typeof interpretationSchema>

export const COMMAND_LABELS: Record<CommandName, string> = {
  summarize_briefing: 'Summarize the latest briefing',
  explain_score: 'Explain a prospect score',
  compare_prospects: 'Compare prospects',
  review_inquiries: 'Review inbound inquiries',
  summarize_findings: 'Summarize open findings',
  find_prospects: 'Find new prospects',
  research_prospect: 'Research a prospect further',
  current_time: 'Say the current date and time',
  research_status: 'Show where research requests from this page stand',
  outreach_status: 'Summarize outreach: counts and what is waiting',
  top_prospects: 'List the highest priority prospects',
  list_clients: 'List the active clients',
  client_summary: "Summarize a client's site numbers",
  // Never the note itself: this label is shown, saved with the turn and sent back as conversation context.
  remember: 'Remember a note',
  recall_memory: 'Show what the assistant remembers',
  prospect_counts: 'Count saved prospects',
}

type TopProspectsParams = Extract<Command, { command: 'top_prospects' }>['params']

/**
 * top_prospects' filters with industry and market as given: the stored values
 * code resolved them to, or null before they are resolved. The owner's words
 * are never put here.
 */
export function prospectFilterFrom(params: TopProspectsParams, resolved: { industry: StoredGroup | null; market: StoredGroup | null }): ProspectFilter {
  return {
    review: params.review ?? 'unreviewed',
    industry: resolved.industry,
    market: resolved.market,
    sort: params.sort ?? 'priority',
    minFit: params.minFit ?? null,
    minOpportunity: params.minOpportunity ?? null,
    confidence: params.confidence ?? null,
    factor: params.factor !== undefined && params.rating !== undefined ? { key: params.factor, rating: params.rating } : null,
  }
}

/** The quiet line above an answer: how the instruction was read, from the validated command only. */
export function understoodAs(command: Command): string {
  const label = COMMAND_LABELS[command.command]
  switch (command.command) {
    case 'explain_score':
    case 'research_prospect':
      return `${label}: ${command.params.prospect}`
    case 'client_summary':
      return `${label}: ${command.params.client}`
    case 'compare_prospects':
      return `${label}: ${command.params.prospects.join(', ')}`
    case 'summarize_findings': {
      // Enum values only, written in their plain labels.
      const { limit, category, confidence, status } = command.params
      const phrases = findingsFilterPhrases({ category: category ?? null, confidence: confidence ?? null, status: status ?? null })
      const head = phrases.length === 0 ? label : `${label}: ${phrases.join(', ')}`
      return limit === undefined ? head : `${head}, up to ${limit}`
    }
    case 'find_prospects':
      return `${label}: ${command.params.count} ${command.params.industry} in ${command.params.market}`
    case 'top_prospects':
      // Before industry and market are resolved in code they are left out: the label never carries the model's wording.
      // run.ts relabels the turn with the stored values once they are resolved.
      return prospectListLabel(prospectFilterFrom(command.params, { industry: null, market: null }), command.params.count ?? TOP_PROSPECTS_DEFAULT)
    case 'prospect_counts':
      return prospectCountsLabel(command.params.by, command.params.review ?? 'all')
    default:
      return label
  }
}

/** The empty state: example instructions. prefill fills the input; text is shown. */
export const EXAMPLES: readonly { text: string; prefill: string }[] = [
  { text: 'What needs my attention today?', prefill: 'What needs my attention today?' },
  { text: 'Summarize the latest briefing', prefill: 'Summarize the latest briefing' },
  { text: 'Explain the score for a prospect, by name or domain', prefill: 'Explain the score for ' },
  { text: 'Compare two to five prospects', prefill: 'Compare ' },
  { text: 'Which inquiries should I follow up first?', prefill: 'Which inquiries should I follow up first?' },
  { text: 'Summarize the open findings, or only some: by section, confidence or status', prefill: 'Summarize the open findings' },
  { text: 'How is my outreach going?', prefill: 'How is my outreach going?' },
  { text: 'Show my five highest priority unreviewed prospects', prefill: 'Show my five highest priority unreviewed prospects' },
  {
    text: 'Filter saved prospects: by industry, market, review status, minimum fit or opportunity score, research confidence or one rubric factor',
    prefill: 'Show my unreviewed law firms with fit 85 or more',
  },
  { text: 'Count saved prospects by industry, market, review status or research confidence', prefill: 'How many prospects do I have in each industry?' },
  { text: 'How is my research going?', prefill: 'How is my research going?' },
  { text: 'List my clients', prefill: 'List my clients' },
  { text: "How is a client's site doing? Name the client", prefill: 'How is the site doing for ' },
  { text: 'Find new prospects: a number, an industry and a market (you confirm before anything is queued)', prefill: 'Find 10 ' },
  { text: 'Research a saved prospect again, by name or domain (you confirm before anything is queued)', prefill: 'Research again: ' },
  { text: 'Remember a preference or a note for later answers (you confirm before anything is saved)', prefill: 'Remember that ' },
  { text: 'What do you remember?', prefill: 'What do you remember?' },
]

/** Shown while an instruction is being answered. No duration: a client summary on a cold cache takes longer than the rest. */
export const WORKING_NOTE = 'Working on it. Most answers come back quickly. A client summary can take longer when its figures have to be fetched fresh from Google and UptimeRobot.'

/** Where the page lists what the assistant can do: the declined reply points there. */
export const WHAT_IT_CAN_DO_POINTER = 'See What it can do, under the Instruction box on the Conversation tab.'

const DECLINE_SENTENCES: Record<DeclineReason, string> = {
  no_matching_filter:
    'That asks for a condition the assistant has no filter for, so it was not answered rather than answered without it. Prospects can be filtered by industry, market, review status, minimum fit or opportunity score, research confidence or one rubric factor, and findings by section, confidence and status.',
  several_requests: 'That asks for more than one thing at once. Ask for one at a time.',
  changes_something: 'The assistant cannot change, send, delete, publish or buy anything.',
  memory_change: 'Notes cannot be changed or deleted from a conversation. Change or delete them on the Memory tab.',
  missing_value: 'That is missing something the assistant needs, such as which prospect, client, market or industry.',
  other: 'That is not something the assistant can do from this page.',
}

/**
 * The reply to a declined instruction, written entirely here: why, in one or
 * two short sentences, then where to see what the assistant can do. A missing
 * reason is the general one.
 */
export function declineMessage(reason: DeclineReason | undefined): string {
  return `${DECLINE_SENTENCES[reason ?? 'other']} ${WHAT_IT_CAN_DO_POINTER}`
}
