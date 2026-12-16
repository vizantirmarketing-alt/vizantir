# Vizantir

Next.js 16, Supabase, Vercel, Sanity. Deploys from `main`.

## Client onboarding

Every new client needs a row in `public.clients` plus access grants on each
external source. The grants are the slow part. Both Google surfaces have
non-obvious failure modes documented below.

### Required column values

- `ga4_property_id` — numeric property ID, no prefix
- `gsc_site_url` — `sc-domain:example.com` for a domain property, or the full URL
  with trailing slash for a URL-prefix property. Wrong format returns empty rather
  than erroring
- `crux_origin` — scheme and host, no trailing slash. Must match the site's
  canonical host. Check with `curl -sI https://example.com/` and follow any
  redirect
- `uptimerobot_monitor_id` — numeric ID from the monitor URL
- `care_tier` — `essential` or `care` only. This is a check constraint. It does not
  map one to one onto the three published retainer tiers: `essential` is Essential
  Care, `care` covers both Website Care and Growth Partner. The distinction drives
  whether the monthly report includes Search Console data

All four source columns are nullable. A null column means the dashboard omits that
section rather than rendering an empty one.

### GA4 access

Grant the service account at the **account** level, not per property. GA4 Admin,
Account settings, Account access management, add with Viewer.

The property-level Add User form rejects the service account address with "This
email doesn't match a Google Account" even though the same address is already
listed at the account level. Do not spend time on that form. Account-level access
covers every property under the account.

### Search Console access

The Search Console Add User form also rejects the service account address, with
"Failed to add user: email not found". This happens regardless of browser session,
Google account, or whether the property is domain or URL-prefix. There is no
permissions endpoint in the Search Console API either.

The working path is DNS verification through the Site Verification API. The service
account verifies itself as an owner, then adds the site to its own list.
Verification and site membership are two separate steps; doing only the first
leaves `sites.list` empty.

1. Enable the Site Verification API on the `vizantir-intel` Cloud project. It is
   off by default and the error message includes the activation link.
2. `siteVerification.webResource.getToken` with
   `{ site: { type: 'INET_DOMAIN', identifier: 'example.com' },
   verificationMethod: 'DNS_TXT' }`, scope
   `https://www.googleapis.com/auth/siteverification`. Returns a
   `google-site-verification=` value.
3. Add that value as a TXT record at the registrar, host `@`. Multiple
   verification TXT records coexist with each other and with SPF. Confirm with
   `dig +short TXT example.com` before proceeding.
4. `siteVerification.webResource.insert` with the same site object and
   `verificationMethod: 'DNS_TXT'`. Returns an `owners` array that should include
   the service account.
5. `webmasters.sites.add` with the `siteUrl`, scope
   `https://www.googleapis.com/auth/webmasters` (not `.readonly`, which cannot
   write).
6. Confirm with `webmasters.sites.list`. The property should appear with
   `permissionLevel: siteOwner`.

Service account credentials are in `GSC_SERVICE_ACCOUNT_KEY`, base64-encoded JSON.
Extract fields with targeted commands; never print the whole value.

### What to expect after onboarding

- GA4 returns data immediately if the property has history
- Search Console returns no rows for several days after a property is first
  verified. The dashboard renders an explanatory line rather than zeros
- CrUX often has no field data at all for low-traffic sites. This is not a
  misconfiguration and does not resolve on its own
- Uptime shows a mid-window message until the monitor has 28 days of history

## Supabase

There is no migrate runner. Migration files in `supabase/migrations/` are applied
by pasting them into the Supabase SQL editor. Two things follow from that.

### Verify what actually applied

Running a migration file does not guarantee every statement in it ran. A file
containing both a constraint change and a `create table` has been observed to
apply neither while reporting success. After applying anything, verify directly:

```sql
select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.<table>'::regclass and contype = 'c';

select count(*) from public.<table>;
```

### New tables need explicit grants

Tables created through the SQL editor do not get the automatic role grants that
Supabase applies to tables created through its UI. Without them the service role
gets a 403 on every write, which looks like an RLS problem and is not. RLS being
enabled with no policies is normal here and is not the cause.

Every new table needs:

```sql
grant select, insert, update, delete on public.<table> to service_role;
grant select on public.<table> to authenticated;
```

The error to recognize is Postgres `42501`, `permission denied for table <name>`.
Its `hint` field names the exact grant required.

### Reading errors from cron routes

Vercel does not surface `console.error` output from cron routes in either the CLI
(`vercel logs`) or the dashboard's log detail view. The request row's External
APIs table shows outbound method and status codes, which is enough to tell a
Supabase POST 403 from a Google API failure, but not the message. To see an
actual error, return it in the route's JSON response instead of logging it.

## Spacing

Spacing is defined once, as CSS custom properties in `app/globals.css`, with mobile
defaults and `md` (768px) overrides. Pages never set their own section, card or
list spacing.

| Token | Mobile | md+ | Used for |
|---|---|---|---|
| `--section-y` | 48px | 80px | default section padding |
| `--section-y-lg` | 64px | 96px | hero and final CTA only |
| `--section-y-sm` | 32px | 64px | blog teaser, marquee, minor sections |
| `--hero-top` | 128px | 128px | page hero top padding, clears the fixed navbar |
| `--stack` | 12px | 24px | gap between stacked cards or list items |
| `--card-pad` | 20px | 32px | Card padding (`pad="lg"` uses `--card-pad-lg` 32/48 for CTA panels; `pad="sm"` uses `--card-pad-sm` 20/24 for lighter cards) |
| `--list-item-y` | 20px | 32px | vertical padding of each row in divider lists (homepage Services, blog) |
| `--heading-gap` | 24px | 32px | bottom margin of the section heading wrapper |
| `--para-gap` | 20px | 20px | prose paragraph spacing outside `.blog-content` |
| `--cta-gap` | 32px | 40px | last body text to the section CTA |
| `--btn-stack` | 12px | 12px | between stacked buttons |
| `--gutter` | 20px | 16px | container side padding, via `px-gutter` |

Type: body 17px / 1.55 mobile, 16px / 1.6 at md+. Card and accordion content is 16px / 1.5 on mobile. h1 36px / 1.1 and h2 28px / 1.15
on mobile come from the global base styles. Headings only carry `sm:`/`md:`/`lg:`
size classes; do not add an unprefixed `text-*xl` to an h1 or h2.

Rules:

- Section elements use `<Section>` from `components/ui/Section.tsx`, never raw
  `py-*`, `pt-*` or `pb-*`. Use `size="lg"` or `size="sm"`, `edge` for one-sided
  padding, and `hero` for page heroes. `short-landscape` tightening is built in.
- Cards use `<Card>` (or `<MotionCard>` for framer-motion props) from
  `components/ui`. Padding comes from `--card-pad`; do not pass `p-*`. Surface
  colors go in `className`. For link-shaped cards use `cardSurfaceVariants()`.
- FAQ and accordion rows use `<AccordionItem>`. Trigger padding is `px-5 py-4`,
  `md:px-6 md:py-5`.
- Vertical lists or grids of cards and accordion rows use
  `gap-[var(--stack)]` or `space-y-[var(--stack)]`. Inline `gap-2`/`gap-3` on
  buttons, pills and icon rows stays as is.
- Section heading wrappers use `mb-[var(--heading-gap)]`, the paragraph above a section
  CTA uses `mb-[var(--cta-gap)]`, stacked button groups use `gap-[var(--btn-stack)]`,
  and legal and rich-text paragraphs use `--para-gap`. Body copy inside a card that
  would be `text-sm` is `text-base md:text-sm`; `text-sm` stays only on meta lines.
- A deliberate exception to any of this gets a one-line comment saying why.

Out of scope for these rules: `app/intel`, `app/studio`, `components/arcade`,
`app/play`, `app/analytir` and `components/analytir`. They keep their own spacing.

## New blog posts

The end-of-article service link resolves in `data/blog-commercial-links.ts`
from the post's category and tags. Security, performance, WordPress, and
maintenance link to `/services/website-care`. Cost and pricing link to
`/services/web-development`. Design, hospitality, law, and real estate link
to `/services/web-design`. Strategy and SEO link to
`/services/website-strategy`. Anything else links to `/services`.

## OLDIN, the AI business assistant (/intel)

OLDIN is the private executive assistant inside the Vizantir dashboard at
`/intel` (the page is `/intel/ai`), for internal use only. Code, tables,
log prefixes and environment variables keep their "assistant" names. Every page under `app/intel/(app)/` sits behind `requireIntelUser()`
(`lib/auth/allowlist.ts`). It is separate from the public `/api/chat`.

### Phases

- Phase 1, Prospect Research: live. `/intel/prospects`, `lib/prospects/`.
- Phase 2, scheduled research and daily briefing: live. `/intel/briefing`,
  `lib/briefing/`, run by the daily `/api/cron/briefing` (`vercel.json`).
- Phase 3, OLDIN's command center at `/intel/ai`: live. `lib/assistant/`. Sixteen
  commands (`lib/assistant/catalog.ts`): seven read-only answers written by
  the model from data loaded in code (briefing summary, score explanation,
  prospect comparison, inquiry review, findings summary with optional
  section, confidence and status filters, outreach status, client summary),
  one read-only prospect list written in code with only its Suggestion
  written by the model (filtered by review status, industry, market,
  minimum scores, research confidence or one rubric factor), five read-only replies
  written in code (current time, research request status, list of active
  clients, what the assistant remembers, prospect counts by industry,
  market, review status or confidence), two that queue a research run
  after the owner confirms (find new prospects; research a saved prospect
  again, including a targeted run), and one that saves a note to memory
  after the owner confirms (remember). Industry and market words are
  matched in code against stored values before any load
  (`lib/assistant/records.ts`). Not built:
  starting the runner on demand. Scope is in `docs/intel/PLAN.md` section 8.
- Conversations are saved (migration `0038`, `lib/assistant/conversations.ts`)
  and listed in a Conversations rail on the Conversation tab, on the right
  from lg and a closed section at the top below it, where the owner opens, continues or deletes
  them. They are server actions only; the model has no path to them.
- A prospect list is written in code: an opening line (`records.ts`
  `prospectOpeningLine`: how many are listed of the true total, the filters
  applied and the order), the numbered rows (`context.ts`
  `prospectRowsText`) and a comparisons line (`prospectComparisonsLine`:
  the highest of each score among the listed, and what the sort guarantees
  for all matches). The model writes only its Suggestion, or none: one
  paragraph with no comparison word (`COMPARISON_WORDS` in `answer.ts`) and
  no number that is not shown in the rows. If the Suggestion is refused or
  cannot be written, the list still comes back with a line saying so. A filtered
  findings summary opens with the same kind of line. A list or count limited by a condition no
  parameter expresses is routed as unsupported. A declined instruction gets
  a short reply written in code from a reason code (`catalog.ts`
  `declineMessage`), pointing to What it can do.
- A refused answer names the kind of rule it broke, one sentence per reason
  written in code (`ANSWER_REFUSED_BECAUSE` in `lib/assistant/run.ts`), never
  the model's text or the data.
- Memory (migration `0039`, `lib/assistant/memory.ts`): short notes the
  owner saves, by a confirmed "remember" (action class A1, a signed one-time
  confirmation over the exact text) or on the Memory tab, where they are
  also edited and deleted; "Use memory in answers" sits in Controls. A note
  never reorders or shortens a ranked list: top_prospects rows are written
  by deterministic application code, and a note can only appear in the
  Suggestion. Notes
  go only to the answering call of model-written commands, in their own
  block beside the data, and may shape emphasis, never facts or what the
  assistant may do. Never sent to the routing call, never saved in a
  conversation turn, never in the audit. Credential-like text is refused in
  code.
- The briefing summary checks the stored 7:00 AM briefing against live
  state in code (`lib/assistant/since-briefing.ts`), so handled items are
  not presented as waiting.
- Each assistant request has one 165 second deadline in code, under the
  page's 180 second `maxDuration`; model calls, loads and client sources are
  capped at the time remaining (`lib/assistant/run.ts`).
- Usage and budgets (migration `0040`, applied before the code that reads
  it is deployed): every OLDIN request opens its usage row before any
  model call, reserving nothing. Immediately before each model call, code
  reserves that call from the exact prompt about to be sent (its
  characters at 1 token per character plus framing, and 1,024 output
  tokens, times 2 attempts) on top of what the request has used so far,
  under one advisory lock (`reserve_assistant_call`), and refuses the call
  when that would pass the per request limit, or, with every other
  request's committed amount, the daily or monthly limit. A refusal part
  way through refuses the request and settles what was used. Every exit
  settles with the provider-reported tokens, counting any attempt with no
  reported usage at the worst case of the prompt it sent, never zero. A
  budget refusal writes an audit row (the command code, or
  `budget:spending` before routing) and shows in Activity. Caps in code
  (`ASSISTANT_CAPS`): 3 model calls, 2 attempts each, 1 operation, the 165
  second deadline, and a hard bound on one attempt's input built from the
  real constants (a longer prompt is not sent). The SDK's retries are off
  for OLDIN's client; its one retry is made in `lib/assistant/model.ts` so
  each attempt is observed. Money is integer micro-dollars. Prices per
  model and the per request, daily and monthly limits (Los Angeles day and
  month) are set only by the owner on the Usage tab, none shipped; a limit
  with no price refuses. A request never settled is abandoned after 10
  minutes and still counts at its committed amount. Only OLDIN's own calls
  are tracked: not the briefing, outreach drafting, report analysis or the
  site chat, and not the Anthropic account. The reusable core is
  `lib/budget/` (imports only itself and zod; the per-call rule, the
  in-memory store and the shared case table `call-cases.json`); the
  Vizantir wiring is `lib/assistant/usage.ts` and `usage-store.ts`. A
  dev-only check on a throwaway local PostgreSQL is
  `scripts/dev/usage-budget-pg-check.sh` (not in the test run); it runs
  the same case table against the real function.
- Client summaries (`lib/assistant/clients.ts`) never send Search Console
  query text, page URLs or paths, contact emails or reporting notes to the
  model: totals, counts and states only.
- Assistant expansion: in progress. Current state, verified results and the
  next step are in `docs/ai/JARVIS_PROGRESS.md`. Every command passes the
  policy gate in `lib/assistant/policy.ts` (deny by default, two owner
  switches from the environment and the stored row, audited per decision).
  The page is tabbed (Conversation, Memory, Research, Controls, Usage, Activity;
  the view is in the URL as `?view=`, logic in `lib/intel/assistant-view.ts`).
  Controls turns the assistant, its research requests and memory use off
  or on, and Activity shows the audit record. Both use migration
  `0037` (`assistant_settings`, append-only `assistant_audit`,
  `set_assistant_switch`). Model-written answers state only what the data
  records; any judgment goes in one final paragraph beginning "Suggestion:",
  checked in code (`lib/assistant/answer.ts`). The page sends recent turns for
  follow-ups (`lib/assistant/history.ts`); they are untrusted text and grant
  nothing.

"Phase 2" in `docs/SEARCH_INTELLIGENCE_ARCHITECTURE.md` refers to the Search
Intelligence scan plan, a different project. Do not confuse it with the phases
here.

### Added scope, built and live

- New Businesses: Clark County new business lists, ranked, with website checks. `lib/new-businesses/`.
- Outreach drafting: one model call per draft (retried once), or written by hand. `lib/outreach/` (`draft.ts`, `prompt.ts`, `voice.ts`).
- Outreach direct sending through the owner's connected Google mailbox. `lib/outreach/gmail/`.
- Contact address lookup for accepted leads. `lib/outreach/contacts/`.
- Site reviews of accepted businesses' own websites. `lib/outreach/site-reviews/`.
- Call logging. `lib/outreach/calls.ts`, `lib/outreach/calls-store.ts`.
- Closed leads: a call outcome closes a lead to email. `lib/outreach/calls.ts` (`readClosedBy`).
- Leads spam handling: caught spam kept out of the list and totals. `lib/intel/leads.ts`, `lib/intel/lead-params.ts`.
- Contact form hardening: honeypot, rate limits, disposable email check. `lib/forms/`.

### How research runs

The dashboard and the daily briefing cron queue work as runs in the database.
An external scheduled runner claims them and follows `docs/research-runner.md`
exactly, through `pnpm prospect:runner`. The runner only reports ratings and
observations; the server decides every status and score.

### Standing rules

- Intel measurement logic is read-only: use its existing functions, never change them.
- Nothing is sent, published, purchased or deployed without the owner's approval.
- Every draft is checked against the hard writing rules through one shared
  check (`lib/outreach/rules-check.ts`). Approve and send refuse a draft that
  breaks one. Saving goes through and reports the problems on the draft page.
- Drafting, saving, approving and sending refuse when a lead is closed or its
  call history cannot be read. "Mark as sent" only records the status.
- No AI attribution in commits, documentation or application content.
- Never call Vizantir an agency. No em-dashes in user-facing copy. Nothing below
  14px in Intel (type utilities in `app/globals.css`).
- Migrations are applied by hand in the Supabase SQL editor. Since `0027`, each
  ends with a real SELECT that verifies what applied; earlier files do not.
- Tests use `node:test` through tsx: `NODE_OPTIONS=--conditions=react-server pnpm exec tsx --test <files>`.

### Not started, outside the phases

- New Businesses beyond Clark County (the only source is `clark_county`).
- A client-facing, multi-account version.
