-- MUST BE APPLIED MANUALLY IN THE SUPABASE SQL EDITOR.
-- This project has no migrate runner. Pasting this file is the apply step.
-- This file has not been applied to the database.
--
-- Apply this BEFORE deploying the code that reads it (docs/ai/JARVIS_PROGRESS.md,
-- J6). If the code runs first it fails closed: the assistant answers exactly
-- as before, unsaved, with a plain notice that conversations are not being
-- saved, and the Conversations list says it is unavailable. Nothing else in
-- the dashboard reads these tables or columns.
--
-- Saved conversations for the assistant (/intel/ai):
--   assistant_conversations  one row per conversation: its owner (the signed
--                            in Intel user's id), a title written in code
--                            from the first instruction, created and updated.
--   assistant_messages       one row per finished turn: the owner's
--                            instruction, the command, "understood as", the
--                            reply kind, the reply text and the record links
--                            (label and href, built in code). Deleting a
--                            conversation deletes its messages (on delete
--                            cascade). Never stored: the data sent to the
--                            model, confirmation tokens or signatures, the
--                            owner's prospect choices, provider error detail
--                            or anything from the audit path.
--   assistant_settings.conversation_keep_days
--                            how long conversations are kept: 30, 90 or 365
--                            days, or null for "until I delete them".
--                            Default 90.
--   assistant_audit          two new nullable columns, conversation_id and
--                            item_count, and three new outcomes ('deleted',
--                            'expired', 'changed'), so deletes, the retention
--                            cleanup and keep-for changes are recorded as ids
--                            and counts only, never text.
--
--   append_assistant_message(...)        creates the conversation on its first
--                            turn, or checks the owner of an existing one,
--                            and adds the turn at the next position, in one
--                            transaction. Raises conversation_not_found for a
--                            conversation that is not the caller's.
--   delete_assistant_conversation(...)   one conversation of the caller's, and
--                            its audit row (its id and how many turns went).
--   delete_all_assistant_conversations(...)  every conversation of the
--                            caller's, and one audit row with the count.
--   expire_assistant_conversations(...)  at most p_limit of the caller's
--                            conversations last updated before the keep-for
--                            period, oldest first, and one audit row with the
--                            count when any went. Keeps everything when the
--                            setting is "until I delete them" or unreadable.
--   set_assistant_retention(...)         the keep-for setting and its audit
--                            row, in one transaction.
--   assistant_keep_for_code(days)        the setting as an audit reason code
--                            (keep_thirty_days, keep_ninety_days,
--                            keep_one_year, keep_until_deleted).
--
-- Additive, except for two changes to 0037's assistant_audit: the outcome
-- check is replaced by the same list plus the three new outcomes, and two
-- nullable columns are added. Its append-only triggers and grants are not
-- touched. No other existing table, column, constraint or function changes.
--
-- CLAUDE.md warns that a file mixing a constraint change with a create table
-- has been seen to apply neither while reporting success. Check every column
-- of the final SELECT. If audit_outcome_check_has_deleted is false, run the
-- "assistant_audit" block below on its own and check again.
--
-- RLS follows 0037: enabled, one service_role policy per table, explicit
-- grants, anon revoked, functions executable by service_role only.
--
-- Re-runnable: tables, columns, indexes and policies are created only when
-- missing, the outcome check is dropped and re-added, and functions are
-- created or replaced.

begin;

/* ---------- Conversations and their turns ---------- */

create table if not exists public.assistant_conversations (
  id          uuid        primary key default gen_random_uuid(),
  owner_id    text        not null,
  title       text        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint assistant_conversations_owner_check
    check (char_length(owner_id) between 1 and 64),
  constraint assistant_conversations_title_check
    check (char_length(title) between 1 and 120)
);

create index if not exists assistant_conversations_owner_updated_idx
  on public.assistant_conversations (owner_id, updated_at desc);

create table if not exists public.assistant_messages (
  id               uuid        primary key default gen_random_uuid(),
  conversation_id  uuid        not null references public.assistant_conversations (id) on delete cascade,
  position         integer     not null,
  instruction      text        not null,
  -- A catalog command or 'unsupported'; null when the turn failed before one was known.
  command          text,
  understood_as    text,
  reply_kind       text        not null,
  reply_text       text        not null,
  -- [{"label": ..., "href": ...}], built in code.
  links            jsonb       not null default '[]'::jsonb,
  created_at       timestamptz not null default now(),
  constraint assistant_messages_position_unique unique (conversation_id, position),
  constraint assistant_messages_position_check
    check (position >= 1),
  constraint assistant_messages_instruction_check
    check (char_length(instruction) between 1 and 800),
  constraint assistant_messages_command_check
    check (command is null or command ~ '^[a-z_]{1,64}$'),
  constraint assistant_messages_understood_as_check
    check (understood_as is null or char_length(understood_as) <= 1200),
  constraint assistant_messages_reply_kind_check
    check (reply_kind in ('answer', 'reply', 'choose', 'confirm', 'queued', 'error')),
  constraint assistant_messages_reply_text_check
    check (char_length(reply_text) <= 4000),
  constraint assistant_messages_links_check
    check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 12 and char_length(links::text) <= 4000)
);

/* ---------- The keep-for setting ---------- */

alter table public.assistant_settings
  add column if not exists conversation_keep_days integer default 90;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.assistant_settings'::regclass
      and conname = 'assistant_settings_keep_days_check'
  ) then
    alter table public.assistant_settings
      add constraint assistant_settings_keep_days_check
      check (conversation_keep_days is null or conversation_keep_days in (30, 90, 365));
  end if;
end
$$;

/* ---------- assistant_audit: ids and counts for conversation deletes ---------- */

alter table public.assistant_audit add column if not exists conversation_id uuid;
alter table public.assistant_audit add column if not exists item_count integer;

alter table public.assistant_audit drop constraint if exists assistant_audit_outcome_check;
alter table public.assistant_audit
  add constraint assistant_audit_outcome_check
  check (outcome in ('allowed', 'denied', 'queued', 'switched_on', 'switched_off', 'cancelled', 'deleted', 'expired', 'changed'));

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.assistant_audit'::regclass
      and conname = 'assistant_audit_item_count_check'
  ) then
    alter table public.assistant_audit
      add constraint assistant_audit_item_count_check
      check (item_count is null or item_count >= 0);
  end if;
end
$$;

/* ---------- Functions ---------- */

-- The keep-for setting as an audit reason code. assistant_audit's reason
-- check (0037) allows lower-case letters and underscores only, so no digits.
create or replace function public.assistant_keep_for_code(p_days integer)
returns text
language sql
immutable
set search_path = public
as $$
  select case p_days
    when 30 then 'keep_thirty_days'
    when 90 then 'keep_ninety_days'
    when 365 then 'keep_one_year'
    else 'keep_until_deleted'
  end
$$;

-- One finished turn. A null p_conversation starts a conversation titled
-- p_title; otherwise the conversation must be p_owner's. Returns its id.
create or replace function public.append_assistant_message(
  p_owner         text,
  p_conversation  uuid,
  p_title         text,
  p_instruction   text,
  p_command       text,
  p_understood_as text,
  p_reply_kind    text,
  p_reply_text    text,
  p_links         jsonb
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_id       uuid;
  v_position integer;
begin
  if p_conversation is null then
    insert into public.assistant_conversations (owner_id, title)
    values (p_owner, p_title)
    returning id into v_id;
  else
    select id into v_id
    from public.assistant_conversations
    where id = p_conversation and owner_id = p_owner
    for update;
    if v_id is null then
      raise exception 'conversation_not_found';
    end if;
  end if;

  select coalesce(max(position), 0) + 1 into v_position
  from public.assistant_messages
  where conversation_id = v_id;

  insert into public.assistant_messages
    (conversation_id, position, instruction, command, understood_as, reply_kind, reply_text, links)
  values
    (v_id, v_position, p_instruction, p_command, p_understood_as, p_reply_kind, p_reply_text, coalesce(p_links, '[]'::jsonb));

  update public.assistant_conversations set updated_at = now() where id = v_id;

  return v_id;
end;
$$;

-- One of the caller's conversations and its turns. Returns 1, or 0 when it
-- is not the caller's (nothing deleted, nothing recorded).
create or replace function public.delete_assistant_conversation(
  p_owner        text,
  p_actor_email  text,
  p_conversation uuid
)
returns integer
language plpgsql
set search_path = public
as $$
declare
  v_turns integer;
begin
  select count(*) into v_turns
  from public.assistant_messages m
  join public.assistant_conversations c on c.id = m.conversation_id
  where c.id = p_conversation and c.owner_id = p_owner;

  delete from public.assistant_conversations
  where id = p_conversation and owner_id = p_owner;

  if not found then
    return 0;
  end if;

  insert into public.assistant_audit
    (actor_id, actor_email, tool, action_class, phase, outcome, conversation_id, item_count)
  values
    (p_owner, p_actor_email, 'conversation:delete', 'owner', 'control', 'deleted', p_conversation, v_turns);

  return 1;
end;
$$;

-- Every conversation of the caller's. Returns how many; always recorded.
create or replace function public.delete_all_assistant_conversations(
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
  delete from public.assistant_conversations where owner_id = p_owner;
  get diagnostics v_count = row_count;

  insert into public.assistant_audit
    (actor_id, actor_email, tool, action_class, phase, outcome, item_count)
  values
    (p_owner, p_actor_email, 'conversation:delete_all', 'owner', 'control', 'deleted', v_count);

  return v_count;
end;
$$;

-- At most p_limit of the caller's conversations last updated before the
-- keep-for period, oldest first. Keeps everything when the setting is null
-- ("until I delete them") or cannot be read. Recorded only when any went.
create or replace function public.expire_assistant_conversations(
  p_owner       text,
  p_actor_email text,
  p_limit       integer
)
returns integer
language plpgsql
set search_path = public
as $$
declare
  v_days  integer;
  v_count integer;
begin
  select conversation_keep_days into v_days
  from public.assistant_settings
  where id = true;

  if v_days is null then
    return 0;
  end if;

  with expired as (
    select id
    from public.assistant_conversations
    where owner_id = p_owner
      and updated_at < now() - make_interval(days => v_days)
    order by updated_at asc
    limit greatest(p_limit, 0)
  ),
  deleted as (
    delete from public.assistant_conversations c
    using expired e
    where c.id = e.id
    returning c.id
  )
  select count(*) into v_count from deleted;

  if v_count > 0 then
    insert into public.assistant_audit
      (actor_id, actor_email, tool, action_class, phase, outcome, reason, item_count)
    values
      (p_owner, p_actor_email, 'conversation:expire', 'owner', 'control', 'expired', public.assistant_keep_for_code(v_days), v_count);
  end if;

  return v_count;
end;
$$;

-- The keep-for setting and its audit row. p_days null keeps conversations
-- until the owner deletes them. The switches' "last changed" columns are not
-- touched; the audit row records who changed it.
create or replace function public.set_assistant_retention(
  p_days        integer,
  p_actor_id    text,
  p_actor_email text
)
returns void
language plpgsql
set search_path = public
as $$
begin
  if p_days is not null and p_days not in (30, 90, 365) then
    raise exception 'unknown_retention';
  end if;

  update public.assistant_settings
  set conversation_keep_days = p_days
  where id = true;

  if not found then
    raise exception 'settings_row_missing';
  end if;

  insert into public.assistant_audit
    (actor_id, actor_email, tool, action_class, phase, outcome, reason)
  values (
    p_actor_id,
    p_actor_email,
    'conversation:keep_for',
    'owner',
    'control',
    'changed',
    public.assistant_keep_for_code(p_days)
  );
end;
$$;

/* ---------- RLS, policies and grants ---------- */

alter table public.assistant_conversations enable row level security;
alter table public.assistant_messages enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['assistant_conversations', 'assistant_messages']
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

revoke all on public.assistant_conversations from anon;
revoke all on public.assistant_messages from anon;

grant select, insert, update, delete on public.assistant_conversations to service_role;
grant select, insert, update, delete on public.assistant_messages to service_role;
grant select on public.assistant_conversations to authenticated;
grant select on public.assistant_messages to authenticated;

revoke execute on function public.append_assistant_message(text, uuid, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.delete_assistant_conversation(text, text, uuid) from public, anon, authenticated;
revoke execute on function public.delete_all_assistant_conversations(text, text) from public, anon, authenticated;
revoke execute on function public.expire_assistant_conversations(text, text, integer) from public, anon, authenticated;
revoke execute on function public.set_assistant_retention(integer, text, text) from public, anon, authenticated;
revoke execute on function public.assistant_keep_for_code(integer) from public, anon, authenticated;
grant execute on function public.append_assistant_message(text, uuid, text, text, text, text, text, text, jsonb) to service_role;
grant execute on function public.delete_assistant_conversation(text, text, uuid) to service_role;
grant execute on function public.delete_all_assistant_conversations(text, text) to service_role;
grant execute on function public.expire_assistant_conversations(text, text, integer) to service_role;
grant execute on function public.set_assistant_retention(integer, text, text) to service_role;
grant execute on function public.assistant_keep_for_code(integer) to service_role;

commit;

-- Proof: one row. Expect both table flags true, both rls flags true, both
-- policy counts 1, conversation_checks 2 (owner, title), message_checks 7
-- (position, instruction, command, understood_as, reply_kind, reply_text,
-- links), message_unique true, messages_cascade 'c', the owner index true,
-- keep_days_column true with keep_days_default '90' and keep_days_check true,
-- keep_days_value 90 on a first apply (or the owner's choice after), both
-- audit_* columns true, audit_outcome_check_has_deleted, _expired and
-- _changed true, audit_item_count_check true, audit_checks 7 (0037's six
-- plus item_count), both audit triggers still true, all six functions true
-- and executable by service_role, and every anon_* and *_authenticated_exec
-- flag false.
select
  to_regclass('public.assistant_conversations') is not null as conversations_table,
  to_regclass('public.assistant_messages') is not null as messages_table,
  (select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.assistant_conversations')) as conversations_rls,
  (select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.assistant_messages')) as messages_rls,
  (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'assistant_conversations') as conversations_policies,
  (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'assistant_messages') as messages_policies,
  (select count(*) from pg_constraint
     where conrelid = to_regclass('public.assistant_conversations') and contype = 'c') as conversation_checks,
  (select count(*) from pg_constraint
     where conrelid = to_regclass('public.assistant_messages') and contype = 'c') as message_checks,
  exists (select 1 from pg_constraint
     where conrelid = to_regclass('public.assistant_messages') and conname = 'assistant_messages_position_unique') as message_unique,
  (select confdeltype::text from pg_constraint
     where conrelid = to_regclass('public.assistant_messages') and contype = 'f') as messages_cascade,
  to_regclass('public.assistant_conversations_owner_updated_idx') is not null as owner_idx,
  exists (select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'assistant_settings' and column_name = 'conversation_keep_days') as keep_days_column,
  (select column_default from information_schema.columns
     where table_schema = 'public' and table_name = 'assistant_settings' and column_name = 'conversation_keep_days') as keep_days_default,
  exists (select 1 from pg_constraint
     where conrelid = to_regclass('public.assistant_settings') and conname = 'assistant_settings_keep_days_check') as keep_days_check,
  (select conversation_keep_days from public.assistant_settings where id) as keep_days_value,
  exists (select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'assistant_audit' and column_name = 'conversation_id') as audit_conversation_id_column,
  exists (select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'assistant_audit' and column_name = 'item_count') as audit_item_count_column,
  coalesce((select pg_get_constraintdef(oid) like '%''deleted''%' from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and conname = 'assistant_audit_outcome_check'), false) as audit_outcome_check_has_deleted,
  coalesce((select pg_get_constraintdef(oid) like '%''expired''%' from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and conname = 'assistant_audit_outcome_check'), false) as audit_outcome_check_has_expired,
  coalesce((select pg_get_constraintdef(oid) like '%''changed''%' from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and conname = 'assistant_audit_outcome_check'), false) as audit_outcome_check_has_changed,
  exists (select 1 from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and conname = 'assistant_audit_item_count_check') as audit_item_count_check,
  (select count(*) from pg_constraint
     where conrelid = to_regclass('public.assistant_audit') and contype = 'c') as audit_checks,
  exists (select 1 from pg_trigger
     where tgrelid = to_regclass('public.assistant_audit') and tgname = 'assistant_audit_no_update_delete') as audit_row_trigger,
  exists (select 1 from pg_trigger
     where tgrelid = to_regclass('public.assistant_audit') and tgname = 'assistant_audit_no_truncate') as audit_truncate_trigger,
  to_regprocedure('public.append_assistant_message(text, uuid, text, text, text, text, text, text, jsonb)') is not null as append_fn,
  to_regprocedure('public.delete_assistant_conversation(text, text, uuid)') is not null as delete_fn,
  to_regprocedure('public.delete_all_assistant_conversations(text, text)') is not null as delete_all_fn,
  to_regprocedure('public.expire_assistant_conversations(text, text, integer)') is not null as expire_fn,
  to_regprocedure('public.set_assistant_retention(integer, text, text)') is not null as retention_fn,
  to_regprocedure('public.assistant_keep_for_code(integer)') is not null as keep_for_code_fn,
  has_function_privilege('service_role', 'public.append_assistant_message(text, uuid, text, text, text, text, text, text, jsonb)', 'EXECUTE') as append_fn_service,
  has_function_privilege('service_role', 'public.expire_assistant_conversations(text, text, integer)', 'EXECUTE') as expire_fn_service,
  has_function_privilege('authenticated', 'public.append_assistant_message(text, uuid, text, text, text, text, text, text, jsonb)', 'EXECUTE') as append_fn_authenticated_exec,
  has_function_privilege('authenticated', 'public.delete_all_assistant_conversations(text, text)', 'EXECUTE') as delete_all_fn_authenticated_exec,
  has_function_privilege('anon', 'public.delete_assistant_conversation(text, text, uuid)', 'EXECUTE') as anon_delete_fn_exec,
  has_table_privilege('anon', 'public.assistant_conversations', 'SELECT') as anon_conversations_select,
  has_table_privilege('anon', 'public.assistant_messages', 'SELECT') as anon_messages_select;
