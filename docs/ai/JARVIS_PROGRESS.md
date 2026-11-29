# Vizantir AI: progress handoff

The working handoff for the assistant expansion at `/intel/ai`. Read this
first in a new session, then `CLAUDE.md`. The code is the source of truth; if
this file and the code disagree, the code is right and this file gets fixed.

Keep business records (prospect names, drafts, inquiry details) out of this
file. The repository is public.

## Deployed, 2026-11-28

`main` is at `afd0476` and was deployed to production on 2026-11-28; the
Vercel build passed. It carries slice 1, slice 1b and the three fixes below.

Verified by the owner in the browser and on the live site: the conversation
thread, follow-ups, the server clock, score explanations, the briefing
summary and the phone layout.

Still unverified: both kill switches on a running server, and a research
request confirmed from a conversation.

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

Assistant tests after this fix: 126 passed, 0 failed (6 new).

## Slice 2, implemented, not deployed: instant switches and a durable audit

Branch `jarvis/j2-controls`, from `main` at `afd0476`. Uncommitted. Migration
`0037` is written and NOT applied. No new dependency, no new secret, no new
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

1. Owner reviews slice 2, approves `0037`, applies it, then deploys the
   branch, in the go-live order above. Then checks both switches on the
   running server, which also covers the two items still unverified from
   slice 1.
2. Read tools that are still missing for the owner's examples: research
   request status in conversation, outreach counts, client Intel summary
   (read-only adapters over existing loaders, no measurement changes).
3. J3: saved conversations and owner-controlled memory.
4. Latest against earlier evidence after a research rerun, since it affects
   score explanations.

## Owner decisions waiting

- Approve applying `0037` for slice 2 (settings and audit tables).
- GitHub: this session could read the repository but not push. Installing the
  Claude GitHub App on the repository would let a session push a branch.
- Whether to fix the Gmail timing test.
