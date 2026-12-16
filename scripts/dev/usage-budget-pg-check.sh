#!/usr/bin/env bash
# DEV-ONLY CHECK. NOT PART OF THE TEST RUN OR CI. NOTHING HERE IS A MIGRATION.
#
# Verifies migrations 0037 to 0040 (OLDIN usage tracking and budgets, with a
# reservation per model call) on a throwaway local PostgreSQL that this
# script creates and deletes. It also runs every case of the shared case
# table (lib/budget/call-cases.json) against the real reserve_assistant_call
# through scripts/dev/usage-budget-pg-cases.sql; lib/budget/budget.test.ts
# runs the same table against the in-memory store. It never
# connects to Supabase or any remote database, never reads .env.local, and
# runs nothing outside the temporary cluster it creates: initdb into a new
# temporary directory, a server listening only on a Unix socket inside that
# directory (no TCP), then stop and delete that directory at the end.
#
# Needs only the PostgreSQL server binaries (initdb, pg_ctl, psql); no npm
# package. PostgreSQL 16 from Homebrew was used:
#   PG_BIN=/opt/homebrew/opt/postgresql@16/bin scripts/dev/usage-budget-pg-check.sh
# Exit code 0 when every check passed.

set -u

PG_BIN="${PG_BIN:-/opt/homebrew/opt/postgresql@16/bin}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/oldin-usage-pg.XXXXXX")"
DATA="$WORK/data"
# A Unix socket path is limited to about 100 bytes, so the socket gets its own short temporary directory.
SOCK="$(mktemp -d /tmp/oldin-pg.XXXXXX)"
PORT=54329
DB=usage_check
PASS=0
FAIL=0

cleanup() {
  "$PG_BIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true
  # Only the directory this script created.
  case "$WORK" in */oldin-usage-pg.*) rm -rf "$WORK" ;; esac
  case "$SOCK" in /tmp/oldin-pg.*) rm -rf "$SOCK" ;; esac
}
trap cleanup EXIT

"$PG_BIN/initdb" -D "$DATA" -U postgres -A trust --no-locale -E UTF8 >/dev/null || { echo "initdb failed"; exit 2; }
"$PG_BIN/pg_ctl" -D "$DATA" -o "-k $SOCK -p $PORT -c listen_addresses=''" -l "$WORK/server.log" -w start >/dev/null || { echo "server did not start"; cat "$WORK/server.log"; exit 2; }
export PGHOST="$SOCK" PGPORT="$PORT" PGUSER=postgres PGOPTIONS="-c client_min_messages=warning"
unset PGPASSWORD PGDATABASE PGSERVICE DATABASE_URL

"$PG_BIN/psql" -X -q -d postgres -c "create database $DB" || exit 2
echo "PostgreSQL: $("$PG_BIN/psql" -X -t -A -d $DB -c 'show server_version')"

q() { "$PG_BIN/psql" -X -q -t -A -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
check() { # name expected actual
  if [ "$2" = "$3" ]; then PASS=$((PASS + 1)); echo "PASS  $1"; else FAIL=$((FAIL + 1)); echo "FAIL  $1: expected [$2], got [$3]"; fi
}
expect_error() { # name pattern psql-args...
  local name="$1" pattern="$2"; shift 2
  local out
  out="$("$PG_BIN/psql" -X -q -t -A -v ON_ERROR_STOP=1 -d "$DB" "$@" 2>&1)"
  if printf '%s' "$out" | grep -q "$pattern"; then PASS=$((PASS + 1)); echo "PASS  $name"; else FAIL=$((FAIL + 1)); echo "FAIL  $name: expected an error matching [$pattern], got [$out]"; fi
}

TZ_LA="America/Los_Angeles"
OPEN="public.open_assistant_usage"
CALL="public.reserve_assistant_call"
CALL_SIG="public.reserve_assistant_call(uuid, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint, bigint, bigint, integer)"
open_row() { # [model] [owner]: prints the new row's id
  q -c "select ($OPEN('${2:-owner-1}', false, '${1:-test-model}', '$TZ_LA', 600))->>'id'"
}
call() { # id next_input [used: calls attempts reported_model input output cache_read cache_creation unaccounted_attempts unaccounted_input unaccounted_output]
  local id="$1" next="$2"; shift 2
  local used="${*:-0, 0, null, 0, 0, 0, 0, 0, 0, 0}"
  q -c "select $CALL('$id', $used, $next, 0, 600)"
}
row() { q -c "select row_to_json(u)::text from public.assistant_usage u where id = '$1'"; }

# ---------- Apply ----------
q -f "$ROOT/scripts/dev/usage-budget-pg-scaffold.sql" >/dev/null || { echo "scaffolding failed"; exit 2; }
for m in 0037_assistant_controls 0038_assistant_conversations 0039_assistant_memory 0040_assistant_usage_budgets; do
  q -f "$ROOT/supabase/migrations/$m.sql" >/dev/null || { echo "applying $m failed"; exit 2; }
done
echo "Applied 0037 to 0040."
q -f "$ROOT/scripts/dev/usage-budget-pg-cases.sql" >/dev/null || { echo "the case runner failed"; exit 2; }

# ---------- The proof SELECT on a first apply ----------
PROOF_SQL="$(awk 'f{print} /^commit;$/{f=1}' "$ROOT/supabase/migrations/0040_assistant_usage_budgets.sql")"
PROOF="$(q -x -F '=' -c "$PROOF_SQL" | grep -v '^$')"
expect_proof() { check "proof $1" "$2" "$(printf '%s\n' "$PROOF" | awk -F'=' -v k="$1" '$1==k{print $2}')"; }
for k in usage_table prices_table usage_rls prices_rls limit_request_column limit_day_column limit_month_column settings_limits_check \
  usage_day_idx usage_month_idx usage_reserved_idx day_fn cost_fn open_fn reserve_fn settle_fn budget_fn totals_fn \
  open_fn_service reserve_fn_service settle_fn_service budget_fn_service totals_fn_service usage_authenticated_select prices_authenticated_select \
  usage_service_insert prices_service_update limits_unset no_request_reserve_fn \
  audit_outcome_allows_denied audit_class_allows_none audit_tool_allows_budget_spending audit_reason_allows_budget_codes; do expect_proof "$k" t; done
for k in open_fn_anon open_fn_authenticated reserve_fn_anon reserve_fn_authenticated settle_fn_anon settle_fn_authenticated budget_fn_anon budget_fn_authenticated \
  totals_fn_anon totals_fn_authenticated day_fn_authenticated cost_fn_authenticated usage_anon_select usage_anon_insert \
  prices_anon_select prices_anon_insert usage_authenticated_insert usage_authenticated_update prices_authenticated_insert prices_authenticated_update; do expect_proof "$k" f; done
expect_proof usage_policies 1
expect_proof prices_policies 1
expect_proof usage_columns 26
expect_proof prices_columns 8
expect_proof usage_checks 6
expect_proof prices_checks 3
expect_proof prices_rows 0

# Re-runnable: a second apply succeeds and its proof row is exactly the first one.
if q -f "$ROOT/supabase/migrations/0040_assistant_usage_budgets.sql" >/dev/null 2>&1; then check "0040 applies a second time" ok ok; else check "0040 applies a second time" ok failed; fi
PROOF2="$(q -x -F '=' -c "$PROOF_SQL" | grep -v '^$')"
check "the proof row on the second apply is the same as on the first ($(printf '%s\n' "$PROOF" | wc -l | tr -d ' ') columns)" "$PROOF" "$PROOF2"

# ---------- Money: the database rounds as the code does ----------
check "cost: input and output, each rounded up" 3703703 "$(q -c "select public.assistant_price_cost(1234567, 7, 0, 0, 3000000, 150000, null, null)")"
check "cost: cache tokens with no price use the input price" 60 "$(q -c "select public.assistant_price_cost(0, 0, 10, 10, 3000000, 15000000, null, null)")"
check "cost: cache tokens at their own prices" 41 "$(q -c "select public.assistant_price_cost(0, 0, 10, 10, 3000000, 15000000, 300000, 3750000)")"
check "cost: no output price is not estimated" "" "$(q -c "select public.assistant_price_cost(1, 1, 0, 0, 3000000, null, null, null)")"

# ---------- Day and month boundaries in Los Angeles ----------
day() { q -c "select public.assistant_usage_day('$1'::timestamptz, '$TZ_LA')"; }
check "23:59:59 PST on Nov 30 is Nov 30" 2026-11-30 "$(day '2026-12-01 07:59:59+00')"
check "midnight PST on Dec 1 is Dec 1" 2026-12-01 "$(day '2026-12-01 08:00:00+00')"
check "last second of January" 2026-01-31 "$(day '2026-02-01 07:59:59+00')"
check "spring forward day, 23:59:59 PDT" 2026-03-08 "$(day '2026-03-09 06:59:59+00')"
check "spring forward day, the skipped hour" 2026-03-08 "$(day '2026-03-08 10:30:00+00')"
check "day after spring forward, midnight PDT" 2026-03-09 "$(day '2026-03-09 07:00:00+00')"
check "fall back day, 23:59:59 PST" 2026-11-01 "$(day '2026-11-02 07:59:59+00')"
check "fall back day, the repeated hour" 2026-11-01 "$(day '2026-11-01 09:30:00+00')"
check "the day before fall back, 23:59:59 PDT" 2026-10-31 "$(day '2026-11-01 06:59:59+00')"
check "leap day, first second" 2028-02-29 "$(day '2028-02-29 08:00:00+00')"
check "leap day, last second" 2028-02-29 "$(day '2028-03-01 07:59:59+00')"

# A reservation at 23:59:59 on Dec 31 settled after midnight keeps its day and month.
LATE_ID="$(q -c "insert into public.assistant_usage (owner_id, period_day, period_month, model, reserved_input_tokens, reserved_output_tokens, created_at)
  values ('owner-1', '2026-12-31', '2026-12-01', 'test-model', 10, 10, '2027-01-01 07:59:59+00') returning id")"
q -c "select public.settle_assistant_usage('$LATE_ID', 'top_prospects', 1, 1, 'test-model', 5, 5, 0, 0, 0, 0, 0)" >/dev/null
check "settled after midnight: still Dec 31 and December" "2026-12-31|2026-12-01|settled" "$(q -c "select period_day, period_month, state from public.assistant_usage where id = '$LATE_ID'")"

# ---------- Settings and their audit rows commit together ----------
AUDIT_BEFORE="$(q -c "select count(*) from public.assistant_audit")"
q -c "select public.set_assistant_budget('limit_month', null, 5000000, 'owner-1', 'owner@example.com')" >/dev/null
check "a limit change writes its audit row" "5000000|$((AUDIT_BEFORE + 1))|budget:limit_month|changed|value_set" \
  "$(q -c "select (select limit_month_micros from public.assistant_settings where id), (select count(*) from public.assistant_audit), a.tool, a.outcome, a.reason from public.assistant_audit a order by created_at desc limit 1")"
expect_error "an audit row that cannot be written (empty actor) fails the change" "assistant_audit_actor_check" -c "select public.set_assistant_budget('limit_month', null, 7000000, '', 'owner@example.com')"
check "and the limit is unchanged, with no audit row" "5000000|$((AUDIT_BEFORE + 1))" "$(q -c "select (select limit_month_micros from public.assistant_settings where id), (select count(*) from public.assistant_audit)")"
expect_error "a limit out of range is refused" "limit_out_of_range" -c "select public.set_assistant_budget('limit_day', null, 0, 'owner-1', 'owner@example.com')"
q -c "select public.set_assistant_budget('limit_month', null, null, 'owner-1', 'owner@example.com')" >/dev/null
check "clearing a limit is recorded as cleared" "|value_cleared" "$(q -c "select (select limit_month_micros from public.assistant_settings where id), (select reason from public.assistant_audit order by created_at desc limit 1)")"
q -c "select public.set_assistant_budget('price_input', 'test-model', 1000000, 'owner-1', 'owner@example.com')" >/dev/null
q -c "select public.set_assistant_budget('price_output', 'test-model', 1000000, 'owner-1', 'owner@example.com')" >/dev/null
check "a price is stored per model with who set it" "test-model|1000000|1000000|owner@example.com" "$(q -c "select model, input_micros, output_micros, set_by_email from public.assistant_model_prices")"

# ---------- Open records the row and reserves nothing; a limit with no price refuses the call ----------
# test-model is priced at $1 per million input and output tokens here, so a call of 1,000 input tokens is 1,000 micro-dollars.
q -c "truncate public.assistant_usage"
ID="$(open_row unpriced-model)"
check "opening records the row and reserves nothing" "1|reserved|none|0|0" "$(q -c "select count(*), max(state), max(command), max(reserved_micros), max(model_calls) from public.assistant_usage")"
check "no limit and no price: the call is allowed, not estimated" '{"committed": null}' "$(call "$ID" 1000)"
q -c "select public.set_assistant_budget('limit_day', null, 1500, 'owner-1', 'owner@example.com')" >/dev/null
ID2="$(open_row unpriced-model)"
check "opening is never refused by a limit" 36 "$(printf '%s' "$ID2" | wc -c | tr -d ' ')"
check "a dollar limit with no price for the model refuses the call" '{"refusal": "price_missing"}' "$(call "$ID2" 1000)"
CONFIRM_ID="$(q -c "select ($OPEN('owner-1', true, 'unpriced-model', '$TZ_LA', 600))->>'id'")"
check "a confirm click is recorded with nothing reserved, under a limit and with no price" "confirm|0|0" "$(q -c "select command, reserved_micros, model_calls from public.assistant_usage where id = '$CONFIRM_ID'")"
check "and its row takes no call reservation" '{"closed": true}' "$(call "$CONFIRM_ID" 1000)"

# ---------- Two connections reserving a call at the same moment: exactly one fits ----------
# Each trial: two requests are opened, a gate session holds an exclusive advisory lock, and both reservers wait on it
# (shared), so they are released together and reserve their call at the same moment. The day limit (1500) fits one
# call of 1000, not two.
trial() { # function name; prints how many of the two calls were reserved
  q -c "truncate public.assistant_usage"
  local a b
  a="$(open_row test-model owner-1)"; b="$(open_row test-model owner-2)"
  "$PG_BIN/psql" -X -q -t -A -d "$DB" -c "select pg_advisory_lock(777)" -c "select pg_sleep(0.4)" -c "select pg_advisory_unlock(777)" >/dev/null &
  sleep 0.15
  local s=0
  for id in "$a" "$b"; do
    s=$((s + 1))
    "$PG_BIN/psql" -X -q -t -A -d "$DB" -c "select pg_advisory_lock_shared(777)" -c "select pg_advisory_unlock_shared(777)" \
      -c "select $1('$id', 0, 0, null, 0, 0, 0, 0, 0, 0, 0, 1000, 0, 600)" >"$WORK/trial-$s.out" 2>&1 &
  done
  wait
  cat "$WORK/trial-1.out" "$WORK/trial-2.out" | grep -c '"committed"'
}
TRIALS=40
ONE=0
for i in $(seq 1 $TRIALS); do [ "$(trial "$CALL")" = 1 ] && ONE=$((ONE + 1)); done
check "with the lock: exactly one of two simultaneous call reservations succeeded, in $TRIALS of $TRIALS trials" "$TRIALS" "$ONE"
check "the other was refused for the daily limit" '{"refusal": "day_limit"}' "$(cat "$WORK/trial-1.out" "$WORK/trial-2.out" | grep refusal)"

# The control: the same function with the lock removed and a pause between its read and its write lets both through.
q -c "do \$\$ declare d text; begin
  d := pg_get_functiondef('$CALL_SIG'::regprocedure);
  d := replace(d, 'FUNCTION public.reserve_assistant_call(', 'FUNCTION public.reserve_call_without_lock(');
  d := replace(d, 'perform pg_advisory_xact_lock(hashtext(''assistant_usage''));', '');
  d := replace(d, '    if v_settings.limit_request_micros is not null and v_committed >', '    perform pg_sleep(0.2);
    if v_settings.limit_request_micros is not null and v_committed >');
  execute d;
end \$\$" >/dev/null
check "the control function really has no lock and a pause" "f|t" "$(q -c "select prosrc like '%pg_advisory_xact_lock%', prosrc like '%pg_sleep(0.2)%' from pg_proc where proname = 'reserve_call_without_lock'")"
BOTH=0
for i in 1 2 3 4 5; do [ "$(trial public.reserve_call_without_lock)" = 2 ] && BOTH=$((BOTH + 1)); done
check "control without the lock: both call reservations succeeded (the race is real), in 5 of 5 trials" 5 "$BOTH"
q -c "drop function public.reserve_call_without_lock(uuid, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint, bigint, bigint, integer)"

# ---------- The advisory lock is taken and released with the transaction ----------
q -c "truncate public.assistant_usage"
q -c "select public.set_assistant_budget('limit_day', null, null, 'owner-1', 'owner@example.com')" >/dev/null
ID="$(open_row)"
LOCKS="$(q -c "begin" -c "select $CALL('$ID', 0, 0, null, 0, 0, 0, 0, 0, 0, 0, 1000, 0, 600) is not null" \
  -c "select count(*) from pg_locks where locktype = 'advisory' and pid = pg_backend_pid() and granted" -c "commit" \
  -c "select count(*) from pg_locks where locktype = 'advisory' and pid = pg_backend_pid()" | tr '\n' ' ')"
check "held inside the transaction, gone after commit" "t 1 0 " "$LOCKS"
HOLD_ID="$(open_row)"; WAIT_ID="$(open_row test-model owner-2)"
q -c "create function public.timed_reserve(p uuid) returns numeric language plpgsql as \$\$
  declare t0 timestamptz := clock_timestamp(); begin
  perform $CALL(p, 0, 0, null, 0, 0, 0, 0, 0, 0, 0, 1000, 0, 600);
  return extract(epoch from clock_timestamp() - t0); end \$\$"
"$PG_BIN/psql" -X -q -t -A -d "$DB" -c "begin" -c "select $CALL('$HOLD_ID', 0, 0, null, 0, 0, 0, 0, 0, 0, 0, 1000, 0, 600)" -c "select pg_sleep(1.5)" -c "commit" >/dev/null &
HOLDER=$!
sleep 0.3
"$PG_BIN/psql" -X -q -t -A -d "$DB" -c "select public.timed_reserve('$WAIT_ID') >= 0.8" >"$WORK/waiter.out" &
WAITER=$!
sleep 0.4
check "a second call reservation waits on the lock while the first transaction is open" 1 "$(q -c "select count(*) from pg_locks where locktype = 'advisory' and not granted")"
wait $HOLDER $WAITER
check "and goes on only when the first commits (waited at least 0.8 s)" t "$(cat "$WORK/waiter.out")"
check "no advisory lock is left behind" 0 "$(q -c "select count(*) from pg_locks where locktype = 'advisory'")"
q -c "drop function public.timed_reserve(uuid)"

# ---------- Opening and reserving are atomic ----------
q -c "truncate public.assistant_usage"
STALE_ID="$(q -c "insert into public.assistant_usage (owner_id, period_day, period_month, model, reserved_input_tokens, reserved_output_tokens, created_at)
  select 'owner-1', d, date_trunc('month', d)::date, 'test-model', 10, 10, now() - interval '700 seconds'
  from (select public.assistant_usage_day(now(), '$TZ_LA') as d) s returning id")"
expect_error "an open that fails inside the function (unknown time zone) raises" "time zone" -c "select $OPEN('owner-1', false, 'test-model', 'Not/AZone', 600)"
check "and leaves nothing behind: no new row, and its abandon step rolled back too" "1|reserved" "$(q -c "select count(*), max(state) from public.assistant_usage")"
ID="$(open_row)"
q -c "update public.assistant_usage set state = 'reserved' where id = '$STALE_ID'"
BEFORE="$(row "$ID")"
expect_error "a failure after a call reservation in the same transaction raises" "division by zero" -c "begin" -c "select $CALL('$ID', 0, 0, null, 0, 0, 0, 0, 0, 0, 0, 1000, 0, 600)" -c "select 1/0" -c "commit"
check "and the reservation is rolled back with it" "$BEFORE" "$(row "$ID")"
expect_error "a settings row that cannot be read refuses the call (settings_row_missing)" "settings_row_missing" -c "begin" -c "delete from public.assistant_settings" -c "select $CALL('$ID', 0, 0, null, 0, 0, 0, 0, 0, 0, 0, 1000, 0, 600)"
expect_error "and refuses an open the same way" "settings_row_missing" -c "begin" -c "delete from public.assistant_settings" -c "select $OPEN('owner-1', false, 'test-model', '$TZ_LA', 600)"
check "and nothing changed: the settings row is still there and the row is as it was" "1|$BEFORE" "$(q -c "select count(*) from public.assistant_settings")|$(row "$ID")"
expect_error "used-so-far figures that make no sense are refused (more unaccounted attempts than attempts)" "invalid_reservation" -c "select $CALL('$ID', 1, 1, null, 0, 0, 0, 0, 2, 0, 0, 1000, 0, 600)"
q -c "update public.assistant_usage set state = 'reserved' where id = '$STALE_ID'"

# ---------- An abandoned request still counts ----------
q -c "delete from public.assistant_usage where id <> '$STALE_ID'"
q -c "update public.assistant_usage set reserved_micros = 1000 where id = '$STALE_ID'"
q -c "select public.set_assistant_budget('limit_day', null, 1500, 'owner-1', 'owner@example.com')" >/dev/null
ID="$(open_row)"
check "opening marks a request past the bound abandoned" abandoned "$(q -c "select state from public.assistant_usage where id = '$STALE_ID'")"
check "it still counts at its committed amount: the next call is refused" '{"refusal": "day_limit"}' "$(call "$ID" 1000)"
check "and a call that fits beside it is allowed" '{"committed": 500}' "$(call "$ID" 500)"
STALE_ROW="$(row "$STALE_ID")"
check "an abandoned request takes no more reservations" '{"closed": true}' "$(call "$STALE_ID" 1)"
check "an abandoned request is never settled" f "$(q -c "select public.settle_assistant_usage('$STALE_ID', 'top_prospects', 1, 1, 'test-model', 1, 1, 0, 0, 0, 0, 0)")"
check "and neither changed it" "$STALE_ROW" "$(row "$STALE_ID")"
check "the summary shows it as abandoned at its committed amount" "1|1000" "$(q -c "select (t->'today'->>'abandoned'), (t->'today'->>'abandonedCost') from (select public.assistant_usage_totals('$TZ_LA', 600) as t) s")"

# ---------- A settled or unknown request takes no reservation ----------
q -c "truncate public.assistant_usage"
q -c "select public.set_assistant_budget('limit_day', null, null, 'owner-1', 'owner@example.com')" >/dev/null
ID="$(open_row)"
q -c "select public.settle_assistant_usage('$ID', 'explain_score', 0, 0, null, 0, 0, 0, 0, 0, 0, 0)" >/dev/null
SETTLED_ROW="$(row "$ID")"
check "a settled request takes no more reservations" '{"closed": true}' "$(call "$ID" 1000)"
check "and it is unchanged" "$SETTLED_ROW" "$(row "$ID")"
check "an unknown id takes no reservation" '{"closed": true}' "$(call "$(q -c "select gen_random_uuid()")" 1000)"
check "and no row was added" 1 "$(q -c "select count(*) from public.assistant_usage")"

# ---------- A second call on the same request: used so far plus its worst case ----------
q -c "truncate public.assistant_usage"
q -c "select public.set_assistant_budget('limit_request', null, 2500, 'owner-1', 'owner@example.com')" >/dev/null
ID="$(open_row)"
check "first call: the committed amount is that call alone" '{"committed": 1000}' "$(call "$ID" 1000)"
check "second call: what the first used (400 in, 100 out) plus its worst case (2000) fits the per request limit exactly" '{"committed": 2500}' "$(call "$ID" 2000 "1, 1, 'test-model', 400, 100, 0, 0, 0, 0, 0")"
check "the reservation wrote the used-so-far figures on the row" "2|1|test-model|400|100|2000|2500" \
  "$(q -c "select model_calls, attempts, reported_model, reported_input_tokens, reported_output_tokens, reserved_input_tokens, reserved_micros from public.assistant_usage where id = '$ID'")"
BEFORE="$(row "$ID")"
check "a third call is refused when used so far (1,100) plus its worst case (1,401) would pass the per request limit" '{"refusal": "request_limit"}' "$(call "$ID" 1401 "2, 2, 'test-model', 900, 200, 0, 0, 0, 0, 0")"
check "and the refusal changes nothing" "$BEFORE" "$(row "$ID")"
check "the totals read the used-so-far figures: 1 running request, 2 calls reserved, 2500 committed, 400 and 100 reported" "1|2|2500|400|100" \
  "$(q -c "select t->'today'->>'outstanding', t->'today'->>'outstandingCalls', t->'today'->>'outstandingCost', t->'today'->>'reportedInput', t->'today'->>'reportedOutput' from (select public.assistant_usage_totals('$TZ_LA', 600) as t) s")"
q -c "select public.set_assistant_budget('limit_request', null, null, 'owner-1', 'owner@example.com')" >/dev/null
q -c "select public.set_assistant_budget('limit_day', null, 3000, 'owner-1', 'owner@example.com')" >/dev/null
OTHER="$(open_row test-model owner-2)"
check "a later reservation of another request reads it at 2500: a call of 501 is refused for the day" '{"refusal": "day_limit"}' "$(call "$OTHER" 501)"
check "and a call of 500 fits" '{"committed": 500}' "$(call "$OTHER" 500)"

# ---------- Settle after a refusal part way through a request records the real usage, once ----------
q -c "truncate public.assistant_usage"
q -c "select public.set_assistant_budget('limit_day', null, null, 'owner-1', 'owner@example.com')" >/dev/null
q -c "select public.set_assistant_budget('limit_request', null, 1500, 'owner-1', 'owner@example.com')" >/dev/null
ID="$(open_row)"
check "the routing call is reserved" '{"committed": 1000}' "$(call "$ID" 1000)"
check "the answering call is refused: 300 in and 50 out used, plus 1,300, is over 1,500" '{"refusal": "request_limit"}' "$(call "$ID" 1300 "1, 1, 'test-model', 300, 50, 0, 0, 0, 0, 0")"
check "settle records what was really used" t "$(q -c "select public.settle_assistant_usage('$ID', 'summarize_briefing', 1, 1, 'test-model', 300, 50, 0, 0, 0, 0, 0)")"
check "the routing call's usage, priced: 350 micro-dollars, 1 call" "settled|summarize_briefing|1|300|50|350" \
  "$(q -c "select state, command, model_calls, reported_input_tokens, reported_output_tokens, settled_micros from public.assistant_usage where id = '$ID'")"
SETTLED_ROW="$(row "$ID")"
check "a second settle changes nothing" f "$(q -c "select public.settle_assistant_usage('$ID', 'summarize_briefing', 2, 2, 'test-model', 900, 90, 0, 0, 0, 0, 0)")"
check "the row is exactly as the first settle left it" "$SETTLED_ROW" "$(row "$ID")"
q -c "select public.set_assistant_budget('limit_request', null, null, 'owner-1', 'owner@example.com')" >/dev/null

# ---------- Settle is idempotent ----------
ID="$(open_row)"
call "$ID" 1000 >/dev/null
check "the first settle settles" t "$(q -c "select public.settle_assistant_usage('$ID', 'explain_score', 2, 3, 'test-model', 1200, 300, 0, 0, 1, 500, 100)")"
ROW1="$(row "$ID")"
check "a second settle changes nothing" f "$(q -c "select public.settle_assistant_usage('$ID', 'top_prospects', 3, 6, 'test-model', 9, 9, 9, 9, 0, 0, 0)")"
check "the row is exactly as the first settle left it" "$ROW1" "$(row "$ID")"
check "reported and unaccounted are stored apart, and summed for enforcement" "1500|600|2100" "$(q -c "select reported_micros, unaccounted_micros, settled_micros from public.assistant_usage where id = '$ID'")"

# ---------- The shared case table: the real function decides as the in-memory store does ----------
CASES_JSON="$(cat "$ROOT/lib/budget/call-cases.json")"
CASE_COUNT="$(q -v doc="$CASES_JSON" <<'SQL'
select jsonb_array_length((:'doc')::jsonb->'cases');
SQL
)"
check "the case table has the cases budget.test.ts runs too" "$(grep -c '"expect":' "$ROOT/lib/budget/call-cases.json")" "$CASE_COUNT"
for i in $(seq 0 $((CASE_COUNT - 1))); do
  RESULT="$(q -F '|' -v doc="$CASES_JSON" -v i="$i" <<'SQL'
select c->>'name', c->>'expect', public.check_call_case(c, (:'doc')::jsonb) from (select ((:'doc')::jsonb->'cases'->(:i)::int) as c) s;
SQL
)"
  NAME="$(printf '%s' "$RESULT" | cut -d'|' -f1)"
  check "case: $NAME" "$(printf '%s' "$RESULT" | cut -d'|' -f2)" "$(printf '%s' "$RESULT" | cut -d'|' -f3)"
done
q -c "truncate public.assistant_usage"
q -c "update public.assistant_settings set limit_request_micros = null, limit_day_micros = null, limit_month_micros = null where id"
q -c "delete from public.assistant_model_prices"
q -c "insert into public.assistant_model_prices (model, input_micros, output_micros) values ('test-model', 1000000, 1000000)"

# ---------- Who may call the functions and write the tables ----------
ID="$(open_row)"
for role in anon authenticated; do
  expect_error "$role cannot execute open" "permission denied for function" -c "set role $role" -c "select $OPEN('owner-1', false, 'test-model', '$TZ_LA', 600)"
  expect_error "$role cannot execute the call reservation" "permission denied for function" -c "set role $role" -c "select $CALL('$ID', 0, 0, null, 0, 0, 0, 0, 0, 0, 0, 1000, 0, 600)"
  expect_error "$role cannot execute settle" "permission denied for function" -c "set role $role" -c "select public.settle_assistant_usage('$ID', 'none', 0, 0, null, 0, 0, 0, 0, 0, 0, 0)"
  expect_error "$role cannot execute set_assistant_budget" "permission denied for function" -c "set role $role" -c "select public.set_assistant_budget('limit_day', null, 1, 'x', 'x')"
  expect_error "$role cannot execute the totals" "permission denied for function" -c "set role $role" -c "select public.assistant_usage_totals('$TZ_LA', 600)"
  expect_error "$role cannot insert usage" "permission denied for table" -c "set role $role" -c "insert into public.assistant_usage (owner_id, period_day, period_month, model, reserved_input_tokens, reserved_output_tokens) values ('x', current_date, date_trunc('month', current_date)::date, 'm', 0, 0)"
  expect_error "$role cannot update usage" "permission denied for table" -c "set role $role" -c "update public.assistant_usage set command = 'none'"
  expect_error "$role cannot write prices" "permission denied for table" -c "set role $role" -c "insert into public.assistant_model_prices (model) values ('m')"
done
expect_error "anon cannot read usage" "permission denied for table" -c "set role anon" -c "select count(*) from public.assistant_usage"
check "authenticated may select, but RLS shows it no rows" 0 "$(q -c "set role authenticated" -c "select set_config('request.jwt.claim.role', 'authenticated', false) is not null" -c "select count(*) from public.assistant_usage" | tail -1)"
check "service_role can open a request" t "$(q -c "set role service_role" -c "select set_config('request.jwt.claim.role', 'service_role', false) is not null" -c "select ($OPEN('owner-1', false, 'test-model', '$TZ_LA', 600)) ? 'id'" | tail -1)"
check "service_role can reserve a call" t "$(q -c "set role service_role" -c "select set_config('request.jwt.claim.role', 'service_role', false) is not null" -c "select ($CALL('$ID', 0, 0, null, 0, 0, 0, 0, 0, 0, 0, 1000, 0, 600)) ? 'committed'" | tail -1)"
check "service_role can change a setting with its audit row" t "$(q -c "set role service_role" -c "select set_config('request.jwt.claim.role', 'service_role', false) is not null" -c "select public.set_assistant_budget('limit_request', null, 2000000, 'owner-1', 'owner@example.com')" -c "select (select limit_request_micros = 2000000 from public.assistant_settings where id) and (select tool = 'budget:limit_request' from public.assistant_audit order by created_at desc limit 1)" | tail -1)"
check "service_role can read the totals" t "$(q -c "set role service_role" -c "select (public.assistant_usage_totals('$TZ_LA', 600)) ? 'thisMonth'" | tail -1)"

# ---------- A budget refusal's audit row fits the existing checks ----------
check "service_role can write a budget refusal row before the command is known" "Spending|budget:spending|none|read|denied|day_limit" \
  "$(q -c "set role service_role" -c "select set_config('request.jwt.claim.role', 'service_role', false) is not null" \
    -c "insert into public.assistant_audit (actor_id, actor_email, tool, action_class, phase, outcome, reason) values ('owner-1', 'owner@example.com', 'budget:spending', 'none', 'read', 'denied', 'day_limit') returning 'Spending', tool, action_class, phase, outcome, reason" | tail -1)"
check "and with the command code when it is known" "summarize_briefing|request_limit" \
  "$(q -c "insert into public.assistant_audit (actor_id, actor_email, tool, action_class, phase, outcome, reason) values ('owner-1', 'owner@example.com', 'summarize_briefing', 'none', 'read', 'denied', 'request_limit') returning tool, reason")"
expect_error "an amount can never be written as a reason" "assistant_audit_reason_check" -c "insert into public.assistant_audit (actor_id, tool, action_class, phase, outcome, reason) values ('owner-1', 'budget:spending', 'none', 'read', 'denied', 'limit_2_50')"

echo
echo "$PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
