# Vizantir AI: progress handoff

The working handoff for the assistant expansion at `/intel/ai`. Read this
first in a new session, then `CLAUDE.md`. The code is the source of truth; if
this file and the code disagree, the code is right and this file gets fixed.

Keep business records (prospect names, drafts, inquiry details) out of this
file. The repository is public.

**The name.** From Dec 8, 2026 the assistant is named OLDIN, the private
executive assistant for Vizantir. This file keeps its name
(`JARVIS_PROGRESS.md`), and so do the files, routes, functions, tables, log
prefixes, audit tool codes and environment variables. Only what the owner
reads says OLDIN.

## Deployed (J9, the list written in code)

`1ec372f` is deployed to production: J9 and its follow-ups (the list's
opening line, rows and comparisons line written in code, the Suggestion with
no comparison claim, and declines that say why). 16 commands, 1,458 tests.

**Verified live on Dec 8, 2026:** a filtered prospect list with every match
listed. It showed the opening line written in code, five rows, a
comparisons line stating a tie, and a Suggestion with no comparison word.

## Deployed (J8, questions across records)

`8cf83e6` is deployed to production. It adds J8 and its fixes:
- filtered prospect lists
- prospect counts
- filtered findings
- one value per set of stored words
- no partial reads

**Verified live on Dec 4, 2026:** a rubric-factor filter. "No clear
contact path" resolved to Navigation and conversion friction rated Strong,
with 1 match.

**Verified on localhost before deploy:**
- counts by industry with two stored spellings merged (21 and 19 of 40)
- an industry plus minimum fit filter
- an industry plus market filter

**Not exercised by hand:**
- findings filters
- sort orders other than priority
- the too-many refusal

## Deployed (J7 and its follow-up)

`d033e78` is deployed to production. It adds J7 and its follow-up:
- memory (migration `0039`)
- the tabbed `/intel/ai`
- the ranked-list rule
- refused confirmations recorded in Activity

**Verified live on Dec 4, 2026:** the tabs render, and recall lists both
notes.

**Browser-verified on localhost before deploy:**
- confirm-to-save
- a 30 minute expiry refusing a late click
- recall
- memory on and off in a top prospects answer
- the ranked list kept whole
- add, edit and delete
- audit rows with ids only

**Not exercised by hand:**
- the Refused audit line for an expired confirmation (covered by tests)
- the assistant switch off with a pending remember
- a real phone

## Deployed, 2026-12-01 (J6b)

`main` is at `261eea7`, deployed to production on 2026-12-01. It adds J6b:
the briefing summary's length (target 280, cap 420), the shortening order
in its rules, and the recorded-figures reply when its written summary is
refused twice. Verified by the owner on the live site at 2:50 PM: the
briefing summary answers in full at the time of day it had been refused.

## Deployed, 2026-12-01 (J6)

`main` is at `6bc976f`, deployed to production on 2026-12-01. It adds J6:
saved conversations (migration `0038`), the Conversations rail, refused
answers naming the rule they broke, and the comparison check fixes. Verified
by the owner on the live site: conversations save and reopen, the rail
layout works, and a refused answer names its rule.

## Deployed, 2026-12-01 (J5)

`main` is at `fa61274`, deployed to production on 2026-12-01. It adds J5:
`list_clients`, `client_summary`, the 165 second request deadline and the
separate timed out, failed and not connected states. Verified by the owner
on localhost and on the live site: `list_clients` and `client_summary`
work, the figures matched the client page, and a failing Search Console
source read as "returned an error".

## Deployed, 2026-12-01 (J4b)

`main` is at `221218e`, deployed to production on 2026-12-01. It adds J4b:
each briefing list carries its own description, and `outreach_status`
carries its own live count note. Verified by the owner on the live site:
the findings line no longer describes findings as prospects.

## Deployed, 2026-12-01 (J4)

`f1103c7` was deployed to production on 2026-12-01. It adds J4
and its fixes (the briefing checked against live state, named records
confirmed by id, the raw field name check). Verified by the owner on the
live site: the live check is timestamped, new prospects are confirmed by
id, and answers write no raw data keys.

## Deployed, 2026-11-30

`2796cf6` was deployed to production on 2026-11-30; the Vercel
build passed. It carries slice 1, slice 1b, the three fixes below, slice 2
and slice 3 (with the generalized facts-versus-suggestion rule).

Verified by the owner on localhost and on the live site: `research_status`,
`outreach_status`, `top_prospects`, the "compare the top three" follow-up
and the facts-versus-suggestion rule.

Earlier, slice 2 (`a148676`) was deployed on 2026-11-28.

Migration `0037_assistant_controls.sql` was applied to production on
2026-11-28 and its proof row matched on every column. (The file keeps its
"has not been applied" header line, as every applied migration in this repo
does.)

Verified by the owner in the browser and on the live site: the conversation
thread, follow-ups, the server clock, score explanations, the briefing
summary, the phone layout, the assistant switch (off, refused, on,
answering) and the Activity panel recording each event.

Not yet exercised by hand: the research requests switch, cancel-on-off with
a real waiting run, and a research request confirmed from a conversation.

## Baseline, verified 2026-11-28

Checked against `main` at `ac9185a` (the deployment the build summary names).

| Check | Result |
|---|---|
| `pnpm exec tsc --noEmit -p .` | clean |
| Full test suite (73 files) | 1,098 passed, 0 failed |
| `pnpm lint` | Application code: 0 errors, 15 warnings in `app/`, `lib/`, `scripts/` and `components/`, none in assistant code. A further 282 come from the tool folders `.agents/`, `.claude/` and `.cursor/`, which ESLint also walks locally. |
| `pnpm build` | not verifiable in the cloud sandbox: `next/font` could not reach Google Fonts. No other build error was reported. Treat the Vercel build as the result. |

Confirmed in code, matching the build summary:

- `/intel/ai` runs seven catalog commands through `lib/assistant/run.ts`. Five
  are read-only; `find_prospects` and `research_prospect` queue one research
  run each, only after a signed, 30 minute confirmation, at most three a day.
- The model has no tools. It returns JSON that must pass a Zod schema, twice:
  once to pick a command, once to write an answer from data loaded in code.
  Prospect references are resolved in code, links are built in code, counts
  and comparisons are computed in code.
- Every page under `app/intel/(app)/` calls `requireIntelUser()`.
- The assistant has no path to outreach sending, drafts, deletes, SQL, shell
  or arbitrary fetches. Its only write is one `prospect_runs` insert.
- Crons in `vercel.json` run in UTC. The briefing is scheduled at both 14:00
  and 15:00 UTC so one of them lands at 7:00 AM Pacific in either season.

Not verified from here: the live database schema, production environment
variables, the external research runner's schedule and the Vercel deployment.

Known issue found, not caused by this work and not touched:
`lib/outreach/gmail/send.test.ts` has a timing-dependent test ("a request that
never answers times out as unknown"). Run alone it is cancelled with "Promise
resolution is still pending but the event loop has already resolved", which
also cancels four tests after it (18 of 23 pass, 0 fail). In the first full
run it passed. It looks like an unreferenced abort timer; worth a small fix
in the test or in `sendGmailMessage`, with the owner's go-ahead since it is
outreach sending code.

## Slice 1, implemented: policy gate, kill switches, multi-turn conversation

Branch `jarvis/j1-conversation-policy`. No migration, no new dependency, no
new secret, nothing deployed.

What the owner sees:

- `/intel/ai` is a conversation, oldest turn first, with the input under it.
  A follow-up such as "compare it with the other firm" or "why is its
  opportunity score lower?" is read with the last turns. "New conversation"
  clears it. Nothing is saved; a reload starts fresh.
- "What needs my attention today?" routes to the briefing summary.
- A notice on the page when a switch is off.

How it works:

- `lib/assistant/policy.ts`: the tool registry and the gate. Deny by default.
  Each command has an action class set in code (A0 read, A2 queue research
  with confirmation). `decide()` runs before any lookup, load, proposal or
  answer, and again at the confirm click, the only step that writes.
- Two switches, read from the environment on every request:
  `INTEL_ASSISTANT_ENABLED` (off: the assistant does nothing, before the rate
  limit row or any model call) and `INTEL_ASSISTANT_ACTIONS_ENABLED` (off:
  reads work, research is neither proposed nor queued, and a confirmation
  issued earlier is refused). Unset is on. Any unrecognised value is off.
- Audit: one `[assistant-audit]` line per gate decision and per queued run,
  with actor id, tool, class, phase, outcome and run id. No owner text.
- `lib/assistant/history.ts`: the page sends up to six earlier turns with an
  instruction. The server validates and bounds them and treats them as
  untrusted text. The routing call sees what was typed, how it was read and
  which records were shown, never earlier reply text. The answering call sees
  the last four turns as context only; facts still come only from data loaded
  fresh. A confirm request accepts no conversation at all.
- With no earlier turns, both model calls are byte for byte what they were.

Files: `lib/assistant/policy.ts` (new), `lib/assistant/history.ts` (new),
`lib/assistant/run.ts`, `interpret.ts`, `answer.ts`, `deps.ts`, `catalog.ts`,
`assistant.test.ts`, `app/intel/(app)/ai/page.tsx`,
`app/intel/_components/assistant/AssistantConsole.tsx`, `.env.example`.

Verified after the change:

| Check | Result |
|---|---|
| Typecheck | clean |
| `lib/assistant/assistant.test.ts` | 104 passed, 0 failed (81 before, 23 new) |
| Full suite | 1,122 tests, 1,117 passed, 0 failed, 5 cancelled (the Gmail timing test above, same on a clean tree) |
| Lint | Application code: 0 errors, 15 warnings in `app/`, `lib/`, `scripts/` and `components/`, none in assistant code. A further 282 come from the tool folders `.agents/`, `.claude/` and `.cursor/`, which ESLint also walks locally. |
| Build | not verifiable here (Google Fonts blocked) |
| Browser | not exercised. The page change is unverified in a real browser, desktop or phone |

The new tests cover: registry completeness, unknown tools refused, phase
mismatch, both switches end to end (including a confirmation issued before
the switch went off), the audit trail, thirteen multi-turn scenarios
(follow-up routing, fresh data, planted instructions in earlier turns, forged
tool names, ambiguous references, confirm still required, bounds, hourly
cap, signed out) and the history clipping helper.

## Slice 1b, implemented: the assistant knows the day and time

Found in the owner's first browser check: asked "What needs my attention
today?" at 8:16 PM, the answer opened "Good morning". The answering call had
no clock and took the time of day from the 7:00 AM briefing it was reading.

- `lib/assistant/clock.ts` (new): the current date, time and part of the day,
  written out in code in America/Los_Angeles from `deps.now()`.
- Every answering call carries a `now` block, and the prompt says it is the
  only source for today and the time, that stored data was produced earlier
  and should be dated as such, and not to open with a greeting.
- Enforced in code, not only asked for: a time-of-day greeting that does not
  match the hour is refused and retried once with the reason
  (`answer_wrong_time_of_day`), like the other answer rules.
- New read-only command `current_time`: "what day is it?" is answered from
  the server clock with no data load and no model-written answer.

Assistant tests after 1b: 109 passed, 0 failed.

## Fix, implemented: point figures in score explanations

Found in the owner's browser check: an `explain_score` follow-up said two
Weak ratings "cost 20 points off the maximum" when the factors were 17.5 of
35 and 7.5 of 15 (25 points). The model had done its own arithmetic. It also
called a 27/100 mobile score and a 41 s LCP "the worst possible results",
which nothing in the data says.

- `scoreProspect` adds factor points with no rescaling: Unknown earns 0, like
  None, and a score is null when more than half its weight is Unknown.
  `lib/prospects/rubric.ts` is unchanged.
- `lib/assistant/context.ts` `breakdown()` now supplies, computed in code,
  each factor's `pointsNotEarned` (maxPoints less pointsEarned) and per score
  `pointsNotEarned.total` and `byRating` (Weak, None, Unknown). Half points
  are kept. When a score is null no total is supplied, with a note saying why.
- `SCORE_ANSWER_RULES`: no arithmetic, only point figures in the data, use
  the supplied not-earned figures for what a rating cost, and no "worst
  possible", "best possible", "maximum" or "minimum" unless the data says so.
- Not enforced in code yet. A check that refuses a "cost/lost N points"
  figure absent from the data is the possible next step.

Assistant tests after this fix: 113 passed, 0 failed (4 new).

## Fix, implemented: rating direction and a point-figure check

Found in the owner's browser check: an answer said stale content "produced a
Strong rating on that factor rather than a higher one" and "did not reduce the
opportunity score further". Strong is the highest rating, and on opportunity
factors site problems earn points.

- Every factor in the rubric breakdown has a `ratingMeaning`, written in code
  (`RATING_MEANINGS` in `lib/assistant/comparison.ts`) from the score kind and
  the rating. Opportunity Strong: clear problems found, full points. None:
  nothing found, no points, the site did well. Unknown: not rated, says
  nothing. Fit has the matching wording. A rule says Strong is the highest
  rating and problems found never reduce an opportunity score.
- `checkPointFigures`, run in `validateAnswer` for `explain_score` and
  `compare_prospects` only: a "cost / lost N points", "N points not earned"
  or "N unearned points" figure must be one of the supplied pointsNotEarned
  figures (factor, total or by-rating) of a prospect in the data, and "worst
  possible" and "best possible" are refused. "maximum" and "minimum" are
  allowed. A refusal is retried once with the figure or phrase named, then
  fails as `answer_unsupported_figure` with the usual refusal message.
- The not-earned computation moved to `comparison.ts` (`pointsNotEarned`) so
  the context and the check use one source.
- Known limits: a true figure that is not a not-earned figure, written with a
  cost verb ("cost it half of its 35 points"), is refused and costs a retry.
  Numbers in words, "a 25-point hit" and sums without a cost verb are not
  caught.

Assistant tests after this fix: 120 passed, 0 failed (7 new).

## Fix, implemented: briefing summary separates facts from a suggestion

Found in the owner's browser check: two summaries of the same stored briefing
put different items first ("Outreach is the most time-sensitive item", then
"The most pressing item is an open inquiry"). The task asked for "what most
needs attention", but nothing in the briefing ranks urgency, so the model
made up a ranking and stated it as fact.

- The `summarize_briefing` task now asks for what the briefing records,
  without ranking. `BRIEFING_ANSWER_RULES` allow one final paragraph, on its
  own line, beginning exactly "Suggestion:", for the assistant's own view of
  what to look at first. It must cite only facts in the data.
- Enforced in `validateAnswer` for `summarize_briefing` only
  (`rankingPhrases` in `answer.ts`): before the Suggestion paragraph,
  "most pressing / urgent / time-sensitive / important / critical", "top /
  first / biggest priority", "urgent(ly)", "time-sensitive", "timely" and
  "overdue" are refused, retried once with the phrases named, then fail as
  `answer_unsupported_ranking`. "highest priority" is allowed: the briefing
  lists prospects by priority score.
- `lib/briefing/` and stored briefings are unchanged.
- Since generalized to more commands (slice 3, "Facts and suggestions"
  below): the rule block is now `FACTS_ANSWER_RULES` and the check runs for
  every command in `FACTS_COMMANDS`.

Assistant tests after this fix: 126 passed, 0 failed (6 new).

## Slice 2, deployed 2026-11-28: instant switches and a durable audit

Built on `jarvis/j2-controls`, merged and deployed in `a148676`. Migration
`0037` applied 2026-11-28. No new dependency, no new secret, no new
environment variable.

What the owner sees on `/intel/ai`, below the conversation:

- Controls: the assistant switch and the research requests switch, each with
  its state in one sentence and a Turn off / Turn on action, and who last
  changed a switch and when. A switch turned off in the environment says so,
  and offers no Turn on.
- Activity: the 30 newest audit rows, read-only: what was allowed, refused
  (with why) or queued (with the run id), switch changes, who and when. No
  instruction or answer text.

How it works:

- `supabase/migrations/0037_assistant_controls.sql`: `assistant_settings`
  (one row, both switches on, plus who changed them and when),
  `assistant_audit` (actor id and email, tool, action class, phase, outcome,
  reason, run id, created at) and `set_assistant_switch`, which changes one
  switch and writes its audit row in one transaction (as `update_lead_status`
  in 0015), and cancels waiting assistant runs when research requests are
  turned off (below). Check constraints hold every audit text column to a
  short code, so free text cannot be stored.
- Append-only at the database level: UPDATE, DELETE and TRUNCATE on
  `assistant_audit` are revoked from service_role, authenticated and anon
  (service_role gets SELECT and INSERT only, a deliberate narrowing of the
  usual CLAUDE.md grant), and triggers raise on any UPDATE, DELETE or
  TRUNCATE whoever runs it. The table owner or a superuser could drop the
  triggers; either way that is a schema change. anon has no privileges on
  either table, authenticated may only SELECT (RLS then shows it nothing),
  and the function's EXECUTE is revoked from PUBLIC, anon and authenticated.
- Switches (`combineSwitches` in `policy.ts`): on only when the environment
  and the stored row both say on. Unset environment variables still mean on.
  If the row cannot be read, research requests are refused with their own
  message (`settings_unreadable`) and read-only answers follow the
  environment.
- The control is a server action on the page (`setAssistantSwitch` in
  `app/intel/(app)/ai/actions.ts`, `changeSwitch` in
  `lib/assistant/controls.ts`) behind `requireIntelUser`. It is not a catalog
  command or a registry tool; `run.ts` does not import it and
  `AssistantDeps` has no way to change a setting.
- Audit (`deps.ts`, `controls-store.ts`): every policy decision and queued
  run is a log line, as before, and an `assistant_audit` row. An allowed
  execute step queues nothing unless its row was written
  (`audit_unavailable`). Read and propose rows, denials and the row naming
  the queued run id are best effort: the run is already inserted by then.

Tests: 18 new in `lib/assistant/assistant.test.ts` (stored switch off,
unreadable settings, environment off wins, the durable audit gating the
execute step, the switch control and its audit row, the page states, no
path from the model to the control, and the cancel: waiting assistant runs
cancelled and audited, claimed and other-source runs untouched, nothing
revived, the panels' wording, and a check that the migration's update
matches `cancelProspectRun` column for column). The in-memory store mirrors
the SQL; the SQL itself was checked against a local Postgres (below).
Assistant tests: 144 passed, 0 failed. Full suite: 1,162 passed, 0 failed.
Typecheck clean; lint clean on the changed folders. Not checked in a
browser; the migration is not applied to the project.

### Go-live order for slice 2

1. Apply `0037` in the Supabase SQL editor and check every column of its
   final SELECT. The code in production (`afd0476`) does not read these
   tables, so this changes nothing live.
2. Then merge and deploy `jarvis/j2-controls`.
3. Then on `/intel/ai`: both switches On, Activity fills after one
   instruction, turn research requests off and on once and see both rows
   (and one cancelled row per assistant request that was still waiting).

If the code went live first it would fail closed, not break: read-only
answers work, every research request from the assistant is refused
("settings could not be read"), the controls say they cannot be read, and
Activity cannot load. Rolling back the code leaves the tables harmless.

### Research requests off cancels waiting assistant runs (owner's decision)

The runner's claim path is not changed. Instead, turning research requests
off cancels the assistant's runs that are still waiting:

- `set_assistant_switch('actions', false, ...)` also updates, in the same
  transaction, every `prospect_runs` row with source `assistant` in state
  `requested`, setting exactly what the Prospect Research cancel sets
  (`cancelProspectRun`: state `cancelled`, `finished_at` and `updated_at`
  now), and writes one audit row per run (outcome `cancelled`, reason
  `actions_switched_off`, its run id, tool `find_prospects` or
  `research_prospect`). It returns how many it cancelled.
- That cancel is one conditional column update with no other effect in the
  database (no triggers on `prospect_runs`); its only application step is
  refreshing `/intel/prospects`, which the switch action also does.
- Claimed runs finish normally. Runs from any other source are never
  touched. Turning research requests back on revives nothing. The assistant
  switch cancels nothing.
- A runner racing the cancel loses cleanly: its claim is conditional on
  state `requested`.
- The Controls panel says before the click that turning research requests
  off cancels any still waiting; the result line says how many. The
  Research requests panel shows such a run as Cancelled "when research
  requests from the assistant were switched off" (from its audit row), and
  Activity lists one line per cancelled run.

The SQL was run against a throwaway local Postgres 16 with Supabase's roles
stubbed (and Supabase-style default grants on new tables), never against the
project: the proof row came out as its comment says; turning actions off
cancelled only the two waiting assistant runs and wrote a row for each; a
claimed assistant run and dashboard and schedule runs were untouched; a
conditional claim of a cancelled run got nothing; turning it back on
revived nothing; UPDATE, DELETE and TRUNCATE on the audit table failed for
service_role (permission) and for the table owner (trigger); free text was
refused by the checks; anon and authenticated were refused; and re-running
the whole file kept the rows and the settings.

## Slice 3, deployed 2026-11-30: more read-only tools

Built on `jarvis/j3-read-tools` from `a148676`; merged and deployed in
`2796cf6`. No migration, no new dependency, no new secret.

Three new commands, each a catalog entry with a strict schema, an A0 entry
in the policy registry (gated and audited like every command), a line in the
routing prompt and an example on the page:

- `research_status` ("how is my research going?", "did the Henderson run
  finish?"): the Research requests panel's own rows (`listResearchRequests`),
  newest first, written out in code (`researchStatusReply`), with the pickup
  note when one is queued. No model-written answer: the rows are already
  plain sentences with Los Angeles times, so a model could only restate them
  and risk getting a state wrong. The routing call still runs.
- `outreach_status`: the counts the briefing computes (`outreachBriefingCounts`
  on the same select-only reads as `loadOutreachBriefingCounts`), with their
  names and meanings from `outreachCounts`, and the businesses behind each
  count (up to 15 listed beside the true total) plus emails sent in the last
  7 days. Reduced in `lib/assistant/outreach.ts` (pure) to business name,
  lead type, a status written in code and sent time. No address, phone
  number, contact name, subject, body, footer or send error reaches the
  model; the tests plant all of these and assert on the actual model calls.
  `isDraftToCall` in `lib/outreach/briefing-counts.ts` is now exported (the
  keyword only; no behaviour change) so each list is split exactly as its
  count.
- `top_prospects` (review status, default unreviewed; count 1 to 10, default
  5): page 1 of `fetchProspects` with the priority sort Prospect Research
  uses, with the true total for that status, the three recorded scores and
  research confidence. A link to each record is built in code from its id,
  so a follow-up ("compare the top three") is routed with those names and
  resolved in code against the real records. None with that status: a plain
  reply, no model answer.

Replies written in code keep their line breaks on the page
(`AssistantConsole`, `whitespace-pre-wrap`).

Tests: 12 new in `lib/assistant/assistant.test.ts`. Assistant tests: 156
passed, 0 failed. Full suite: 1,174 passed, 0 failed. Typecheck clean; lint
clean on the changed folders. Not checked in a browser.

### Facts and suggestions, generalized

Observed on localhost: an `outreach_status` answer opened "Two things need
your attention" and closed "the two drafts needing review are your most
immediate action items". Nothing in that data ranks urgency, and the
briefing's ranking check did not apply.

- One rule block (`FACTS_ANSWER_RULES`) and one check (`rankingPhrases`) in
  `answer.ts`, for every command in `FACTS_COMMANDS`: the body states only
  what the data records; one optional final paragraph beginning exactly
  "Suggestion:" is the only place a judgment may appear. A ranking phrase
  before it is refused, retried once with the phrases named, then fails as
  `answer_unsupported_ranking`.
- The refused list gained "most immediate". "highest priority" and ordering
  by priority score stay allowed (`top_prospects` and the briefing list by
  priority score).
- A data string that itself holds a ranking word (a business named "Urgent
  Care Henderson", a finding title) is blanked before matching, so a
  recorded name is never refused; the same word anywhere else still is.
- "Needs your attention" openers are not refused in code: the page's own
  example asks "What needs my attention today?", the briefing records
  `nothingNeedsAttention`, and a findings category is named "Needs
  attention", so a neutral echo would be refused. The prompt rule covers it
  ("Do not open by telling the owner what needs their attention or what
  their action items are").

Which commands it covers, and why:

- `summarize_briefing`, `outreach_status`, `top_prospects`: as above.
- `review_inquiries`: covered. Its data supports one order only: inquiries
  are listed by status in follow-up order (New, Reviewing, Contacted,
  Discovery scheduled, Proposal sent) and newest first within a status, with
  `daysSinceReceived`. Nothing records urgency or value, and budget is what
  the person chose on the form. So which to follow up first is a judgment:
  the task now asks for the inquiries as recorded, and gives which-first
  advice only in the Suggestion paragraph.
- `summarize_findings`: covered. The findings feed orders by section and a
  decayed internal score that is not sent to the model, and the data says
  category, confidence and status are not a priority, severity or deadline.
  Each finding's recorded recommended action may be stated in the body as
  recorded; what to look at first goes in the Suggestion paragraph.
- `explain_score`, `compare_prospects`: not covered. They have their own
  rules and checks (`SCORE_ANSWER_RULES`, absolute claims, point figures).
- `current_time`, `research_status`: written in code. The research commands
  answer with a proposal, not prose.

Two wording fixes in code-written text, both only in `lib/assistant/`:

- `research_status` lines no longer say a state twice ("Finished and
  updated: Finished."). When the detail already opens with the state, the
  label is dropped (`stateLine` in `research.ts`). The Research requests
  panel shows the label and detail on separate lines and is unchanged.
- Timestamps state the zone once: "Nov 28, 2026, 8:17 PM PST", not "PST
  (Los Angeles time)". Changed in `laTime` (`context.ts`, the data sent to the
  model) and the Activity view's stamp (`controls.ts`). Neither is used
  outside the assistant. `formatLocalTimestamp` (`lib/briefing/dates.ts`) is
  shared with the briefing and other Intel pages and is unchanged.

Tests: 11 new. Assistant tests: 167 passed, 0 failed. Full suite: 1,185
passed, 0 failed. Typecheck clean; lint clean on the assistant folders. Not
checked in a browser.

### Client Intel summary: investigated (built in J5, below)

What a `client_summary` tool would call (all read-only; verified in code):

- Naming and resolving: `loadActiveClients()` (`lib/clients/load.ts`), one
  select of active clients ordered by name. Clients have a UUID `id`, a
  unique `slug` and a non-unique `name`; there is no lookup by name today.
  Resolve as prospects are: match the owner's words against the active
  clients' names and slugs in code, one match runs, several offer a choice,
  none says so. Then `loadClient(id)` (`isClientId` checks the UUID).
- Data: `loadClientDashboard(client)` (`lib/clients/dashboard.ts`), the
  client page's own loader: GA4 (`fetchGa4Report`, current and prior 28
  days), GA4 audience, Search Console (`fetchGscReport`), CrUX
  (`fetchCruxReport`), PageSpeed from the stored `psi_results` row only when
  CrUX has nothing, and uptime (`fetchUptimeReport`). Each live call is
  wrapped in `unstable_cache` (5 to 60 minutes); a cold cache means live
  Google and UptimeRobot calls of up to the client page's 60 seconds, so the
  assistant route's `maxDuration` would need to cover it.
- Local presence is not per client: `fetchLocalPresence()` reads places with
  no client and is shown on the Intel home page only. Leave it out.
- Reusable: `buildReportSummary` (`lib/reports/summary.ts`, pure, up to four
  plain sentences from a report snapshot) and the formatters in
  `lib/reports/format.ts`. Not reusable: `generateReport`, which writes.

What it would send to the model: the client's name, site and care tier;
session, user and conversion totals with their prior-period deltas; channel
groups; Search Console clicks, impressions, CTR and position with deltas;
CrUX p75 and pass or fail per metric (or the stored PageSpeed score);
uptime percentage, coverage and incident count; every window and time
written out in Los Angeles time in code; each list with its true total.

What must be left out: the client's `contact_email`; its `reporting_context`
and `engagement_metrics` (owner free text); Search Console query strings
and page URLs and GA4 page paths, which can carry names or personal
details (counts only, or present them labelled as outside text if ever
needed); UptimeRobot incident reasons (outside text); raw UTC timestamps.
Intel measurement logic stays untouched; the tool would only call the
existing loaders.

## J4, deployed 2026-12-01: the briefing checked against live state

Branch `jarvis/j4-live-briefing`, from `main` at `2796cf6`. Uncommitted. No
migration, no new dependency, no new secret. `lib/briefing/`, the briefing
cron, stored briefings and the Briefing page are unchanged.

Observed on the live site: on the evening of Nov 28, "What needs my attention
today?" reported an inquiry "still marked New" from the 7:00 AM briefing and
suggested following up, while the Leads page showed none. The answer dated
the briefing but could not know the item had since been handled.

- `summarize_briefing` now also makes live reads, through read-only sources
  (`liveReads` in `context.ts`). They run only when a stored briefing
  exists. Nothing is written. (As first built it read page 1 of unreviewed
  prospects; see "J4 fixes" below for the lookup by id that replaced it.)
- `lib/assistant/since-briefing.ts` (new, pure) compares, in code:
  - per section, the figure the briefing recorded beside the live figure now
    and whether it changed: inquiries marked New, the five outreach counts,
    unreviewed prospects, open findings. A figure the briefing did not record
    (older briefings have no unreviewed total) says so, never a guess.
  - per record the briefing names (each recent New inquiry and delivery
    issue, each top unreviewed and new prospect, each finding), whether it is
    still in its recorded state. A finding not on the feed (read in full) is
    "No longer on the open findings feed"; a changed status is "Now Seen" (or
    whichever). Inquiries and prospects: see "J4 fixes" below.
  - Outreach is stored as counts only, with no named drafts, so it is
    compared by count.
- Shaping (`briefingData` with the check): each list keeps only the records
  confirmed still in their recorded state. The others move to
  `sinceBriefing.changedSinceBriefing` (with what they are now) or
  `sinceBriefing.notConfirmed` (its stored status could not be read).
  Neither is ever presented as waiting.
- Unknown is not unchanged: a failed or throwing live read marks its section
  `checked: false`, with a code-written statement that its live state could
  not be checked and its figures are as of the briefing time only. That
  section's lists are kept, labelled as of the briefing only, and the answer
  still works.
- `briefingDay`: when the newest stored briefing is not today's, a
  code-written statement gives its date and says no briefing has been
  generated today (and, before 7:00 AM, when today's is generated).
- `LIVE_BRIEFING_RULES` (`answer.ts`), on top of the facts-versus-suggestion
  rule: live figures are the current state and the briefing is the morning
  record; say what changed and when a section did not; present nothing as
  waiting unless the lists still hold it; say when a section could not be
  checked; say when the briefing is from an earlier day.
- Bounded: four reads, and the context cap still applies. On the test
  fixture the data grew from 6,840 to 9,478 characters with every record
  changed, against the 30,000 cap.

Tests: 11 new in `lib/assistant/assistant.test.ts`:
- an inquiry gone live leaves the waiting list and is listed as changed
- a changed count carries both figures
- unchanged sections say so
- a finding completed or moved on leaves the list
- an unconfirmed record is not presented as waiting
- a failed or throwing read marks the section not checked and still answers
- an earlier day's briefing is flagged, today's is not, and the 7:00 AM note
  appears before it is due
- the rules
- one read per section with no write or queued run
- no live read without a stored briefing
- the other commands make one read of their own source and get neither the
  rules nor the block

Two existing tests were adjusted for the new shape.

Assistant tests at that point: 178 passed, 0 failed. Full suite: 1,196
passed, 0 failed.

### J4 fixes, deployed 2026-12-01

Same branch, uncommitted. Observed on localhost at 7:41 AM on the 7:00 AM
briefing: "One prospect, Hiltz Commercial Group, was listed in the briefing
as new and unreviewed but could not be confirmed in the live read", and "The
5 highest priority among the listed portion". Hiltz was saved by that
morning's run with a low priority score, so it was not on page 1 of 25
unreviewed prospects by priority: a false alarm built into the design.
Separately, answers had written raw data keys ("priorityScore 90",
"fitScore of 100") three times.

1. Named records are confirmed by id, not by page.
   - Prospects: one select of `id, review_status` for exactly the ids the
     briefing names (top unreviewed and new), `prospectStatuses` in
     `sources.ts`. No existing loader took ids, so this is new; it selects
     those two columns only. The unreviewed total is a separate count,
     `prospectCount`, through the existing `fetchProspects` (researched sort,
     so it reads one page, not the whole list). Page 1 by priority is no
     longer read for the check.
   - Inquiries had the same problem (page 1 of 25 per open status, so an
     older inquiry or one moved into a long status list could not be found).
     Fixed the same way: `inquiryStatuses` selects `id, status` for exactly
     the named ids. The New count still comes from `openInquiries`.
   - Findings did not: the feed is read in full and fails closed rather than
     truncate. Unchanged.
   - Results: unreviewed or New is unchanged; another status is "Now
     Accepted", "Now marked Spam" and so on; no row is "No longer in
     Prospect Research: removed" or "No longer in the inquiries list:
     deleted". "Not confirmed" now means only that a stored status could not
     be read (a value this code does not know). A failed lookup marks the
     section not checked, as before, and the answer still works. No lookup is
     made when the briefing names no record of that kind.
   - The outreach figure names are plain words ("Drafts needing review", not
     `draftsNeedingReview`), and section statements no longer point at a data
     key. The unreviewed list's meaning now says what it is (the highest
     priority unreviewed prospects at the briefing, still unreviewed now), and
     the briefing rules say not to call a list a "portion" or the "listed
     portion".
2. Raw field names. The shared answer prompt now says to write names as
   plain words (priority score, fit score, opportunity score, research
   confidence), never as a data key. `rawFieldNames` in `answer.ts`, run by
   `validateAnswer` for every model-written answer, refuses an answer that
   writes a key from the data it was given as an identifier (camelCase or
   snake_case, any spelling of the key: `priorityScore`, `PriorityScore`,
   `priority_score`). The key set is built from the data sent, not a fixed
   list. A recorded value that holds such a word (a business name, domain or
   title such as "FitScore Athletics") is blanked first, as the ranking check
   does, so it is never refused. Refused answers get one retry naming each
   token and its plain words, then fail with the usual refused-answer
   message (`answer_raw_field_name`). Code-written replies (current time,
   research status) make no answering call, so the check does not apply.

Tests: 12 new in `lib/assistant/assistant.test.ts` (one J4 test they replace was removed), plus the J4 tests updated
for the lookups:
- a named prospect outside the first page is confirmed by id (one lookup of
  exactly the named ids, no page read) and not reported as unconfirmed
- a prospect accepted since the briefing is reported as "Now Accepted"
- an inquiry beyond page 1 is looked up by id; one marked Spam says so
- "not confirmed" only for an unreadable status
- a failed id lookup is "not checked" and still answers
- "priorityScore 90" is refused and named, "priority score 90" passes
- other spellings are caught; non-keys, single words and keys absent from
  the data are not
- a camelCase business name, domain or title passes, while the bare key is
  still refused
- a refusal is retried once with the token and its plain words, then fails
- the shared prompt rule
- the check runs for each of the seven model-written commands, with a key
  taken from that command's own data
- code-written replies make no answering call

Assistant tests: 189 passed, 0 failed. Full suite: 1,207 passed, 0 failed.
Typecheck clean; lint clean on `lib/assistant`. Not checked in a browser.

## J4b, deployed 2026-12-01: each briefing list described on its own

Branch `jarvis/j4b-findings-label`, from `main` at `f1103c7`. Uncommitted.
No migration, no new dependency. `lib/briefing/` is unchanged.

Observed on the live site, `summarize_briefing`: "Findings: 61 open findings
in total. The 5 listed from the highest priority unreviewed prospects in the
briefing are all Opportunity category, Medium confidence, status New." The
five are open Intel findings and have nothing to do with prospects.

What the investigation found:
- The findings list was described only as "Open Intel findings." plus the
  note on category, confidence and status. Nothing said what findings are
  about (the studio's own site), how they are ordered, or what the five
  listed are beside the total of 61.
- The phrase the model attached to the findings, "the highest priority
  unreviewed prospects in the briefing", is word for word the example in a
  rule J4 added to the briefing prompt ("Call each list what its meaning says
  it is, for example ..."). Earlier localhost answers predate that rule,
  which fits the problem being new and intermittent: a weakly described list
  next to a ready-made phrase in the prompt.
- The other lists had descriptions, but none named its own list or said what
  it is not, and two were wrong or thin: the top unreviewed list said it
  "can include prospects also listed under newProspects", but the briefing
  never repeats a new prospect there (`lib/briefing/context.ts`); and the
  outreach block had a count note but no description of what the figures
  are.

Changes:
- `BRIEFING_LIST_MEANINGS` (`context.ts`): one code-written description per
  list, for new prospects, top unreviewed prospects, recent New inquiries,
  inquiry notification problems, outreach figures, open Intel findings,
  research runs and data sources. Each starts with its own list name and
  says where it comes from, how it is ordered and what "listed" means beside
  the true total. Each prospect, inquiry and outreach description says it is
  not Intel findings. The findings description says the findings are about
  the studio's own website, its search visibility and search demand, from
  the Intel findings feed, not about prospects, inquiries or outreach. It
  also says how the feed orders them, and that the listed ones are the first
  in that order, not a selection by priority score or by prospect. The
  category, confidence and status note moved to its own `attributesMeaning`.
- The J4 example rule was replaced in `LIVE_BRIEFING_RULES`: describe each
  list only by its own meaning, never using another list's meaning.
  Findings are never described as prospects or as coming from them, and
  prospects, inquiries and outreach figures never as findings. The "listed
  portion" ban stays.
- Other commands: their data and prompts are unchanged. The rule is in the
  briefing rules only.

A deterministic check: considered, not built. The narrowest version would
refuse a sentence that mentions findings and then attributes them to
prospects ("findings ... from/of/among/for ... prospects"). A briefing
summary often mentions both in one sentence correctly ("61 open findings
and 3 new prospects"; "of the findings, five are listed; for prospects, ...").
Any pattern broad enough to catch paraphrases of the observed error would
refuse some of those, and a pattern narrow enough not to would catch only
this exact wording. A refusal costs a retry and can end in no answer. This
is left to the data and the rule.

Reused notes, fixed in a follow-up on the same branch:
- `outreach_status` reused the briefing's count note, "Counts from the
  Outreach page when the briefing was generated", for its live counts.
  `outreachCounts` now takes its note from the caller. The briefing keeps
  `BRIEFING_OUTREACH_COUNTS_NOTE` unchanged. `outreach_status` gets
  `LIVE_OUTREACH_COUNTS_NOTE`: live counts, read from the Outreach data when
  the question was asked, the same counts the Outreach page shows now.
- Checked for the same problem, none found:
  - `research_status`: its reply is written in code from the Research
    requests panel's own rows and reuses no note.
  - `top_prospects`: its order note, review status meaning and research
    confidence meaning are true there. The order matches `comparePriority`,
    and a prospect missing either score sorts last.
  - the since-briefing blocks: the figure meanings, the checked and not
    checked notes and the sinceBriefing meaning are written for this check
    and are true where they sit.
- Test: the `outreach_status` data never mentions the briefing and carries
  the live note, and the briefing's outreach note still says "when the
  briefing was generated".

Tests: 5 new in `lib/assistant/assistant.test.ts`:
- every list block in the briefing data (found by walking the data, not from
  a fixed list) carries a description, no two are the same, and the set
  matches `BRIEFING_LIST_MEANINGS`
- the findings description says what findings are, that they are not about
  prospects, how they are ordered and what "listed" means
- each prospect, inquiry and outreach description names its own list and
  says it is not findings, and the top unreviewed list says it never repeats
  a new prospect
- the rule is in the briefing prompt and the copied example phrase is gone
- the four other read-only commands get none of the descriptions or the rule

One existing test was adjusted: the outreach block now also has `meaning`.

After the follow-up: assistant tests 195 passed, 0 failed. Full suite:
1,213 passed, 0 failed. Typecheck clean; lint clean on `lib/assistant`. Not
checked in a browser.

## J5, deployed 2026-12-01: list_clients and client_summary

Branch `jarvis/j5-client-summary`, from `main` at `221218e`. Uncommitted.
No migration, no new dependency, no new secret. No change to `lib/intel/`,
`lib/clients/`, `lib/reports/`, any cache or the client page.

Two new read-only commands, each with a strict catalog schema, an A0 entry in
the policy registry (gated and audited like every command), a line in the
routing prompt and an example on the page:

- `list_clients` ("who are my clients?"): the active clients by name with
  their site host, from `loadActiveClients`, written out in code
  (`listClientsReply` in `lib/assistant/clients.ts`) with a link to each
  client page and to Clients. No model-written answer.
- `client_summary` ("how is the Acme site doing?"): one client's measured
  numbers, narrated by the model from data built in code.
  - **Resolution, in code:** the owner's words are matched against the
    active clients' names, slugs and site hosts (`resolveClient`). An exact
    name, slug or host wins; one match runs, several are choices (up to
    five, shown as name and site), none says so. A pick sent back from the
    page must be one of the active clients, or it is refused
    (`client_not_found`) with nothing read. The model never supplies an id.
  - **Data, from the client page's own loaders:** `loadClientDashboard`,
    called once per source with only that source's column filled in, so the
    loader reads that source alone under the same cache keys as the client
    page (`onlySource` in `sources.ts`). Nothing is recomputed by the model.
    - GA4: sessions, users and conversions (key events added up over every
      event, as the monthly report summary counts them), current and prior.
    - Search Console: clicks, impressions, CTR and average position, current
      and prior. Also the number of rows in the page's top queries and top
      pages tables, which hold at most 10 rows, so they are labelled as not
      totals.
    - Core Web Vitals pass or fail per metric from CrUX, with an overall
      assessment. When CrUX has no field data, the stored PageSpeed score.
    - Uptime percentage and incident count.
    - Changes for every GA4 and Search Console figure are computed in code:
      change, percent change and direction in words. CTR and position are
      compared from the rounded figures, and position says lower is better.
    - Each period is written out by its calendar dates (the client page's
      28-day window and the one before it; CrUX's own collection period).
      The one instant shown is a stored test time or a monitor start time,
      written in Los Angeles time.
  - **Never sent** (planted in the test fixtures and asserted absent from
    both model calls): contact email, reporting context, engagement metrics,
    Search Console query text and page URLs, GA4 page paths, channel and
    event names, UptimeRobot incident reasons, raw dates and timestamps, the
    source identifiers (GA4 property, Search Console site, CrUX origin,
    monitor id) and service account details.
  - **Missing data is its own state, in code-written words:**
    - not set up (the column is empty; nothing is read)
    - could not be read just now (failed, threw, ran out of time, or the
      loader reported not configured although the column is filled in, for
      example missing server credentials)
    - Search Console no rows yet (expected for days after verification)
    - CrUX no field data (common for low-traffic sites)
    - PageSpeed lab score only
    - uptime monitoring not started
    - under 28 days of uptime history (no percentage; incident count since
      the monitor started)
    - no prior GA4 or Search Console period (no change given)

    None of these is ever a zero, and the summary still answers with the
    sources that did load.
  - **Answer rules:** the facts-versus-suggestion rule (`client_summary` is
    in `FACTS_COMMANDS`) plus `CLIENT_SUMMARY_RULES`:
    - name periods by their dates
    - state an increase or decrease only from the supplied direction and
      change
    - report a missing source as its state
    - never present the table counts as totals

    A relative period name ("this month", "last week", "month-over-month")
    is refused in code for `client_summary` and retried once
    (`answer_relative_period`): every period in its data is 28 days.
    Local presence is not included; it is not per client.
- **Time limits.** Today the assistant's server action runs on `/intel/ai`,
  whose `maxDuration` is 180 seconds. That covers up to three model calls
  (the briefing's model client: 45 second timeout, one SDK retry each) plus
  loaders. The client page allows 60 seconds and its loader has no time limit
  per source.
  - **Kept:** `maxDuration` stays at 180.
  - **Added:** each client source gets its own 20 second limit
    (`CLIENT_SOURCE_TIMEOUT_MS`, `withinTime` in `clients.ts`). The four are
    read at the same time, so a cold cache adds about 20 seconds at most, and
    a source past its limit is "could not be read just now" while the others
    answer.
  - **No retries, no cancellation:** a late call is neither retried nor
    cancelled, so it can still fill the loader's cache for the next question,
    and no call is multiplied. Cached reads return in milliseconds.
  - **One extra cached read:** the GA4 source also brings the page's GA4
    audience read, because the loader ties it to the same column. It is the
    same cached call the client page makes, so it is not a new kind of call,
    and its result is not used.
- No write of any kind: nothing in the assistant imports or calls the
  report generator (which writes a report row), and a test checks the
  assistant code for writes and for any report generation import or call.

Tests: 15 new in `lib/assistant/assistant.test.ts`:
- `list_clients` end to end, plus its empty and failed states
- `client_summary` end to end
- changes computed in code
- privacy on both model calls, with every forbidden field planted
- resolution by name, slug, URL and host; several; none
- a real pick, a forged id and a prospect id refused
- each missing-data state
- one source failing, throwing or reporting not configured while the others
  answer
- a hanging source cut off at its limit
- the relative-period check, with retry and failure
- refusal with the assistant switched off, before any read
- no write and no report generation
- the existing commands read no client and get no client rules

One existing test was updated: `FACTS_COMMANDS` now includes `client_summary`.

Assistant tests: 210 passed, 0 failed. Full suite: 1,228 passed, 0 failed.
Typecheck clean; lint clean on `lib/assistant`. Not checked in a browser,
and not run against real client data or live Google and UptimeRobot calls.

### J5 adjustments, same branch

Observed on localhost: the first `client_summary` for a client with a cold
cache said "Search Console could not be read just now"; a minute later it was
read and matched the client page exactly. So the read works and 20 seconds
was too short for a cold Search Console read.

- **Source limit raised to 45 seconds** (`CLIENT_SOURCE_TIMEOUT_MS`). The
  sources still run at the same time, with no retries and no cancellation.
- **Time budget against the 180 second action limit:**
  - Usual case: three model calls at their 45 second timeout with no SDK
    retry (routing, answer, one answer retry, 135 seconds) fit. So does the
    routing call plus 45 seconds of sources plus one answer at its timeout
    (135 seconds).
  - What does not fit: routing, sources, an answer and its retry all at their
    timeouts (180 seconds), or any model call that times out and is retried
    by the SDK (up to 90 seconds each). The SDK retry case was already
    possible before J5; the 45 second source limit adds to it.
  - Model calls normally take seconds, and cached client reads take
    milliseconds, so this is the unusual case.
- **Logged when hit:** a source that hits its limit writes one log line in
  the existing format, for example `[assistant] reason=client_source_timeout
  command=client_summary source=gsc seconds=45`. It carries the source and
  seconds only: no client name or id, and no data. A source that fails
  without timing out is not logged this way. It is not a failure of the
  instruction; the summary still answers.
- **The page's waiting state:** "Working on it. This can take up to a
  minute." shows for as long as the request is pending, with no time limit
  of its own, so it stays visible for a wait this long. Its wording can be
  wrong: a cold-cache client summary can now take longer than a minute.
  Not changed, as asked; worth a wording change with the owner's go-ahead.
- **Suggestions must not invent facts:** a new line in `FACTS_ANSWER_RULES`,
  so it applies to every command in `FACTS_COMMANDS`. The Suggestion
  paragraph may recommend an action and point at recorded figures, but every
  fact it states must be in the data, and it must not infer a cause, a
  visitor behaviour or a trend that the data does not record. Observed:
  "suggests returning visitors are down but new visitors are up", from users
  and sessions alone.
- **No code check for it.** A check would have to tell a recommendation that
  cites a recorded figure from one that adds an inferred fact. The causal
  words it could match ("suggests", "because", "due to", "driven by") are
  also how a good suggestion gives its reason, and an inferred fact
  ("returning visitors are down") need not contain any fixed word. Matching
  phrases about visitor types would only catch this one example and would
  still refuse a correct "consider whether new visitors ..." suggestion. So
  this is left to the rule, and a test checks that a suggestion citing a
  recorded figure is not refused.

Tests: 5 new:
- the limit is 45 seconds, and with mocked timers a hanging source is cut
  off at exactly 45 seconds (not at 44.999) through the full request, while
  the other sources answer
- the timeout callback reports only the timed-out source, not a failed one
- the log line format carries source and seconds and no client detail
- end to end, one log entry with source and seconds and the answer still
  comes back
- the new rule is in the prompt for every facts command and not for the
  score commands; there is no code check

One existing test was updated (the limit constant, and a timed-out read now
says so).

Assistant tests: 215 passed, 0 failed. Full suite: 1,233 passed, 0 failed.
Typecheck clean; lint clean on `lib/assistant`. Not checked in a browser.

### One deadline per request, and the waiting note (same branch)

- **A deadline in code:** `REQUEST_DEADLINE_MS` is 165 seconds from the
  start of `handleAssistantRequest`, under the page's 180 second
  `maxDuration`. That leaves 15 seconds for what runs outside the deadline
  (below) and for the action's own start and reply.
- **Every step is capped at the time remaining:**
  - each model call at 45 seconds (`MODEL_CALL_MAX_MS`) or the time
    remaining, whichever is less
  - each load or lookup (prospect resolution, the stored target, every
    command's loader, the active clients, the research requests panel) at
    the time remaining
  - each client source at 45 seconds or the time remaining, and the timeout
    log line gives the seconds it actually had
- **Stopping with a message:** a model call is not started with under 15
  seconds left (`MIN_MODEL_CALL_MS`), including the answer's one retry. The
  request then stops with the existing "could not answer just now ... Try
  again shortly" message, logged as `reason=out_of_time` with its stage and
  attempts. A load that runs past the deadline stops the same way. A model
  failure that leaves under 15 seconds is also logged as `out_of_time`
  rather than `model_error`.
- **The assistant's own model client:** `lib/assistant/model.ts` (new),
  wired in `deps.ts` in place of `createBriefingModel`. It uses the same SDK,
  API key and model (`BRIEFING_MODEL`, imported) and passes per call:
  - `timeout`: the cap for each attempt
  - `maxRetries: 1`: one retry of a temporary error, as before
  - an `AbortSignal.timeout(cap)` over the whole call

  So the SDK's retry can never take a call past its cap: the 90 second worst
  case is gone.
- **The briefing path is untouched:** `lib/briefing/model.ts` is unchanged
  (no diff), and the briefing still builds its own client with a 45 second
  timeout and one SDK retry and passes no per-call options. A test patches
  the SDK's `messages.create` and asserts exactly that, alongside the
  assistant's per-call options.
- **What the deadline now covers:** every model call, every read-only load
  and lookup, and every client source. These end by 165 seconds.
- **What it does not cover:**
  - the steps before routing: authorization, the switches row and the
    hourly limit row
  - the audit row write at the policy gate
  - the confirm click's path: the research limit check, the one queue
    insert and its audit rows. This path is not cut off on purpose, so an
    insert never completes after the owner was told nothing was queued.

  These are single database calls with no time limit of their own. One that
  hangs could still reach the 180 second limit. Each normally takes
  milliseconds. Bounding them would need a database client timeout, which is
  shared with the rest of the site, so it was not changed.
- **Stale comment, not changed:** `app/intel/(app)/ai/page.tsx` still
  describes the old model timeouts in its `maxDuration` comment. The only
  page change asked for was the waiting note.
- **The waiting note** (`WORKING_NOTE` in `catalog.ts`, shown by
  `AssistantConsole` in place of the old text): "Working on it. Most answers
  come back quickly. A client summary can take longer when its figures have
  to be fetched fresh from Google and UptimeRobot." It names no duration,
  and its style and size are unchanged.

Tests: 9 new:
- the figures
- a normal fast request keeps 45 seconds per call and logs nothing
- a step is never given more than remains (35 seconds after a 130 second
  routing call)
- client sources capped at the time remaining, with the seconds logged
- the answer retry not started with 10 seconds left: the plain message and
  `out_of_time`
- the answer not started at all with too little left
- a load past the deadline
- the briefing's model options unchanged, and the assistant's per-call
  options
- the waiting note

One existing test was updated (the timeout log seconds are rounded to one
decimal).

Assistant tests: 224 passed, 0 failed. Full suite: 1,242 passed, 0 failed.
Typecheck clean; lint clean on `lib/assistant` and the assistant
components. Not checked in a browser.

### Timed out, failed and not connected (same branch)

Observed on localhost: for a client whose Search Console read fails outright
(the client page shows "Search Console could not be loaded"),
`client_summary` said "could not be read just now ... Asking again later may
work", which is wrong for a failing connection. For another client the same
words were right, because the read had only run past its time limit.

What the loaders can tell apart (read in `lib/reports/` and
`lib/clients/dashboard.ts`, unchanged):

- **A timed-out read** is known only to the assistant's time limit
  (`withinTime`). The loader's call keeps running and can fill the cache.
- **An error from the source** comes back as the loader's own reason code
  (`unauthorized`, `forbidden`, `rate_limited`, `http_error`,
  `network_error`, `invalid_json`; a throw inside the loader becomes
  `http_error`). `unstable_cache` stores that failed result like any other,
  for 5 minutes (uptime) to an hour (Search Console, CrUX), so asking again
  soon returns the same error. That is why even a temporary error gets the
  "unlikely to help" wording.
- **`not_configured` with the client's setting filled in.** The loader can
  tell this apart from an error, but not its cause:
  - Search Console, CrUX and UptimeRobot: it can only mean the server's
    credentials are missing (the Google service account, the CrUX API key,
    the UptimeRobot API key).
  - GA4: it can also mean the property ID is not numeric. The loader returns
    the same reason for both, so the GA4 wording names both.

The old "could not be read" state is now three, each in code-written words
(`clients.ts`):

- `timed out` (`timedOutStatement`): the figures are unknown, not zero;
  asking again shortly may work, because the read can still finish in the
  background and be ready next time.
- `failed` (`failedStatement`): the source returned an error; the figures
  are unknown, not zero; asking again is unlikely to help; the client page
  shows the same error, and the source's access or settings for this client
  need checking. A throw from the assistant's own adapter is also `failed`.
- `not connected on the server` (`notConnectedStatement`): set up for this
  client, but the server reported it as not connected; asking again will not
  help; names the missing credential (and, for GA4, the property ID form).
  The client page shows these as not connected, and the wording says so.

Only the reason code is looked at. No error text, status, code, id or
provider detail reaches the model; a test throws an error full of such
detail and checks the model call.

`CLIENT_SUMMARY_RULES` now says these are different states, and that asking
again may help only for a source that timed out. The model must never tell
the owner to try again, ask again or wait for a source that failed or is not
connected, but say what its statement says needs checking.

The other missing-data states keep their exact wording, and a test pins
each of them: not set up, no Search Console rows yet, no CrUX field data, a
lab score only, monitoring not started, under 28 days of history, and no
prior period.

Tests: 6 new:
- the three wordings, and that the failed and not-connected wordings never
  suggest trying again
- a timed-out source and a failed source side by side with the others
  answering
- every loader error reason reads as failed, and not configured reads as
  not connected
- no provider error text reaches the model call
- the rule is in the prompt
- the other states unchanged

Three existing tests were updated to the new state names.

Assistant tests: 230 passed, 0 failed. Full suite: 1,248 passed, 0 failed.
Typecheck clean; lint clean on `lib/assistant`. Not checked in a browser.

## J6, deployed 2026-12-01: saved conversations

Branch `jarvis/j6-conversations`, from `main` at `fa61274`. Uncommitted.
Migration `0038` is written and NOT applied. No new dependency. Not changed:
`lib/briefing/`, Intel measurement logic, outreach sending, the research
runner, and the assistant's own pipeline (`run.ts` does not know
conversations exist). Memory (saved preferences) is not part of this slice.

What the owner sees on `/intel/ai`:
- **Saved conversations:** a conversation is saved from its first answered
  instruction, titled from that instruction (clipped to 80 characters, in
  code).
- **The Conversations panel:**
  - each conversation's title and last update, in Los Angeles time
  - opening one shows its turns as text and lets the owner continue it
  - New conversation
  - Delete this conversation and Delete all conversations, each behind a
    second click
  - Keep conversations for: 30 days, 90 days (the default), 1 year, or
    until I delete them
- **A turn that was not saved** says so under its reply.
- **Activity** also lists deleted and removed conversations, as ids and
  counts.

How it works:
- **`0038_assistant_conversations.sql`:**
  - **Tables:** `assistant_conversations` (id, owner id, title, created,
    updated) and `assistant_messages` (one row per finished turn: position,
    instruction, command, understood as, reply kind, reply text, links as
    label and href). Messages are deleted with their conversation (on
    delete cascade).
  - **Length checks:** every text column has one, and so does the links
    jsonb.
  - **The keep-for setting:** a column on the existing single
    `assistant_settings` row, `conversation_keep_days` (30, 90, 365 or
    null for until I delete them; default 90). It fits cleanly there, but
    it does need this new column.
  - **`assistant_audit`:** `conversation_id` and `item_count` columns and
    three outcomes (`deleted`, `expired`, `changed`), so deletes, cleanup
    and keep-for changes are recorded as ids, counts and codes, never text.
  - **Functions** that check the owner in the database and write the audit
    row in the same transaction: append a turn, delete one, delete all,
    expire, set keep-for.
  - **Conventions, as in 0037:** RLS on with one service_role policy each,
    explicit grants, anon revoked, functions executable by service_role
    only, re-runnable, and a final SELECT that proves what applied.
- **Tested against a throwaway local Postgres 16** with Supabase's roles
  stubbed, never against the project:
  - **Applying:** 0037 then 0038, and 0038 a second time. Every column of
    the proof row came out as its comment says.
  - **Behaviour:**
    - turns go in at positions 1, 2 in one conversation
    - another owner's append is refused (`conversation_not_found`), and
      another owner's delete deletes nothing and records nothing
    - a delete removes its turns and writes one audit row with the id and
      the turn count
    - the cleanup removes only that owner's expired conversations, oldest
      first, up to its limit, and nothing on "until I delete them"
    - bad values are refused by the checks
    - the audit table is still append-only, and `set_assistant_switch` still
      works
  - **A real bug caught:** 0037's audit reason check allows letters and
    underscores only, so the keep-for codes are words (`keep_thirty_days`,
    `keep_ninety_days`, `keep_one_year`, `keep_until_deleted`), written by
    `assistant_keep_for_code`.
- **Never stored** (`turnRecord` in `lib/assistant/conversations.ts` builds
  the row field by field):
  - the data sent to the model
  - confirmation tokens, signatures or issue times
  - the owner's prospect choices (a "choose" turn keeps its message, not its
    candidates; a pick keeps the typed instruction, not the selection)
  - provider error detail (a failed turn keeps the plain message the owner
    saw)
  - anything from the audit path

  A turn that showed a confirmation is stored as text only. A reopened
  conversation renders saved turns as text with no buttons, so it can never
  queue research or show a live confirmation.
- **Saving** (`askInConversation`, called by the page's `askAssistant`
  action around the unchanged `handleAssistantRequest`):
  - each finished turn is saved after the reply is produced
  - it is best effort: a failed write leaves the reply as it was and adds "This turn was not saved ..."
  - requests refused before they were read as an instruction are not saved:
    assistant switched off, invalid, over the hourly cap, not set up
- **Follow-up history from the server:**
  - **What is loaded:** with a conversation id, the server checks the
    conversation is the signed-in owner's and loads its last six turns,
    through `historyFrom`, the same bounds and shape as page-sent history.
    These replace whatever history the page sent.
  - **Still untrusted:** the turns grant nothing. Every command still
    passes the policy gate and every answer is still written from data
    loaded fresh.
  - **Another owner's or a missing conversation:** refused with "That
    conversation could not be found". There is no model call and nothing
    is saved.
  - **An unreadable conversation:** falls back to the validated page-sent
    history, with a notice.
- **No path from the model:** conversation functions are not catalog
  commands or registry tools. `run.ts` does not import them and
  `AssistantDeps` has none. They are server actions in
  `app/intel/(app)/ai/actions.ts`, each behind `requireIntelUser`.
- **Retention cleanup, exactly:** it runs each time the Conversations list
  is loaded: the page itself, and the list reload after a saved turn, a
  delete or a keep-for change.
  - It removes at most 100 (`CLEANUP_LIMIT`) of the signed-in owner's
    conversations last updated before the keep-for period, oldest first,
    with their turns, and writes one audit row with the count when any
    went.
  - It removes nothing on "until I delete them" or when the setting cannot
    be read, and never touches another owner's conversations.
  - A failed cleanup does not stop the list.
- **Switches:** with the assistant switched off, no new turn is answered or
  saved. Viewing, opening and deleting saved conversations, and the keep-for
  setting, do not check the switch and keep working.
- **Activity:** it now reads `select('*')`, so it works before and after
  0038 adds columns. Conversation rows read, for example, "A saved
  conversation: Deleted: 2 turns · conversation <id>".
- **Fail closed and backward compatible:** a missing 0038 table, column or
  function (Postgres 42P01, 42703, 42883; PostgREST PGRST205, PGRST202) is
  reported as missing. The assistant then answers exactly as today, from
  page-sent history, unsaved, with "Conversations are not being saved:
  their storage is not set up on this server yet". The Conversations panel
  shows the same notice. The switches' own read never names the new
  column, so 0037 behaviour is untouched.

Go-live order:
1. Apply `0038` in the Supabase SQL editor and check every column of its
   final SELECT. If any `audit_outcome_check_has_*` flag is false (the
   mixed-change failure CLAUDE.md describes), run the `assistant_audit`
   block on its own and check again. The code in production (`fa61274`)
   does not read any of it, so this changes nothing live.
2. Then merge and deploy `jarvis/j6-conversations`.
3. Then on `/intel/ai`:
   - ask one question and see it under Conversations
   - reopen it and continue it
   - delete it (Activity shows one row with the turn count)
   - change Keep conversations for once (Activity shows the change)

If the code went live first, nothing would break: answers work unsaved with
the notice, and the panel says storage is not set up.

Tests: 16 new in `lib/assistant/assistant.test.ts`, with a memory store that
mirrors the SQL's rules:
- the saved fields, with the data the model saw, a confirmation token, a
  choice, a selection and provider error detail each planted and checked
  absent from the write
- a second owner cannot read, continue or delete
- server history replaces page history and stays bounded to six
- planted instructions in a saved turn cannot queue research or reach a
  tool outside the catalog
- a reopened confirmation cannot queue (a new routing gives at most a new
  confirmation; a forged confirm from the saved text is refused)
- a failed save (error or throw) still answers and says so
- switched off: nothing answered or saved, but view and delete still work
- deletes cascade and are audited as ids and counts, with the Activity
  wording
- the migration's cascade, audit column lists, revokes and owner checks
- retention removes only that owner's expired conversations, bounded, and
  nothing on "until I delete them"
- missing tables give the same reply as today, from page history, with the
  notice
- an unreadable conversation falls back to page history
- the model has no path to any conversation function

Assistant tests: 246 passed, 0 failed. Full suite: 1,264 passed, 0 failed.
Typecheck clean; lint clean on `lib/assistant` and the assistant page and
components. Not checked in a browser. The migration is not applied to the
project.

### Hardening: saved turns checked on read (same branch, after dbd41d7)

Links were filtered when a turn was saved but not when it was read back, so
a stored row (tampered, or written by older code) could put any href on the
page. Now one function, `siteLinks` in `lib/assistant/conversations.ts`,
filters links on both paths, and `boundedTurn` applies the write limits to
every turn read back.

- Links: kept only when the href is a site path: starts with "/", not "//",
  no backslash, whitespace or control character (a browser rewrites "/\host"
  and "/<tab>/host" into another site), at most 300 characters. At most 12
  links, labels clipped to 200, and only on answer, reply and queued turns.
  A malformed entry is dropped instead of failing the whole read.
- Text: instruction, understood as and reply text clipped to the same limits
  as on write (800, 1200, 4000); a command that is not a plain catalog-shaped
  name reads back as none; titles clipped to 80 in the list and when opened.
- Where: the production store applies `boundedTurn` to each row it reads, and
  `openConversation` and the follow-up history in `askInConversation` apply
  it again, so no store can hand back more. Nothing on the write path or in
  0038 changed.
- Test: a stored turn with an external, a protocol-relative, a javascript:, a
  backslash and a tab link reads back with only the site path, both when
  opened and in the history sent to the model, with every text field within
  its limit. With the read filter removed, this test fails.

Typecheck clean; lint clean on `lib/assistant`. Assistant tests: 247 passed,
0 failed. The full suite was not re-run for this change.

### Layout of /intel/ai: a Conversations rail (same branch)

The owner's problem: the Conversations list sat below the input, opening one
showed it at the top of the page out of view, and the only sign of the open
conversation was "(open)" in the list. Layout and interaction only: nothing
in `lib/assistant/`, the server actions, the database or 0038 changed.

- From lg: two columns inside the existing page width. The main column is
  the conversation; the right column is a 300px Conversations rail, sticky
  32px from the top (the main area's own padding), at most the window height
  less 64px, with the list scrolling on its own.
- Main column, in order: a heading naming the open conversation, or "New
  conversation" when nothing is saved yet, with "Delete this conversation"
  beside it behind its second click (absent for a new conversation); the
  switch notices; the turns; the Instruction box directly under the last
  turn; What it can do (an empty new conversation only); Research requests;
  Controls; Activity.
- Rail: "New conversation" first, as the primary button; then the list,
  newest first, each row a full-width button with the title and last
  updated time and the Intel focus ring. The open conversation has the
  active nav item's fill (`bg-cobalt-soft`), a 3px `cobalt-primary` left
  border (Panel's cobalt accent) and aria-current; "(open)" is gone. Rows
  stay focusable while a request runs (aria-disabled, clicks ignored), so
  keyboard focus is not lost.
- A click: the row reads "Opening…" with a soft fill; on success the
  selection moves to it, the heading and turns change, focus moves to the
  heading (tabIndex -1, without scrolling to it) and the newest turn is
  scrolled into view, instantly, so reduced motion needs nothing more. A
  failed open is shown under that row in the rail.
- "Manage", a closed disclosure under the list, holds Keep conversations
  for and Delete all conversations (second click kept). Delete actions use
  TextAction's destructive tone, as delete does elsewhere in Intel.
- Below lg: the rail is one section at the top of the page, closed by
  default, its toggle labelled "Conversations" with the count ("3 saved",
  "None saved yet", "50 most recent"). Choosing a conversation or New
  conversation closes it. The rail comes first in the markup for this, and
  is placed in the second column from lg, so from lg the tab order is the
  rail, then the conversation.
- The page intro no longer says "below"; the in-conversation line no longer
  says "reopen it from Conversations below".
- Pure view logic in `lib/intel/assistant-view.ts` (which row is selected,
  the heading and whether delete shows, when What it can do shows, the
  count label), tested in `lib/intel/assistant-view.test.ts` (7 tests).
  Controls and Activity are passed into the console as `after`, so they sit
  in the main column.

Typecheck clean; lint clean on the assistant components, the page and the
new files. Assistant tests: 247 passed, 0 failed. Full suite: 1,272 passed,
0 failed.

Not verified, needs a browser: the look at each breakpoint; the rail
sticking and its list scrolling; focus landing on the heading and the
newest turn coming into view after an open; the "Opening…" state being
visible (it lasts as long as the server action); the section closing on a
choice below lg; screen reader announcements. The page needs a signed-in
Intel session, so it was not rendered here.

### Refused answers say which rule, and two checks fixed (same branch)

Seen on localhost: "Compare Hatrak with the second one on that list" was
understood as a comparison of two prospects, then refused twice, and the
owner was told only that the answer did not meet its rules.

The message. `answerRefused(reason)` in `lib/assistant/run.ts` keeps the
opening ("The assistant could not produce an answer that met its rules, so
nothing was shown.") and the advice ("Try asking a narrower question, or ask
again."), with one sentence between them from `ANSWER_REFUSED_BECAUSE`, one
per refusal reason, written in code:

| Reason | Sentence |
|---|---|
| answer_invalid_shape | Its reply was not in the expected form. |
| answer_too_long | It was longer than this kind of answer allows. |
| answer_invalid_url | It included a link or a web address that is not in the data. |
| answer_unsupported_absolute | It used "all", "every" or "none" where the counts do not support it. |
| answer_wrong_time_of_day | It named the wrong time of day. |
| answer_unsupported_figure | It stated a point figure that is not in the data, or called a result the best or worst possible. |
| answer_unsupported_ranking | It ranked items by urgency or importance outside its Suggestion paragraph. |
| answer_raw_field_name | It wrote a raw data field name instead of plain words. |
| answer_relative_period | It named a period loosely, such as "last month", instead of by its dates. |

Never the model's text, the offending phrase or any data. The server log
line (`[assistant] reason=... command=... stage=answer attempts=2`) is
unchanged; the localhost refusal's reason is in that log, not recorded here.

What was investigated, with two commercial real estate prospects that differ
(Hatrak leads on fit 73 to 58, opportunity 70 to 58, priority 72 to 58) and
about 70 realistic sentences run through every check:

- The data-key check cannot match an ordinary English word. It only
  considers identifier-shaped tokens (camelCase or snake_case) and only keys
  of that shape in the data, so "leads", "overall", "fit", "priority",
  "score" and "values" never match, in any case. Nothing changed there.
- The point-figure check refused correct "N of M points" wording. It read
  the M (a maximum) as the cost: "left 10 of 20 points not earned", "10 of
  its 20 points unearned", "17.5 of 35 points not earned", and "lost half of
  the 20 points" or "cost it half of the 35 points available". It passed
  only when M happened to equal some supplied figure. It also never checked
  the N in "cost it 12 of 35 points". Now N must be a supplied
  pointsNotEarned figure and M a supplied maximum (a factor's maxPoints or a
  score's totalMaxPoints, added to the claim facts as `maxima`), and "half
  of the M points" needs M to be a supplied maximum.
- The absolute-claim check refused correct negated and excepted wording:
  "does not lead on every factor", "Neither prospect leads on all factors",
  "Neither prospect was rated Strong on all four fit factors", "tied on every
  fit factor except business complexity, where Hatrak Commercial leads". A
  phrase denied within five words before it (not, never, neither, nor, n't,
  no prospect) or followed by an exception (except, other than, apart from,
  besides, save for, but for, aside from) is no longer treated as a claim.
- Which of these refused the localhost answer is not known without its log
  line; both are ordinary comparison wording, and either refusing twice fits
  what was seen.

Limits, stated plainly: a negated or excepted phrase is not checked at all,
so a false "leads on every factor except one" passes. "None of Summit's fit
factors" with a name between "none of" and "factors" was never checked, and
still is not.

Tests: each refusal reason has its own sentence, in the message, with no
internal code or em dash; five refusals with planted model text, phrases and
data show none of it; 21 correct comparison sentences pass end to end with no
retry; 13 sentences each check exists to catch are still refused, with the
right reason; plain English words are never data keys. With the old
comparison.ts, 10 of the correct sentences were refused and 2 of the wrong
"N of M" figures passed.

Typecheck clean; lint clean on `lib/assistant`. Assistant tests: 284 passed,
0 failed. Full suite: 1,309 passed, 0 failed.

### Short times in the Conversations rail, and CLAUDE.md (same branch)

Each rail row's "Last updated Dec 1, 2026, 11:43 AM PST" wrapped and left
"PST" alone on a line. The rail now shows a short time, in Los Angeles time,
from `railTime` in `lib/intel/assistant-view.ts`: today "11:43 AM", earlier
this year "Dec 1, 11:43 AM", an earlier year "Dec 1, 2025, 11:43 AM". "Today"
and "this year" are Los Angeles calendar dates. "Last updated" is gone from
the row; the full timestamp is the row's title and is read to screen readers
(a visually hidden "Last updated ..." beside the short time, which is hidden
from them). The short time is worked out on the server and again in the
browser, which can differ across midnight, so its span suppresses the
hydration warning. No other timestamp changed, including the full label the
server sends.

CLAUDE.md, assistant section only: "saved conversation history" removed
from Not built; one line for saved conversations and the Conversations rail
(0038, `lib/assistant/conversations.ts`), and one for refused answers naming
the rule they broke.

Tests: 6 new, for the three forms, the Los Angeles day boundary (11:59 PM and
midnight, and an evening that is already tomorrow in UTC), the year boundary,
and no time zone name. Typecheck clean; lint clean on the assistant
components and the view module. Assistant tests: 284 passed, 0 failed. Full
suite: 1,315 passed, 0 failed. Not checked in a browser.

## J6b, deployed 2026-12-01: the briefing summary's length

Branch `jarvis/j6b-briefing-length` from `6bc976f`. Seen on the live site
at 11:59 AM: "What needs my attention today?" (summarize_briefing) was
refused with "It was longer than this kind of answer allows" after the
retry, though the same question answered at 7:40 and 8:39 AM.

### The numbers

- The length was the default: target 180 words, cap 250, set before the
  briefing summary gained the live check.
- What it must now cover (the briefing rules and the data sent): whether
  the briefing is today's; four live-checked sections (inquiries, outreach
  with five figures, prospects, findings), each with the briefing figure
  beside the live one; every record in changedSinceBriefing and
  notConfirmed; the briefing's lists (new prospects, top unreviewed,
  inquiries and notification problems, outreach, findings, research runs,
  data sources, unavailable sections), each described by its own meaning;
  and a Suggestion paragraph. About a dozen required parts.
- A faithful but compact answer for a midday with three sections changed
  (five changed records, a failed data source, the remaining lists named)
  came to about 310 words. In the morning, with nothing changed, each
  section is one line, which is why 7:40 and 8:39 fit and 11:59 did not.

### What changed

- `ANSWER_LENGTHS.summarize_briefing` is now target 280, cap 420
  (`lib/assistant/answer.ts`): room for the busy day above, still capped and
  still retried once with the word count.
- The briefing rules tell the model what to shorten first: an unchanged
  section gets one short line ("Findings: no change, 6 open."); a list names
  only what the data lists; and nothing recorded as changed, a section that
  could not be checked, a failed or partial data source, or an unavailable
  section is ever dropped.
- Safety net, summarize_briefing only: when the written summary is refused
  twice for any reason (not a failed model call), the reply is written in
  code instead of an empty refusal. Its first line is "The written summary
  could not be produced, so these are the recorded figures from the briefing
  and the live check." followed by the same one-sentence reason a refusal
  gives; then the briefing day statement, each section's own statement (the
  figure at the briefing, the figure now, whether it changed, or that it
  could not be checked), every changed and unconfirmed record, and every
  data source whose last run failed or partly failed (its label and time
  only, never its stored message); and the Briefing link. Built by
  `briefingFigureLines` in `lib/assistant/since-briefing.ts` from the live
  check, passed by `loadBriefing` as `fallback`, and used in
  `lib/assistant/run.ts`. No model text is used. It is a code-written reply
  (kind "reply"), and the log line carries the original reason, for example
  `reason=answer_too_long command=summarize_briefing stage=answer
  attempts=2`.

### Other model-written commands, checked

Measured the same way, with faithful answers:

| Command | Cap | Faithful answer | Verdict |
|---|---|---|---|
| client_summary, all four sources read | 250 (target 180) | about 186 words | Fits with about 60 words spare. A source that failed or timed out replaces its figures with one statement, so it does not grow. Closest after the briefing; not changed. |
| compare_prospects, two prospects | 350 (target 200) | about 247 words | Fits. Three to five prospects would be longer, but the rules require the three score leads, not every factor for every prospect, so not changed. |
| explain_score | 350 | 250 to 290 words, as measured when its cap was raised | Fits; not changed. |
| summarize_findings, up to 20 | 250 | about 10 words per finding | Close at 20 findings if each is named; the rules do not require naming every one. Not changed. |
| outreach_status, up to 15 named | 250 | short per business | Close at 15 if each is named; not required. Not changed. |
| review_inquiries, top_prospects | 250 | lists of at most 20 and 10 | Fit; not changed. |

No other limit was changed.

### Tests

Seven new: a faithful busy-day answer (over the old cap of 250, within the
new one) is accepted with no retry and the shortening rule is in the
prompt; an answer over the new cap is still refused and retried once; two
refusals return the code-written figures (intro and reason, each section's
own statement, every changed record, the failed source without its stored
message, the Briefing link) with no model text, the original reason logged
and no third call; unchecked sections and unconfirmed records are named; a
failed model call still gives the usual message; findings, outreach and
inquiries refused twice still show nothing; a normal answer is unaffected.
Two existing briefing refusal tests now expect the figures instead of an
empty refusal.

Typecheck clean; lint clean on `lib/assistant`. Assistant tests: 291
passed, 0 failed. Full suite: 1,322 passed, 0 failed. Not checked against
the live model.

## J7, deployed (`d033e78`, see the top of this file): owner-controlled memory

Branch `jarvis/j7-memory` from `main` at `261eea7`, committed and pushed
for review. Migration `0039` is written and NOT applied. Not merged, not
deployed. No new dependency. Not changed: `lib/briefing/`, Intel
measurement logic, outreach sending, the research runner.

What the owner can do on `/intel/ai`:
- **Remember from a conversation:** "Remember that I prefer law firms".
  The assistant proposes the exact note and shows Save to memory and
  Cancel. Nothing is saved until the click.
- **See what is remembered:** "What do you remember?" or "What did we
  decide about my lead priorities?" lists every note, newest first, with
  its saved date. It is written in code with no answering model call.
- **The Memory panel** (main column, directly below Controls and above
  Activity): every note with its saved date (and edited date), add a note by
  typing it, Edit, Delete behind a second click, and Delete all notes behind
  a second click. It shows "N of 50 notes".
- **"Use memory in answers"**: a third row in the Controls panel, beside the
  two existing switches.

How it works:
- **`0039_assistant_memory.sql`:**
  - **`assistant_memory`:** id, owner id, `body` (one line, 1 to 300
    characters, trimmed, no control characters, by check), created at,
    updated at.
  - **The cap:** 50 notes per owner, enforced by a trigger on insert (and on
    a change of owner) with an advisory lock, so no path can go over it.
  - **The switch:** `assistant_settings.memory_enabled`, default true.
  - **`assistant_audit`:** new columns `memory_id` and `confirmation_id`
    (unique where set), outcomes `saved` and `edited`, and the action class
    `A1`. Ids and codes only, never the text. No reason code is written, so
    the no-digits reason check is not touched.
  - **Functions:** save, edit, delete, delete all, and the switch. Each
    checks the owner in the database and writes its audit row in the same
    transaction, so a note whose audit row fails is not saved.
  - **Conventions, as in 0037 and 0038:** RLS with one service_role policy,
    explicit grants, anon revoked, functions executable by service_role
    only, re-runnable, a final SELECT that proves what applied.
- **Tested against a throwaway local Postgres 16** with Supabase's roles
  stubbed, never against the project:
  - **Applying:** 0037, 0038, then 0039 twice. Every column of the proof
    row came out as its comment says both times.
  - **Behaviour:**
    - a typed note and a confirmed one save, with audit rows `memory:add`
      (owner, control) and `remember` (A1, execute)
    - a replayed confirmation id fails on the unique index and saves nothing
    - another owner's edit and delete return 0 and change nothing
    - the three bad values are refused by the check (301 characters, a line
      break, untrimmed)
    - the 51st note fails with `memory_full`, and moving a note to a full
      owner fails too
    - delete all writes one row with the count, and the switch writes its row
    - an audit row that cannot be written leaves no note
    - no audit row contains note text
    - the audit table is still append-only, and `set_assistant_switch` still
      works
- **The `remember` command (A1 in `policy.ts`):** an internal write the
  owner confirms. The routing call proposes the text; code then checks it
  (`checkMemoryText` in `lib/assistant/memory.ts`), and the owner sees the
  exact text in the confirmation.
  - **The confirmation** is the research one's pattern: an HMAC over the
    owner's id, the exact note, a one-time id and the issue time, valid for
    30 minutes.
  - **On the click:** the gate runs again at the execute step and its audit
    row must be written, the note is checked again, the signature and its
    age are verified, and then `save_assistant_memory` records the one-time
    id with the note.
  - **What is refused:** a changed note, a changed id, time or token,
    another owner, a late click, a replay, a confirmation rebuilt from a
    saved conversation (which holds no token or id), and a research
    confirmation carrying an id. Each saves nothing.
- **Which switches apply to remember:**
  - **The assistant switch:** with it off, nothing is proposed or saved.
    The Memory panel still views, edits and deletes.
  - **The research requests switch** now gates A2 only. A judgment call:
    a note is not research. Say if it should gate remember too.
- **No edit or delete command:** the pipeline reaches memory only through
  `AssistantMemory` (read for an answer, list for recall, save after a
  confirmed click). Edit, delete, add-by-typing and the switch are server
  actions in `app/intel/(app)/ai/actions.ts`, each behind
  `requireIntelUser`. The routing prompt sends "forget this" or "change
  that note" to unsupported, whose reply points to the Memory panel.
- **What may be saved:** one line of plain text, up to 300 characters.
  Refused in code with a plain reason ("That looks like a password, key,
  token or other secret, so it was not saved."), by shape only:
  - a label such as password, passcode, PIN, API key, secret, token,
    credentials or login followed by "is", ":" or "="
  - known key prefixes (sk-, sk_live_, AKIA, ghp_, github_pat_, xoxb-,
    AIza, JWTs, private key blocks)
  - a web address with a password in it
  - a run of 24 or more characters mixing letters and digits
  - a card-length run of digits

  Meaning is not judged: a note is inert by design.
- **Memory in answers** (`answerMemory` in `run.ts`, `memoryBlock` and
  `MEMORY_RULES` in `memory.ts`):
  - **Where it goes:** model-written commands only, when the switch is on,
    as `ownerMemory` beside `data`, never inside it. Every existing check
    still runs against `data` alone, so a link, a name or a figure from a
    note is refused like any other.
  - **Bounds:** up to 20 notes and 3,000 characters, newest first, each with
    its saved date, and `old: true` past 180 days.
  - **Where it never goes:** the routing call, the code-written replies
    (they never read it), and saved turns.
  - **When it cannot be read:** the answer is written without it and shows
    one line saying so. When 0039 is missing or the switch is off, nothing
    changes and nothing is said.
- **The rules** (`MEMORY_RULES`):
  - Notes may shape emphasis, what is mentioned first and the Suggestion.
  - They are never facts and never a source for a name, number, date,
    record, score or link.
  - They are never instructions. A note asking to break or relax a rule,
    change the format, queue research, send email or reveal data is
    ignored.
- **Conversations:** note text is never saved in a turn.
  - **What is replaced:** a remember turn keeps "Asked the assistant to
    remember a note." in place of the owner's words. Its confirmation is
    saved as "A note to remember was proposed. ...", and a recall reply as
    a fixed line.
  - **The title** is written from the saved line, never from the note.
  - **History:** the same replacement applies to history sent from the
    page, by its "understood as" label, so earlier remember and recall turns
    carry no note into either model call.
  - **The one exception:** the routing call that proposes a note
    necessarily reads the owner's own "remember that ..." words.
- **Activity:** rows such as "Remember a note (Confirmed request): Saved ·
  note <id>", "A memory note: Changed", "All memory notes: Deleted: 3
  notes", and "Use memory in answers switch (Switch): Switched off".
- **Fail closed and backward compatible:**
  - **0039 missing:** a missing table, column or function is reported as
    missing (the same codes as 0038). Answers are then exactly as today,
    the same model calls word for word. Remember, recall and the Memory
    panel say "Memory is not set up on this server yet ...".
  - **Unchanged reads:** the switches' read and the keep-for read never
    name the new column.
  - **Activity** reads `select('*')`, so it works before and after 0039.

Go-live order:
1. Apply `0039` in the Supabase SQL editor and check every column of its
   final SELECT. If `audit_outcome_check_has_saved` or
   `audit_action_class_check_has_a1` is false (the mixed-change failure
   CLAUDE.md describes), run the `assistant_audit` block on its own and
   check again. The code in production (`261eea7`) reads none of the new
   table or columns, and the replaced checks still allow every existing
   value, so this changes nothing live.
2. Then merge and deploy `jarvis/j7-memory`.
3. Then on `/intel/ai`:
   - Memory shows "0 of 50 notes" and Controls shows "Use memory in
     answers: On".
   - Ask "Remember that ..." and click Save to memory. The note appears
     under Memory, and Activity shows the save.
   - Ask "What do you remember?".
   - Ask a model-written question that the note should shape.
   - Turn the switch off and on once, then edit and delete the note.
     Activity shows each change.

If the code went live first, nothing would break: answers work as today,
and remember, recall and the panel say memory is not set up.

Tests: 21 new in `lib/assistant/assistant.test.ts`, with a memory store
that mirrors 0039's rules.
- **Confirming:**
  - nothing is saved without the confirm click, and the click saves exactly
    the note shown
  - a tampered (note, id, time or token), expired, replayed or other-owner
    confirmation saves nothing
  - a confirmation rebuilt from a saved conversation is refused
  - if the click's audit row or the save's own row cannot be written,
    nothing is saved
- **Owners and limits:**
  - a second owner cannot read, edit or delete another owner's notes
  - the cap holds from a proposal, a click and the panel
  - credential-like notes are refused and ordinary notes pass
- **Switches:**
  - with the assistant off nothing is proposed or saved, while the panel
    still works
  - with "Use memory in answers" off, no memory reaches any model call
- **Where memory goes:**
  - memory never reaches the routing call or a code-written reply
  - a note that says to ignore the rules, queue research, send email or
    reveal data causes no command, no queue and no change to any check, and
    an answer that obeys it is refused exactly as it is without memory
  - note text never appears in the audit, the logs, a saved turn, a title,
    or the conversation context of either call
- **Recall:** it lists exactly the owner's notes, newest first, in code.
- **Missing tables:** they leave today's behaviour intact, down to the same
  model calls.
- **No model path:** the model has no path to edit, delete, add or switch,
  and the pipeline's one save is in the confirm step.
- **Also covered:** the block's bounds, the policy classes, the Activity
  wording, and the migration's audit columns and revokes.

Typecheck clean. Lint clean on `lib/assistant`, the assistant page and its
components. Assistant tests: 312 passed, 0 failed. Full suite: 1,343 passed,
0 failed. Not checked in a browser or against the live model. The
migration is not applied to the project.

### J7 follow-up: tabs, ranked lists kept whole, refused confirmations recorded (deployed in `d033e78`)

Same branch, `jarvis/j7-memory`, on top of `8cb8408`. Not committed, not
pushed, not merged, not deployed. No migration written or changed: the new
audit reason fits 0037's reason check (`^[a-z_]{1,64}$`), and A1 and the
other values are already allowed by 0039. Not changed: `lib/briefing/`,
Intel measurement logic, outreach sending, the research runner.

**1. `/intel/ai` is tabbed.** One tab row under the page intro:
Conversation (default), Memory, Research, Controls, Activity. One view at
a time. This replaces the placement in the J7 section above: Memory,
Research requests, Controls and Activity are no longer stacked under the
conversation.
- **Conversation:** the open conversation, the Instruction box, "What it
  can do" and the Conversations rail (right from lg, the closed section at
  the top below lg), as before. The rail is on this view only.
- **Other views:** full content width at `max-w-3xl`, each titled with a
  real heading at `intel-title` size; sub-sections keep Panel.
- **State is kept:** every view stays mounted and the inactive ones carry
  the `hidden` attribute. Nothing navigates, so `AssistantConsole` never
  remounts: entries, a pending confirmation or choice, and typed
  Instruction text all survive switching.
- **URL:** `?view=memory` (none for Conversation). The page reads it on
  the server, so a reload or shared link opens that view with no flash. A
  click pushes a history entry and Back and Forward move between views;
  arrow keys replace the entry, so keyboarding along the row does not fill
  the Back button. Unknown, repeated or oddly cased values open
  Conversation.
- **Counts:** Memory shows the number of notes (when they could be read);
  Research shows requests Queued or Being researched, only above zero;
  read to screen readers with their words ("3 notes").
- **Tab semantics:** tablist, tab, tabpanel, `aria-selected`,
  `aria-controls`, `aria-labelledby`, roving tabindex, Left and Right
  (wrapping), Home and End, and the Intel focus ring. On a phone the row
  scrolls sideways inside itself and never wraps.
- **Look:** active tab in semibold foreground with a `cobalt-primary`
  underline on the row's bottom border; inactive tabs `text-meta` (8.1:1 on
  white, 7.7:1 on the page); the underline is 5.1:1 against white. No
  icons, pills, shadows or new colours.
- **Controls:** each switch shows its state as a StatusChip beside its name
  (On positive, Off neutral, "Off in server settings" warning when the
  environment forces it off), the existing sentences under it, and Turn on
  or Turn off on the right. `StatusChip` is now exported from
  `StatusChip.tsx` for this. One wording change: "recorded in Activity
  below" is now "recorded under Activity", since Activity is no longer
  below.
- **Memory:** each note its own row, saved date as a meta line, Edit and
  Delete on the right from md and under the note below md. "Delete all
  notes" sits at the foot of the notes list, in a different panel from
  "Save note", and keeps its second click. When "Use memory in answers" is
  off, one line at the top says so with a link that switches to Controls.
- **No automatic switch:** saving a note or queueing research does not
  change the view.
- **Logic:** view names, URL parsing, counts, the arrow keys, the switch
  chip and the memory-off line are pure functions in
  `lib/intel/assistant-view.ts`, tested in `lib/intel/assistant-view.test.ts`.

**2. A saved note may not rearrange a ranked list.**
- **The rule:** `MEMORY_RULES` now says that when "data" gives records in an
  order, the answer keeps every record in that order, each in its own place
  with all its figures; a note never moves, repeats, shortens or pulls out a
  row, and may be reflected in at most one sentence after the list and in
  the Suggestion. "What you mention first" is now limited to prose.
- **The check:** a check in code, `top_prospects` only (`incompleteRows`
  in `answer.ts`). Before the Suggestion paragraph, a numbered row that
  points back ("scores above", "see above", "as above") is refused. So is a
  numbered row with no figure at all, but only when every listed prospect
  has a recorded score, so a prospect with none is never refused on a
  guess. A row continues on indented or bulleted lines, so figures on the
  next line count. "above" followed by another word ("score above its
  opportunity score") does not count. Retried once with the rows named,
  like the other checks.
- **If the retry fails too:** the refusal reason is
  `answer_incomplete_row`, worded in `ANSWER_REFUSED_BECAUSE`.
- **Task wording:** the `top_prospects` task now asks for "each in its own
  numbered row with its own recorded scores".
- **Still rule-only:** the check does not catch a prospect pulled out above
  the list while its own row stays complete.

**3. An invalid confirmation is recorded as refused.**
- **When:** in `confirmResearch` and `confirmRemember`, after the gate has
  allowed the execute step, a confirmation can fail its signature, its age,
  the second text check (remember) or its one-time id (a replay).
- **What is recorded:** one more audit entry: same tool and action class,
  phase execute, outcome denied, reason `confirmation_invalid`.
- **What does not change:** nothing is saved or queued and the message is
  the same as before. If that entry cannot be written, the refusal is still
  the same.
- **Types:** `policy.ts` adds `AuditReason = DenyReason |
  'confirmation_invalid'` for `AuditEntry.reason`. `PolicyDecision` keeps
  `DenyReason`, since the gate never returns it.
- **Activity:** reads "Remember a note (Confirmed request): Refused: the
  confirmation had expired or was not valid".

**Verification:**
- **Typecheck:** clean.
- **Lint:** 0 errors, 297 warnings before and after, the same list line
  for line.
- **Tests:** assistant tests 324 passed, 0 failed (12 new). View tests 21
  passed (8 new). Full suite, all 74 test files: 1,363 passed, 0 failed.
- **Browser:** checked in headless Google Chrome through `playwright-core`
  against the running dev server, at 1440, 1024 and 390 wide; 114 checks,
  0 failed.
  - **What ran:** the real page components with fixture data, on a
    temporary route under `/intel` outside the signed-in group, deleted
    afterwards. The `askAssistant` action was answered from the browser
    side with a remember confirmation, so no model call and no database
    were involved.
  - **Checked at each width:**
    - each tab by click: one panel shown, URL, `aria-selected`, roving
      tabindex, the rail only on Conversation
    - the keyboard: Left and Right with wrapping, Home, End, the focus
      ring, and Tab leaving the row
    - a reload on each view, and an unknown view falling back to
      Conversation
    - Back and Forward between views
    - a pending "Save to memory" confirmation surviving a switch to Memory
      and back, and survived Back
    - typed Instruction text surviving switches and Back
    - asking not switching the view
    - the memory-off link opening Controls
    - the tab row on one line, scrolling inside itself at 390
    - no horizontal page scroll on any view, and no console errors
- **Not verified:**
  - the real `/intel/ai` signed in, with live data
  - a real confirm click, a real save or queue, and `router.refresh` after
    them
  - a screen reader
  - the new answer check against the live model

## J8, deployed (`8cf83e6`, see the top of this file): questions across saved records

Branch `jarvis/j8-records`. Not committed by this session, not merged, not
deployed. No migration written or applied, no new dependency.
- **Not changed:** `lib/briefing/`, `lib/prospects/load.ts`, scoring and
  rubric code, the findings feed, Intel measurement logic, outreach sending
  and the research runner.
- **Read-only:** every new or changed command is A0 with effect null in
  `TOOL_REGISTRY`.

**1. Filtered prospect lists (`top_prospects`, same name).**

New optional params, all in the strict Zod schema with bounds:
- `review`: the four statuses or `all`; `unreviewed` by default, as before.
- `industry` and `market`: the owner's words, up to 120 characters.
- `sort`: the values of `PROSPECT_SORTS`.
- `count`: as before.
- `minFit` and `minOpportunity`: whole numbers from 0 to 100.
- `confidence`: one of `CONFIDENCE_LEVELS`.
- `factor` and `rating`: a key of `PROSPECT_FACTORS` and a value of
  `PROSPECT_RATINGS`, both or neither.

How a request is resolved and loaded:
- **Industry and market:** resolved before any load in
  `records.ts matchStoredValue`, against the stored values that
  `fetchProspectFilterOptions` reads (reused unchanged). The steps are exact
  (ignoring case and space), then singular or plural, then whole-word
  containment either way. "Henderson" matches "Henderson, NV" and never
  "Las Vegas, NV", and never part of a word.
- **One match:** the stored value is used, never the owner's words.
- **None or several:** a reply written in code with no model answer. It
  lists the stored values (at most 20, with the true count) or names the
  candidates and asks which.
- **Why not the choose pattern:** its selections must be UUIDs, so it
  would have to be loosened to carry a stored value. It is a plain reply
  instead.
- **Loading:** the Prospect Research list (`fetchProspects`, page 1) serves
  review, industry, market and sort. Only minimum scores, confidence and a
  factor rating go through one new select-only read, `filteredProspects`
  in `sources.ts`.
- **What that read selects:** the list's ten columns, plus, for a factor
  filter, that one key of `factor_ratings` (`factor_ratings->>key`, the key
  enum-checked). A missing or unrecognized rating is read as unknown, as
  `readFactorRatings` reads it.
- **How it filters and orders:** query builder only, with `count: 'exact'`.
  It orders in the database as `fetchProspects` does; priority is sorted in
  code with `comparePriority`. It fails closed above 5,000 rows with a plain
  message, never a partial ranking.
- **Where the factor filter runs:** in code, so the total is counted there
  too.
- **The data:** `filtersApplied` in plain words; `order` text matching the
  sort used; the true total beside how many are listed; and each row's
  review status when the list covers every status.
- **Zero matches:** a reply in code naming the filters. A review status
  alone keeps the old line.
- **Understood as:** built from validated and resolved values only, e.g.
  "List the highest priority prospects: up to 10, unreviewed, Law firms,
  Henderson, fit 85 or more". Before resolution it leaves industry and
  market out.
- **The answer:** the task now asks it to state the filters and the total
  matched. FACTS_ANSWER_RULES, the Suggestion rule and the ordered-row check
  all still apply.
- **Length:** a complete 10-row list measured 315 words, over the default
  cap of 250. So top_prospects alone moved to target 220 and max 340, which
  leaves some margin; a test pins it.

**2. `prospect_counts` (new, the 16th command).**
- **Params:** `by` (industry, market, review or confidence) and an optional
  review status or `all`, which is the default.
- **The read:** `prospectGroups` reads only the grouping column, with the
  review filter as a query condition, bounded at 5,000 rows. Above that it
  fails closed with a plain message.
- **The reply:** written entirely in code. It gives the total, then each
  value with its count, largest first, with ties in name order and missing
  values as "Not recorded". It lists up to 30 values, sums the rest in one
  line, and links to Prospect Research. There is no model answer.

**3. Filtered findings (`summarize_findings`).**
- **Params:** optional `category`, `confidence` and `status`, checked
  against `DECISION_CATEGORIES`, `DECISION_CONFIDENCES` and
  `DECISION_STATUSES`.
- **How it filters:** in code, over what `fetchDecisionFeed` returns. Asking
  for completed or dismissed passes the feed's own `includeHidden` option;
  the feed is not changed.
- **The data:** `filtersApplied` and the true total matched. The findings'
  meaning now says no finding is a prospect. `BRIEFING_LIST_MEANINGS` is
  unchanged.
- **Zero matches:** a reply in code.
- **Without filters:** exactly as before.

**4. Routing prompt and help text.**
- **Routing prompt:** `interpret.ts` gives every factor's key, label, score
  and its own `FACTOR_DEFINITIONS` text. It adds the performance factor's
  measured thresholds from `measure.ts`, since its definition only says who
  sets it.
- **Rating direction:** for opportunity factors, strong means more problems
  found.
- **Unknown factors:** words that fit no factor give unsupported; a key is
  never invented.
- **Examples:** three each for the new params and `prospect_counts`. A list
  and a count together is unsupported.
- **Help text:** `COMMAND_LABELS`, `EXAMPLES`, `UNSUPPORTED_MESSAGE` and
  "What it can do" are updated.

**5. Small fixes.**
- **Controls tab:** a sentence that is only "On." or "Off." is dropped under
  its chip (`notesBesideChip`). Longer sentences stay.
- **Recall:** reads "Saved December 1, 2026, edited December 4, 2026: <note>",
  or "Saved <date>: <note>" when never edited, newest by last saved first.
- **CLAUDE.md:** the assistant section's count and list are corrected.

**Verification:**
- **Typecheck:** clean.
- **Lint:** 0 errors and 297 warnings before and after, the same list line
  for line.
- **Tests:** full suite over all 75 test files, 1,401 passed, 0 failed.
  - `lib/assistant/records.test.ts` is new, with 18 tests.
  - 19 new tests in `assistant.test.ts` and 1 in `assistant-view.test.ts`.
  - Six existing assertions were updated for the intended changes:
    `review: "all"` is now valid, the help text changed, and the count
    objects include the three new reads.
- **Safety, each covered by a test:**
  - the owner's industry or market never reaches a query unresolved,
    including injection-shaped strings
  - unknown factor keys, ratings, sorts, confidences, categories and
    statuses are refused by the schema before any read
  - memory never enters the routing call and never changes which records
    are loaded or their order
  - `prospect_counts`, zero matches and no-such-value make no model answer
  - the true total is reported when more match than are listed

**Not verified:**
- the new reads against the real database
- the routing prompt against the live model, including whether it maps
  "weak on mobile" or "no clear contact path" to the intended factor and
  rating
- the pages in a browser

**Known limits:**
- `fetchProspectFilterOptions` returns empty lists on a failed read and
  scans at most 2,000 rows. The no-such-value reply says the values "could
  not be read, or none are recorded yet" when both are empty, and a stored
  value only on rows past the first 2,000 would not be offered.
- `fetchProspects`' own priority sort asks for up to 5,000 rows in one
  request, but the API returns at most its per-request maximum (1,000 by
  default). So past that it can rank part of the set. The assistant uses it
  only for review, a single industry or market, and sort. Fixing it belongs
  to Prospect Research (`lib/prospects/load.ts`), which this work does not
  change. The assistant's own two reads refuse a short read (below).
- **Owner decision:** live data stores the industry as both "Law Firms" (14
  prospects) and "law firms" (5). The assistant now treats them as one
  value, but cleaning up the stored spellings is a data decision for the
  owner. Nothing here changes stored data.

### J8 fixes: one value per set of words, and no partial reads (same branch)

Found by review and a live check. Same branch, not committed by this
session, not deployed. No migration, no change to stored data, and
`lib/prospects/load.ts` is unchanged.

**1. Stored spellings of the same words are one value (industry and
market).**
- **Equivalence:** two stored values are the same value when their token
  lists are equal (lower case, punctuation dropped, singular), defined once
  in `sameStoredValue` (`records.ts`). "Law Firms", "law firms" and "Law
  firm" are one; "Henderson" and "Henderson, NV" are not.
- **Matching:** `matchStoredValue` groups the stored values first
  (`groupStoredValues`) and runs the same three steps, in the same order,
  over the groups.
  - One group gives every stored spelling in it plus one label.
  - Several distinct groups still ask which, one label each.
- **Label rule (`storedGroupLabel`):** always a stored spelling, never
  invented:
  1. the spelling most prospects use, when counts are known
  2. then a spelling that begins with a capital letter, over one that does
     not (a capital is never added)
  3. then alphabetical order, ignoring case
  4. then plain character order, so input order never matters
  - Filters have no counts, so they show "Law Firms" by step 2. Counts show
    "Law Firms" by step 1 (14 against 5).
- **ProspectFilter:** `industry` and `market` are now a group (a non-empty
  list of stored spellings plus the label) or null. Every phrase, the
  understood-as label and every reply show the label once.
- **Loading:** a group with one spelling keeps the existing path. Several
  spellings need an "in" filter, so `needsFilteredRead` sends them to the
  filtered read, which uses `.in()` with exactly the stored spellings.
- **Counts:** `prospect_counts` by industry or market merges spellings into
  one line under the label; the total is unchanged. Review status and
  confidence are counted as stored.
- **Replies:** the no-such-value and several-values replies list one label
  per group.

**2. Never count or rank a partial read.**
- **Where they live:** the filtered read and the counting read moved from
  `sources.ts` to `lib/assistant/records-reads.ts`, unchanged in what they
  select, with the client as a parameter so they can be tested.
- **The check:** after the query, if fewer rows came back than the
  database's exact count, each returns TOO_MANY (`readIsComplete`). For the
  filtered read this happens before any filtering, sorting or counting in
  code. The 5,000 bound still applies.
- **No paging:** this change does not page through results.
- **Messages:** both too-many messages no longer state a number. They say
  more saved prospects match than this page can read in one go, that
  nothing was listed (or counted), and to add a filter or open Prospect
  Research.

**Verification:**
- **Typecheck:** clean.
- **Lint:** 0 errors and 297 warnings before and after, the same list line
  for line.
- **Tests:** full suite over all 76 test files, 1,416 passed, 0 failed.
  - `records-reads.test.ts` is new, with 7 tests against a fake query
    builder.
  - `records.test.ts` grew from 18 to 24.
  - `assistant.test.ts` has 2 new end-to-end tests.
- **Covered:**
  - the live case: "law firms", "Law Firms", "law firm" and "LAW FIRMS"
    resolve to one group of two spellings, and 19 prospects in one counts
    line
  - "Henderson" against "Henderson" and "Las Vegas, NV"
  - two genuinely different groups still ask which
  - the filtered read receives both spellings through `.in()`
  - the label shows one name
  - only stored spellings ever reach a query
  - 1,000 rows against a count of 1,200 is TOO_MANY for both reads, and an
    equal count passes
  - a factor-filtered short page is TOO_MANY before any filtering

**Not verified:** against the real database, and in a browser.

**Next:** the owner reviews the branch and commits it; no migration is
needed. After deploy, check on `/intel/ai`:
- a filtered list by industry and market, a minimum score, and a factor
- a count by industry
- a findings filter
- one industry that is not stored, and one market that matches two stored
  values

## J9, deployed (`1ec372f`, see the top of this file): the opening line of a list is written in code

Branch `jarvis/j9-list-header`, now deployed. No migration, no new
dependency.

**The problem:**
- **What happened:** on the previous version, "Show my unreviewed
  prospects with no clear contact path" was routed with no such filter.
  The answer opened "You have 39 unreviewed prospects with no clear contact
  path", but 39 was every unreviewed prospect.
- **Why it can recur:** that phrase now resolves to a factor, but the
  same failure was possible for any condition no parameter expresses.

**1. The opening line of a list answer is written in code.**
- **top_prospects:** `prospectOpeningLine` (`records.ts`) writes it from
  the resolved filter, the true total, the number listed and the sort.
  - **Filters part:** reuses `prospectFilterPhrases`.
  - **Order part:** a new `PROSPECT_ORDER_PHRASES` table, which the
    understood-as label and the data's order text now also derive from, so
    the three cannot disagree.
  - **Exact wording:**
    - "Listed: 5 of 39 saved prospects. Filters: unreviewed, Law Firms,
      Henderson. Order: highest priority first."
    - "Listed: all 5 saved prospects that match. Filters: ... Order: ..."
    - "Listed: the 1 saved prospect that matches. Filters: ... Order: ..."
    - Order is "highest priority first", "highest fit score first",
      "highest opportunity score first" or "most recently researched
      first".
  - **Label change:** the label head for non-priority sorts now reads
    "List prospects, highest fit score first" and so on, from the same
    table.
- **Where it is joined:** the loader returns the line as `header`, and
  `run.ts` joins it as the line, a blank line, then the model's text into
  `reply.answer`.
  - The saved turn (`turnRecord`) and the page's follow-up history both
    read `reply.answer`, so they carry exactly what the owner saw.
  - Links are unchanged.
- **The task:** the model now begins directly with row 1, writes no
  introduction, and does not state the count, the filters or the order.
  The Suggestion may describe the listed prospects only by facts in "data"
  and the filters given there, never by a condition taken from the
  instruction.
- **The check:** a new problem, `list_intro`, refuses any non-blank text
  before the first numbered row (`textBeforeList`), with one retry.
  - An answer with no numbered row at all is refused under the same
    problem, with its own retry wording, because either way the model did
    not start at row 1.
  - The owner is told: "It wrote its own introduction before the numbered
    list, or left the list out, instead of starting at the first row."
- **Length:** re-measured. A complete 10-row list is now 260 words, or 296
  with a Suggestion (it was 315 with the introduction). The cap went from
  max 340 to max 320, target 200.
- **summarize_findings:** with any filter, the answer opens with
  `findingsOpeningLine`, e.g. "Listed: 4 of 9 open findings that match.
  Filters: section Opportunities, status New."
  - All listed: "Listed: all 3 open findings that match." One: "Listed:
    the 1 open finding that matches."
  - It says "findings" instead of "open findings" when a completed or
    dismissed status was asked for.
  - Unfiltered answers are unchanged.
  - There is no introduction check, since this answer is prose. The task
    adds that the set is described only by the filters in "data".

**2. Routing declines a condition it cannot express.**
- **The rule:** `interpret.ts` now says that a list or count limited by a
  condition no parameter expresses is unsupported. It never drops part of
  the request, and never routes as if the condition had been applied.
- **Examples:**
  - not called or emailed: unsupported
  - has a phone number: unsupported
  - added this week, or matches my notes: unsupported
  - a condition that maps to a parameter, such as "no clear contact path",
    is still routed as usual

**3. The unsupported reply.**
- **Unchanged:** it still lists the prospect filters, the counts and the
  findings filters. It is 1,077 characters, under the 4,000-character
  saved reply bound.
- **No new call:** no model call was added.

**Verification:**
- **Typecheck:** clean.
- **Lint:** 0 errors and 297 warnings before and after, the same list line
  for line.
- **Tests:** full suite over all 76 test files, 1,431 passed, 0 failed.
  - New: 7 opening-line tests in `records.test.ts` and 8 in
    `assistant.test.ts`.
  - Updated: existing top_prospects tests now use answers that start at
    row 1, and assertions expect the joined text. Label and order-text
    expectations follow the shared phrases.
- **Covered:**
  - each opening-line case: fewer listed, all listed, exactly one, each
    sort, a grouped industry label, and no filter beyond review status
  - the observed introduction is refused and retried, and row 1 first
    passes
  - no numbered row is refused
  - the joined reply is what is saved and what comes back as history
  - filtered findings get the line and unfiltered findings do not
  - briefing, score explanation, comparison, client summary, outreach and
    inquiry answers are the model's text alone
  - the routing rule's text is in the prompt
  - a declined request gets the unsupported reply with no extra call

**Not verified:**
- against the live model, including whether it now declines "prospects I
  have not called" and starts at row 1 without a retry
- in a browser

**Next:** the owner reviews and commits `jarvis/j9-list-header`, then
deploys. Live checks:
- a top prospects list, which should open with the "Listed:" line and
  start at row 1
- "unreviewed prospects I have not called yet", which should get the
  unsupported reply
- a filtered findings summary

### J9 follow-up: a list is rows and a Suggestion; a decline says why (same branch)

Same branch, not committed by this session, not deployed. No migration.

**1. A prospect list is the numbered rows and an optional Suggestion,
nothing else.**
- **What was observed on localhost:** after five correct rows the model
  added "These five are part of 19 total unreviewed law firm prospects."
  The sentence was true, but it was the model describing the set.
- **The check:** `textOutsideList` (`answer.ts`) replaces the earlier
  before-row-1 check. Every non-blank line must belong either to a numbered
  row or to the single final Suggestion paragraph.
  - **A row:** the numbered line plus the indented or bulleted lines under
    it, with blank lines between allowed.
  - **Stricter than `numberedRows`:** an unindented line under a row counts
    as outside the list here, so a sentence about the set cannot pass as a
    wrapped row. `numberedRows` itself, used for the figure check, is
    unchanged.
  - **The Suggestion:** runs from "Suggestion:" to the end as one paragraph
    (numbered steps inside it are fine). A second paragraph after it is
    extra text, and so is a Suggestion placed before the rows.
- **Refusals:** any other line refuses the answer under the same problem
  (`list_intro`, code unchanged), with one retry. No numbered row at all is
  still refused under it, with its own retry wording.
- **The owner is told:** "It wrote text of its own before, between or after
  the numbered rows, or left the list out, instead of giving only the rows
  and an optional Suggestion."
- **The task:** now says only the numbered rows and an optional Suggestion,
  with no sentence anywhere about how many there are, which filters apply,
  or the order.
- **`MEMORY_RULES`:** for an ordered list a note may now show only in the
  Suggestion paragraph. The prose wording is unchanged.

**2. A declined request says why, briefly, in code.**
- **The reason:** the routing call's unsupported result gains an optional
  `reason` from a fixed enum (`DECLINE_REASONS` in `catalog.ts`):
  `no_matching_filter`, `several_requests`, `changes_something`,
  `memory_change`, `missing_value` and `other`.
- **Out-of-enum values are rejected:** a value outside the enum, or any
  extra key such as free text, fails the schema like every other malformed
  routing reply. It gets the general reply and is logged as
  `interpret_invalid`, as before. I chose rejecting over defaulting so a
  malformed reply stays visible in the log and nothing the model writes is
  repaired. A missing reason is the general one.
- **The reply:** written entirely in code (`declineMessage`): one or two
  short sentences for the reason, then "See What it can do, under the
  Instruction box on the Conversation tab."
- **Nothing else changes:** a declined instruction still loads nothing,
  writes no answer and writes no audit row, because no command reaches the
  gate. A normal decline still writes no log line. The reason code is not
  logged, because no existing log line carries it and the log's `reason`
  field holds failure codes.
- **`UNSUPPORTED_MESSAGE` was removed:** the page's own "What it can do"
  list (`EXAMPLES` plus its paragraph) already covers the filters, the
  counts and the findings filters, and nothing else used it.
- **"What it can do" is now always reachable:** it used to show only for
  an empty new conversation, so after a declined request it was gone. It
  now stays under the Instruction box as a closed section once there are
  turns, and opens as before for an empty conversation.

**Verification:**
- **Typecheck:** clean.
- **Lint:** 0 errors and 297 warnings before and after, the same list line
  for line.
- **Tests:** full suite over all 76 test files, 1,443 passed, 0 failed,
  with 12 new in `assistant.test.ts`.
- **Covered:**
  - the observed answer is refused, with or without blank lines
  - rows plus a Suggestion passes, and rows only passes
  - a sentence between two rows is refused
  - continuation lines pass
  - a prospect with no recorded score passes
  - a second paragraph after the Suggestion is refused
  - the end-to-end retry
  - each decline reason gives its exact reply with one model call, no load,
    no audit row and no log line
  - a missing reason gives the general reply
  - out-of-enum and free-text reasons are rejected and answered with the
    general reply
  - every reply is two or three sentences with no em-dash
  - the routing prompt asks for a code only

**Not verified:** against the live model, and in a browser. That includes
the new closed "What it can do" section.

### J9: the prospect list is written in code; the model writes only its Suggestion (same branch)

Same branch, not committed by this session, not deployed. No migration.

**Why:** observed on localhost, "Show my unreviewed law firms sorted by
opportunity" was refused twice under the text-outside-the-rows check, so
the owner got nothing. Earlier versions of the same answer did four other
things wrong:
- pulled a row out of the list
- shortened a row to "scores above"
- opened with a false description of the set
- appended a sentence restating the total

Every one was the model transcribing a table it should never have been
asked to transcribe.

**What changed:**
- **Rows in code:** `prospectRowsText` (`context.ts`) writes the rows from
  the same rows the data is built from, in the order loaded, with a blank
  line between rows. It uses `displayedPriority`, the research confidence
  label and `laTime`. For example: "1. Smith & Shapiro (smithshapiro.com),
  Henderson, law firms. Fit score 85, opportunity score 85, priority score
  85. Research confidence: High. Last researched Nov 20, 2026, 10:33 PM
  PST."
  - A missing market or industry is left out.
  - A missing score reads "not recorded", and so does the priority score
    when it cannot be computed.
- **The reply:** the opening line, the rows, then the Suggestion when there
  is one. The owner, the saved turn and the follow-up history carry this
  joined text. Links are unchanged.
- **The model writes only the Suggestion:** it receives the same data,
  history, clock and memory block. Its task is one short paragraph that
  begins "Suggestion:", or `{"answer": ""}` for no suggestion.
  - **Schema change:** for this command only, the answer string may be
    empty, the smallest change that allows an explicit "no suggestion".
  - **New check (`notASuggestion`, problem `not_suggestion`):** the text
    must be one paragraph beginning "Suggestion:", with no list item and no
    second paragraph.
  - **Checks that still run against "data":** links, raw field names, the
    greeting and length.
  - **Length cap:** the Suggestion's own cap is target 50 and max 100
    words.
- **The list is never refused because of wording:** one retry. If the
  Suggestion is still refused, or the call fails or runs out of time, the
  reply is still the opening line and the rows, followed by "No suggestion
  could be written for this list." The original reason is logged with the
  existing log line.
- **`MEMORY_RULES`:** adds that when the task asks only for a Suggestion
  (a prospect list), a note may show only in that Suggestion and never
  changes which prospects are listed or their order. The prose rules are
  unchanged.
- **summarize_findings:** unchanged.

**What was removed:**
- the row checks: `incompleteRows`, `numberedRows`, `POINTS_BACK`,
  `everyListedScored`, `textOutsideList`, `NUMBERED_ROW` and
  `CONTINUED_ROW`
- the problem codes `incomplete_row` and `list_intro`
- the failure reasons `answer_incomplete_row` and `answer_list_intro`
- their `ANSWER_REFUSED_BECAUSE` sentences, retry instructions and tests
- the earlier row-length test, now replaced by a Suggestion-length test

No other command used any of them.

**Verification:**
- **Typecheck:** clean.
- **Lint:** 0 errors and 297 warnings before and after, the same list line
  for line.
- **Tests:** full suite over all 76 test files, 1,441 passed, 0 failed.
  The total is lower than before because the row-check tests were removed.
- **Covered:**
  - rows: a full row, a missing market, a missing industry, both missing,
    missing scores with priority not recorded, ten rows, and each sort
    order kept exactly as loaded
  - the joined reply with a Suggestion, with an explicit no suggestion,
    with a Suggestion refused twice, with a model error, and out of time
    (the last three show the list plus the line written in code, with the
    reason logged)
  - a list, an introduction or a second paragraph is refused as a
    Suggestion and retried
  - the saved turn and the follow-up history carry the joined text
  - memory on and off changes only the Suggestion
  - every other command's answer is unchanged

**Not verified:** against the live model, and in a browser.

### J9: comparisons in a prospect list are computed in code and checked (same branch)

Same branch, not committed by this session, not deployed. No migration.

**Why:** observed on localhost for "Show my unreviewed law firms sorted by
opportunity" (5 of 19 listed). The list written in code was correct, but
the Suggestion said Smith & Shapiro had "the highest opportunity score
(85), fit score (85), and priority score (85) among the 19 unreviewed law
firms".
- **Fit was false within the list:** row 4 had fit 88.
- **Priority was unknown beyond the five listed.**
- **Only opportunity held for all 19,** because of the sort.

**1. Comparisons computed in code (`listComparisons`, `context.ts`).**
- **What the data gets:** a `comparisons` block computed from the listed
  rows, with a `meaning` on each part.
  - **Scores:** for fit, opportunity and priority (via
    `displayedPriority`), the highest and lowest value with every listed
    prospect that has it, ties included. A prospect with no value is left
    out and named under `notRecorded`.
  - **Research dates:** the most and least recently researched.
  - **Scope:** "These comparisons cover only the 5 listed prospects, not
    the other 14 that match. Nothing else is known about the prospects that
    are not listed." Then, only when true, what also holds for every match.
    - **All listed:** "Every matching prospect is listed, so these
      comparisons hold for all N of them."
    - **Otherwise:** only the sort's guarantee for the first listed
      prospect, e.g. "Smith & Shapiro has the highest opportunity score of
      all 19 matching prospects, because the list is sorted that way."
      There is none when that prospect has no value for the sorted score.
- **The check's facts:** the same function returns them, so the data and
  the check cannot disagree.

**2. Rules.** The top_prospects task now says a highest, lowest, most or
least statement may only repeat a comparison under `comparisons`, with its
scope. It never says anything about prospects that are not listed, never
uses the total as the scope unless `comparisons.scope.alsoTrueForEveryMatch`
says so, and states a tie as a tie.

**3. The check (`checkListSuperlatives`, `comparison.ts`, problem
`unsupported_superlative`).** It runs on the Suggestion only, with one retry
naming the claims.

What it catches:
- **The claim:** a superlative word (highest, lowest, best, worst,
  strongest, weakest, greatest, largest, smallest) claims every score named
  after it in the same clause.
  - "Fit score" and "opportunity score" need the word "score".
  - "Priority" alone counts right after the superlative ("highest
    priority").
- **The clause ends at:** the next superlative, a contrast or comparison
  word (while, whereas, but, although, though, than, however), ";" or ":",
  or another listed prospect named after the word.
- **The subject:** the listed prospect named nearest before the word, else
  nearest after. A name matches by full name or by its first two words.
- **Refused when the subject:**
  - does not hold that extreme among the listed rows
  - has no recorded value for that score
  - holds it in a tie while the sentence says "the only", "alone",
    "solely", "uniquely", "outright", "no other" or "sole"
- **The tie rule:** a tie counts as holding the extreme unless the wording
  excludes the others.
- **Refused for scope:** a claim read as covering every matching prospect,
  when the data does not grant it for that score and direction. The scope
  is read from the claim's own stretch of the sentence. Read as every
  matching prospect:
  - the total number, when more match than are listed ("among the 19", "of
    all nineteen")
  - "of all", "among all" or "across all", unless followed by the listed
    count or by listed, shown, these or here
  - "of your" or "among your"
  - "overall"
- **What is granted:** a full-set scope only when every match is listed,
  or for the "highest" the sort guarantees.
- **Denied claims** ("does not have the highest") are skipped.

What it does not catch (the rule covers these):
- **Unnamed subjects:** "the highest fit score is 85" is checked for scope
  but not for who holds it.
- **Shortened names:** names shortened to one word, or otherwise
  paraphrased.
- **Research dates:** most or least recently researched claims.
- **Other wording:** "top", "leads", "first in", ordinal claims ("second
  highest"), and "best fit" without "score".
- **Unstated scope:** a claim about unlisted prospects that names no scope
  ("nobody else comes close").
- **Values:** a wrong figure in parentheses next to a correct superlative.
- **Distant subjects:** a subject named in an earlier sentence ("It has
  the highest fit score").

**Unchanged:**
- **compare_prospects and explain_score:** `checkAbsoluteClaims` and
  `ClaimFacts` are unchanged, and their existing tests pass as they were.
  They verify "all/every factor" claims, which do not fit this, so I reused
  the sentence splitter and the negation pattern instead.
- **Never owner-facing:** `answer_unsupported_superlative` is log-only. It
  is excluded from `AnswerRefusal`, so it has no owner sentence, because a
  refused Suggestion falls back to the list with "No suggestion could be
  written for this list."

**Verification:**
- **Typecheck:** clean.
- **Lint:** 0 errors and 297 warnings before and after, the same list line
  for line.
- **Tests:** full suite over all 76 test files, 1,453 passed, 0 failed,
  with 12 new tests.
- **Covered:**
  - the observed Suggestion is refused for the false fit claim and for
    using 19 as the scope for fit and priority
  - "the highest opportunity score of all 19" passes under the opportunity
    sort and is refused under the priority sort
  - a correct claim scoped to the listed five passes, a tie stated as a tie
    passes, and a tie claimed as "alone" is refused
  - a full-set scope passes when every match is listed
  - a prospect with no recorded score is never named highest or lowest
  - scope is read per claim
  - denied claims, comparatives and "best fit" are not checked
  - the comparisons block for ties, missing scores, one row, ten rows and
    each sort
  - a plain-words Suggestion using the comparisons passes every check,
    including raw field names
  - the observed Suggestion end to end: retried, and when refused twice the
    list still comes back with the line written in code and the reason
    logged
  - compare_prospects and explain_score are untouched

**Not verified:** against the live model, and in a browser.

### J9: the comparisons are written in code; the Suggestion makes none (same branch)

Same branch, not committed by this session, not deployed. No migration.

**The finding:** `checkListSuperlatives` was run against eleven Suggestions
for the live list. That list was 5 of 19 law firms, sorted by opportunity:
- fits 85, 78, 85, 88, 80
- opportunities 85, 75, 68, 58, 48
- priorities 85, 77, 78, 76, 67

It correctly refused three wrong Suggestions, and wrongly refused six of
the eight correct ones, including:
- "It has the highest opportunity score of all 19 matching prospects (85)
  and, among the five listed, the highest priority score (85)." The first
  claim's "all 19" was read into the second claim's scope.
- "Of your five listed law firms, Smith & Shapiro has the highest priority
  score (85)." "of your" was read as full-set scope.
- "Among the 5 listed it has the highest priority score, and Clear Counsel
  Law Group has the highest fit score." The first claim's subject was
  taken to be the later name.

On the live model the Suggestion was refused twice, so the owner got "No
suggestion could be written for this list." Working out scope and subject
in free prose is not reliable, so the check is gone.

**What changed:**
- **The comparisons line, written in code (`prospectComparisonsLine`,
  `context.ts`):** built from `listComparisons`, it sits after the rows and
  before the Suggestion.
  - **More match than are listed:** "Among the 5 listed: highest fit
    score, Clear Counsel Law Group (88); highest opportunity score, Smith &
    Shapiro (85); highest priority score, Smith & Shapiro (85)."
  - **When the sort guarantees it:** "Of all 19 that match, Smith & Shapiro
    has the highest opportunity score." This is for the fit, opportunity or
    priority sort only. It is not shown for the last-researched sort, or
    when the first listed prospect has no value for the sorted score.
  - **Every match listed:** "Among all 5 that match: ..." with no second
    sentence.
  - **Ties** name every holder joined with "and". A score no listed
    prospect has recorded is left out. One listed prospect, or no recorded
    score at all, gives no line.
- **The joined reply:** the line is part of what the owner sees, the saved
  turn and the follow-up history. The comparisons block stays in "data",
  now marked "already written for the owner above your text: do not state
  them".
- **The Suggestion makes no comparison claims:** the task now says the
  comparisons are already written above. It gives no highest, lowest, most,
  least, best, worst or top claim, and says nothing about unlisted
  prospects. It says which listed prospect to open first and why, citing
  that prospect's own figures and, where it applies, that it fits a saved
  note.
- **Banned words (`COMPARISON_WORDS`):** refused as whole words in any
  case: highest, lowest, best, worst, strongest, weakest, greatest,
  largest, smallest, biggest, top, leading, tops, most, maximum, unmatched,
  unrivalled and unrivaled. The retry names the words found.
  - **Left out of the starting list:** each would refuse ordinary correct
    sentences here.
    - "leads": the dashboard calls prospects leads.
    - "least": "at least 85" restates a minimum fit filter.
    - "minimum": the filter is a minimum fit or opportunity score.
  - **No rescue:** no context parsing rescues any word.
- **Numbers (`unlistedNumbers`):** every number in the Suggestion must
  appear in the listed rows as shown (a score, a priority score, a date or
  time part), or be the listed count or the total. Anything else is
  refused.
- **The fallback stays:** one retry. A twice-refused Suggestion returns
  the list and the comparisons line, followed by "No suggestion could be
  written for this list." The reason (`answer_comparison_word` or
  `answer_unlisted_number`) is logged. Both reasons are log-only, with no
  owner sentence.

**What was removed:**
- `checkListSuperlatives` and its helpers and constants: `namedRows`,
  `fullSetScope`, `SUPERLATIVE`, `LOW_WORDS`, `METRIC`, `CLAUSE_END`,
  `EXCLUSIVE`, `COUNT_WORDS` and `escapeForRegExp`
- the `ListFacts` and `ListMetric` exports (`ListMetric` is now a local
  type in `context.ts`)
- `listFacts` on `Loaded`
- the `unsupported_superlative` problem, the
  `answer_unsupported_superlative` reason, its retry instruction and its
  tests

`comparison.ts` is back to what it was before the superlative check.
`checkAbsoluteClaims`, `ClaimFacts`, `sentences` and `NEGATED_BEFORE` are
unchanged.

**What is not covered:**
- **Numbers are not bound to prospects:** the number check passes a
  figure shown for one prospect even when it is written for another.
- **Number words:** numbers written as words ("eighty-five") are not
  checked.
- **Paraphrased comparisons:** a comparison that uses none of the banned
  words ("nobody else comes close", "ahead of the rest", "the clear pick")
  is covered only by the rule.
- **The three left-out words:** "leads", "least" and "minimum" are covered
  only by the rule.

**Verification:**
- **Typecheck:** clean.
- **Lint:** 0 errors and 297 warnings before and after, with the same hash
  of the sorted warning lines.
- **Tests:** full suite over all 76 test files, 1,458 passed, 0 failed.
- **Covered:**
  - the comparisons line for the live list under each sort, every match
    listed, ties (including a rounded priority tie), a missing score on the
    first listed prospect, a score nobody recorded, one row and ten rows
  - a plain Suggestion with listed numbers passes, while the old correct
    sentences that used "highest" are now refused as comparison words
  - each banned word is refused and named in the retry
  - an unlisted number is refused, and listed numbers, the count and the
    total pass
  - the twice-refused fallback for both reasons
  - the saved turn and history carry the comparisons line
  - compare_prospects, explain_score and the other commands are unchanged

**Not verified:** against the live model, and in a browser.

## O1, committed (`229adbd`), not deployed: usage tracking and budgets

Branch `oldin/o1-usage-budgets`. The first version is commit `229adbd`; the
revision below (a reservation per model call, from review) is commit
`c596900`. Migration `0040` is now applied to production (the owner's
report, 2026-12-15) and is not changed again: the Usage tab rework below
needed no schema change and adds no migration. The tab rework is on the
same branch, not committed and not deployed. No new dependency.

**Goal:** reliable usage accounting and spending limits, enforced by code
outside the model, before any multi-command work is built on top. OLDIN
proposes; independent application code decides. The model has no path to a
limit, a price or a cap.

### What was built

- **Usage captured** (`lib/assistant/model.ts`): every call returns its
  attempts. An answered attempt reports the provider's input, output, cache
  read and cache creation tokens and the model name it reported. An attempt
  that may have reached the provider without usage coming back (a timeout,
  an abort, a connection error, any error status, a response with no usage)
  is unaccounted and counted at the worst case of the attempt that was
  sent (its prompt at the ratio, plus the output cap), never zero. Only an
  attempt known not to have been sent (no API key, refused by a cap or by
  the budget) counts nothing. `lib/briefing/model.ts` and every other client are
  unchanged.
- **Hard caps in code** (`ASSISTANT_CAPS` in `run.ts`, from `usage.ts`),
  one budget object per request, passed to every model call:
  - model calls: 3 (one routing call, an answer and its one retry: what the
    pipeline needs today). A call past it is refused, not sent, with "OLDIN
    reached its limit of 3 model calls..." and the log reason
    `model_call_cap`.
  - attempts per call: 2 (the first and one retry of a temporary failure).
  - operations per request: 1, enforced (`operation_cap`), so the
    orchestration work has a counter to raise deliberately.
  - execution time: the existing 165 second `REQUEST_DEADLINE_MS`, the
    single source.
  - input per attempt: the hard bound below. A prompt longer than it is
    refused before sending (`model_input_cap`).
  - no retry beyond the one each check already allows.
- **Money** (`lib/budget/money.ts`): integer micro-dollars. Products are
  formed in BigInt and rounded up to a whole micro-dollar per category;
  sums are of whole numbers, so there is no drift. Prices are per model
  name, in micro-dollars per million tokens, each with when and by whom it
  was set. None are shipped, and none are hard-coded. A cache category with
  no price of its own is priced at that model's input price (the
  conservative choice, in the code and here).
- **Limits:** per request, per day and per month (Los Angeles day and
  month), each optional, none shipped.
- **Opening a request** (`open_assistant_usage`): after authorize, the
  switches and the rate limit, before the routing call, the request's row
  is created, so every request is recorded. Opening reserves nothing. It
  fails closed as before: not set up, settings unreadable, usage
  unreadable.
- **A reservation per model call** (`reserve_assistant_call`, from the
  model-call wrapper in `run.ts`): immediately before each call, from the
  exact system prompt and user message about to be sent. The call's worst
  case is their character count at the ratio plus the framing allowance,
  plus the output cap, times the 2 attempts one call may make. Under one
  advisory lock the function abandons stale requests, reads the limits and
  prices, and computes the request's committed amount: the estimated cost
  of what it has used so far (provider-reported tokens by category at the
  reported model's price, or the requested model's when that has none, and
  unaccounted attempts with their estimate) plus the next call's worst
  case. It refuses with the limit's code when that passes the per request
  limit, or, added to every other request's committed amount for the same
  day or month, the daily or monthly limit. Otherwise it stores the
  used-so-far figures and the committed amount on the row and the call is
  sent. A limit with no price refuses with `price_missing`. A settled,
  abandoned, confirm-click or unknown row is refused and nothing changes
  (the request stops as "usage could not be recorded"). A row with no
  estimate still counts against a limit set later, at the current price.
- **A refusal part way through** (the routing call ran, the answering call
  would pass a limit) refuses the request with the limit's message and
  settles the row with what was really used. Nothing after it runs: a
  prospect list is not shown either.
- **Settlement on every exit** (`settle_assistant_usage`, from a `finally`
  in `handleAssistantRequest`): refusals, model errors and timeouts
  included. Provider-reported tokens and their estimated cost, and the
  unaccounted attempts and their conservative estimate, are stored apart;
  enforcement uses their sum. Settled once: a second settle changes
  nothing. A failed settle is logged (`usage_settle_failed`) and the reply
  is unchanged; the reservation is then abandoned and keeps counting.
- **Abandon bound:** 600 seconds (10 minutes), well past the page's 180
  second maximum, so a running request is never abandoned. A running or
  abandoned request counts at its stored committed amount (used so far
  plus the call in flight).
- **Day and month:** a request belongs to the Los Angeles day and month it
  was opened in, for every call it reserves, for settling, abandoning and
  summarising. A call after midnight does not move it.
- **Confirm clicks** (research, remember) make no model call. They are
  recorded with zero calls, reserve nothing and are never refused for
  money.
- **Fail closed, each with its own message:** usage tracking not set up
  (0040 missing), usage not recordable, the limits and prices unreadable,
  and a dollar limit set with no price for the model in use. A request over
  the per request limit says it reached the limit and how many model calls
  it had made; over the daily or monthly limit it says the next call could
  go over that limit. Each says the limit is changed on the Usage tab.
  These refusals are not saved as conversation turns. The fail-closed
  messages are unchanged from `229adbd`.
- **Budget refusals in Activity:** each refusal for money writes one audit
  row: tool the command code, or `budget:spending` before the command is
  known; class `none`, phase `read`, outcome `denied`, reason
  `request_limit`, `day_limit`, `month_limit` or `price_missing`. These
  codes fit the existing 0037 to 0039 checks, so no check was widened; the
  proof row confirms it. Activity reads "Spending limit: Refused: the daily
  limit would be exceeded". No amount in the row. If the row cannot be
  written the request is still refused with the same message.
- **Usage tab** (sixth tab, `?view=usage`): today and this month as plain
  figures (requests, model calls, provider-reported tokens, estimated cost
  or "not estimated"), the requests still running with the model calls
  they have reserved and their committed amount, abandoned requests, each
  limit with how much is used, the prices per model (the one in use and
  any the provider reported), how each call is reserved, one line with the
  largest single call at the current prices (or that it cannot be shown
  with no price), and the scope line. No line states a per request worst
  case. The
  owner sets or clears each price and limit there through the page's own
  server action behind `requireIntelUser`, validated with bounds ($0 to
  $1,000 per million tokens; more than $0 to $10,000 for a limit) in code
  and again in the database. Each change and its audit row are written in
  one transaction (`set_assistant_budget`). Activity labels them ("Daily
  spending limit (Usage tab): Set"). No amount is written into the audit
  row.
- **Name:** the page heading, its title and the Intel navigation label
  read OLDIN; the page intro names it.

### Revision from review: a reservation per model call (not committed)

**The finding.** The first version reserved each request's theoretical
maximum before anything ran: 3 calls x 2 attempts x an 82,268 token input
bound, about $1.57 at $3 and $15 per million, against real use of a few
thousand tokens. So a per request limit refused every request or none, a
$5 daily limit started refusing once about $3.43 was really spent, and
raising the operations cap would have multiplied the reservation. The
unit was wrong.

**What changed.**
- Opening a request records its row and reserves nothing.
- Each model call is reserved immediately before it is sent, from its
  exact prompt: used so far plus that call's worst case, under the
  advisory lock, checked against all three limits (above).
- An unaccounted attempt is estimated from the prompt that was sent, not
  the hard bound.
- A refusal part way through refuses the request, settles what was used
  and runs nothing more.
- Budget refusals write an audit row and show in Activity.
- The per request message says how many model calls the request had made.
- The Usage tab shows the running requests and their reserved calls, and
  the largest single call at the current prices; the per request worst
  case line is gone.
- The rule lives in `lib/budget` (`decideCall`, the in-memory store) and in
  `reserve_assistant_call`; a shared case table keeps them in step.
- Removed: `reserve_assistant_usage`, `requestWorstCase`,
  `decideReservation`, `RequestBudget.inputFits`, the "each request
  reserves up to" line, and the tests of the per request worst case
  (listed in the report). The largest-prompt test is kept.
- Caps unchanged: 3 model calls, 2 attempts per call, 1 operation, the 165
  second deadline, the 82,268 token hard bound, 1,024 output tokens.

### Usage tab rework, from the owner's first use (not committed)

**The finding.** The tab was busy and confusing: the owner typed a limit
into the wrong row (three identical rows, each with an input always
showing); the confirmation printed at the foot of the page; amounts showed
six decimals ("$0.008799"); "plus 1 request not estimated" needed
explaining; and two paragraphs of mechanics sat mid-page. Presentation
only: the rules that enforce limits, the server action, its validation,
bounds and audit rows are unchanged.

**What the tab shows now, top to bottom.**
- The scope sentence.
- One summary table: Today and This month as rows; requests, model calls,
  input tokens, output tokens and estimated cost as columns. "Requests"
  carries "N refused for a limit" when there are any. One caption says the
  tokens are provider-reported. Below md each row stacks into labelled
  pairs (no sideways scroll). Short notes only when they apply: requests
  recorded before a price was set, attempts with no usage reported,
  requests never finished, cache tokens.
- One line for requests in flight, only when there are any.
- Spending limits as one table: name, set to (or "Not set"), used ("$0.11
  of $5.00", "$0.35 so far" with no limit, "Applies to each request" for
  the per request limit), and Change or Set, plus Clear when set. The
  field appears only after Change or Set, in that row, with Save and
  Cancel; opening another row closes the first; Escape cancels; focus goes
  into the field and back to the action. The result of a change shows in
  the row it changed and is announced from one polite live region.
- Prices, one line per model ("claude-sonnet-4-6: $3.00 input and $15.00
  output per million tokens. Set Dec 15, 2026."), with Change or Set
  opening the four fields in place. Save sends only the fields that
  changed, one call each to the existing one-field action.
- "How limits work", closed: six short sentences (reserved before each
  call, a call over a limit is not sent, a request settles to reported
  tokens, the 10 minute abandon rule, the largest single call at the
  current prices and the smallest per request limit that never refuses a
  first call, changes recorded in Activity).

**Money display.** `formatMoney` in `lib/budget/money.ts`: two decimals
from ten cents up, four below, "$0.00" for zero, rounded half up, and
"under $0.0001" rather than "$0.0000" for a tiny amount. The exact figure
is in a title attribute. Stored values and arithmetic stay integer
micro-dollars; inputs accept dollars as before.

**Requests recorded before a price was set.** For display only, a row with
no stored estimate is shown at the current price for its model (else the
model OLDIN uses), by the rule the limits already apply to such rows
(`displayEstimate` in `lib/assistant/usage.ts`). The page reads those rows
directly (this month, at most 1,000). With no usable price at all, cost
cells read "No price set". The "not estimated" texts are gone.

**The refused request count.** Investigated: a request refused for a
limit opens its row before any call and settles it on exit (zero calls),
and `assistant_usage_totals` counts every row, so the totals did include
it. The tab did not move because it is the server's render of the page,
and the Conversation tab refreshed that render only after a "remember".
Fixed: every reply now refreshes the page's render (the view does not
switch). Refusals are counted from their audit rows (outcome denied, class
none, reason one of the four budget codes, created since Los Angeles
midnight of the day or the month); a refusal whose audit row could not be
written is not in that count. No schema change.

**Verified (simulated and in a browser, not against a database).**
- Unit tests: the formatter at zero, below ten cents, at ten cents, above
  a dollar and large values; the display estimate and its note; the
  refused count, including a refused request raising the totals from 2 to
  3 in the in-memory store with exactly one audit row; the edit state
  (one row open, the result in its row, Clear on another row, the price
  fields sent); local midnight across daylight saving.
- Full run: 1,588 tests across 78 files, all pass. tsc clean. Lint 0
  errors and 297 warnings, before and after. `pnpm build` succeeds.
- Browser: Chrome at 1440 and 390 px on a temporary unauthenticated route
  with made-up data (deleted afterwards): no horizontal overflow, with
  rows and the price fields open too; one input at a time; focus moves
  into the field and back to the action on Escape; the disclosure opens
  by keyboard; nothing below 14px; the no-price state. Save was never
  clicked, so a confirmation in its row was checked by unit tests only.

**Not verified.** The signed-in tab against real data; a real save and its
in-row confirmation in a browser; the two new reads (rows with no stored
estimate, the refusal counts) against Supabase.

### Scope of the limits

The limits cover the estimated spending of OLDIN's own model calls. They
are not a limit on the Anthropic account, and they do not cover the daily
briefing, outreach drafting, report analysis, the public site chat or any
other service, which use their own clients and are not counted. The Usage
tab says this in one line.

### The retry approach

The installed SDK (`@anthropic-ai/sdk` 0.104.2) does not report how many
attempts it made for a call: the retry count is only in a request header
and its logger. So OLDIN's client sets the SDK's retries to 0 and makes the
one retry in its own code, where each attempt is observed. Same rule as the
SDK (a connection error or timeout, 408, 409, 429, 5xx, or what
`x-should-retry` says), the wait a `retry-after` header asks for or about
half a second, inside the same per-call time limit and abort signal; no
retry is started with under 2 seconds left. The owner sees the same
behaviour. The worst case counts two attempts per call.

### The worst case of one call and the token ratio

- One stated ratio, `TOKENS_PER_CHAR = 1`. Basis: Anthropic's
  documentation puts a token at about 3.5 characters of English; these
  prompts are English prose and JSON, so this is a margin of more than
  three times. Text in some other scripts, or emoji, can take more than one
  token per character, so a prompt made mostly of such text could exceed
  the estimate. The settled amount is always what the provider reports.
- Each call is reserved from its real prompt: (characters x 1 + 100
  framing) input tokens and 1,024 output tokens, times 2 attempts.
- The hard bound on one attempt is still built from the real constants:
  the longest system prompt, a retry allowance and the longest user message
  (`CONTEXT_MAX_CHARS`, `INSTRUCTION_MAX`, the history and memory bounds,
  the longest task and the time), with text that may be JSON-escaped at
  twice its length. Today 82,168 characters, so 82,268 input tokens. A
  prompt over it is refused before sending. A test builds the largest real
  prompts (routing with the most turns, and every answering command with
  the largest data, turns, memory and a retry) and checks each fits.
- The largest single call: 2 x (82,268 input + 1,024 output) tokens. At
  example prices of $3 and $15 per million (an example, not a price set
  anywhere) that is $0.524328. The Usage tab shows it at the owner's
  prices: a per request limit at least that large never refuses a request
  at its first call.
- A typical request, measured on the test fixture (a briefing summary): a
  routing prompt of 11,893 tokens and an answering prompt of 21,591 tokens
  at the ratio. At the example prices the first reservation is $0.102078
  and the second (the routing call's reported usage plus the answer's worst
  case) at most about $0.16, against $1.572984 for every request under the
  first version. It settles at what the provider reports.

### Schema (0040)

- `assistant_usage`: one row per request (owner, command code, state,
  Los Angeles day and month, model and reported model, calls, attempts,
  the worst case of the call reserved last and the committed amount,
  reported tokens in four categories and their estimate (running figures
  while it runs, final once settled), unaccounted attempts, tokens and
  estimate, settled estimate, the prices used, created and settled). No
  instruction, answer or record text. The columns are the same 26 as in
  `229adbd`.
- `assistant_model_prices`: prices per model name.
- `assistant_settings`: three limit columns.
- Functions: `assistant_usage_day`, `assistant_price_cost`,
  `open_assistant_usage`, `reserve_assistant_call`,
  `settle_assistant_usage`, `set_assistant_budget`,
  `assistant_usage_totals` (now with `outstandingCalls`). The per request
  `reserve_assistant_usage` of `229adbd` is gone; the proof row checks it
  does not exist. RLS on, one
  service_role policy each, explicit grants, anon revoked, every function
  executable by service_role only, re-runnable, and a final proof SELECT
  over every table, column, check, index, function and privilege.

### Go-live order

Review `0040`, apply it in the Supabase SQL editor, check every column of
the proof row, then deploy. 0040 must be applied before this code is
deployed: without it OLDIN refuses every request with "Usage tracking is
not set up on this server yet". Then set the model's prices on the Usage
tab before any limit.

### Verified

**Against a simulated store, in the unit tests** (not database
verification): `lib/budget/budget.test.ts`, `lib/assistant/usage.test.ts`,
and the "usage" block of `lib/assistant/assistant.test.ts`, using the
in-memory store `lib/budget/memory-store.ts`:
- a typical request (a routing call and one answering call) reserves its
  routing call alone, then the routing call's reported usage plus the
  answer's worst case, both well under a 25 cent per request limit, and
  settles at the reported usage
- the per request, daily and monthly limits refuse at the first call and
  at a later call; a refusal after the routing call settles the routing
  call's real usage and runs nothing else; a prospect list is refused too
- an unaccounted attempt is estimated from the prompt that was sent
- two requests at once under one daily limit: the second is refused at its
  first call while the first is in flight, and the first finishes; in the
  store, two calls at once over a limit: exactly one, and both without the
  lock
- a second call on the same request counts what the first used, not its
  own earlier reservation; the used-so-far figures are on the row and the
  totals read them
- every fail-closed message unchanged, at open and at a later call
- the model's reply, a memory note, loaded data and request fields cannot
  change a limit, a price or a cap; the pipeline is given open, reserve
  call and settle only
- budget refusals write their audit row with the right codes, and a failed
  audit write still refuses with the same message; Activity reads them in
  plain words
- all 16 commands, through the rest of the file, with no limit set
- the 28 cases of the shared case table (`lib/budget/call-cases.json`)
- micro-dollars over a million rows, day and month boundaries, the
  largest real prompts under the hard bound, the import boundary

**Against a real local PostgreSQL 16.10** (`scripts/dev/usage-budget-pg-check.sh`,
189 checks, all passed): a throwaway cluster created with `initdb` in a
temporary directory, listening on a Unix socket only, with the
scaffolding in `scripts/dev/usage-budget-pg-scaffold.sql`, 0037 to 0040
applied in order, the case runner `scripts/dev/usage-budget-pg-cases.sql`,
and the cluster deleted at the end. Never Supabase, never `.env.local`.
- the proof row on a first apply, every column, and on a second apply the
  same row (60 columns)
- two connections reserving a call at the same moment under a daily limit
  only one fits: exactly one allowed in 40 of 40 trials; with the lock
  removed (a copy of the function with a pause between read and write)
  both allowed in 5 of 5
- the lock is held inside the transaction and gone after commit; a second
  call reservation waits on it until the first commits
- a second call on the same request: allowed when used so far plus its
  worst case fits the per request limit exactly, refused one over, and the
  refusal changes nothing
- the used-so-far figures a reservation writes are what the totals read
  and what another request's later reservation counts
- a reservation against a settled row, an abandoned row, a confirm click's
  row or an unknown id is refused and changes nothing
- settle after a mid-request refusal records the routing call's real usage
  once; a second settle changes nothing
- the 28 shared cases against the real function agree with the in-memory
  store
- opening records the row and reserves nothing, and is never refused by a
  limit; an open that fails leaves nothing, and its abandon step rolls
  back; a settings row that cannot be read refuses open and the call
- an abandoned request counts at its committed amount and is never
  settled
- settle is idempotent; a setting change and its audit row commit
  together; money rounding and the Los Angeles day boundaries as before
- anon and authenticated cannot execute any function or write either
  table; service_role can open, reserve a call, change a setting with its
  audit row and read the totals
- a budget refusal's audit row fits the existing checks, with and without
  a command code, and an amount cannot be written as a reason

**Also:** typecheck clean; lint 0 errors and 297 warnings after (the same
count as `229adbd`, measured in the previous session, not re-measured
before this revision); 1,575 tests passed and 0 failed across 78 files;
`pnpm build` succeeded.

### Not verified

- Against the live provider: the token counts, the cache categories and
  the model name are read from the SDK's types and a stubbed response, not
  a live call.
- In a browser: the Usage tab, its forms and the Activity labels.
- On Supabase itself: the RPC error codes the store maps to "not set up"
  and "settings unreadable" (PostgREST's PGRST202 and the function's
  `settings_row_missing`) are from the existing pattern, not observed.
- The real tokenizer: the ratio is a stated estimate, not measured.
- The typical request figures come from the test fixture's prompts, not
  from a request against real data.

### Limitations

- Only OLDIN's own calls are tracked. The daily briefing, outreach
  drafting, report analysis and the public site chat use their own clients
  and are not counted.
- The limits cover estimated OLDIN spending only; they are not a limit on
  the Anthropic account.
- The estimate is only as good as the prices the owner sets.
- Text that tokenizes at more than one token per character (some scripts,
  emoji) could make a reservation smaller than the real use; the settled
  amount is still exact from the provider.
- The limits are global to OLDIN, not per owner; each row records its
  owner.
- A running request keeps its last call's worst case in its committed
  amount until its next reservation or its settle, so between calls it is
  counted a little high, never low.
- "Model calls reserved" on the Usage tab counts every call a running
  request has reserved, not only the one in flight.

### Reusable core

`lib/budget/` is self-contained: `money.ts` (micro-dollar arithmetic),
`period.ts` (day and month in a given time zone), `usage.ts` (caps, the
worst case of one call, the per-call rule with its running figures and
the three limit checks, the price_missing rule, settle pricing, usage
types, the store interface and the bounded change schema),
`memory-store.ts` (an in-memory store with the same rules as the
database functions, abandon handling and period attribution included)
and `call-cases.json` (the shared case table both the unit tests and the
PostgreSQL check run). It imports only its own files and
zod; the time zone, the model name and every bound are passed in.
`lib/budget/budget.test.ts` fails if it imports any business directory.
The Vizantir wiring stays outside it: `lib/assistant/usage.ts` (bounds
from the assistant's constants, Los Angeles, messages, the Usage tab),
`usage-store.ts` (Supabase), `model.ts`, the page and its server action.

Pieces already close to generic, described only (nothing was refactored):
- **The policy gate** (`lib/assistant/policy.ts`): deny by default, action
  classes and the switch combination are generic. Tied to Vizantir by the
  registry keyed on this catalog's command names, and by the environment
  variable names.
- **The audit entry format** (`formatAuditEntry` and the
  `assistant_audit` checks): codes only, append-only. Tied to Vizantir by
  the table name, the tool vocabulary (catalog commands, `switch:`,
  `memory:`, `budget:`) and the Activity labels in `controls.ts`.
- **Signed confirmations** (`research-store.ts` signer,
  `confirmationPayload`, `memoryConfirmationPayload`): an HMAC over the
  owner, the exact payload, a one-time id and the time. Tied to Vizantir by
  the research request and memory payload shapes and the secret's
  environment variable.

## Limits of slice 1, stated plainly

- The switches are environment variables. On Vercel a change needs a
  redeploy to take effect, so this is a real switch but not an instant one.
  (Slice 2 adds the instant, stored switch.)
- The switches gate the assistant only. A run already queued is still
  claimed by the runner. (Slice 2: turning research requests off cancels
  the assistant's waiting runs instead; the claim path is unchanged.)
- The audit line goes to the server log, which Vercel does not keep for long.
  (Slice 2 adds the durable table and the activity view. It has no
  retention limit yet; it grows by a few rows per instruction.)
- No per-run cost tracking or budget beyond the existing caps (30
  instructions an hour, 3 research requests a day, bounded context and
  answer length, one retry). (O1 adds usage tracking and owner-set
  spending limits for OLDIN's own model calls.)
- Conversation context comes from the browser. That is safe (it grants
  nothing) but it is not saved history.

## Next, in order

1. O1 go-live, in this order: review `0040`, apply it in the Supabase SQL
   editor, check every column of its proof row, then commit and deploy
   `oldin/o1-usage-budgets`. Deploying first makes OLDIN refuse every
   request ("usage tracking is not set up") until `0040` is applied. Then
   set the prices for `claude-sonnet-4-6` on the Usage tab before setting
   any limit, and check one request appears under Usage.
2. Next milestone: multi-command orchestration, built on this budget. It
   raises `ASSISTANT_MAX_OPERATIONS` and `ASSISTANT_MAX_MODEL_CALLS`
   deliberately. Each call reserves only itself from its own prompt, so
   raising the caps does not multiply any reservation.
3. Owner exercises the research requests switch, cancel-on-off with a real
   waiting run, and a research request confirmed from a conversation.
4. Latest against earlier evidence after a research rerun, since it affects
   score explanations.

## Owner decisions waiting

- Care tiers: CLAUDE.md's client onboarding section says `care_tier` is a
  check constraint allowing only `essential` or `care`. The code also
  handles `growth` (`CareTier` in `lib/reports/generate.ts`, labelled
  "Growth" on the client page and in `client_summary`). Either the
  constraint was widened and CLAUDE.md is out of date, or the code allows a
  value the database refuses. Worth checking the live constraint
  (`pg_get_constraintdef` as CLAUDE.md shows) before deciding which to
  change. CLAUDE.md's onboarding section is not changed.
- Whether Search Console query text may ever be shown. `client_summary`
  (built in J5) sends counts only.
- GitHub: this session could read the repository but not push. Installing the
  Claude GitHub App on the repository would let a session push a branch.
- Whether to fix the Gmail timing test.
