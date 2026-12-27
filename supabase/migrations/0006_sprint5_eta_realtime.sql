-- =============================================================================
-- BarberQueue - Sprint 5: Multi-Barber Workload ETA Engine & Realtime Sync
-- Target: Supabase PostgreSQL + Supabase Realtime
-- Note: Never simply divides queue count by barber count. Simulates per-barber
--       workload queues to estimate each token's earliest feasible start time.
-- =============================================================================

-- 1. Lightweight non-PII pulse timestamp on shops for public queue summaries
alter table public.shops
  add column if not exists queue_updated_at timestamptz not null default now();

-- -----------------------------------------------------------------------------
-- 2. Internal Helper: Simulate workload across available barbers (or single lane)
-- -----------------------------------------------------------------------------
create or replace function public.recalculate_session_eta_internal(p_queue_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop_id uuid;
  v_now timestamptz := now();
  v_barber_ids uuid[] := array[]::uuid[];
  v_barber_loads integer[] := array[]::integer[];
  v_barber_count integer := 0;
  v_unassigned_serving_load integer := 0;
  v_idx integer;
  v_best_idx integer;
  v_best_load integer;
  v_assigned_idx integer;
  v_wait_minutes integer;
  v_position integer := 0;
  v_barber record;
  v_tok record;
begin
  select shop_id into v_shop_id
  from public.queue_sessions
  where id = p_queue_session_id;

  if v_shop_id is null then
    return;
  end if;

  -- Serving tokens always have position 0 and wait 0
  update public.queue_tokens
  set queue_position = 0,
      estimated_wait_minutes = 0,
      estimated_start_at = coalesce(started_at, v_now),
      eta_updated_at = v_now
  where queue_session_id = p_queue_session_id
    and status = 'serving';

  -- Collect active & available barber lanes
  for v_barber in
    select id
    from public.barbers
    where shop_id = v_shop_id
      and is_active = true
      and is_available = true
    order by created_at asc, id asc
  loop
    v_barber_count := v_barber_count + 1;
    v_barber_ids := array_append(v_barber_ids, v_barber.id);
    v_barber_loads := array_append(v_barber_loads, 0);
  end loop;

  -- If no barber profiles are active/available, model the shop as 1 single service lane
  if v_barber_count = 0 then
    select coalesce(
      sum(
        greatest(
          1,
          t.service_duration_snapshot - floor(extract(epoch from (v_now - coalesce(t.started_at, v_now))) / 60)::integer
        )
      ),
      0
    )
    into v_unassigned_serving_load
    from public.queue_tokens t
    where t.queue_session_id = p_queue_session_id
      and t.status = 'serving';

    v_barber_count := 1;
    v_barber_ids := array[null::uuid];
    v_barber_loads := array[v_unassigned_serving_load];
  else
    -- Seed each barber's initial workload from their currently serving token(s)
    for v_tok in
      select
        barber_id,
        greatest(
          1,
          service_duration_snapshot - floor(extract(epoch from (v_now - coalesce(started_at, v_now))) / 60)::integer
        ) as remaining_mins
      from public.queue_tokens
      where queue_session_id = p_queue_session_id
        and status = 'serving'
    loop
      v_assigned_idx := null;
      if v_tok.barber_id is not null then
        for v_idx in 1..v_barber_count loop
          if v_barber_ids[v_idx] = v_tok.barber_id then
            v_assigned_idx := v_idx;
            exit;
          end if;
        end loop;
      end if;

      if v_assigned_idx is not null then
        v_barber_loads[v_assigned_idx] := v_barber_loads[v_assigned_idx] + v_tok.remaining_mins;
      else
        -- Assign unassigned serving work to the least-loaded barber lane
        v_best_idx := 1;
        v_best_load := v_barber_loads[1];
        for v_idx in 2..v_barber_count loop
          if v_barber_loads[v_idx] < v_best_load then
            v_best_idx := v_idx;
            v_best_load := v_barber_loads[v_idx];
          end if;
        end loop;
        v_barber_loads[v_best_idx] := v_barber_loads[v_best_idx] + v_tok.remaining_mins;
      end if;
    end loop;
  end if;

  -- Simulate queued tokens in priority order: called -> recalled -> FIFO waiting
  for v_tok in
    select id, barber_id, service_duration_snapshot, estimated_wait_minutes
    from public.queue_tokens
    where queue_session_id = p_queue_session_id
      and status in ('called', 'waiting')
    order by
      case
        when status = 'called' then 0
        when recalled_at is not null then 1
        else 2
      end asc,
      coalesce(recalled_at, joined_at) asc,
      token_number asc
  loop
    v_position := v_position + 1;
    v_assigned_idx := null;

    -- Respect explicit assignment if that barber is active & available
    if v_tok.barber_id is not null then
      for v_idx in 1..v_barber_count loop
        if v_barber_ids[v_idx] = v_tok.barber_id then
          v_assigned_idx := v_idx;
          exit;
        end if;
      end loop;
    end if;

    -- Otherwise choose the earliest-free barber lane
    if v_assigned_idx is null then
      v_best_idx := 1;
      v_best_load := v_barber_loads[1];
      for v_idx in 2..v_barber_count loop
        if v_barber_loads[v_idx] < v_best_load then
          v_best_idx := v_idx;
          v_best_load := v_barber_loads[v_idx];
        end if;
      end loop;
      v_assigned_idx := v_best_idx;
    end if;

    v_wait_minutes := greatest(0, v_barber_loads[v_assigned_idx]);

    update public.queue_tokens
    set queue_position = v_position,
        estimated_wait_minutes = v_wait_minutes,
        estimated_start_at = v_now + make_interval(mins => v_wait_minutes),
        eta_version = case
          when estimated_wait_minutes is distinct from v_wait_minutes then eta_version + 1
          else eta_version
        end,
        eta_updated_at = v_now
    where id = v_tok.id;

    v_barber_loads[v_assigned_idx] := v_wait_minutes + v_tok.service_duration_snapshot;
  end loop;

  -- Touch non-PII pulse timestamp on shops so public shop views refresh live
  update public.shops
  set queue_updated_at = v_now
  where id = v_shop_id;
end;
$$;

revoke all on function public.recalculate_session_eta_internal(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Helper: Estimate earliest feasible wait for a hypothetical next joiner
-- -----------------------------------------------------------------------------
create or replace function public.estimate_next_wait_minutes(p_queue_session_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop_id uuid;
  v_now timestamptz := now();
  v_barber_ids uuid[] := array[]::uuid[];
  v_barber_loads integer[] := array[]::integer[];
  v_barber_count integer := 0;
  v_idx integer;
  v_best_idx integer;
  v_best_load integer;
  v_assigned_idx integer;
  v_barber record;
  v_tok record;
begin
  select shop_id into v_shop_id from public.queue_sessions where id = p_queue_session_id;
  if v_shop_id is null then
    return 0;
  end if;

  for v_barber in
    select id from public.barbers
    where shop_id = v_shop_id and is_active = true and is_available = true
    order by created_at asc, id asc
  loop
    v_barber_count := v_barber_count + 1;
    v_barber_ids := array_append(v_barber_ids, v_barber.id);
    v_barber_loads := array_append(v_barber_loads, 0);
  end loop;

  if v_barber_count = 0 then
    v_barber_count := 1;
    v_barber_ids := array[null::uuid];
    v_barber_loads := array[0];
  end if;

  for v_tok in
    select
      barber_id,
      case
        when status = 'serving' then greatest(
          1,
          service_duration_snapshot - floor(extract(epoch from (v_now - coalesce(started_at, v_now))) / 60)::integer
        )
        else service_duration_snapshot
      end as load_mins
    from public.queue_tokens
    where queue_session_id = p_queue_session_id
      and status in ('serving', 'called', 'waiting')
    order by
      case
        when status = 'serving' then 0
        when status = 'called' then 1
        when recalled_at is not null then 2
        else 3
      end asc,
      coalesce(recalled_at, joined_at) asc,
      token_number asc
  loop
    v_assigned_idx := null;
    if v_tok.barber_id is not null then
      for v_idx in 1..v_barber_count loop
        if v_barber_ids[v_idx] = v_tok.barber_id then
          v_assigned_idx := v_idx;
          exit;
        end if;
      end loop;
    end if;

    if v_assigned_idx is null then
      v_best_idx := 1;
      v_best_load := v_barber_loads[1];
      for v_idx in 2..v_barber_count loop
        if v_barber_loads[v_idx] < v_best_load then
          v_best_idx := v_idx;
          v_best_load := v_barber_loads[v_idx];
        end if;
      end loop;
      v_assigned_idx := v_best_idx;
    end if;

    v_barber_loads[v_assigned_idx] := v_barber_loads[v_assigned_idx] + v_tok.load_mins;
  end loop;

  v_best_load := v_barber_loads[1];
  for v_idx in 2..v_barber_count loop
    if v_barber_loads[v_idx] < v_best_load then
      v_best_load := v_barber_loads[v_idx];
    end if;
  end loop;

  return greatest(0, v_best_load);
end;
$$;

revoke all on function public.estimate_next_wait_minutes(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Upgrade public summary RPC to use multi-barber workload ETA
-- -----------------------------------------------------------------------------
create or replace function public.get_shop_queue_summary(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
  v_queue_date date;
  v_session_id uuid;
  v_waiting_count integer := 0;
  v_serving_count integer := 0;
  v_current_token integer := null;
  v_estimated_wait integer := 0;
  v_active_services integer := 0;
begin
  select * into v_shop from public.shops where id = p_shop_id and is_published = true;
  if v_shop.id is null then
    raise exception 'Shop not found.';
  end if;

  select count(*) into v_active_services
  from public.shop_services
  where shop_id = p_shop_id and is_active = true;

  v_queue_date := (now() at time zone v_shop.timezone)::date;

  select id into v_session_id
  from public.queue_sessions
  where shop_id = p_shop_id and queue_date = v_queue_date;

  if v_session_id is not null then
    select count(*) into v_waiting_count
    from public.queue_tokens
    where queue_session_id = v_session_id and status in ('waiting', 'called');

    select count(*), min(token_number) into v_serving_count, v_current_token
    from public.queue_tokens
    where queue_session_id = v_session_id and status = 'serving';

    v_estimated_wait := public.estimate_next_wait_minutes(v_session_id);
  end if;

  return jsonb_build_object(
    'shop_id', v_shop.id,
    'is_open', v_shop.is_open,
    'queue_status', v_shop.queue_status,
    'queue_date', v_queue_date,
    'waiting_count', v_waiting_count,
    'serving_count', v_serving_count,
    'current_token_number', v_current_token,
    'estimated_wait_minutes', v_estimated_wait,
    'active_services_count', v_active_services,
    'max_queue_size', v_shop.max_queue_size,
    'is_full', (v_shop.max_queue_size is not null and (v_waiting_count + v_serving_count) >= v_shop.max_queue_size),
    'last_updated_at', greatest(v_shop.queue_updated_at, v_shop.updated_at)
  );
end;
$$;

revoke all on function public.get_shop_queue_summary(uuid) from public;
grant execute on function public.get_shop_queue_summary(uuid) to anon, authenticated;

-- Upgrade discovery RPC to use the same multi-barber workload ETA
create or replace function public.search_shops_with_queue_summary(
  p_query text default '',
  p_limit integer default 30
)
returns table (
  id uuid,
  name text,
  locality text,
  address text,
  description text,
  phone text,
  is_open boolean,
  queue_status text,
  max_queue_size integer,
  active_services_count bigint,
  waiting_count bigint,
  serving_count bigint,
  estimated_wait_minutes integer,
  is_full boolean,
  last_updated_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  with filtered_shops as (
    select s.*
    from public.shops s
    where s.is_published = true
      and (
        coalesce(trim(p_query), '') = ''
        or s.name ilike '%' || trim(p_query) || '%'
        or s.locality ilike '%' || trim(p_query) || '%'
        or s.address ilike '%' || trim(p_query) || '%'
      )
    order by
      case
        when s.is_open and s.queue_status = 'active' then 0
        when s.is_open and s.queue_status = 'paused' then 1
        else 2
      end asc,
      s.name asc
    limit least(greatest(coalesce(p_limit, 30), 1), 50)
  )
  select
    fs.id,
    fs.name,
    fs.locality,
    fs.address,
    fs.description,
    fs.phone,
    fs.is_open,
    fs.queue_status,
    fs.max_queue_size,
    (
      select count(*) from public.shop_services ss
      where ss.shop_id = fs.id and ss.is_active = true
    ) as active_services_count,
    coalesce(q.waiting_count, 0) as waiting_count,
    coalesce(q.serving_count, 0) as serving_count,
    coalesce(public.estimate_next_wait_minutes(q.session_id), 0) as estimated_wait_minutes,
    (fs.max_queue_size is not null and (coalesce(q.waiting_count, 0) + coalesce(q.serving_count, 0)) >= fs.max_queue_size) as is_full,
    greatest(fs.queue_updated_at, fs.updated_at) as last_updated_at
  from filtered_shops fs
  left join lateral (
    select
      qs.id as session_id,
      count(t.id) filter (where t.status in ('waiting', 'called')) as waiting_count,
      count(t.id) filter (where t.status = 'serving') as serving_count
    from public.queue_sessions qs
    left join public.queue_tokens t on t.queue_session_id = qs.id
    where qs.shop_id = fs.id
      and qs.queue_date = (now() at time zone fs.timezone)::date
    group by qs.id
  ) q on true;
$$;

revoke all on function public.search_shops_with_queue_summary(text, integer) from public;
grant execute on function public.search_shops_with_queue_summary(text, integer) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. Publicly callable Owner RPC to force ETA recalculation
-- -----------------------------------------------------------------------------
create or replace function public.recalculate_queue_eta(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
  v_queue_date date;
  v_session_id uuid;
begin
  v_shop := public.assert_shop_owner(p_shop_id);
  v_queue_date := (now() at time zone v_shop.timezone)::date;

  select id into v_session_id
  from public.queue_sessions
  where shop_id = p_shop_id and queue_date = v_queue_date;

  if v_session_id is not null then
    perform public.recalculate_session_eta_internal(v_session_id);
  else
    update public.shops set queue_updated_at = now() where id = p_shop_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'shop_id', p_shop_id,
    'queue_date', v_queue_date,
    'recalculated_at', now()
  );
end;
$$;

revoke all on function public.recalculate_queue_eta(uuid) from public, anon;
grant execute on function public.recalculate_queue_eta(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Trigger ETA recalculation whenever shop open/queue status changes
-- -----------------------------------------------------------------------------
create or replace function public.set_shop_open_and_queue_status(
  p_shop_id uuid,
  p_is_open boolean,
  p_queue_status text
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
  v_status text := lower(trim(coalesce(p_queue_status, '')));
  v_active_services integer;
  v_session_id uuid;
begin
  perform public.assert_shop_owner(p_shop_id);

  if v_status not in ('active', 'paused', 'closed') then
    raise exception 'Invalid queue status.';
  end if;

  if not p_is_open and v_status = 'active' then
    v_status := 'closed';
  end if;

  if v_status = 'active' then
    select count(*) into v_active_services
    from public.shop_services
    where shop_id = p_shop_id and is_active = true;

    if v_active_services < 1 then
      raise exception 'Add at least one active service before opening the queue.';
    end if;
  end if;

  update public.shops
  set is_open = p_is_open,
      queue_status = v_status,
      queue_updated_at = now(),
      updated_at = now()
  where id = p_shop_id
  returning * into v_shop;

  select id into v_session_id
  from public.queue_sessions
  where shop_id = p_shop_id
    and queue_date = (now() at time zone v_shop.timezone)::date;

  if v_session_id is not null then
    perform public.recalculate_session_eta_internal(v_session_id);
  end if;

  return v_shop;
end;
$$;

revoke all on function public.set_shop_open_and_queue_status(uuid, boolean, text) from public, anon;
grant execute on function public.set_shop_open_and_queue_status(uuid, boolean, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 7. Enable Supabase Realtime publication (RLS still filters every row!)
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'queue_tokens'
    ) then
      alter publication supabase_realtime add table public.queue_tokens;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shops'
    ) then
      alter publication supabase_realtime add table public.shops;
    end if;
  end if;
end;
$$;
