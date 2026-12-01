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

import { PROSPECT_REVIEW_LABELS, PROSPECT_REVIEW_STATUSES, RUN_TARGET_COUNT_MAX, RUN_TEXT_MAX } from '@/lib/prospects/params'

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
    params: z.strictObject({ limit: z.number().int().min(1).max(FINDINGS_LIMIT_MAX).optional() }).default({}),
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
    params: z
      .strictObject({
        review: z.enum(PROSPECT_REVIEW_STATUSES).optional(),
        count: z.number().int().min(1).max(TOP_PROSPECTS_MAX).optional(),
      })
      .default({}),
  }),
  z.strictObject({ command: z.literal('list_clients'), params: z.strictObject({}).default({}) }),
  z.strictObject({ command: z.literal('client_summary'), params: z.strictObject({ client: z.string().trim().min(1).max(CLIENT_REF_MAX) }) }),
  z.strictObject({ command: z.literal('remember'), params: z.strictObject({ text: z.string().trim().min(1).max(REMEMBER_TEXT_MAX) }) }),
  z.strictObject({ command: z.literal('recall_memory'), params: z.strictObject({}).default({}) }),
])
export type Command = z.infer<typeof commandSchema>

/** What the interpreting call may return: one command, or unsupported. */
export const interpretationSchema = z.union([commandSchema, z.strictObject({ command: z.literal('unsupported') })])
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
    case 'summarize_findings':
      return command.params.limit === undefined ? label : `${label}, up to ${command.params.limit}`
    case 'find_prospects':
      return `${label}: ${command.params.count} ${command.params.industry} in ${command.params.market}`
    case 'top_prospects':
      return `${label}: up to ${command.params.count ?? TOP_PROSPECTS_DEFAULT}, ${PROSPECT_REVIEW_LABELS[command.params.review ?? 'unreviewed'].toLowerCase()}`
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
  { text: 'Summarize the open findings', prefill: 'Summarize the open findings' },
  { text: 'How is my outreach going?', prefill: 'How is my outreach going?' },
  { text: 'Show my five highest priority unreviewed prospects', prefill: 'Show my five highest priority unreviewed prospects' },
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

export const UNSUPPORTED_MESSAGE =
  'This page answers from data the dashboard already stores. It can summarize the latest briefing, explain a prospect score, compare two to five prospects, review open inbound inquiries, summarize open findings, summarize outreach counts and what is waiting, list the highest priority prospects, show where research requests from this page stand, list the active clients, summarize the site numbers of one client, and tell you the current date and time. It can also queue research, after you confirm: to find new prospects, given a number, an industry and a market, or to research one saved prospect again. It can remember a preference or a note after you confirm it, and say what it remembers; to change or delete a note, use Memory on this page.'
