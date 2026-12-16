-- TEST SCAFFOLDING ONLY. NOT A MIGRATION. NEVER APPLY THIS TO SUPABASE.
--
-- Run only against a throwaway local PostgreSQL created by
-- scripts/dev/usage-budget-pg-check.sh. It gives a bare database the minimum
-- that Supabase provides and migrations 0037 to 0040 expect:
--   - the anon, authenticated and service_role roles (service_role bypasses
--     RLS, as it does on Supabase)
--   - an auth schema with auth.role(), read from the request.jwt.claim.role
--     setting as Supabase reads it from the request
--   - a stub public.prospect_runs with the columns 0037's
--     set_assistant_switch touches (it is never exercised here)
--
-- The shared case runner (check_call_case) is in usage-budget-pg-cases.sql,
-- applied after the migrations because it calls their functions.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create function auth.role() returns text
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.role', true), '')::text $$;
grant execute on function auth.role() to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;

create table public.prospect_runs (
  id          uuid primary key default gen_random_uuid(),
  state       text not null default 'requested',
  source      text,
  config      jsonb not null default '{}'::jsonb,
  finished_at timestamptz,
  updated_at  timestamptz
);
