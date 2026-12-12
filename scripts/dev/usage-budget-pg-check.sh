#!/usr/bin/env bash
# DEV-ONLY CHECK. NOT PART OF THE TEST RUN OR CI. NOTHING HERE IS A MIGRATION.
#
# Verifies migrations 0037 to 0040 (OLDIN usage tracking and budgets) on a
# throwaway local PostgreSQL that this script creates and deletes. It never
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
RESERVE="public.reserve_assistant_usage"

# ---------- Apply ----------
q -f "$ROOT/scripts/dev/usage-budget-pg-scaffold.sql" >/dev/null || { echo "scaffolding failed"; exit 2; }
for m in 0037_assistant_controls 0038_assistant_conversations 0039_assistant_memory 0040_assistant_usage_budgets; do
  q -f "$ROOT/supabase/migrations/$m.sql" >/dev/null || { echo "applying $m failed"; exit 2; }
done
echo "Applied 0037 to 0040."

# ---------- The proof SELECT on a first apply ----------
PROOF_SQL="$(awk 'f{print} /^commit;$/{f=1}' "$ROOT/supabase/migrations/0040_assistant_usage_budgets.sql")"
PROOF="$(q -x -F '=' -c "$PROOF_SQL" | grep -v '^$')"
expect_proof() { check "proof $1" "$2" "$(printf '%s\n' "$PROOF" | awk -F'=' -v k="$1" '$1==k{print $2}')"; }
for k in usage_table prices_table usage_rls prices_rls limit_request_column limit_day_column limit_month_column settings_limits_check \
  usage_day_idx usage_month_idx usage_reserved_idx day_fn cost_fn reserve_fn settle_fn budget_fn totals_fn \
  reserve_fn_service settle_fn_service budget_fn_service totals_fn_service usage_authenticated_select prices_authenticated_select \
  usage_service_insert prices_service_update limits_unset; do expect_proof "$k" t; done
for k in reserve_fn_anon reserve_fn_authenticated settle_fn_anon settle_fn_authenticated budget_fn_anon budget_fn_authenticated \
  totals_fn_anon totals_fn_authenticated day_fn_authenticated cost_fn_authenticated usage_anon_select usage_anon_insert \
  prices_anon_select prices_anon_insert usage_authenticated_insert usage_authenticated_update prices_authenticated_insert prices_authenticated_update; do expect_proof "$k" f; done
expect_proof usage_policies 1
expect_proof prices_policies 1
expect_proof usage_columns 26
expect_proof prices_columns 8
expect_proof usage_checks 6
expect_proof prices_checks 3
expect_proof prices_rows 0

# Re-runnable: a second apply succeeds and changes nothing above.
if q -f "$ROOT/supabase/migrations/0040_assistant_usage_budgets.sql" >/dev/null 2>&1; then check "0040 applies a second time" ok ok; else check "0040 applies a second time" ok failed; fi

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

# ---------- Reserve: no limit still records; a limit with no price refuses ----------
q -c "truncate public.assistant_usage"
R="$(q -c "select $RESERVE('owner-1', 3, 1000, 0, 'unpriced-model', '$TZ_LA', 600)")"
check "no limit and no price: the row is still recorded" "1|" "$(q -c "select count(*), max(reserved_micros) from public.assistant_usage")"
q -c "select public.set_assistant_budget('limit_day', null, 1500, 'owner-1', 'owner@example.com')" >/dev/null
check "a dollar limit with no price for the model is refused" '{"refusal": "price_missing"}' "$(q -c "select $RESERVE('owner-1', 3, 1000, 0, 'unpriced-model', '$TZ_LA', 600)")"
check "a confirm click (no model calls) is not blocked by a limit" "confirm|0" "$(q -c "select ($RESERVE('owner-1', 0, 1000, 0, 'unpriced-model', '$TZ_LA', 600))->>'id' is not null" >/dev/null; q -c "select command, reserved_micros from public.assistant_usage where command = 'confirm'")"

# ---------- Two connections at the same moment: exactly one fits ----------
# Each trial: a gate session holds an exclusive advisory lock; both reservers wait on it (shared), so they are released
# together and call reserve at the same moment. The day limit (1500) fits one reservation of 1000, not two.
trial() { # function name; prints how many of the two reserved
  q -c "truncate public.assistant_usage"
  "$PG_BIN/psql" -X -q -t -A -d "$DB" -c "select pg_advisory_lock(777)" -c "select pg_sleep(0.4)" -c "select pg_advisory_unlock(777)" >/dev/null &
  local gate=$!
  sleep 0.15
  for s in 1 2; do
    "$PG_BIN/psql" -X -q -t -A -d "$DB" -c "select pg_advisory_lock_shared(777)" -c "select pg_advisory_unlock_shared(777)" \
      -c "select $1('owner-$s', 3, 1000, 0, 'test-model', '$TZ_LA', 600)" >"$WORK/trial-$s.out" 2>&1 &
  done
  wait
  cat "$WORK/trial-1.out" "$WORK/trial-2.out" | grep -c '"id"'
}
TRIALS=40
ONE=0
for i in $(seq 1 $TRIALS); do [ "$(trial "$RESERVE")" = 1 ] && ONE=$((ONE + 1)); done
check "with the lock: exactly one of two simultaneous reservations succeeded, in $TRIALS of $TRIALS trials" "$TRIALS" "$ONE"

# The control: the same function with the lock removed and a pause before its insert lets both through.
q -c "do \$\$ declare d text; begin
  d := pg_get_functiondef('public.reserve_assistant_usage(text, integer, bigint, bigint, text, text, integer)'::regprocedure);
  d := replace(d, 'FUNCTION public.reserve_assistant_usage(', 'FUNCTION public.reserve_without_lock(');
  d := replace(d, 'perform pg_advisory_xact_lock(hashtext(''assistant_usage''));', '');
  d := replace(d, '  insert into public.assistant_usage (', '  perform pg_sleep(0.2);
  insert into public.assistant_usage (');
  execute d;
end \$\$" >/dev/null
BOTH=0
for i in 1 2 3 4 5; do [ "$(trial public.reserve_without_lock)" = 2 ] && BOTH=$((BOTH + 1)); done
check "control without the lock: both reservations succeeded (the race is real), in 5 of 5 trials" 5 "$BOTH"
q -c "drop function public.reserve_without_lock(text, integer, bigint, bigint, text, text, integer)"

# ---------- The advisory lock is taken and released with the transaction ----------
q -c "truncate public.assistant_usage"
q -c "select public.set_assistant_budget('limit_day', null, null, 'owner-1', 'owner@example.com')" >/dev/null
LOCKS="$(q -c "begin" -c "select $RESERVE('owner-1', 3, 1000, 0, 'test-model', '$TZ_LA', 600) is not null" \
  -c "select count(*) from pg_locks where locktype = 'advisory' and pid = pg_backend_pid() and granted" -c "commit" \
  -c "select count(*) from pg_locks where locktype = 'advisory' and pid = pg_backend_pid()" | tr '\n' ' ')"
check "held inside the transaction, gone after commit" "t 1 0 " "$LOCKS"
q -c "create function public.timed_reserve() returns numeric language plpgsql as \$\$
  declare t0 timestamptz := clock_timestamp(); begin
  perform $RESERVE('owner-2', 3, 1000, 0, 'test-model', '$TZ_LA', 600);
  return extract(epoch from clock_timestamp() - t0); end \$\$"
"$PG_BIN/psql" -X -q -t -A -d "$DB" -c "begin" -c "select $RESERVE('owner-1', 3, 1000, 0, 'test-model', '$TZ_LA', 600)" -c "select pg_sleep(1.5)" -c "commit" >/dev/null &
HOLDER=$!
sleep 0.3
"$PG_BIN/psql" -X -q -t -A -d "$DB" -c "select public.timed_reserve() >= 0.8" >"$WORK/waiter.out" &
WAITER=$!
sleep 0.4
check "a second reservation waits on the lock while the first transaction is open" 1 "$(q -c "select count(*) from pg_locks where locktype = 'advisory' and not granted")"
wait $HOLDER $WAITER
check "and goes on only when the first commits (waited at least 0.8 s)" t "$(cat "$WORK/waiter.out")"
check "no advisory lock is left behind" 0 "$(q -c "select count(*) from pg_locks where locktype = 'advisory'")"
q -c "drop function public.timed_reserve()"

# ---------- A reservation and its row are atomic ----------
q -c "truncate public.assistant_usage"
STALE_ID="$(q -c "insert into public.assistant_usage (owner_id, period_day, period_month, model, reserved_input_tokens, reserved_output_tokens, created_at)
  values ('owner-1', current_date, date_trunc('month', current_date)::date, 'test-model', 10, 10, now() - interval '700 seconds') returning id")"
expect_error "a reservation that fails inside the function (unknown time zone) raises" "time zone" -c "select $RESERVE('owner-1', 3, 1000, 0, 'test-model', 'Not/AZone', 600)"
check "and leaves nothing behind: no new row, and its abandon step rolled back too" "1|reserved" "$(q -c "select count(*), max(state) from public.assistant_usage")"
expect_error "a failure after the reservation in the same transaction raises" "division by zero" -c "begin" -c "select $RESERVE('owner-1', 3, 1000, 0, 'test-model', '$TZ_LA', 600)" -c "select 1/0" -c "commit"
check "and the reservation is rolled back with it" 1 "$(q -c "select count(*) from public.assistant_usage")"

# ---------- An abandoned reservation still counts ----------
q -c "update public.assistant_usage set reserved_micros = 1000 where id = '$STALE_ID'"
q -c "select public.set_assistant_budget('limit_day', null, 1500, 'owner-1', 'owner@example.com')" >/dev/null
check "a reservation older than the bound counts at its estimate: the next one is refused" '{"refusal": "day_limit"}' "$(q -c "select $RESERVE('owner-1', 3, 1000, 0, 'test-model', '$TZ_LA', 600)")"
check "and it is marked abandoned" abandoned "$(q -c "select state from public.assistant_usage where id = '$STALE_ID'")"
check "an abandoned reservation is never settled" f "$(q -c "select public.settle_assistant_usage('$STALE_ID', 'top_prospects', 1, 1, 'test-model', 1, 1, 0, 0, 0, 0, 0)")"
check "the summary shows it as abandoned at its estimate" "1|1000" "$(q -c "select (t->'today'->>'abandoned'), (t->'today'->>'abandonedCost') from (select public.assistant_usage_totals('$TZ_LA', 600) as t) s")"

# ---------- Settle is idempotent ----------
q -c "select public.set_assistant_budget('limit_day', null, null, 'owner-1', 'owner@example.com')" >/dev/null
ID="$(q -c "select ($RESERVE('owner-1', 3, 1000, 0, 'test-model', '$TZ_LA', 600))->>'id'")"
check "the first settle settles" t "$(q -c "select public.settle_assistant_usage('$ID', 'explain_score', 2, 3, 'test-model', 1200, 300, 0, 0, 1, 500, 100)")"
ROW1="$(q -c "select row_to_json(u)::text from public.assistant_usage u where id = '$ID'")"
check "a second settle changes nothing" f "$(q -c "select public.settle_assistant_usage('$ID', 'top_prospects', 3, 6, 'test-model', 9, 9, 9, 9, 0, 0, 0)")"
check "the row is exactly as the first settle left it" "$ROW1" "$(q -c "select row_to_json(u)::text from public.assistant_usage u where id = '$ID'")"
check "reported and unaccounted are stored apart, and summed for enforcement" "1500|600|2100" "$(q -c "select reported_micros, unaccounted_micros, settled_micros from public.assistant_usage where id = '$ID'")"

# ---------- Who may call the functions and write the tables ----------
ARGS="'owner-1', 3, 1000, 0, 'test-model', '$TZ_LA', 600"
for role in anon authenticated; do
  expect_error "$role cannot execute reserve" "permission denied for function" -c "set role $role" -c "select $RESERVE($ARGS)"
  expect_error "$role cannot execute settle" "permission denied for function" -c "set role $role" -c "select public.settle_assistant_usage('$ID', 'none', 0, 0, null, 0, 0, 0, 0, 0, 0, 0)"
  expect_error "$role cannot execute set_assistant_budget" "permission denied for function" -c "set role $role" -c "select public.set_assistant_budget('limit_day', null, 1, 'x', 'x')"
  expect_error "$role cannot execute the totals" "permission denied for function" -c "set role $role" -c "select public.assistant_usage_totals('$TZ_LA', 600)"
  expect_error "$role cannot insert usage" "permission denied for table" -c "set role $role" -c "insert into public.assistant_usage (owner_id, period_day, period_month, model, reserved_input_tokens, reserved_output_tokens) values ('x', current_date, date_trunc('month', current_date)::date, 'm', 0, 0)"
  expect_error "$role cannot update usage" "permission denied for table" -c "set role $role" -c "update public.assistant_usage set command = 'none'"
  expect_error "$role cannot write prices" "permission denied for table" -c "set role $role" -c "insert into public.assistant_model_prices (model) values ('m')"
done
expect_error "anon cannot read usage" "permission denied for table" -c "set role anon" -c "select count(*) from public.assistant_usage"
check "authenticated may select, but RLS shows it no rows" 0 "$(q -c "set role authenticated" -c "select set_config('request.jwt.claim.role', 'authenticated', false) is not null" -c "select count(*) from public.assistant_usage" | tail -1)"
check "service_role can reserve" t "$(q -c "set role service_role" -c "select set_config('request.jwt.claim.role', 'service_role', false) is not null" -c "select ($RESERVE($ARGS)) ? 'id'" | tail -1)"
check "service_role can change a setting with its audit row" t "$(q -c "set role service_role" -c "select set_config('request.jwt.claim.role', 'service_role', false) is not null" -c "select public.set_assistant_budget('limit_request', null, 2000000, 'owner-1', 'owner@example.com')" -c "select (select limit_request_micros = 2000000 from public.assistant_settings where id) and (select tool = 'budget:limit_request' from public.assistant_audit order by created_at desc limit 1)" | tail -1)"
check "service_role can read the totals" t "$(q -c "set role service_role" -c "select (public.assistant_usage_totals('$TZ_LA', 600)) ? 'thisMonth'" | tail -1)"

echo
echo "$PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
