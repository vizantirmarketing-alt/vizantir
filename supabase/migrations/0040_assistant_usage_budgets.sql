-- MUST BE APPLIED MANUALLY IN THE SUPABASE SQL EDITOR.
-- This project has no migrate runner. Pasting this file is the apply step.
-- This file has not been applied to the database.
--
-- Apply this BEFORE deploying the code that reads it (docs/ai/JARVIS_PROGRESS.md,
-- O1). If the code runs first it fails closed: every OLDIN request is refused
-- with a plain message that usage tracking is not set up, nothing is sent to
-- the model, and the Usage tab says the same. The rest of the dashboard does
-- not read these tables or columns.
--
-- Usage tracking and budgets for OLDIN (/intel/ai), enforced in code outside
-- the model:
--   assistant_usage          one row per OLDIN request: the owner (the signed
--                            in Intel user's id), the command (a code only),
--                            its state (reserved while running, settled,
--                            abandoned), the Los Angeles day and month it was
--                            opened in, the model it was for and the model
--                            the provider reported, model calls and attempts,
--                            the worst case of the call reserved last and the
--                            request's committed amount (what it had used
--                            before that call plus that call's worst case),
--                            the provider-reported tokens (input, output,
--                            cache read, cache creation; the running figures
--                            while it runs, the final ones once settled) and
--                            their estimated cost, the attempts with no
--                            reported usage and their conservative estimate,
--                            the settled estimate, the prices used, and when
--                            it was opened and settled. No instruction text,
--                            no answer text, no record content.
--   assistant_model_prices   the owner's prices per model name, in
--                            micro-dollars per million tokens, with when and
--                            by whom each was set. None are shipped.
--   assistant_settings       three new nullable columns: the per request,
--                            daily and monthly limits in micro-dollars. None
--                            are shipped.
--
--   assistant_usage_day(...)       the local calendar day of an instant.
--   assistant_price_cost(...)      tokens times prices, each category rounded
--                                  up to a whole micro-dollar, as the code
--                                  does (lib/budget/money.ts).
--   open_assistant_usage(...)      records a request's row, before any model
--                                  call. Reserves nothing. Marks requests
--                                  older than the abandon bound as abandoned
--                                  and checks the settings row can be read.
--   reserve_assistant_call(...)    immediately before each model call, under
--                                  one advisory lock, so two calls at once are
--                                  counted one after the other: marks requests
--                                  older than the abandon bound as abandoned,
--                                  reads the limits and the prices, and
--                                  computes the request's committed amount as
--                                  what it has used so far plus the next
--                                  call's worst case. Refuses with the
--                                  limit's code when that passes the per
--                                  request limit, or, added to every other
--                                  request's committed amount for the day or
--                                  the month, the daily or monthly limit;
--                                  otherwise stores the used-so-far figures
--                                  and the committed amount on the row. A
--                                  settled, abandoned, confirm-click or
--                                  unknown row is refused and nothing changes.
--   settle_assistant_usage(...)    writes the usage once. A second settle of
--                                  the same row changes nothing; an abandoned
--                                  row is never settled and keeps counting at
--                                  its committed amount.
--   set_assistant_budget(...)      one limit or one price, and its audit row,
--                                  in one transaction.
--   assistant_usage_totals(...)    today's and this month's totals for the
--                                  Usage tab. Read-only.
--
-- Additive: no existing table, column, constraint or function changes.
-- assistant_audit is written with codes its 0037 to 0039 checks already
-- allow, so no check is widened:
--   a limit or price change (here, set_assistant_budget): tool
--     'budget:<setting>' (letters, underscores and a colon), class 'owner',
--     phase 'control', outcome 'changed', reason 'value_set' or
--     'value_cleared';
--   a request refused for money (written by the application, lib/assistant
--     run.ts): tool the command code, or 'budget:spending' before the
--     command is known, class 'none', phase 'read', outcome 'denied', reason
--     'request_limit', 'day_limit', 'month_limit' or 'price_missing'.
-- No amount is written into a reason (the reason check allows no digits);
-- the new value is on the settings row or the price row.
--
-- RLS follows 0037 to 0039: enabled, one service_role policy, explicit
-- grants, anon revoked, functions executable by service_role only.
--
-- Re-runnable: tables, columns, indexes and policies are created only when
-- missing, checks are dropped and re-added, and functions are created or
-- replaced.

begin;

/* ---------- Limits on the settings row ---------- */

alter table public.assistant_settings add column if not exists limit_request_micros bigint;
alter table public.assistant_settings add column if not exists limit_day_micros bigint;
alter table public.assistant_settings add column if not exists limit_month_micros bigint;

-- Each limit is optional; when set, more than nothing and at most $10,000.
alter table public.assistant_settings drop constraint if exists assistant_settings_limits_check;
alter table public.assistant_settings
  add constraint assistant_settings_limits_check
  check ((limit_request_micros is null or limit_request_micros between 1 and 10000000000)
     and (limit_day_micros is null or limit_day_micros between 1 and 10000000000)
     and (limit_month_micros is null or limit_month_micros between 1 and 10000000000));

/* ---------- Prices per model ---------- */

create table if not exists public.assistant_model_prices (
  model                  text        primary key,
  input_micros           bigint,
  output_micros          bigint,
  cache_read_micros      bigint,
  cache_creation_micros  bigint,
  set_at                 timestamptz not null default now(),
  set_by_id              text,
  set_by_email           text
);

alter table public.assistant_model_prices drop constraint if exists assistant_model_prices_model_check;
alter table public.assistant_model_prices
  add constraint assistant_model_prices_model_check
  check (model ~ '^[A-Za-z0-9._:-]{1,100}$');

-- Micro-dollars per million tokens: 0 to $1,000 each.
alter table public.assistant_model_prices drop constraint if exists assistant_model_prices_values_check;
alter table public.assistant_model_prices
  add constraint assistant_model_prices_values_check
  check ((input_micros is null or input_micros between 0 and 1000000000)
     and (output_micros is null or output_micros between 0 and 1000000000)
     and (cache_read_micros is null or cache_read_micros between 0 and 1000000000)
     and (cache_creation_micros is null or cache_creation_micros between 0 and 1000000000));

alter table public.assistant_model_prices drop constraint if exists assistant_model_prices_set_by_check;
alter table public.assistant_model_prices
  add constraint assistant_model_prices_set_by_check
  check ((set_by_id is null or char_length(set_by_id) <= 64)
     and (set_by_email is null or char_length(set_by_email) <= 320));

/* ---------- Usage, one row per request ---------- */

create table if not exists public.assistant_usage (
  id                              uuid        primary key default gen_random_uuid(),
  owner_id                        text        not null,
  command                         text        not null default 'none',
  state                           text        not null default 'reserved',
  period_day                      date        not null,
  period_month                    date        not null,
  model                           text        not null,
  reported_model                  text,
  model_calls                     integer     not null default 0,
  attempts                        integer     not null default 0,
  reserved_input_tokens           bigint      not null,
  reserved_output_tokens          bigint      not null,
  reserved_micros                 bigint,
  reported_input_tokens           bigint      not null default 0,
  reported_output_tokens          bigint      not null default 0,
  reported_cache_read_tokens      bigint      not null default 0,
  reported_cache_creation_tokens  bigint      not null default 0,
  reported_micros                 bigint,
  unaccounted_attempts            integer     not null default 0,
  unaccounted_input_tokens        bigint      not null default 0,
  unaccounted_output_tokens       bigint      not null default 0,
  unaccounted_micros              bigint,
  settled_micros                  bigint,
  price_snapshot                  jsonb,
  created_at                      timestamptz not null default now(),
  settled_at                      timestamptz
);

alter table public.assistant_usage drop constraint if exists assistant_usage_owner_check;
alter table public.assistant_usage
  add constraint assistant_usage_owner_check check (char_length(owner_id) between 1 and 64);

-- A command code (or 'none' before one is known, 'confirm' for a click), never text.
alter table public.assistant_usage drop constraint if exists assistant_usage_command_check;
alter table public.assistant_usage
  add constraint assistant_usage_command_check check (command ~ '^[a-z_]{1,64}$');

alter table public.assistant_usage drop constraint if exists assistant_usage_state_check;
alter table public.assistant_usage
  add constraint assistant_usage_state_check
  check (state in ('reserved', 'settled', 'abandoned') and ((state = 'settled') = (settled_at is not null)));

alter table public.assistant_usage drop constraint if exists assistant_usage_period_check;
alter table public.assistant_usage
  add constraint assistant_usage_period_check
  check (period_month = date_trunc('month', period_day)::date);

alter table public.assistant_usage drop constraint if exists assistant_usage_model_check;
alter table public.assistant_usage
  add constraint assistant_usage_model_check
  check (model ~ '^[A-Za-z0-9._:-]{1,100}$' and (reported_model is null or reported_model ~ '^[A-Za-z0-9._:-]{1,100}$'));

alter table public.assistant_usage drop constraint if exists assistant_usage_counts_check;
alter table public.assistant_usage
  add constraint assistant_usage_counts_check
  check (model_calls >= 0 and attempts >= 0 and unaccounted_attempts between 0 and attempts
     and reserved_input_tokens >= 0 and reserved_output_tokens >= 0
     and reported_input_tokens >= 0 and reported_output_tokens >= 0
     and reported_cache_read_tokens >= 0 and reported_cache_creation_tokens >= 0
     and unaccounted_input_tokens >= 0 and unaccounted_output_tokens >= 0
     and (reserved_micros is null or reserved_micros >= 0)
     and (reported_micros is null or reported_micros >= 0)
     and (unaccounted_micros is null or unaccounted_micros >= 0)
     and (settled_micros is null or settled_micros >= 0));

create index if not exists assistant_usage_period_day_idx on public.assistant_usage (period_day);
create index if not exists assistant_usage_period_month_idx on public.assistant_usage (period_month);
create index if not exists assistant_usage_reserved_idx on public.assistant_usage (created_at) where state = 'reserved';

/* ---------- Functions ---------- */

-- The local calendar day of an instant, in the time zone given.
create or replace function public.assistant_usage_day(p_at timestamptz, p_time_zone text)
returns date
language sql
stable
set search_path = public
as $$
  select (p_at at time zone p_time_zone)::date;
$$;

-- Tokens at prices per million tokens, each category rounded up to a whole
-- micro-dollar, then summed (lib/budget/usage.ts tokensCost). Cache
-- categories with no price of their own use the input price. Null when the
-- input or output price is not set.
create or replace function public.assistant_price_cost(
  p_input bigint, p_output bigint, p_cache_read bigint, p_cache_creation bigint,
  p_price_input bigint, p_price_output bigint, p_price_cache_read bigint, p_price_cache_creation bigint
)
returns bigint
language sql
immutable
set search_path = public
as $$
  select case when p_price_input is null or p_price_output is null then null else
    ceil(p_input::numeric * p_price_input / 1000000)::bigint
    + ceil(p_output::numeric * p_price_output / 1000000)::bigint
    + ceil(p_cache_read::numeric * coalesce(p_price_cache_read, p_price_input) / 1000000)::bigint
    + ceil(p_cache_creation::numeric * coalesce(p_price_cache_creation, p_price_input) / 1000000)::bigint
  end;
$$;

-- Open a request's row, before any model call. Reserves nothing: its
-- committed amount is 0 until its first call is reserved. A confirm click
-- (p_confirm) gets the command 'confirm' and never takes a reservation.
-- Returns {"id": "..."}.
create or replace function public.open_assistant_usage(
  p_owner                 text,
  p_confirm               boolean,
  p_model                 text,
  p_time_zone             text,
  p_abandon_after_seconds integer
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_day   date;
  v_month date;
  v_id    uuid;
begin
  if p_confirm is null or p_abandon_after_seconds is null or p_abandon_after_seconds < 1 then
    raise exception 'invalid_reservation';
  end if;

  -- Every open, reservation and settlement, one after the other, released at commit or rollback.
  perform pg_advisory_xact_lock(hashtext('assistant_usage'));

  update public.assistant_usage
  set state = 'abandoned'
  where state = 'reserved'
    and created_at < now() - make_interval(secs => p_abandon_after_seconds);

  -- The limits and prices are read on every call reservation; a request whose settings cannot be read does not start.
  perform 1 from public.assistant_settings where id = true;
  if not found then
    raise exception 'settings_row_missing';
  end if;

  v_day := public.assistant_usage_day(now(), p_time_zone);
  v_month := date_trunc('month', v_day)::date;

  insert into public.assistant_usage (
    owner_id, command, state, period_day, period_month, model,
    reserved_input_tokens, reserved_output_tokens, reserved_micros
  )
  values (
    p_owner, case when p_confirm then 'confirm' else 'none' end, 'reserved', v_day, v_month, p_model, 0, 0, 0
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id);
end;
$$;

-- Reserve one model call of an open request, or refuse. Given what the
-- request has used so far (provider-reported tokens by category, the model
-- the provider reported, and unaccounted attempts with their estimate) and
-- the next call's worst case. Returns {"committed": <micro-dollars or null>}
-- when reserved, {"refusal": "request_limit" | "day_limit" | "month_limit" |
-- "price_missing"} when refused, or {"closed": true} when the row is settled,
-- abandoned, a confirm click or not found (nothing changes).
create or replace function public.reserve_assistant_call(
  p_id                    uuid,
  p_calls                 integer,
  p_attempts              integer,
  p_reported_model        text,
  p_input                 bigint,
  p_output                bigint,
  p_cache_read            bigint,
  p_cache_creation        bigint,
  p_unaccounted_attempts  integer,
  p_unaccounted_input     bigint,
  p_unaccounted_output    bigint,
  p_next_input            bigint,
  p_next_output           bigint,
  p_abandon_after_seconds integer
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_row       public.assistant_usage%rowtype;
  v_settings  public.assistant_settings%rowtype;
  v_price     public.assistant_model_prices%rowtype;
  v_reported  public.assistant_model_prices%rowtype;
  v_priced    boolean;
  v_has_reported boolean;
  v_committed bigint;
  v_day_others   bigint := 0;
  v_month_others bigint := 0;
begin
  if p_calls is null or p_attempts is null or p_input is null or p_output is null or p_cache_read is null or p_cache_creation is null
     or p_unaccounted_attempts is null or p_unaccounted_input is null or p_unaccounted_output is null
     or p_next_input is null or p_next_output is null or p_abandon_after_seconds is null
     or p_calls < 0 or p_attempts < 0 or p_input < 0 or p_output < 0 or p_cache_read < 0 or p_cache_creation < 0
     or p_unaccounted_attempts < 0 or p_unaccounted_attempts > p_attempts or p_unaccounted_input < 0 or p_unaccounted_output < 0
     or p_next_input < 0 or p_next_output < 0 or p_abandon_after_seconds < 1 then
    raise exception 'invalid_reservation';
  end if;

  perform pg_advisory_xact_lock(hashtext('assistant_usage'));

  update public.assistant_usage
  set state = 'abandoned'
  where state = 'reserved'
    and created_at < now() - make_interval(secs => p_abandon_after_seconds);

  select * into v_row from public.assistant_usage where id = p_id for update;
  if not found or v_row.state <> 'reserved' or v_row.command = 'confirm' then
    return jsonb_build_object('closed', true);
  end if;

  select * into v_settings from public.assistant_settings where id = true;
  if not found then
    raise exception 'settings_row_missing';
  end if;

  select * into v_price from public.assistant_model_prices where model = v_row.model;
  v_priced := found and v_price.input_micros is not null and v_price.output_micros is not null;
  select * into v_reported from public.assistant_model_prices where model = p_reported_model;
  v_has_reported := found and v_reported.input_micros is not null and v_reported.output_micros is not null;

  -- Used so far: reported tokens at the reported model's price (the requested
  -- model's when that has none), unaccounted attempts at the requested
  -- model's price; then the next call's worst case at the requested price.
  -- Not estimated (null) when the requested model has no price.
  v_committed := case when not v_priced then null else
    (case
      when p_input = 0 and p_output = 0 and p_cache_read = 0 and p_cache_creation = 0 then 0
      when v_has_reported then public.assistant_price_cost(p_input, p_output, p_cache_read, p_cache_creation,
        v_reported.input_micros, v_reported.output_micros, v_reported.cache_read_micros, v_reported.cache_creation_micros)
      else public.assistant_price_cost(p_input, p_output, p_cache_read, p_cache_creation,
        v_price.input_micros, v_price.output_micros, v_price.cache_read_micros, v_price.cache_creation_micros)
    end)
    + (case when p_unaccounted_attempts = 0 then 0 else public.assistant_price_cost(p_unaccounted_input, p_unaccounted_output, 0, 0,
        v_price.input_micros, v_price.output_micros, v_price.cache_read_micros, v_price.cache_creation_micros) end)
    + public.assistant_price_cost(p_next_input, p_next_output, 0, 0,
        v_price.input_micros, v_price.output_micros, v_price.cache_read_micros, v_price.cache_creation_micros)
  end;

  if v_settings.limit_request_micros is not null or v_settings.limit_day_micros is not null or v_settings.limit_month_micros is not null then
    if not v_priced then
      return jsonb_build_object('refusal', 'price_missing');
    end if;

    -- Every other request of this row's month: its estimate, or, with none, its tokens at the current price.
    select
      coalesce(sum(c.committed) filter (where c.period_day = v_row.period_day), 0),
      coalesce(sum(c.committed), 0)
    into v_day_others, v_month_others
    from (
      select u.period_day,
        case when u.state = 'settled' then coalesce(u.settled_micros,
            public.assistant_price_cost(u.reported_input_tokens, u.reported_output_tokens, u.reported_cache_read_tokens, u.reported_cache_creation_tokens,
              v_price.input_micros, v_price.output_micros, v_price.cache_read_micros, v_price.cache_creation_micros)
            + public.assistant_price_cost(u.unaccounted_input_tokens, u.unaccounted_output_tokens, 0, 0,
              v_price.input_micros, v_price.output_micros, v_price.cache_read_micros, v_price.cache_creation_micros))
          else coalesce(u.reserved_micros,
            public.assistant_price_cost(u.reported_input_tokens, u.reported_output_tokens, u.reported_cache_read_tokens, u.reported_cache_creation_tokens,
              v_price.input_micros, v_price.output_micros, v_price.cache_read_micros, v_price.cache_creation_micros)
            + public.assistant_price_cost(u.unaccounted_input_tokens, u.unaccounted_output_tokens, 0, 0,
              v_price.input_micros, v_price.output_micros, v_price.cache_read_micros, v_price.cache_creation_micros)
            + public.assistant_price_cost(u.reserved_input_tokens, u.reserved_output_tokens, 0, 0,
              v_price.input_micros, v_price.output_micros, v_price.cache_read_micros, v_price.cache_creation_micros))
        end as committed
      from public.assistant_usage u
      where u.period_month = v_row.period_month
        and u.id <> v_row.id
    ) c;

    if v_settings.limit_request_micros is not null and v_committed > v_settings.limit_request_micros then
      return jsonb_build_object('refusal', 'request_limit');
    end if;
    if v_settings.limit_day_micros is not null and v_day_others + v_committed > v_settings.limit_day_micros then
      return jsonb_build_object('refusal', 'day_limit');
    end if;
    if v_settings.limit_month_micros is not null and v_month_others + v_committed > v_settings.limit_month_micros then
      return jsonb_build_object('refusal', 'month_limit');
    end if;
  end if;

  update public.assistant_usage
  set
    model_calls                    = p_calls + 1,
    attempts                       = p_attempts,
    reported_model                 = p_reported_model,
    reported_input_tokens          = p_input,
    reported_output_tokens         = p_output,
    reported_cache_read_tokens     = p_cache_read,
    reported_cache_creation_tokens = p_cache_creation,
    unaccounted_attempts           = p_unaccounted_attempts,
    unaccounted_input_tokens       = p_unaccounted_input,
    unaccounted_output_tokens      = p_unaccounted_output,
    reserved_input_tokens          = p_next_input,
    reserved_output_tokens         = p_next_output,
    reserved_micros                = v_committed,
    price_snapshot                 = case when v_priced then jsonb_build_object('requested', jsonb_build_object(
      'model', v_price.model, 'input', v_price.input_micros, 'output', v_price.output_micros,
      'cacheRead', v_price.cache_read_micros, 'cacheCreation', v_price.cache_creation_micros, 'setAt', v_price.set_at)) else null end
  where id = v_row.id;

  return jsonb_build_object('committed', v_committed);
end;
$$;

-- Settle one reservation, once. Returns true when this call settled it,
-- false when it was already settled, abandoned or not found (nothing changes).
create or replace function public.settle_assistant_usage(
  p_id                   uuid,
  p_command              text,
  p_calls                integer,
  p_attempts             integer,
  p_reported_model       text,
  p_input                bigint,
  p_output               bigint,
  p_cache_read           bigint,
  p_cache_creation       bigint,
  p_unaccounted_attempts integer,
  p_unaccounted_input    bigint,
  p_unaccounted_output   bigint
)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  v_row       public.assistant_usage%rowtype;
  v_requested public.assistant_model_prices%rowtype;
  v_reported  public.assistant_model_prices%rowtype;
  v_has_requested boolean;
  v_has_reported  boolean;
  v_reported_micros    bigint;
  v_unaccounted_micros bigint;
begin
  perform pg_advisory_xact_lock(hashtext('assistant_usage'));

  select * into v_row from public.assistant_usage where id = p_id for update;
  if not found or v_row.state <> 'reserved' then
    return false;
  end if;

  select * into v_requested from public.assistant_model_prices where model = v_row.model;
  v_has_requested := found and v_requested.input_micros is not null and v_requested.output_micros is not null;
  select * into v_reported from public.assistant_model_prices where model = p_reported_model;
  v_has_reported := found and v_reported.input_micros is not null and v_reported.output_micros is not null;

  -- Reported usage at the reported model's price; none reported is nothing to price.
  v_reported_micros := case
    when p_input = 0 and p_output = 0 and p_cache_read = 0 and p_cache_creation = 0 then 0
    when v_has_reported then public.assistant_price_cost(p_input, p_output, p_cache_read, p_cache_creation,
      v_reported.input_micros, v_reported.output_micros, v_reported.cache_read_micros, v_reported.cache_creation_micros)
    else null
  end;
  -- Unaccounted attempts at the price of the model the request was made for.
  v_unaccounted_micros := case
    when p_unaccounted_attempts = 0 then 0
    when v_has_requested then public.assistant_price_cost(p_unaccounted_input, p_unaccounted_output, 0, 0,
      v_requested.input_micros, v_requested.output_micros, v_requested.cache_read_micros, v_requested.cache_creation_micros)
    else null
  end;

  update public.assistant_usage
  set
    state                          = 'settled',
    settled_at                     = now(),
    command                        = p_command,
    reported_model                 = p_reported_model,
    model_calls                    = p_calls,
    attempts                       = p_attempts,
    reported_input_tokens          = p_input,
    reported_output_tokens         = p_output,
    reported_cache_read_tokens     = p_cache_read,
    reported_cache_creation_tokens = p_cache_creation,
    reported_micros                = v_reported_micros,
    unaccounted_attempts           = p_unaccounted_attempts,
    unaccounted_input_tokens       = p_unaccounted_input,
    unaccounted_output_tokens      = p_unaccounted_output,
    unaccounted_micros             = v_unaccounted_micros,
    settled_micros                 = case when v_reported_micros is null or v_unaccounted_micros is null then null else v_reported_micros + v_unaccounted_micros end,
    price_snapshot                 = coalesce(price_snapshot, '{}'::jsonb)
      || case when v_has_reported then jsonb_build_object('reported', jsonb_build_object(
        'model', v_reported.model, 'input', v_reported.input_micros, 'output', v_reported.output_micros,
        'cacheRead', v_reported.cache_read_micros, 'cacheCreation', v_reported.cache_creation_micros, 'setAt', v_reported.set_at)) else '{}'::jsonb end
  where id = p_id;

  return true;
end;
$$;

-- One limit or one price, and its audit row, in one transaction. p_micros
-- null clears it. p_model is used for prices only.
create or replace function public.set_assistant_budget(
  p_setting     text,
  p_model       text,
  p_micros      bigint,
  p_actor_id    text,
  p_actor_email text
)
returns void
language plpgsql
set search_path = public
as $$
begin
  if p_setting in ('limit_request', 'limit_day', 'limit_month') then
    if p_micros is not null and (p_micros < 1 or p_micros > 10000000000) then
      raise exception 'limit_out_of_range';
    end if;
    update public.assistant_settings
    set
      limit_request_micros = case when p_setting = 'limit_request' then p_micros else limit_request_micros end,
      limit_day_micros     = case when p_setting = 'limit_day' then p_micros else limit_day_micros end,
      limit_month_micros   = case when p_setting = 'limit_month' then p_micros else limit_month_micros end
    where id = true;
    if not found then
      raise exception 'settings_row_missing';
    end if;
  elsif p_setting in ('price_input', 'price_output', 'price_cache_read', 'price_cache_creation') then
    if p_model is null or p_model !~ '^[A-Za-z0-9._:-]{1,100}$' then
      raise exception 'invalid_model';
    end if;
    if p_micros is not null and (p_micros < 0 or p_micros > 1000000000) then
      raise exception 'price_out_of_range';
    end if;
    insert into public.assistant_model_prices (model) values (p_model) on conflict (model) do nothing;
    update public.assistant_model_prices
    set
      input_micros          = case when p_setting = 'price_input' then p_micros else input_micros end,
      output_micros         = case when p_setting = 'price_output' then p_micros else output_micros end,
      cache_read_micros     = case when p_setting = 'price_cache_read' then p_micros else cache_read_micros end,
      cache_creation_micros = case when p_setting = 'price_cache_creation' then p_micros else cache_creation_micros end,
      set_at                = now(),
      set_by_id             = p_actor_id,
      set_by_email          = p_actor_email
    where model = p_model;
    delete from public.assistant_model_prices
    where model = p_model and input_micros is null and output_micros is null and cache_read_micros is null and cache_creation_micros is null;
  else
    raise exception 'unknown_setting';
  end if;

  insert into public.assistant_audit (actor_id, actor_email, tool, action_class, phase, outcome, reason)
  values (
    p_actor_id,
    p_actor_email,
    'budget:' || p_setting,
    'owner',
    'control',
    'changed',
    case when p_micros is null then 'value_cleared' else 'value_set' end
  );
end;
$$;

-- Today's and this month's totals, by each row's own day and month. A
-- request older than the abandon bound is shown as abandoned even before the
-- next open or reservation marks it. Outstanding is the requests still
-- running, the model calls they have reserved and their committed amount.
-- Read-only.
create or replace function public.assistant_usage_totals(p_time_zone text, p_abandon_after_seconds integer)
returns jsonb
language sql
stable
set search_path = public
as $$
  with bounds as (
    select public.assistant_usage_day(now(), p_time_zone) as day
  ),
  month_rows as (
    select u.*,
      case when u.state = 'reserved' and u.created_at < now() - make_interval(secs => p_abandon_after_seconds) then 'abandoned' else u.state end as shown_state
    from public.assistant_usage u, bounds b
    where u.period_month = date_trunc('month', b.day)::date
  ),
  totals as (
    select scope.name,
      jsonb_build_object(
        'requests', count(r.id),
        'modelCalls', coalesce(sum(r.model_calls), 0),
        'attempts', coalesce(sum(r.attempts), 0),
        'reportedInput', coalesce(sum(r.reported_input_tokens), 0),
        'reportedOutput', coalesce(sum(r.reported_output_tokens), 0),
        'reportedCacheRead', coalesce(sum(r.reported_cache_read_tokens), 0),
        'reportedCacheCreation', coalesce(sum(r.reported_cache_creation_tokens), 0),
        'unaccountedAttempts', coalesce(sum(r.unaccounted_attempts), 0),
        'unaccountedInput', coalesce(sum(r.unaccounted_input_tokens), 0),
        'unaccountedOutput', coalesce(sum(r.unaccounted_output_tokens), 0),
        'reportedCost', coalesce(sum(r.reported_micros) filter (where r.shown_state = 'settled' and r.settled_micros is not null), 0),
        'unaccountedCost', coalesce(sum(r.unaccounted_micros) filter (where r.shown_state = 'settled' and r.settled_micros is not null), 0),
        'outstanding', count(r.id) filter (where r.shown_state = 'reserved'),
        'outstandingCalls', coalesce(sum(r.model_calls) filter (where r.shown_state = 'reserved'), 0),
        'outstandingCost', coalesce(sum(r.reserved_micros) filter (where r.shown_state = 'reserved'), 0),
        'abandoned', count(r.id) filter (where r.shown_state = 'abandoned'),
        'abandonedCost', coalesce(sum(r.reserved_micros) filter (where r.shown_state = 'abandoned'), 0),
        'notEstimated', count(r.id) filter (where (r.shown_state = 'settled' and r.settled_micros is null) or (r.shown_state <> 'settled' and r.reserved_micros is null))
      ) as figures
    from (values ('today'), ('thisMonth')) as scope(name)
    cross join bounds b
    left join month_rows r on scope.name = 'thisMonth' or r.period_day = b.day
    group by scope.name
  )
  select jsonb_build_object(
    'day', (select day from bounds),
    'month', (select date_trunc('month', day)::date from bounds),
    'today', (select figures from totals where name = 'today'),
    'thisMonth', (select figures from totals where name = 'thisMonth')
  );
$$;

/* ---------- RLS, policies and grants ---------- */

alter table public.assistant_usage enable row level security;
alter table public.assistant_model_prices enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['assistant_usage', 'assistant_model_prices']
  loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public'
        and tablename = t
        and policyname = t || '_service_role'
    ) then
      execute format(
        'create policy %I on public.%I for all using (auth.role() = %L) with check (auth.role() = %L)',
        t || '_service_role', t, 'service_role', 'service_role'
      );
    end if;
  end loop;
end
$$;

revoke all on public.assistant_usage from anon;
revoke all on public.assistant_model_prices from anon;

grant select, insert, update, delete on public.assistant_usage to service_role;
grant select, insert, update, delete on public.assistant_model_prices to service_role;
grant select on public.assistant_usage to authenticated;
grant select on public.assistant_model_prices to authenticated;

revoke execute on function public.assistant_usage_day(timestamptz, text) from public, anon, authenticated;
revoke execute on function public.assistant_price_cost(bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint) from public, anon, authenticated;
revoke execute on function public.open_assistant_usage(text, boolean, text, text, integer) from public, anon, authenticated;
revoke execute on function public.reserve_assistant_call(uuid, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint, bigint, bigint, integer) from public, anon, authenticated;
revoke execute on function public.settle_assistant_usage(uuid, text, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint) from public, anon, authenticated;
revoke execute on function public.set_assistant_budget(text, text, bigint, text, text) from public, anon, authenticated;
revoke execute on function public.assistant_usage_totals(text, integer) from public, anon, authenticated;
grant execute on function public.assistant_usage_day(timestamptz, text) to service_role;
grant execute on function public.assistant_price_cost(bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint) to service_role;
grant execute on function public.open_assistant_usage(text, boolean, text, text, integer) to service_role;
grant execute on function public.reserve_assistant_call(uuid, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint, bigint, bigint, integer) to service_role;
grant execute on function public.settle_assistant_usage(uuid, text, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint) to service_role;
grant execute on function public.set_assistant_budget(text, text, bigint, text, text) to service_role;
grant execute on function public.assistant_usage_totals(text, integer) to service_role;

commit;

-- Proof: one row. Expect both table flags and both rls flags true, both
-- policy counts 1, usage_columns 26, prices_columns 8, the three settings
-- limit columns true and settings_limits_check true, usage_checks 6 (owner,
-- command, state, period, model, counts), prices_checks 3 (model, values,
-- set_by), all three usage indexes true, every *_fn flag true (open_fn and
-- reserve_fn are the open and the per-call reservation), every *_service
-- flag true, every *_anon and *_authenticated execute flag false, the anon
-- table flags false, the authenticated write flags false, authenticated
-- select true on both (RLS then limits it to nothing), limits_unset true and
-- prices_rows 0 on a first apply (none are shipped), no_request_reserve_fn
-- true (the earlier per request reservation function does not exist), and
-- the four audit_* flags true: the existing assistant_audit checks already
-- allow a budget refusal row (outcome denied, class none, tool
-- budget:spending, reasons request_limit, day_limit, month_limit and
-- price_missing), so no check is widened.
select
  to_regclass('public.assistant_usage') is not null as usage_table,
  to_regclass('public.assistant_model_prices') is not null as prices_table,
  (select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.assistant_usage')) as usage_rls,
  (select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.assistant_model_prices')) as prices_rls,
  (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'assistant_usage') as usage_policies,
  (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'assistant_model_prices') as prices_policies,
  (select count(*) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'assistant_usage'
     and c.column_name in ('id', 'owner_id', 'command', 'state', 'period_day', 'period_month', 'model', 'reported_model', 'model_calls', 'attempts',
       'reserved_input_tokens', 'reserved_output_tokens', 'reserved_micros', 'reported_input_tokens', 'reported_output_tokens',
       'reported_cache_read_tokens', 'reported_cache_creation_tokens', 'reported_micros', 'unaccounted_attempts', 'unaccounted_input_tokens',
       'unaccounted_output_tokens', 'unaccounted_micros', 'settled_micros', 'price_snapshot', 'created_at', 'settled_at')) as usage_columns,
  (select count(*) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'assistant_model_prices'
     and c.column_name in ('model', 'input_micros', 'output_micros', 'cache_read_micros', 'cache_creation_micros', 'set_at', 'set_by_id', 'set_by_email')) as prices_columns,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'assistant_settings' and column_name = 'limit_request_micros') as limit_request_column,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'assistant_settings' and column_name = 'limit_day_micros') as limit_day_column,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'assistant_settings' and column_name = 'limit_month_micros') as limit_month_column,
  exists (select 1 from pg_constraint where conrelid = to_regclass('public.assistant_settings') and conname = 'assistant_settings_limits_check') as settings_limits_check,
  (select count(*) from pg_constraint where conrelid = to_regclass('public.assistant_usage') and contype = 'c') as usage_checks,
  (select count(*) from pg_constraint where conrelid = to_regclass('public.assistant_model_prices') and contype = 'c') as prices_checks,
  to_regclass('public.assistant_usage_period_day_idx') is not null as usage_day_idx,
  to_regclass('public.assistant_usage_period_month_idx') is not null as usage_month_idx,
  to_regclass('public.assistant_usage_reserved_idx') is not null as usage_reserved_idx,
  to_regprocedure('public.assistant_usage_day(timestamptz, text)') is not null as day_fn,
  to_regprocedure('public.assistant_price_cost(bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint)') is not null as cost_fn,
  to_regprocedure('public.open_assistant_usage(text, boolean, text, text, integer)') is not null as open_fn,
  to_regprocedure('public.reserve_assistant_call(uuid, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint, bigint, bigint, integer)') is not null as reserve_fn,
  to_regprocedure('public.settle_assistant_usage(uuid, text, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint)') is not null as settle_fn,
  to_regprocedure('public.set_assistant_budget(text, text, bigint, text, text)') is not null as budget_fn,
  to_regprocedure('public.assistant_usage_totals(text, integer)') is not null as totals_fn,
  has_function_privilege('service_role', 'public.open_assistant_usage(text, boolean, text, text, integer)', 'EXECUTE') as open_fn_service,
  has_function_privilege('service_role', 'public.reserve_assistant_call(uuid, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint, bigint, bigint, integer)', 'EXECUTE') as reserve_fn_service,
  has_function_privilege('service_role', 'public.settle_assistant_usage(uuid, text, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint)', 'EXECUTE') as settle_fn_service,
  has_function_privilege('service_role', 'public.set_assistant_budget(text, text, bigint, text, text)', 'EXECUTE') as budget_fn_service,
  has_function_privilege('service_role', 'public.assistant_usage_totals(text, integer)', 'EXECUTE') as totals_fn_service,
  has_function_privilege('anon', 'public.open_assistant_usage(text, boolean, text, text, integer)', 'EXECUTE') as open_fn_anon,
  has_function_privilege('authenticated', 'public.open_assistant_usage(text, boolean, text, text, integer)', 'EXECUTE') as open_fn_authenticated,
  has_function_privilege('anon', 'public.reserve_assistant_call(uuid, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint, bigint, bigint, integer)', 'EXECUTE') as reserve_fn_anon,
  has_function_privilege('authenticated', 'public.reserve_assistant_call(uuid, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint, bigint, bigint, integer)', 'EXECUTE') as reserve_fn_authenticated,
  has_function_privilege('anon', 'public.settle_assistant_usage(uuid, text, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint)', 'EXECUTE') as settle_fn_anon,
  has_function_privilege('authenticated', 'public.settle_assistant_usage(uuid, text, integer, integer, text, bigint, bigint, bigint, bigint, integer, bigint, bigint)', 'EXECUTE') as settle_fn_authenticated,
  has_function_privilege('anon', 'public.set_assistant_budget(text, text, bigint, text, text)', 'EXECUTE') as budget_fn_anon,
  has_function_privilege('authenticated', 'public.set_assistant_budget(text, text, bigint, text, text)', 'EXECUTE') as budget_fn_authenticated,
  has_function_privilege('anon', 'public.assistant_usage_totals(text, integer)', 'EXECUTE') as totals_fn_anon,
  has_function_privilege('authenticated', 'public.assistant_usage_totals(text, integer)', 'EXECUTE') as totals_fn_authenticated,
  has_function_privilege('authenticated', 'public.assistant_usage_day(timestamptz, text)', 'EXECUTE') as day_fn_authenticated,
  has_function_privilege('authenticated', 'public.assistant_price_cost(bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint)', 'EXECUTE') as cost_fn_authenticated,
  has_table_privilege('anon', 'public.assistant_usage', 'SELECT') as usage_anon_select,
  has_table_privilege('anon', 'public.assistant_usage', 'INSERT') as usage_anon_insert,
  has_table_privilege('anon', 'public.assistant_model_prices', 'SELECT') as prices_anon_select,
  has_table_privilege('anon', 'public.assistant_model_prices', 'INSERT') as prices_anon_insert,
  has_table_privilege('authenticated', 'public.assistant_usage', 'INSERT') as usage_authenticated_insert,
  has_table_privilege('authenticated', 'public.assistant_usage', 'UPDATE') as usage_authenticated_update,
  has_table_privilege('authenticated', 'public.assistant_model_prices', 'INSERT') as prices_authenticated_insert,
  has_table_privilege('authenticated', 'public.assistant_model_prices', 'UPDATE') as prices_authenticated_update,
  has_table_privilege('authenticated', 'public.assistant_usage', 'SELECT') as usage_authenticated_select,
  has_table_privilege('authenticated', 'public.assistant_model_prices', 'SELECT') as prices_authenticated_select,
  has_table_privilege('service_role', 'public.assistant_usage', 'INSERT') as usage_service_insert,
  has_table_privilege('service_role', 'public.assistant_model_prices', 'UPDATE') as prices_service_update,
  (select limit_request_micros is null and limit_day_micros is null and limit_month_micros is null from public.assistant_settings where id) as limits_unset,
  (select count(*) from public.assistant_model_prices) as prices_rows,
  to_regprocedure('public.reserve_assistant_usage(text, integer, bigint, bigint, text, text, integer)') is null as no_request_reserve_fn,
  coalesce((select pg_get_constraintdef(oid) ~ 'denied' from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and conname = 'assistant_audit_outcome_check'), false) as audit_outcome_allows_denied,
  coalesce((select pg_get_constraintdef(oid) ~ 'none' from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and conname = 'assistant_audit_action_class_check'), false) as audit_class_allows_none,
  coalesce((select 'budget:spending' ~ substring(pg_get_constraintdef(oid) from '''(\^[^'']*)''') from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and conname = 'assistant_audit_tool_check'), false) as audit_tool_allows_budget_spending,
  coalesce((select 'month_limit' ~ substring(pg_get_constraintdef(oid) from '''(\^[^'']*)''')
       and 'price_missing' ~ substring(pg_get_constraintdef(oid) from '''(\^[^'']*)''') from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and conname = 'assistant_audit_reason_check'), false) as audit_reason_allows_budget_codes;
