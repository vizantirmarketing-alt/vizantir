-- MUST BE APPLIED MANUALLY IN THE SUPABASE SQL EDITOR.
-- This project has no migrate runner. Pasting this file is the apply step.
-- This file has not been applied to the database.
--
-- Apply this BEFORE deploying the code that reads it (docs/ai/JARVIS_PROGRESS.md,
-- J7). If the code runs first it fails closed: the assistant answers exactly
-- as before, without memory; "remember" and "what do you remember?" say in
-- plain words that memory is not set up; and the Memory panel says the same.
-- Nothing else in the dashboard reads these tables or columns.
--
-- The owner's memory for the assistant (/intel/ai):
--   assistant_memory        one row per note: its owner (the signed-in Intel
--                           user's id), the text (one short line, at most 300
--                           characters, no control characters), created and
--                           updated. At most 50 notes per owner, enforced by
--                           the assistant_memory_cap trigger, so no path can
--                           go over it.
--   assistant_settings.memory_enabled
--                           the "Use memory in answers" switch. Default true.
--   assistant_audit         two new nullable columns, memory_id and
--                           confirmation_id (the one-time id of a confirmed
--                           "remember", unique, so a replayed confirmation
--                           saves nothing); two new outcomes ('saved',
--                           'edited'); and the A1 action class (an internal
--                           write the owner confirms). Ids and codes only,
--                           never the text of a note.
--
--   save_assistant_memory(...)        one note and its audit row, in one
--                           transaction. With a confirmation id it is a
--                           confirmed "remember" (tool remember, class A1,
--                           phase execute); without, a note typed on the
--                           Memory panel (tool memory:add). If the audit row
--                           cannot be written (a reused confirmation id, or
--                           any other error), the note is not saved either.
--   edit_assistant_memory(...)        one of the caller's notes, and its audit row.
--   delete_assistant_memory(...)      one of the caller's notes, and its audit row.
--   delete_all_assistant_memory(...)  every note of the caller's, and one audit
--                           row with the count.
--   set_assistant_memory_use(...)     the switch and its audit row, in one
--                           transaction.
--
-- Additive, except for two changes to 0037's assistant_audit: the outcome
-- check and the action class check are each replaced by the same list plus
-- the new values. Its append-only triggers and grants are not touched. No
-- other existing table, column, constraint or function changes.
--
-- 0037's audit reason check allows lower-case letters and underscores only,
-- so no reason code here has a digit (none is written at all).
--
-- CLAUDE.md warns that a file mixing a constraint change with a create table
-- has been seen to apply neither while reporting success. Check every column
-- of the final SELECT. If audit_outcome_check_has_saved or
-- audit_action_class_check_has_a1 is false, run the "assistant_audit" block
-- below on its own and check again.
--
-- RLS follows 0037 and 0038: enabled, one service_role policy, explicit
-- grants, anon revoked, functions executable by service_role only.
--
-- Re-runnable: the table, columns, indexes, trigger and policy are created
-- only when missing or dropped and re-created, the two checks are dropped and
-- re-added, and functions are created or replaced.

begin;

/* ---------- Notes ---------- */

create table if not exists public.assistant_memory (
  id          uuid        primary key default gen_random_uuid(),
  owner_id    text        not null,
  body        text        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint assistant_memory_owner_check
    check (char_length(owner_id) between 1 and 64),
  -- One short line of plain text: 1 to 300 characters, trimmed, no control
  -- characters (so no line breaks). The code applies the same limits first.
  constraint assistant_memory_body_check
    check (char_length(body) between 1 and 300 and body = btrim(body) and body !~ '[[:cntrl:]]')
);

create index if not exists assistant_memory_owner_updated_idx
  on public.assistant_memory (owner_id, updated_at desc);

-- At most 50 notes per owner, whichever path inserts. The advisory lock makes
-- two saves at once count one after the other.
create or replace function public.assistant_memory_cap()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.owner_id = old.owner_id then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('assistant_memory:' || new.owner_id));
  if (select count(*) from public.assistant_memory where owner_id = new.owner_id) >= 50 then
    raise exception 'memory_full';
  end if;
  return new;
end;
$$;

drop trigger if exists assistant_memory_cap on public.assistant_memory;
create trigger assistant_memory_cap
  before insert or update of owner_id on public.assistant_memory
  for each row execute function public.assistant_memory_cap();

/* ---------- The "Use memory in answers" switch ---------- */

alter table public.assistant_settings
  add column if not exists memory_enabled boolean not null default true;

/* ---------- assistant_audit: ids and codes for memory ---------- */

alter table public.assistant_audit add column if not exists memory_id uuid;
alter table public.assistant_audit add column if not exists confirmation_id uuid;

-- A confirmed "remember" is recorded once: a second save with the same
-- confirmation id fails, and with it the note it would have saved.
create unique index if not exists assistant_audit_confirmation_id_key
  on public.assistant_audit (confirmation_id)
  where confirmation_id is not null;

alter table public.assistant_audit drop constraint if exists assistant_audit_outcome_check;
alter table public.assistant_audit
  add constraint assistant_audit_outcome_check
  check (outcome in ('allowed', 'denied', 'queued', 'switched_on', 'switched_off', 'cancelled', 'deleted', 'expired', 'changed', 'saved', 'edited'));

alter table public.assistant_audit drop constraint if exists assistant_audit_action_class_check;
alter table public.assistant_audit
  add constraint assistant_audit_action_class_check
  check (action_class in ('A0', 'A1', 'A2', 'none', 'owner'));

/* ---------- Functions ---------- */

-- One note. p_confirmation set: a confirmed "remember"; null: typed on the
-- Memory panel. Returns the note's id. Raises memory_full at the cap.
create or replace function public.save_assistant_memory(
  p_owner        text,
  p_actor_email  text,
  p_body         text,
  p_confirmation uuid
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.assistant_memory (owner_id, body)
  values (p_owner, p_body)
  returning id into v_id;

  insert into public.assistant_audit
    (actor_id, actor_email, tool, action_class, phase, outcome, memory_id, confirmation_id)
  values (
    p_owner,
    p_actor_email,
    case when p_confirmation is null then 'memory:add' else 'remember' end,
    case when p_confirmation is null then 'owner' else 'A1' end,
    case when p_confirmation is null then 'control' else 'execute' end,
    'saved',
    v_id,
    p_confirmation
  );

  return v_id;
end;
$$;

-- One of the caller's notes. Returns 1, or 0 when it is not the caller's
-- (nothing changed, nothing recorded).
create or replace function public.edit_assistant_memory(
  p_owner       text,
  p_actor_email text,
  p_id          uuid,
  p_body        text
)
returns integer
language plpgsql
set search_path = public
as $$
begin
  update public.assistant_memory
  set body = p_body, updated_at = now()
  where id = p_id and owner_id = p_owner;

  if not found then
    return 0;
  end if;

  insert into public.assistant_audit
    (actor_id, actor_email, tool, action_class, phase, outcome, memory_id)
  values
    (p_owner, p_actor_email, 'memory:edit', 'owner', 'control', 'edited', p_id);

  return 1;
end;
$$;

-- One of the caller's notes. Returns 1, or 0 when it is not the caller's.
create or replace function public.delete_assistant_memory(
  p_owner       text,
  p_actor_email text,
  p_id          uuid
)
returns integer
language plpgsql
set search_path = public
as $$
begin
  delete from public.assistant_memory
  where id = p_id and owner_id = p_owner;

  if not found then
    return 0;
  end if;

  insert into public.assistant_audit
    (actor_id, actor_email, tool, action_class, phase, outcome, memory_id)
  values
    (p_owner, p_actor_email, 'memory:delete', 'owner', 'control', 'deleted', p_id);

  return 1;
end;
$$;

-- Every note of the caller's. Returns how many; always recorded.
create or replace function public.delete_all_assistant_memory(
  p_owner       text,
  p_actor_email text
)
returns integer
language plpgsql
set search_path = public
as $$
declare
  v_count integer;
begin
  delete from public.assistant_memory where owner_id = p_owner;
  get diagnostics v_count = row_count;

  insert into public.assistant_audit
    (actor_id, actor_email, tool, action_class, phase, outcome, item_count)
  values
    (p_owner, p_actor_email, 'memory:delete_all', 'owner', 'control', 'deleted', v_count);

  return v_count;
end;
$$;

-- The "Use memory in answers" switch and its audit row. The other switches'
-- "last changed" columns are not touched; the audit row records who changed it.
create or replace function public.set_assistant_memory_use(
  p_on          boolean,
  p_actor_id    text,
  p_actor_email text
)
returns void
language plpgsql
set search_path = public
as $$
begin
  update public.assistant_settings
  set memory_enabled = p_on
  where id = true;

  if not found then
    raise exception 'settings_row_missing';
  end if;

  insert into public.assistant_audit
    (actor_id, actor_email, tool, action_class, phase, outcome)
  values (
    p_actor_id,
    p_actor_email,
    'switch:memory',
    'owner',
    'control',
    case when p_on then 'switched_on' else 'switched_off' end
  );
end;
$$;

/* ---------- RLS, policy and grants ---------- */

alter table public.assistant_memory enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'assistant_memory'
      and policyname = 'assistant_memory_service_role'
  ) then
    create policy assistant_memory_service_role on public.assistant_memory
      for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
  end if;
end
$$;

revoke all on public.assistant_memory from anon;

grant select, insert, update, delete on public.assistant_memory to service_role;
grant select on public.assistant_memory to authenticated;

revoke execute on function public.assistant_memory_cap() from public, anon, authenticated;
revoke execute on function public.save_assistant_memory(text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.edit_assistant_memory(text, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.delete_assistant_memory(text, text, uuid) from public, anon, authenticated;
revoke execute on function public.delete_all_assistant_memory(text, text) from public, anon, authenticated;
revoke execute on function public.set_assistant_memory_use(boolean, text, text) from public, anon, authenticated;
grant execute on function public.save_assistant_memory(text, text, text, uuid) to service_role;
grant execute on function public.edit_assistant_memory(text, text, uuid, text) to service_role;
grant execute on function public.delete_assistant_memory(text, text, uuid) to service_role;
grant execute on function public.delete_all_assistant_memory(text, text) to service_role;
grant execute on function public.set_assistant_memory_use(boolean, text, text) to service_role;

commit;

-- Proof: one row. Expect memory_table and memory_rls true, memory_policies 1,
-- memory_checks 2 (owner, body), the owner index true, cap_trigger true,
-- memory_enabled_column true with memory_enabled_default 'true' and
-- memory_enabled_value true on a first apply (or the owner's choice after),
-- both audit_* columns true, audit_confirmation_unique true,
-- audit_outcome_check_has_saved and _edited true,
-- audit_action_class_check_has_a1 true, audit_checks 7 (unchanged: the two
-- replaced checks keep their names), both audit triggers still true, all six
-- functions true, save_fn_service true, and every anon_* and
-- *_authenticated_exec flag false.
select
  to_regclass('public.assistant_memory') is not null as memory_table,
  (select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.assistant_memory')) as memory_rls,
  (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'assistant_memory') as memory_policies,
  (select count(*) from pg_constraint
     where conrelid = to_regclass('public.assistant_memory') and contype = 'c') as memory_checks,
  to_regclass('public.assistant_memory_owner_updated_idx') is not null as owner_idx,
  exists (select 1 from pg_trigger
     where tgrelid = to_regclass('public.assistant_memory') and tgname = 'assistant_memory_cap') as cap_trigger,
  exists (select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'assistant_settings' and column_name = 'memory_enabled') as memory_enabled_column,
  (select column_default from information_schema.columns
     where table_schema = 'public' and table_name = 'assistant_settings' and column_name = 'memory_enabled') as memory_enabled_default,
  (select memory_enabled from public.assistant_settings where id) as memory_enabled_value,
  exists (select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'assistant_audit' and column_name = 'memory_id') as audit_memory_id_column,
  exists (select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'assistant_audit' and column_name = 'confirmation_id') as audit_confirmation_id_column,
  to_regclass('public.assistant_audit_confirmation_id_key') is not null as audit_confirmation_unique,
  coalesce((select pg_get_constraintdef(oid) like '%''saved''%' from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and conname = 'assistant_audit_outcome_check'), false) as audit_outcome_check_has_saved,
  coalesce((select pg_get_constraintdef(oid) like '%''edited''%' from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and conname = 'assistant_audit_outcome_check'), false) as audit_outcome_check_has_edited,
  coalesce((select pg_get_constraintdef(oid) like '%''A1''%' from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and conname = 'assistant_audit_action_class_check'), false) as audit_action_class_check_has_a1,
  (select count(*) from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and contype = 'c') as audit_checks,
  exists (select 1 from pg_trigger
     where tgrelid = to_regclass('public.assistant_audit') and tgname = 'assistant_audit_no_update_delete') as audit_row_trigger,
  exists (select 1 from pg_trigger
     where tgrelid = to_regclass('public.assistant_audit') and tgname = 'assistant_audit_no_truncate') as audit_truncate_trigger,
  to_regprocedure('public.assistant_memory_cap()') is not null as cap_fn,
  to_regprocedure('public.save_assistant_memory(text, text, text, uuid)') is not null as save_fn,
  to_regprocedure('public.edit_assistant_memory(text, text, uuid, text)') is not null as edit_fn,
  to_regprocedure('public.delete_assistant_memory(text, text, uuid)') is not null as delete_fn,
  to_regprocedure('public.delete_all_assistant_memory(text, text)') is not null as delete_all_fn,
  to_regprocedure('public.set_assistant_memory_use(boolean, text, text)') is not null as switch_fn,
  has_function_privilege('service_role', 'public.save_assistant_memory(text, text, text, uuid)', 'EXECUTE') as save_fn_service,
  has_function_privilege('authenticated', 'public.save_assistant_memory(text, text, text, uuid)', 'EXECUTE') as save_fn_authenticated_exec,
  has_function_privilege('authenticated', 'public.delete_all_assistant_memory(text, text)', 'EXECUTE') as delete_all_fn_authenticated_exec,
  has_function_privilege('anon', 'public.edit_assistant_memory(text, text, uuid, text)', 'EXECUTE') as anon_edit_fn_exec,
  has_function_privilege('anon', 'public.set_assistant_memory_use(boolean, text, text)', 'EXECUTE') as anon_switch_fn_exec,
  has_table_privilege('anon', 'public.assistant_memory', 'SELECT') as anon_memory_select,
  has_table_privilege('anon', 'public.assistant_memory', 'INSERT') as anon_memory_insert;
