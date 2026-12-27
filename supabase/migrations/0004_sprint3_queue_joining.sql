-- =============================================================================
-- BarberQueue - Sprint 3: Combined Queue Schema, Atomic Token Generation & Join
-- Target: Supabase PostgreSQL
-- Security: Explicit GRANT/REVOKE + RLS + SECURITY DEFINER RPCs
-- Privacy: Public views/RPCs NEVER expose customer email, phone, or customer_id.
-- =============================================================================

grant usage on schema public to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. Queue Sessions (one daily session per shop in shop timezone)
-- -----------------------------------------------------------------------------
create table if not exists public.queue_sessions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  queue_date date not null,
  last_token_number integer not null default 0 check (last_token_number >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_queue_sessions_shop_date unique (shop_id, queue_date)
);

create index if not exists idx_queue_sessions_shop_date on public.queue_sessions (shop_id, queue_date desc);

drop trigger if exists trg_queue_sessions_updated_at on public.queue_sessions;
create trigger trg_queue_sessions_updated_at
  before update on public.queue_sessions
  for each row
  execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Queue Tokens (combined online + walk_in queue)
--    Includes service snapshots so later service edits never rewrite history.
-- -----------------------------------------------------------------------------
create table if not exists public.queue_tokens (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  queue_session_id uuid not null references public.queue_sessions (id) on delete cascade,
  customer_id uuid references public.profiles (id) on delete set null,
  service_id uuid references public.shop_services (id) on delete set null,
  barber_id uuid, -- FK added in Sprint 4 when barbers table is created
  token_number integer not null check (token_number > 0),
  customer_name text not null check (length(trim(customer_name)) between 1 and 100),
  customer_email text,
  customer_phone text,
  service_name_snapshot text not null,
  service_duration_snapshot integer not null check (service_duration_snapshot > 0),
  service_price_snapshot numeric(10, 2) not null default 0 check (service_price_snapshot >= 0),
  source text not null check (source in ('online', 'walk_in')),
  status text not null default 'waiting' check (
    status in ('waiting', 'called', 'serving', 'completed', 'skipped', 'cancelled', 'no_show')
  ),
  queue_position integer,
  estimated_wait_minutes integer check (estimated_wait_minutes is null or estimated_wait_minutes >= 0),
  estimated_start_at timestamptz,
  eta_version integer not null default 1 check (eta_version >= 1),
  eta_updated_at timestamptz not null default now(),
  client_request_id text,
  cancel_reason text,
  joined_at timestamptz not null default now(),
  called_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_queue_tokens_session_number unique (queue_session_id, token_number)
);

-- Idempotency guard against repeated taps / network retries
create unique index if not exists idx_queue_tokens_client_request
  on public.queue_tokens (customer_id, client_request_id)
  where customer_id is not null and client_request_id is not null;

create index if not exists idx_queue_tokens_shop_status on public.queue_tokens (shop_id, status);
create index if not exists idx_queue_tokens_session_status on public.queue_tokens (queue_session_id, status, joined_at);
create index if not exists idx_queue_tokens_customer_status on public.queue_tokens (customer_id, status, joined_at desc);

drop trigger if exists trg_queue_tokens_updated_at on public.queue_tokens;
create trigger trg_queue_tokens_updated_at
  before update on public.queue_tokens
  for each row
  execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Queue Events Audit Log
-- -----------------------------------------------------------------------------
create table if not exists public.queue_events (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  token_id uuid not null references public.queue_tokens (id) on delete cascade,
  actor_user_id uuid references public.profiles (id) on delete set null,
  event_type text not null,
  old_status text,
  new_status text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_queue_events_token_created on public.queue_events (token_id, created_at desc);
create index if not exists idx_queue_events_shop_created on public.queue_events (shop_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 4. Explicit Grants & Row Level Security (RLS)
-- -----------------------------------------------------------------------------
alter table public.queue_sessions enable row level security;
alter table public.queue_tokens enable row level security;
alter table public.queue_events enable row level security;

-- Lock down ALL direct client mutations & anonymous reads of PII tables
revoke all on table public.queue_sessions from public, anon, authenticated;
grant select on table public.queue_sessions to authenticated;

revoke all on table public.queue_tokens from public, anon, authenticated;
grant select on table public.queue_tokens to authenticated;

revoke all on table public.queue_events from public, anon, authenticated;
grant select on table public.queue_events to authenticated;

-- queue_sessions: owners can read their shop's sessions; customers use summary RPCs
drop policy if exists "Owners can view own shop queue sessions" on public.queue_sessions;
create policy "Owners can view own shop queue sessions"
  on public.queue_sessions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.shops s
      where s.id = queue_sessions.shop_id
        and s.owner_id = auth.uid()
    )
  );

-- queue_tokens: customer reads ONLY own tokens; owner reads ONLY their shop's tokens
drop policy if exists "Customers can view own tokens" on public.queue_tokens;
create policy "Customers can view own tokens"
  on public.queue_tokens
  for select
  to authenticated
  using (customer_id = auth.uid());

drop policy if exists "Owners can view own shop tokens" on public.queue_tokens;
create policy "Owners can view own shop tokens"
  on public.queue_tokens
  for select
  to authenticated
  using (
    exists (
      select 1 from public.shops s
      where s.id = queue_tokens.shop_id
        and s.owner_id = auth.uid()
    )
  );

-- queue_events: owner reads own shop events; customer reads events for own tokens
drop policy if exists "Users can view relevant queue events" on public.queue_events;
create policy "Users can view relevant queue events"
  on public.queue_events
  for select
  to authenticated
  using (
    exists (
      select 1 from public.shops s
      where s.id = queue_events.shop_id
        and s.owner_id = auth.uid()
    )
    or exists (
      select 1 from public.queue_tokens t
      where t.id = queue_events.token_id
        and t.customer_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 5. Internal helper: single-lane initial ETA recalculation (upgraded in Sprint 5)
-- -----------------------------------------------------------------------------
create or replace function public.recalculate_session_eta_internal(p_queue_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_base_wait integer := 0;
  v_serving_remaining integer := 0;
  v_running_wait integer := 0;
  v_position integer := 0;
  v_now timestamptz := now();
  v_tok record;
begin
  -- Remaining duration from currently serving token(s)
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

  v_base_wait := v_serving_remaining;
  v_running_wait := v_base_wait;

  -- Serving tokens have position 0 / wait 0
  update public.queue_tokens
  set queue_position = 0,
      estimated_wait_minutes = 0,
      estimated_start_at = coalesce(started_at, v_now),
      eta_updated_at = v_now
  where queue_session_id = p_queue_session_id
    and status = 'serving';

  -- Assign FIFO order to called/waiting tokens ('called' ahead of 'waiting')
  for v_tok in
    select id, service_duration_snapshot, estimated_wait_minutes
    from public.queue_tokens
    where queue_session_id = p_queue_session_id
      and status in ('called', 'waiting')
    order by
      case when status = 'called' then 0 else 1 end asc,
      joined_at asc,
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
-- 6. Public Non-PII Queue Summary RPC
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
  v_serving_remaining integer := 0;
  v_waiting_duration integer := 0;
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

    select coalesce(
      sum(
        greatest(
          1,
          service_duration_snapshot - floor(extract(epoch from (now() - coalesce(started_at, now()))) / 60)::integer
        )
      ),
      0
    )
    into v_serving_remaining
    from public.queue_tokens
    where queue_session_id = v_session_id and status = 'serving';

    select coalesce(sum(service_duration_snapshot), 0)
    into v_waiting_duration
    from public.queue_tokens
    where queue_session_id = v_session_id and status in ('waiting', 'called');

    v_estimated_wait := v_serving_remaining + v_waiting_duration;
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
    'last_updated_at', now()
  );
end;
$$;

revoke all on function public.get_shop_queue_summary(uuid) from public;
grant execute on function public.get_shop_queue_summary(uuid) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. Discovery RPC: Search published shops with non-PII live queue summary
-- -----------------------------------------------------------------------------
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
      select count(*)
      from public.shop_services ss
      where ss.shop_id = fs.id and ss.is_active = true
    ) as active_services_count,
    coalesce(q.waiting_count, 0) as waiting_count,
    coalesce(q.serving_count, 0) as serving_count,
    coalesce(q.estimated_wait_minutes, 0) as estimated_wait_minutes,
    (fs.max_queue_size is not null and (coalesce(q.waiting_count, 0) + coalesce(q.serving_count, 0)) >= fs.max_queue_size) as is_full,
    now() as last_updated_at
  from filtered_shops fs
  left join lateral (
    select
      count(*) filter (where t.status in ('waiting', 'called')) as waiting_count,
      count(*) filter (where t.status = 'serving') as serving_count,
      (
        coalesce(
          sum(
            case
              when t.status = 'serving' then greatest(
                1,
                t.service_duration_snapshot - floor(extract(epoch from (now() - coalesce(t.started_at, now()))) / 60)::integer
              )
              when t.status in ('waiting', 'called') then t.service_duration_snapshot
              else 0
            end
          ),
          0
        )
      )::integer as estimated_wait_minutes
    from public.queue_sessions qs
    join public.queue_tokens t on t.queue_session_id = qs.id
    where qs.shop_id = fs.id
      and qs.queue_date = (now() at time zone fs.timezone)::date
  ) q on true;
$$;

revoke all on function public.search_shops_with_queue_summary(text, integer) from public;
grant execute on function public.search_shops_with_queue_summary(text, integer) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 8. Atomic Concurrency-Safe Queue Join RPC
-- -----------------------------------------------------------------------------
create or replace function public.join_queue(
  p_shop_id uuid,
  p_service_id uuid,
  p_customer_name text,
  p_customer_phone text default null,
  p_client_request_id text default null
)
returns public.queue_tokens
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile public.profiles;
  v_shop public.shops;
  v_service public.shop_services;
  v_queue_date date;
  v_session public.queue_sessions;
  v_existing public.queue_tokens;
  v_clean_name text := trim(coalesce(p_customer_name, ''));
  v_clean_phone text := nullif(trim(coalesce(p_customer_phone, '')), '');
  v_clean_req_id text := nullif(trim(coalesce(p_client_request_id, '')), '');
  v_active_count integer := 0;
  v_duplicate_count integer := 0;
  v_token public.queue_tokens;
begin
  if v_user_id is null then
    raise exception 'Please sign in to join a queue.';
  end if;

  if length(v_clean_name) < 2 or length(v_clean_name) > 100 then
    raise exception 'Customer name must be between 2 and 100 characters.';
  end if;

  if v_clean_phone is not null and (length(v_clean_phone) < 7 or length(v_clean_phone) > 20) then
    raise exception 'Enter a valid phone number or leave it blank.';
  end if;

  -- Idempotency: if this exact client request already created a token, return it
  if v_clean_req_id is not null then
    select * into v_existing
    from public.queue_tokens
    where customer_id = v_user_id
      and client_request_id = v_clean_req_id;

    if v_existing.id is not null then
      return v_existing;
    end if;
  end if;

  select * into v_profile from public.profiles where id = v_user_id;
  if v_profile.id is null then
    raise exception 'Please complete your profile before joining a queue.';
  end if;

  -- Lock shop row to serialize concurrent capacity/duplicate checks safely
  select * into v_shop
  from public.shops
  where id = p_shop_id and is_published = true
  for update;

  if v_shop.id is null then
    raise exception 'Shop not found.';
  end if;

  if not v_shop.is_open or v_shop.queue_status = 'closed' then
    raise exception 'This shop is currently closed and not accepting tokens.';
  end if;

  if v_shop.queue_status = 'paused' then
    raise exception 'This queue is temporarily paused. Please try again shortly.';
  end if;

  -- Validate service belongs to shop and is active
  select * into v_service
  from public.shop_services
  where id = p_service_id
    and shop_id = p_shop_id
    and is_active = true;

  if v_service.id is null then
    raise exception 'Selected service is no longer available.';
  end if;

  v_queue_date := (now() at time zone v_shop.timezone)::date;

  -- Ensure today's session exists and check capacity/duplicate policy BEFORE incrementing
  insert into public.queue_sessions (shop_id, queue_date, last_token_number)
  values (p_shop_id, v_queue_date, 0)
  on conflict (shop_id, queue_date) do nothing;

  select * into v_session
  from public.queue_sessions
  where shop_id = p_shop_id and queue_date = v_queue_date
  for update;

  -- Duplicate active token guard
  if not v_shop.allow_duplicate_tokens then
    select count(*) into v_duplicate_count
    from public.queue_tokens
    where queue_session_id = v_session.id
      and customer_id = v_user_id
      and status in ('waiting', 'called', 'serving');

    if v_duplicate_count > 0 then
      raise exception 'You already have an active token at this shop.';
    end if;
  end if;

  -- Capacity guard
  if v_shop.max_queue_size is not null then
    select count(*) into v_active_count
    from public.queue_tokens
    where queue_session_id = v_session.id
      and status in ('waiting', 'called', 'serving');

    if v_active_count >= v_shop.max_queue_size then
      raise exception 'This queue has reached its maximum capacity right now.';
    end if;
  end if;

  -- Atomic daily token increment inside locked transaction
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
    token_number,
    customer_name,
    customer_email,
    customer_phone,
    service_name_snapshot,
    service_duration_snapshot,
    service_price_snapshot,
    source,
    status,
    client_request_id,
    joined_at
  ) values (
    p_shop_id,
    v_session.id,
    v_user_id,
    v_service.id,
    v_session.last_token_number,
    v_clean_name,
    v_profile.email,
    v_clean_phone,
    v_service.name,
    v_service.duration_minutes,
    v_service.price,
    'online',
    'waiting',
    v_clean_req_id,
    now()
  )
  returning * into v_token;

  -- Audit trail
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
    'token_joined',
    null,
    'waiting',
    jsonb_build_object(
      'source', 'online',
      'token_number', v_token.token_number,
      'service_name', v_service.name,
      'duration_minutes', v_service.duration_minutes
    )
  );

  -- Calculate accurate initial position & ETA
  perform public.recalculate_session_eta_internal(v_session.id);

  select * into v_token from public.queue_tokens where id = v_token.id;
  return v_token;
end;
$$;

revoke all on function public.join_queue(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.join_queue(uuid, uuid, text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 9. Cancel Customer's Own Active Token RPC
-- -----------------------------------------------------------------------------
create or replace function public.cancel_customer_token(
  p_token_id uuid,
  p_reason text default null
)
returns public.queue_tokens
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_token public.queue_tokens;
  v_shop public.shops;
  v_old_status text;
  v_clean_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_token
  from public.queue_tokens
  where id = p_token_id
  for update;

  if v_token.id is null then
    raise exception 'Token not found.';
  end if;

  if v_token.customer_id is distinct from v_user_id then
    raise exception 'Permission denied: you can only cancel your own token.';
  end if;

  if v_token.status not in ('waiting', 'called') then
    raise exception 'Only waiting or called tokens can be cancelled by the customer.';
  end if;

  select * into v_shop from public.shops where id = v_token.shop_id;
  if v_shop.cancellation_cutoff_minutes > 0
     and v_token.estimated_wait_minutes is not null
     and v_token.estimated_wait_minutes <= v_shop.cancellation_cutoff_minutes then
    raise exception 'Cancellation cutoff has passed. Please contact the shop directly.';
  end if;

  v_old_status := v_token.status;

  update public.queue_tokens
  set status = 'cancelled',
      cancel_reason = coalesce(v_clean_reason, 'Cancelled by customer'),
      cancelled_at = now(),
      queue_position = null,
      estimated_wait_minutes = null,
      estimated_start_at = null,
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
    'token_cancelled',
    v_old_status,
    'cancelled',
    jsonb_build_object('cancelled_by', 'customer', 'reason', v_token.cancel_reason)
  );

  perform public.recalculate_session_eta_internal(v_token.queue_session_id);

  return v_token;
end;
$$;

revoke all on function public.cancel_customer_token(uuid, text) from public, anon;
grant execute on function public.cancel_customer_token(uuid, text) to authenticated;
