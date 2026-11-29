-- MUST BE APPLIED MANUALLY IN THE SUPABASE SQL EDITOR.
-- This project has no migrate runner. Pasting this file is the apply step.
-- This file has not been applied to the database.
--
-- Apply this BEFORE deploying the code that reads it (docs/ai/JARVIS_PROGRESS.md,
-- slice 2). If the code runs first it fails closed: the assistant's read-only
-- answers keep working, every research request from the assistant is refused
-- ("settings could not be read"), and the switch control and activity view
-- say they are unavailable. Nothing else in the dashboard reads these tables.
--
-- The assistant's owner controls (/intel/ai), made instant and durable:
--   assistant_settings  one row: the two switches, who changed them and when.
--                       The server also reads INTEL_ASSISTANT_ENABLED and
--                       INTEL_ASSISTANT_ACTIONS_ENABLED; a switch is on only
--                       when both the environment and this row say on.
--   assistant_audit     append-only: one row per policy decision, queued run
--                       and switch change. Identifiers and codes only: no
--                       instruction text, no answer text, no record content.
--                       The check constraints hold every text column to a
--                       short code, so free text cannot be stored.
--   set_assistant_switch(...)  changes one switch and writes its audit row in
--                       one transaction, as update_lead_status does (0015).
--                       Turning research requests off (actions) also cancels,
--                       in the same transaction, every prospect_runs row with
--                       source 'assistant' still in state 'requested', and
--                       writes one audit row per cancelled run with its run
--                       id. It sets exactly what the Prospect Research cancel
--                       sets (cancelProspectRun): state 'cancelled',
--                       finished_at and updated_at now. Claimed runs and runs
--                       from any other source are never touched. The runner's
--                       claim path is unchanged. Turning it back on revives
--                       nothing. Returns how many runs it cancelled.
--
-- Additive, except that set_assistant_switch updates prospect_runs as above.
-- No existing table, column, constraint or function is changed.
--
-- Append-only, at the database level, two ways:
--   1. grants: service_role and authenticated get SELECT and INSERT only on
--      assistant_audit (authenticated SELECT only). UPDATE, DELETE and
--      TRUNCATE are revoked from service_role, authenticated and anon. This
--      deliberately narrows CLAUDE.md's usual "select, insert, update,
--      delete" grant for this one table.
--   2. triggers: any UPDATE, DELETE or TRUNCATE raises an error, whichever
--      role runs it, including the table owner. The table owner or a
--      superuser can drop the triggers; either way that is a schema change,
--      not an edit through the API.
--   anon has no privileges on either table, and authenticated may only
--   SELECT (which RLS then limits to nothing, since only service_role has a
--   policy).
--
-- RLS follows the 0032 to 0036 pattern: enabled, one service_role policy,
-- explicit grants.
--
-- After applying, check every column of the final SELECT's single row.

begin;

create table if not exists public.assistant_settings (
  -- Always true: the primary key and the check together allow exactly one row.
  id                boolean     primary key default true,
  assistant_enabled boolean     not null default true,
  actions_enabled   boolean     not null default true,
  updated_at        timestamptz,
  updated_by_id     text,
  updated_by_email  text,
  constraint assistant_settings_single_row_check check (id),
  constraint assistant_settings_updated_by_check
    check ((updated_by_id is null or char_length(updated_by_id) <= 64)
       and (updated_by_email is null or char_length(updated_by_email) <= 320))
);

-- Both switches on, as the assistant ran before this table existed.
insert into public.assistant_settings (id) values (true)
on conflict (id) do nothing;

create table if not exists public.assistant_audit (
  id            uuid        primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  actor_id      text        not null,
  actor_email   text,
  -- A catalog command, "none", or "switch:assistant" / "switch:actions".
  tool          text        not null,
  action_class  text        not null,
  phase         text        not null,
  outcome       text        not null,
  reason        text,
  run_id        uuid,
  constraint assistant_audit_actor_check
    check (char_length(actor_id) between 1 and 64
       and (actor_email is null or char_length(actor_email) <= 320)),
  constraint assistant_audit_tool_check
    check (tool ~ '^[a-z_:]{1,64}$'),
  constraint assistant_audit_action_class_check
    check (action_class in ('A0', 'A2', 'none', 'owner')),
  constraint assistant_audit_phase_check
    check (phase in ('read', 'propose', 'execute', 'control')),
  constraint assistant_audit_outcome_check
    check (outcome in ('allowed', 'denied', 'queued', 'switched_on', 'switched_off', 'cancelled')),
  -- A deny reason from policy.ts, or 'actions_switched_off' on a cancelled run.
  constraint assistant_audit_reason_check
    check (reason is null or reason ~ '^[a-z_]{1,64}$')
);

create index if not exists assistant_audit_created_at_idx
  on public.assistant_audit (created_at desc);

create or replace function public.assistant_audit_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'assistant_audit is append-only';
end;
$$;

drop trigger if exists assistant_audit_no_update_delete on public.assistant_audit;
create trigger assistant_audit_no_update_delete
  before update or delete on public.assistant_audit
  for each row execute function public.assistant_audit_append_only();

drop trigger if exists assistant_audit_no_truncate on public.assistant_audit;
create trigger assistant_audit_no_truncate
  before truncate on public.assistant_audit
  for each statement execute function public.assistant_audit_append_only();

-- One switch change and its audit row, in one transaction. Turning actions
-- off also cancels waiting assistant runs, one audit row each. Returns the
-- number of runs cancelled. Dropped first because the return type is part of
-- what a re-run must replace.
drop function if exists public.set_assistant_switch(text, boolean, text, text);
create function public.set_assistant_switch(
  p_switch      text,
  p_on          boolean,
  p_actor_id    text,
  p_actor_email text
)
returns integer
language plpgsql
set search_path = public
as $$
declare
  v_cancelled integer := 0;
begin
  if p_switch not in ('assistant', 'actions') then
    raise exception 'unknown_switch';
  end if;

  update public.assistant_settings
  set
    assistant_enabled = case when p_switch = 'assistant' then p_on else assistant_enabled end,
    actions_enabled   = case when p_switch = 'actions' then p_on else actions_enabled end,
    updated_at        = now(),
    updated_by_id     = p_actor_id,
    updated_by_email  = p_actor_email
  where id = true;

  if not found then
    raise exception 'settings_row_missing';
  end if;

  insert into public.assistant_audit (actor_id, actor_email, tool, action_class, phase, outcome)
  values (
    p_actor_id,
    p_actor_email,
    'switch:' || p_switch,
    'owner',
    'control',
    case when p_on then 'switched_on' else 'switched_off' end
  );

  if p_switch = 'actions' and not p_on then
    -- The same columns cancelProspectRun sets, for waiting assistant runs only.
    with cancelled as (
      update public.prospect_runs
      set
        state       = 'cancelled',
        finished_at = now(),
        updated_at  = now()
      where source = 'assistant'
        and state = 'requested'
      returning id, config
    )
    insert into public.assistant_audit (actor_id, actor_email, tool, action_class, phase, outcome, reason, run_id)
    select
      p_actor_id,
      p_actor_email,
      case when cancelled.config ? 'targetDomain' then 'research_prospect' else 'find_prospects' end,
      'owner',
      'control',
      'cancelled',
      'actions_switched_off',
      cancelled.id
    from cancelled;

    get diagnostics v_cancelled = row_count;
  end if;

  return v_cancelled;
end;
$$;

alter table public.assistant_settings enable row level security;
alter table public.assistant_audit enable row level security;

-- Created only when missing, so the file can be re-run without a drop.
do $$
declare
  t text;
begin
  foreach t in array array['assistant_settings', 'assistant_audit']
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

-- anon: nothing on either table.
revoke all on public.assistant_settings from anon;
revoke all on public.assistant_audit from anon;

grant select, insert, update, delete on public.assistant_settings to service_role;
grant select on public.assistant_settings to authenticated;

-- Append-only: no UPDATE, DELETE or TRUNCATE for any API role, and no INSERT
-- for authenticated (only the server writes rows).
revoke update, delete, truncate on public.assistant_audit from service_role, authenticated, anon;
revoke insert on public.assistant_audit from authenticated;
grant select, insert on public.assistant_audit to service_role;
grant select on public.assistant_audit to authenticated;

-- Functions are executable by PUBLIC by default; only the server may call these.
revoke execute on function public.set_assistant_switch(text, boolean, text, text) from public, anon, authenticated;
grant execute on function public.set_assistant_switch(text, boolean, text, text) to service_role;
revoke execute on function public.assistant_audit_append_only() from public, anon, authenticated;

commit;

-- Proof: one row. Expect both table flags true, both rls flags true, both
-- policy counts 1, settings_rows 1 with both switches true, settings_checks 2
-- (single_row, updated_by), audit_checks 6 (actor, tool, action_class, phase,
-- outcome, reason), both triggers true, both functions true, switch_fn_returns
-- 'integer', the audit index true, audit_service_insert true, and every other
-- audit_* flag false (service_role update and delete; authenticated insert,
-- update and delete; anon select and insert), settings_anon_select false,
-- switch_fn_service true and switch_fn_anon and switch_fn_authenticated false.
select
  to_regclass('public.assistant_settings') is not null as settings_table,
  to_regclass('public.assistant_audit') is not null as audit_table,
  (select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.assistant_settings')) as settings_rls,
  (select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.assistant_audit')) as audit_rls,
  (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'assistant_settings') as settings_policies,
  (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'assistant_audit') as audit_policies,
  (select count(*) from public.assistant_settings) as settings_rows,
  (select assistant_enabled from public.assistant_settings where id) as assistant_enabled,
  (select actions_enabled from public.assistant_settings where id) as actions_enabled,
  (select count(*) from pg_constraint
     where conrelid = to_regclass('public.assistant_settings') and contype = 'c') as settings_checks,
  (select count(*) from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and contype = 'c') as audit_checks,
  exists (select 1 from pg_trigger
     where tgrelid = to_regclass('public.assistant_audit') and tgname = 'assistant_audit_no_update_delete') as audit_row_trigger,
  exists (select 1 from pg_trigger
     where tgrelid = to_regclass('public.assistant_audit') and tgname = 'assistant_audit_no_truncate') as audit_truncate_trigger,
  to_regprocedure('public.set_assistant_switch(text, boolean, text, text)') is not null as switch_fn,
  to_regprocedure('public.assistant_audit_append_only()') is not null as append_only_fn,
  (select pg_get_function_result(to_regprocedure('public.set_assistant_switch(text, boolean, text, text)'))) as switch_fn_returns,
  to_regclass('public.assistant_audit_created_at_idx') is not null as audit_idx,
  has_table_privilege('service_role', 'public.assistant_audit', 'INSERT') as audit_service_insert,
  has_table_privilege('service_role', 'public.assistant_audit', 'UPDATE') as audit_service_update,
  has_table_privilege('service_role', 'public.assistant_audit', 'DELETE') as audit_service_delete,
  has_table_privilege('authenticated', 'public.assistant_audit', 'INSERT') as audit_authenticated_insert,
  has_table_privilege('authenticated', 'public.assistant_audit', 'UPDATE') as audit_authenticated_update,
  has_table_privilege('authenticated', 'public.assistant_audit', 'DELETE') as audit_authenticated_delete,
  has_table_privilege('anon', 'public.assistant_audit', 'SELECT') as audit_anon_select,
  has_table_privilege('anon', 'public.assistant_audit', 'INSERT') as audit_anon_insert,
  has_table_privilege('anon', 'public.assistant_settings', 'SELECT') as settings_anon_select,
  has_function_privilege('service_role', 'public.set_assistant_switch(text, boolean, text, text)', 'EXECUTE') as switch_fn_service,
  has_function_privilege('anon', 'public.set_assistant_switch(text, boolean, text, text)', 'EXECUTE') as switch_fn_anon,
  has_function_privilege('authenticated', 'public.set_assistant_switch(text, boolean, text, text)', 'EXECUTE') as switch_fn_authenticated;
