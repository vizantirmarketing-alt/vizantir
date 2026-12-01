# Vizantir AI: progress handoff

The working handoff for the assistant expansion at `/intel/ai`. Read this
first in a new session, then `CLAUDE.md`. The code is the source of truth; if
this file and the code disagree, the code is right and this file gets fixed.

Keep business records (prospect names, drafts, inquiry details) out of this
file. The repository is public.

## Deployed, 2026-11-28

`main` is at `a148676`, deployed to production on 2026-11-28; the Vercel
build passed. It carries slice 1, slice 1b, the three fixes below and
slice 2.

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

## Slice 3, implemented, not deployed: more read-only tools

Branch `jarvis/j3-read-tools`, from `main` at `a148676`. Uncommitted. No
migration, no new dependency, no new secret.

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

### Client Intel summary: investigated, not built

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
  answer length, one retry).
- Conversation context comes from the browser. That is safe (it grants
  nothing) but it is not saved history.

## Next, in order

1. Owner exercises the research requests switch, cancel-on-off with a real
   waiting run, and a research request confirmed from a conversation.
2. Owner reviews slice 3 and checks it in a browser; then merge and deploy
   (no migration).
3. `client_summary`, as investigated above, after the owner's go-ahead.
4. J3: saved conversations and owner-controlled memory.
5. Latest against earlier evidence after a research rerun, since it affects
   score explanations.

## Owner decisions waiting

- Go-ahead for `client_summary`, and whether Search Console queries may be
  shown at all.
- GitHub: this session could read the repository but not push. Installing the
  Claude GitHub App on the repository would let a session push a branch.
- Whether to fix the Gmail timing test.
