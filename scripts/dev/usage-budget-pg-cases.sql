-- TEST SCAFFOLDING ONLY. NOT A MIGRATION. NEVER APPLY THIS TO SUPABASE.
--
-- Run only against the throwaway local PostgreSQL that
-- scripts/dev/usage-budget-pg-check.sh creates, after migrations 0037 to
-- 0040. It runs one case of the shared case table (lib/budget/call-cases.json)
-- against the real reserve_assistant_call, set up exactly as
-- lib/budget/budget.test.ts sets it up against the in-memory store, and says
-- what happened in the same words: reserved:<committed or null>,
-- refused:<code> or closed. It empties assistant_usage and
-- assistant_model_prices and writes the settings row's limits directly, so
-- it must never run anywhere but that throwaway database.

create or replace function public.check_call_case(c jsonb, doc jsonb)
returns text
language plpgsql
set search_path = public
as $$
declare
  v_today date := public.assistant_usage_day(now(), 'America/Los_Angeles');
  v_month date := date_trunc('month', v_today)::date;
  -- Another day of the same month, by the rule budget.test.ts uses too.
  v_other date := case when extract(day from v_today) = 1 then v_today + 1 else v_today - 1 end;
  v_last  date := v_month - 1;
  o jsonb;
  p jsonb;
  u jsonb := c->'used';
  v_day date;
  v_id uuid;
  r jsonb;
  v_before text;
  v_after text;
begin
  delete from public.assistant_usage;
  delete from public.assistant_model_prices;
  update public.assistant_settings
  set limit_request_micros = (c->'limits'->>'perRequest')::bigint,
      limit_day_micros     = (c->'limits'->>'perDay')::bigint,
      limit_month_micros   = (c->'limits'->>'perMonth')::bigint
  where id = true;

  p := doc->'otherModelPrice';
  insert into public.assistant_model_prices (model, input_micros, output_micros, cache_read_micros, cache_creation_micros)
  values ('other-model', (p->>'input')::bigint, (p->>'output')::bigint, (p->>'cacheRead')::bigint, (p->>'cacheCreation')::bigint);
  if (c->>'priced')::boolean then
    p := coalesce(c->'price', doc->'defaultPrice');
    insert into public.assistant_model_prices (model, input_micros, output_micros, cache_read_micros, cache_creation_micros)
    values ('test-model', (p->>'input')::bigint, (p->>'output')::bigint, (p->>'cacheRead')::bigint, (p->>'cacheCreation')::bigint);
  end if;

  for o in select * from jsonb_array_elements(c->'others') loop
    v_day := case o->>'day' when 'today' then v_today when 'other_day' then v_other else v_last end;
    insert into public.assistant_usage (
      owner_id, command, state, period_day, period_month, model, reported_model, model_calls, attempts,
      reserved_input_tokens, reserved_output_tokens, reserved_micros,
      reported_input_tokens, reported_output_tokens, reported_cache_read_tokens, reported_cache_creation_tokens,
      reported_micros, unaccounted_micros, settled_micros, created_at, settled_at
    )
    values (
      'other', 'explain_score', o->>'state', v_day, date_trunc('month', v_day)::date, 'test-model',
      case when o ? 'reported' then 'test-model' end, 1, 1,
      0, 0, case when o->>'state' = 'reserved' then (o->>'micros')::bigint end,
      coalesce((o->'reported'->>'input')::bigint, 0), coalesce((o->'reported'->>'output')::bigint, 0),
      coalesce((o->'reported'->>'cacheRead')::bigint, 0), coalesce((o->'reported'->>'cacheCreation')::bigint, 0),
      case when o->>'state' = 'settled' then (o->>'micros')::bigint end,
      case when o->>'state' = 'settled' and o->>'micros' is not null then 0 end,
      case when o->>'state' = 'settled' then (o->>'micros')::bigint end,
      now() - make_interval(secs => (o->>'ageSeconds')::int),
      case when o->>'state' = 'settled' then now() end
    );
  end loop;

  if c->>'target' = 'unknown' then
    v_id := gen_random_uuid();
  else
    v_id := (public.open_assistant_usage('owner-1', c->>'target' = 'confirm', 'test-model', 'America/Los_Angeles', 600))->>'id';
  end if;
  if c->>'target' = 'settled' then
    perform public.settle_assistant_usage(v_id, 'none', 0, 0, null, 0, 0, 0, 0, 0, 0, 0);
  end if;
  if c->>'target' = 'abandoned' then
    update public.assistant_usage set created_at = now() - interval '601 seconds' where id = v_id;
  end if;

  select row_to_json(x)::text into v_before from public.assistant_usage x where x.id = v_id;
  r := public.reserve_assistant_call(
    v_id, (u->>'calls')::int, (u->>'attempts')::int, u->>'reportedModel',
    (u->'reported'->>'input')::bigint, (u->'reported'->>'output')::bigint, (u->'reported'->>'cacheRead')::bigint, (u->'reported'->>'cacheCreation')::bigint,
    (u->>'unaccountedAttempts')::int, (u->'unaccounted'->>'input')::bigint, (u->'unaccounted'->>'output')::bigint,
    (c->'next'->>'input')::bigint, (c->'next'->>'output')::bigint, 600);
  select row_to_json(x)::text into v_after from public.assistant_usage x where x.id = v_id;

  -- A refusal changes nothing (an abandoned target is marked abandoned by the same call, as in memory).
  if not (r ? 'committed') and c->>'target' <> 'abandoned' and v_before is distinct from v_after then
    return 'changed on refusal';
  end if;
  return case
    when r ? 'committed' then 'reserved:' || coalesce(r->>'committed', 'null')
    when r ? 'refusal' then 'refused:' || (r->>'refusal')
    else 'closed'
  end;
end;
$$;
