-- =============================================================================
-- BarberQueue - Sprint 4: Barbers, Walk-ins & Owner Queue Management
-- Target: Supabase PostgreSQL
-- Security: Explicit GRANT/REVOKE + RLS + SECURITY DEFINER RPCs
-- Note: Barbers are owner-managed profiles ONLY (no separate staff login).
-- =============================================================================

grant usage on schema public to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. Barbers table
-- -----------------------------------------------------------------------------
create table if not exists public.barbers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 2 and 80),
  is_available boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_barbers_shop_active on public.barbers (shop_id, is_active, is_available);

drop trigger if exists trg_barbers_updated_at on public.barbers;
create trigger trg_barbers_updated_at
  before update on public.barbers
  for each row
  execute function public.set_updated_at();

-- Add FK from queue_tokens.barber_id -> barbers.id if not already present
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'fk_queue_tokens_barber'
      and conrelid = 'public.queue_tokens'::regclass
  ) then
    alter table public.queue_tokens
      add constraint fk_queue_tokens_barber
      foreign key (barber_id) references public.barbers (id) on delete set null;
  end if;
end;
$$;

-- Optional column to keep recalled skipped tokens traceable and fairly ordered
alter table public.queue_tokens
  add column if not exists recalled_at timestamptz;

alter table public.queue_tokens
  add column if not exists skipped_at timestamptz;

-- -----------------------------------------------------------------------------
-- 2. Explicit Grants & RLS on public.barbers
-- -----------------------------------------------------------------------------
alter table public.barbers enable row level security;

revoke all on table public.barbers from public, anon, authenticated;
grant select on table public.barbers to authenticated;

drop policy if exists "Owners can view own shop barbers" on public.barbers;
create policy "Owners can view own shop barbers"
  on public.barbers
  for select
  to authenticated
  using (
    exists (
      select 1 from public.shops s
      where s.id = barbers.shop_id
        and s.owner_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 3. Update ETA ordering helper to prioritize called -> recalled -> FIFO waiting
-- -----------------------------------------------------------------------------
create or replace function public.recalculate_session_eta_internal(p_queue_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_serving_remaining integer := 0;
  v_running_wait integer := 0;
  v_position integer := 0;
  v_now timestamptz := now();
  v_tok record;
begin
  select coalesce(
    sum(
      greatest(
        1,
        t.service_duration_snapshot - floor(extract(epoch from (v_now - coalesce(t.started_at, v_now))) / 60)::integer
      )
    ),
    0
  )
  into v_serving_remaining
  from public.queue_tokens t
  where t.queue_session_id = p_queue_session_id
    and t.status = 'serving';

  v_running_wait := v_serving_remaining;

  update public.queue_tokens
  set queue_position = 0,
      estimated_wait_minutes = 0,
      estimated_start_at = coalesce(started_at, v_now),
      eta_updated_at = v_now
  where queue_session_id = p_queue_session_id
    and status = 'serving';

  for v_tok in
    select id, service_duration_snapshot, estimated_wait_minutes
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

    update public.queue_tokens
    set queue_position = v_position,
        estimated_wait_minutes = v_running_wait,
        estimated_start_at = v_now + make_interval(mins => v_running_wait),
        eta_version = case
          when estimated_wait_minutes is distinct from v_running_wait then eta_version + 1
          else eta_version
        end,
        eta_updated_at = v_now
    where id = v_tok.id;

    v_running_wait := v_running_wait + v_tok.service_duration_snapshot;
  end loop;
end;
$$;

revoke all on function public.recalculate_session_eta_internal(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Barber Management RPCs
-- -----------------------------------------------------------------------------
create or replace function public.create_barber(
  p_shop_id uuid,
  p_display_name text
)
returns public.barbers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_name text := trim(coalesce(p_display_name, ''));
  v_barber public.barbers;
begin
  perform public.assert_shop_owner(p_shop_id);

  if length(v_clean_name) < 2 or length(v_clean_name) > 80 then
    raise exception 'Barber name must be between 2 and 80 characters.';
  end if;

  insert into public.barbers (shop_id, display_name, is_available, is_active)
  values (p_shop_id, v_clean_name, true, true)
  returning * into v_barber;

  return v_barber;
end;
$$;

revoke all on function public.create_barber(uuid, text) from public, anon;
grant execute on function public.create_barber(uuid, text) to authenticated;

create or replace function public.update_barber(
  p_barber_id uuid,
  p_display_name text,
  p_is_available boolean default true,
  p_is_active boolean default true
)
returns public.barbers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.barbers;
  v_clean_name text := trim(coalesce(p_display_name, ''));
  v_session_id uuid;
  v_shop public.shops;
  v_barber public.barbers;
begin
  select * into v_existing from public.barbers where id = p_barber_id;
  if v_existing.id is null then
    raise exception 'Barber not found.';
  end if;

  v_shop := public.assert_shop_owner(v_existing.shop_id);

  if length(v_clean_name) < 2 or length(v_clean_name) > 80 then
    raise exception 'Barber name must be between 2 and 80 characters.';
  end if;

  update public.barbers
  set display_name = v_clean_name,
      is_available = case when p_is_active then p_is_available else false end,
      is_active = p_is_active,
      updated_at = now()
  where id = p_barber_id
  returning * into v_barber;

  select id into v_session_id
  from public.queue_sessions
  where shop_id = v_shop.id
    and queue_date = (now() at time zone v_shop.timezone)::date;

  if v_session_id is not null then
    perform public.recalculate_session_eta_internal(v_session_id);
  end if;

  return v_barber;
end;
$$;

revoke all on function public.update_barber(uuid, text, boolean, boolean) from public, anon;
grant execute on function public.update_barber(uuid, text, boolean, boolean) to authenticated;

create or replace function public.update_barber_availability(
  p_barber_id uuid,
  p_is_available boolean
)
returns public.barbers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.barbers;
begin
  select * into v_existing from public.barbers where id = p_barber_id;
  if v_existing.id is null then
    raise exception 'Barber not found.';
  end if;

  return public.update_barber(p_barber_id, v_existing.display_name, p_is_available, v_existing.is_active);
end;
$$;

revoke all on function public.update_barber_availability(uuid, boolean) from public, anon;
grant execute on function public.update_barber_availability(uuid, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Add Walk-in Token RPC (same combined queue & atomic daily numbering!)
-- -----------------------------------------------------------------------------
create or replace function public.add_walk_in(
  p_shop_id uuid,
  p_service_id uuid,
  p_customer_name text,
  p_customer_phone text default null,
  p_customer_email text default null,
  p_barber_id uuid default null
)
returns public.queue_tokens
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_shop public.shops;
  v_service public.shop_services;
  v_barber public.barbers;
  v_queue_date date;
  v_session public.queue_sessions;
  v_clean_name text := trim(coalesce(p_customer_name, ''));
  v_clean_phone text := nullif(trim(coalesce(p_customer_phone, '')), '');
  v_clean_email text := nullif(lower(trim(coalesce(p_customer_email, ''))), '');
  v_active_count integer := 0;
  v_token public.queue_tokens;
begin
  v_shop := public.assert_shop_owner(p_shop_id);

  if length(v_clean_name) < 2 or length(v_clean_name) > 100 then
    raise exception 'Customer name must be between 2 and 100 characters.';
  end if;

  if v_clean_phone is not null and (length(v_clean_phone) < 7 or length(v_clean_phone) > 20) then
    raise exception 'Enter a valid phone number or leave it blank.';
  end if;

  if v_clean_email is not null and v_clean_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address or leave it blank.';
  end if;

  -- Lock shop row for concurrency-safe token allocation
  select * into v_shop from public.shops where id = p_shop_id for update;

  if v_shop.queue_status = 'closed' then
    raise exception 'Open or resume your queue before adding a walk-in customer.';
  end if;

  select * into v_service
  from public.shop_services
  where id = p_service_id
    and shop_id = p_shop_id
    and is_active = true;

  if v_service.id is null then
    raise exception 'Selected service is not active or does not belong to your shop.';
  end if;

  if p_barber_id is not null then
    select * into v_barber
    from public.barbers
    where id = p_barber_id
      and shop_id = p_shop_id
      and is_active = true;

    if v_barber.id is null then
      raise exception 'Selected barber does not belong to your shop.';
    end if;
  end if;

  v_queue_date := (now() at time zone v_shop.timezone)::date;

  insert into public.queue_sessions (shop_id, queue_date, last_token_number)
  values (p_shop_id, v_queue_date, 0)
  on conflict (shop_id, queue_date) do nothing;

  select * into v_session
  from public.queue_sessions
  where shop_id = p_shop_id and queue_date = v_queue_date
  for update;

  if v_shop.max_queue_size is not null then
    select count(*) into v_active_count
    from public.queue_tokens
    where queue_session_id = v_session.id
      and status in ('waiting', 'called', 'serving');

    if v_active_count >= v_shop.max_queue_size then
      raise exception 'Queue has reached maximum capacity.';
    end if;
  end if;

  update public.queue_sessions
  set last_token_number = last_token_number + 1,
      updated_at = now()
  where id = v_session.id
  returning * into v_session;

  insert into public.queue_tokens (
    shop_id,
    queue_session_id,
    customer_id,
    service_id,
    barber_id,
    token_number,
    customer_name,
    customer_email,
    customer_phone,
    service_name_snapshot,
    service_duration_snapshot,
    service_price_snapshot,
    source,
    status,
    joined_at
  ) values (
    p_shop_id,
    v_session.id,
    null,
    v_service.id,
    p_barber_id,
    v_session.last_token_number,
    v_clean_name,
    v_clean_email,
    v_clean_phone,
    v_service.name,
    v_service.duration_minutes,
    v_service.price,
    'walk_in',
    'waiting',
    now()
  )
  returning * into v_token;

  insert into public.queue_events (
    shop_id,
    token_id,
    actor_user_id,
    event_type,
    old_status,
    new_status,
    metadata
  ) values (
    p_shop_id,
    v_token.id,
    v_user_id,
    'walk_in_added',
    null,
    'waiting',
    jsonb_build_object(
      'source', 'walk_in',
      'token_number', v_token.token_number,
      'service_name', v_service.name,
      'barber_id', p_barber_id
    )
  );

  perform public.recalculate_session_eta_internal(v_session.id);

  select * into v_token from public.queue_tokens where id = v_token.id;
  return v_token;
end;
$$;

revoke all on function public.add_walk_in(uuid, uuid, text, text, text, uuid) from public, anon;
grant execute on function public.add_walk_in(uuid, uuid, text, text, text, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Strict Server-Side State Transition Helper + Public Owner RPCs
-- -----------------------------------------------------------------------------
create or replace function public.transition_token_status_internal(
  p_token_id uuid,
  p_target_status text,
  p_event_type text,
  p_allowed_from text[],
  p_reason text default null,
  p_barber_id uuid default null
)
returns public.queue_tokens
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_token public.queue_tokens;
  v_old_status text;
  v_clean_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_now timestamptz := now();
begin
  select * into v_token
  from public.queue_tokens
  where id = p_token_id
  for update;

  if v_token.id is null then
    raise exception 'Token not found.';
  end if;

  perform public.assert_shop_owner(v_token.shop_id);

  if not (v_token.status = any(p_allowed_from)) then
    raise exception 'Invalid status transition: cannot move token from % to %.', v_token.status, p_target_status;
  end if;

  if p_barber_id is not null then
    if not exists (
      select 1 from public.barbers
      where id = p_barber_id
        and shop_id = v_token.shop_id
        and is_active = true
    ) then
      raise exception 'Selected barber does not belong to your shop.';
    end if;
  end if;

  v_old_status := v_token.status;

  update public.queue_tokens
  set status = p_target_status,
      barber_id = coalesce(p_barber_id, barber_id),
      cancel_reason = case
        when p_target_status = 'cancelled' then coalesce(v_clean_reason, 'Cancelled by shop owner')
        else cancel_reason
      end,
      called_at = case when p_target_status = 'called' then v_now else called_at end,
      started_at = case when p_target_status = 'serving' then coalesce(started_at, v_now) else started_at end,
      completed_at = case when p_target_status = 'completed' then v_now else completed_at end,
      skipped_at = case when p_target_status = 'skipped' then v_now else skipped_at end,
      cancelled_at = case when p_target_status = 'cancelled' then v_now else cancelled_at end,
      recalled_at = case when p_event_type = 'token_recalled' then v_now else recalled_at end,
      queue_position = case
        when p_target_status in ('completed', 'skipped', 'cancelled', 'no_show') then null
        else queue_position
      end,
      estimated_wait_minutes = case
        when p_target_status in ('completed', 'skipped', 'cancelled', 'no_show') then null
        else estimated_wait_minutes
      end,
      estimated_start_at = case
        when p_target_status in ('completed', 'skipped', 'cancelled', 'no_show') then null
        else estimated_start_at
      end,
      updated_at = v_now
  where id = p_token_id
  returning * into v_token;

  insert into public.queue_events (
    shop_id,
    token_id,
    actor_user_id,
    event_type,
    old_status,
    new_status,
    metadata
  ) values (
    v_token.shop_id,
    v_token.id,
    v_user_id,
    p_event_type,
    v_old_status,
    p_target_status,
    jsonb_strip_nulls(
      jsonb_build_object(
        'reason', v_clean_reason,
        'barber_id', p_barber_id,
        'token_number', v_token.token_number
      )
    )
  );

  perform public.recalculate_session_eta_internal(v_token.queue_session_id);

  select * into v_token from public.queue_tokens where id = p_token_id;
  return v_token;
end;
$$;

revoke all on function public.transition_token_status_internal(uuid, text, text, text[], text, uuid) from public, anon, authenticated;

create or replace function public.call_token(p_token_id uuid)
returns public.queue_tokens
language sql
security definer
set search_path = public
as $$
  select public.transition_token_status_internal(
    p_token_id,
    'called',
    'token_called',
    array['waiting']::text[],
    null,
    null
  );
$$;

revoke all on function public.call_token(uuid) from public, anon;
grant execute on function public.call_token(uuid) to authenticated;

create or replace function public.start_service(p_token_id uuid, p_barber_id uuid default null)
returns public.queue_tokens
language sql
security definer
set search_path = public
as $$
  select public.transition_token_status_internal(
    p_token_id,
    'serving',
    'service_started',
    array['waiting', 'called']::text[],
    null,
    p_barber_id
  );
$$;

revoke all on function public.start_service(uuid, uuid) from public, anon;
grant execute on function public.start_service(uuid, uuid) to authenticated;

create or replace function public.complete_service(p_token_id uuid)
returns public.queue_tokens
language sql
security definer
set search_path = public
as $$
  select public.transition_token_status_internal(
    p_token_id,
    'completed',
    'service_completed',
    array['serving']::text[],
    null,
    null
  );
$$;

revoke all on function public.complete_service(uuid) from public, anon;
grant execute on function public.complete_service(uuid) to authenticated;

create or replace function public.skip_token(p_token_id uuid)
returns public.queue_tokens
language sql
security definer
set search_path = public
as $$
  select public.transition_token_status_internal(
    p_token_id,
    'skipped',
    'token_skipped',
    array['waiting', 'called']::text[],
    null,
    null
  );
$$;

revoke all on function public.skip_token(uuid) from public, anon;
grant execute on function public.skip_token(uuid) to authenticated;

create or replace function public.recall_token(p_token_id uuid)
returns public.queue_tokens
language sql
security definer
set search_path = public
as $$
  select public.transition_token_status_internal(
    p_token_id,
    'waiting',
    'token_recalled',
    array['skipped']::text[],
    null,
    null
  );
$$;

revoke all on function public.recall_token(uuid) from public, anon;
grant execute on function public.recall_token(uuid) to authenticated;

create or replace function public.mark_no_show(p_token_id uuid)
returns public.queue_tokens
language sql
security definer
set search_path = public
as $$
  select public.transition_token_status_internal(
    p_token_id,
    'no_show',
    'token_no_show',
    array['called', 'skipped']::text[],
    null,
    null
  );
$$;

revoke all on function public.mark_no_show(uuid) from public, anon;
grant execute on function public.mark_no_show(uuid) to authenticated;

create or replace function public.cancel_owner_token(p_token_id uuid, p_reason text default null)
returns public.queue_tokens
language sql
security definer
set search_path = public
as $$
  select public.transition_token_status_internal(
    p_token_id,
    'cancelled',
    'token_cancelled_by_owner',
    array['waiting', 'called', 'serving', 'skipped']::text[],
    p_reason,
    null
  );
$$;

revoke all on function public.cancel_owner_token(uuid, text) from public, anon;
grant execute on function public.cancel_owner_token(uuid, text) to authenticated;

create or replace function public.assign_barber(p_token_id uuid, p_barber_id uuid default null)
returns public.queue_tokens
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_token public.queue_tokens;
  v_barber_name text := null;
begin
  select * into v_token from public.queue_tokens where id = p_token_id for update;
  if v_token.id is null then
    raise exception 'Token not found.';
  end if;

  perform public.assert_shop_owner(v_token.shop_id);

  if v_token.status in ('completed', 'cancelled', 'no_show') then
    raise exception 'Cannot assign a barber to a finished token.';
  end if;

  if p_barber_id is not null then
    select display_name into v_barber_name
    from public.barbers
    where id = p_barber_id
      and shop_id = v_token.shop_id
      and is_active = true;

    if v_barber_name is null then
      raise exception 'Selected barber does not belong to your shop.';
    end if;
  end if;

  update public.queue_tokens
  set barber_id = p_barber_id,
      updated_at = now()
  where id = p_token_id
  returning * into v_token;

  insert into public.queue_events (
    shop_id,
    token_id,
    actor_user_id,
    event_type,
    old_status,
    new_status,
    metadata
  ) values (
    v_token.shop_id,
    v_token.id,
    v_user_id,
    'barber_assigned',
    v_token.status,
    v_token.status,
    jsonb_build_object('barber_id', p_barber_id, 'barber_name', v_barber_name)
  );

  perform public.recalculate_session_eta_internal(v_token.queue_session_id);

  select * into v_token from public.queue_tokens where id = p_token_id;
  return v_token;
end;
$$;

revoke all on function public.assign_barber(uuid, uuid) from public, anon;
grant execute on function public.assign_barber(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 7. Queue Control RPCs (pause / resume / close)
-- -----------------------------------------------------------------------------
create or replace function public.pause_queue(p_shop_id uuid)
returns public.shops
language sql
security definer
set search_path = public
as $$
  select public.set_shop_open_and_queue_status(p_shop_id, true, 'paused');
$$;

revoke all on function public.pause_queue(uuid) from public, anon;
grant execute on function public.pause_queue(uuid) to authenticated;

create or replace function public.resume_queue(p_shop_id uuid)
returns public.shops
language sql
security definer
set search_path = public
as $$
  select public.set_shop_open_and_queue_status(p_shop_id, true, 'active');
$$;

revoke all on function public.resume_queue(uuid) from public, anon;
grant execute on function public.resume_queue(uuid) to authenticated;

create or replace function public.close_queue(p_shop_id uuid)
returns public.shops
language sql
security definer
set search_path = public
as $$
  select public.set_shop_open_and_queue_status(p_shop_id, false, 'closed');
$$;

revoke all on function public.close_queue(uuid) from public, anon;
grant execute on function public.close_queue(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 8. Owner Dashboard KPI Summary RPC
-- -----------------------------------------------------------------------------
create or replace function public.get_owner_dashboard_summary(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
  v_queue_date date;
  v_session_id uuid;
  v_waiting integer := 0;
  v_called integer := 0;
  v_serving integer := 0;
  v_completed integer := 0;
  v_skipped integer := 0;
  v_cancelled integer := 0;
  v_no_show integer := 0;
  v_total integer := 0;
  v_available_barbers integer := 0;
  v_total_barbers integer := 0;
begin
  v_shop := public.assert_shop_owner(p_shop_id);
  v_queue_date := (now() at time zone v_shop.timezone)::date;

  select id into v_session_id
  from public.queue_sessions
  where shop_id = p_shop_id and queue_date = v_queue_date;

  if v_session_id is not null then
    select
      count(*) filter (where status = 'waiting'),
      count(*) filter (where status = 'called'),
      count(*) filter (where status = 'serving'),
      count(*) filter (where status = 'completed'),
      count(*) filter (where status = 'skipped'),
      count(*) filter (where status = 'cancelled'),
      count(*) filter (where status = 'no_show'),
      count(*)
    into
      v_waiting,
      v_called,
      v_serving,
      v_completed,
      v_skipped,
      v_cancelled,
      v_no_show,
      v_total
    from public.queue_tokens
    where queue_session_id = v_session_id;
  end if;

  select
    count(*) filter (where is_active and is_available),
    count(*) filter (where is_active)
  into v_available_barbers, v_total_barbers
  from public.barbers
  where shop_id = p_shop_id;

  return jsonb_build_object(
    'queue_date', v_queue_date,
    'waiting_count', v_waiting + v_called,
    'waiting_only', v_waiting,
    'called_count', v_called,
    'serving_count', v_serving,
    'completed_today', v_completed,
    'skipped_today', v_skipped,
    'cancelled_today', v_cancelled,
    'no_show_today', v_no_show,
    'total_today', v_total,
    'available_barbers', v_available_barbers,
    'total_barbers', v_total_barbers,
    'last_updated_at', now()
  );
end;
$$;

revoke all on function public.get_owner_dashboard_summary(uuid) from public, anon;
grant execute on function public.get_owner_dashboard_summary(uuid) to authenticated;
