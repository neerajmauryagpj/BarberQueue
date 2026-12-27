-- =============================================================================
-- BarberQueue - Sprint 8 Enhancement: Auto Open/Close by Business Hours
--                                     & Customer Ratings / Reviews
-- Target: Supabase PostgreSQL
-- Security: Explicit GRANT/REVOKE + RLS + non-PII public review RPC
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Optional Auto Open/Close from Business Hours on public.shops
-- -----------------------------------------------------------------------------
alter table public.shops
  add column if not exists auto_open_from_hours boolean not null default false;

create or replace function public.is_within_opening_hours(
  p_opening_hours jsonb,
  p_timezone text default 'Asia/Kolkata',
  p_at timestamptz default now()
)
returns boolean
language plpgsql
stable
as $$
declare
  v_local timestamp;
  v_day_key text;
  v_day jsonb;
  v_open_str text;
  v_close_str text;
  v_now_time time;
begin
  if p_opening_hours is null or jsonb_typeof(p_opening_hours) <> 'object' then
    return false;
  end if;

  v_local := p_at at time zone coalesce(nullif(trim(coalesce(p_timezone, '')), ''), 'Asia/Kolkata');

  v_day_key := case extract(dow from v_local)::integer
    when 0 then 'sun'
    when 1 then 'mon'
    when 2 then 'tue'
    when 3 then 'wed'
    when 4 then 'thu'
    when 5 then 'fri'
    when 6 then 'sat'
  end;

  v_day := p_opening_hours -> v_day_key;
  if v_day is null or coalesce((v_day ->> 'isOpen')::boolean, false) = false then
    return false;
  end if;

  v_open_str := v_day ->> 'open';
  v_close_str := v_day ->> 'close';
  if v_open_str is null or v_close_str is null then
    return false;
  end if;

  v_now_time := v_local::time;
  return v_now_time >= v_open_str::time and v_now_time < v_close_str::time;
exception
  when others then
    return false;
end;
$$;

grant execute on function public.is_within_opening_hours(jsonb, text, timestamptz) to anon, authenticated;

-- Helper: resolve effective open state for a shop (respects manual paused/closed if not auto)
create or replace function public.shop_effective_is_open(p_shop public.shops)
returns boolean
language sql
stable
as $$
  select case
    when p_shop.auto_open_from_hours then
      public.is_within_opening_hours(p_shop.opening_hours, p_shop.timezone, now())
    else
      p_shop.is_open
  end;
$$;

grant execute on function public.shop_effective_is_open(public.shops) to anon, authenticated;

create or replace function public.shop_effective_queue_status(p_shop public.shops)
returns text
language sql
stable
as $$
  select case
    when p_shop.auto_open_from_hours then
      case
        when not public.is_within_opening_hours(p_shop.opening_hours, p_shop.timezone, now()) then 'closed'
        when p_shop.queue_status = 'paused' then 'paused'
        else 'active'
      end
    else
      p_shop.queue_status
  end;
$$;

grant execute on function public.shop_effective_queue_status(public.shops) to anon, authenticated;

-- Update update_shop_hours_and_settings RPC to accept p_auto_open_from_hours
create or replace function public.update_shop_hours_and_settings(
  p_shop_id uuid,
  p_opening_hours jsonb,
  p_timezone text default 'Asia/Kolkata',
  p_allow_duplicate_tokens boolean default false,
  p_max_queue_size integer default null,
  p_allow_manual_reorder boolean default false,
  p_cancellation_cutoff_minutes integer default 0,
  p_reminder_minutes_before integer default 15,
  p_auto_open_from_hours boolean default false
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
  v_clean_tz text := coalesce(nullif(trim(coalesce(p_timezone, '')), ''), 'Asia/Kolkata');
  v_within_hours boolean;
begin
  perform public.assert_shop_owner(p_shop_id);

  if p_opening_hours is null or jsonb_typeof(p_opening_hours) <> 'object' then
    raise exception 'Invalid opening hours format.';
  end if;

  if p_max_queue_size is not null and p_max_queue_size < 1 then
    raise exception 'Max queue size must be at least 1 or left unlimited.';
  end if;

  if p_cancellation_cutoff_minutes < 0 or p_cancellation_cutoff_minutes > 180 then
    raise exception 'Cancellation cutoff must be between 0 and 180 minutes.';
  end if;

  if p_reminder_minutes_before not in (15, 30) then
    raise exception 'Reminder preference must be 15 or 30 minutes.';
  end if;

  v_within_hours := public.is_within_opening_hours(p_opening_hours, v_clean_tz, now());

  update public.shops
  set opening_hours = p_opening_hours,
      timezone = v_clean_tz,
      allow_duplicate_tokens = p_allow_duplicate_tokens,
      max_queue_size = p_max_queue_size,
      allow_manual_reorder = p_allow_manual_reorder,
      cancellation_cutoff_minutes = p_cancellation_cutoff_minutes,
      reminder_minutes_before = p_reminder_minutes_before,
      auto_open_from_hours = coalesce(p_auto_open_from_hours, false),
      is_open = case
        when coalesce(p_auto_open_from_hours, false) then v_within_hours
        else is_open
      end,
      queue_status = case
        when coalesce(p_auto_open_from_hours, false) then
          case
            when not v_within_hours then 'closed'
            when queue_status = 'paused' then 'paused'
            else 'active'
          end
        else queue_status
      end,
      queue_updated_at = now(),
      updated_at = now()
  where id = p_shop_id
  returning * into v_shop;

  return v_shop;
end;
$$;

revoke all on function public.update_shop_hours_and_settings(uuid, jsonb, text, boolean, integer, boolean, integer, integer, boolean) from public, anon;
grant execute on function public.update_shop_hours_and_settings(uuid, jsonb, text, boolean, integer, boolean, integer, integer, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Customer Ratings & Reviews table
-- -----------------------------------------------------------------------------
create table if not exists public.customer_reviews (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  token_id uuid not null unique references public.queue_tokens (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '' check (length(comment) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customer_reviews_shop_created
  on public.customer_reviews (shop_id, created_at desc);

create index if not exists idx_customer_reviews_customer
  on public.customer_reviews (customer_id);

drop trigger if exists trg_customer_reviews_updated_at on public.customer_reviews;
create trigger trg_customer_reviews_updated_at
  before update on public.customer_reviews
  for each row
  execute function public.set_updated_at();

alter table public.customer_reviews enable row level security;

revoke all on table public.customer_reviews from public, anon, authenticated;
grant select on table public.customer_reviews to authenticated;

-- Customers can read their own reviews; owners can read reviews for their shop
drop policy if exists "Customers and owners can view relevant reviews" on public.customer_reviews;
create policy "Customers and owners can view relevant reviews"
  on public.customer_reviews
  for select
  to authenticated
  using (
    customer_id = auth.uid()
    or exists (
      select 1 from public.shops s
      where s.id = customer_reviews.shop_id
        and s.owner_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 3. Review RPCs (submit + public non-PII listing)
-- -----------------------------------------------------------------------------
create or replace function public.submit_customer_review(
  p_token_id uuid,
  p_rating integer,
  p_comment text default ''
)
returns public.customer_reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_token public.queue_tokens;
  v_clean_comment text := trim(coalesce(p_comment, ''));
  v_review public.customer_reviews;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be between 1 and 5 stars.';
  end if;

  if length(v_clean_comment) > 500 then
    raise exception 'Review comment must be 500 characters or fewer.';
  end if;

  select * into v_token from public.queue_tokens where id = p_token_id;
  if v_token.id is null then
    raise exception 'Token not found.';
  end if;

  if v_token.customer_id is distinct from v_user_id then
    raise exception 'Permission denied: you can only review your own visit.';
  end if;

  if v_token.status <> 'completed' then
    raise exception 'You can rate a shop only after your service is completed.';
  end if;

  insert into public.customer_reviews (
    shop_id,
    token_id,
    customer_id,
    rating,
    comment
  ) values (
    v_token.shop_id,
    v_token.id,
    v_user_id,
    p_rating,
    v_clean_comment
  )
  on conflict (token_id) do update
    set rating = excluded.rating,
        comment = excluded.comment,
        updated_at = now()
  returning * into v_review;

  return v_review;
end;
$$;

revoke all on function public.submit_customer_review(uuid, integer, text) from public, anon;
grant execute on function public.submit_customer_review(uuid, integer, text) to authenticated;

-- Safe non-PII public reviews RPC (returns first name only, never email/phone/user id)
create or replace function public.get_shop_reviews(
  p_shop_id uuid,
  p_limit integer default 20
)
returns table (
  id uuid,
  rating integer,
  comment text,
  reviewer_name text,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    r.id,
    r.rating,
    r.comment,
    coalesce(nullif(split_part(trim(p.full_name), ' ', 1), ''), 'Customer') as reviewer_name,
    r.created_at
  from public.customer_reviews r
  join public.shops s on s.id = r.shop_id and s.is_published = true
  left join public.profiles p on p.id = r.customer_id
  where r.shop_id = p_shop_id
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

revoke all on function public.get_shop_reviews(uuid, integer) from public;
grant execute on function public.get_shop_reviews(uuid, integer) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Upgrade summary, discovery, join_queue, and reports with auto-hours & ratings
-- -----------------------------------------------------------------------------
create or replace function public.get_shop_queue_summary(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
  v_effective_open boolean;
  v_effective_status text;
  v_queue_date date;
  v_session_id uuid;
  v_waiting_count integer := 0;
  v_serving_count integer := 0;
  v_current_token integer := null;
  v_estimated_wait integer := 0;
  v_active_services integer := 0;
  v_avg_rating numeric(3, 1) := null;
  v_review_count integer := 0;
begin
  select * into v_shop from public.shops where id = p_shop_id and is_published = true;
  if v_shop.id is null then
    raise exception 'Shop not found.';
  end if;

  v_effective_open := public.shop_effective_is_open(v_shop);
  v_effective_status := public.shop_effective_queue_status(v_shop);

  select count(*) into v_active_services
  from public.shop_services
  where shop_id = p_shop_id and is_active = true;

  select round(avg(rating)::numeric, 1), count(*)
  into v_avg_rating, v_review_count
  from public.customer_reviews
  where shop_id = p_shop_id;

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
    'is_open', v_effective_open,
    'queue_status', v_effective_status,
    'auto_open_from_hours', v_shop.auto_open_from_hours,
    'queue_date', v_queue_date,
    'waiting_count', v_waiting_count,
    'serving_count', v_serving_count,
    'current_token_number', v_current_token,
    'estimated_wait_minutes', v_estimated_wait,
    'active_services_count', v_active_services,
    'max_queue_size', v_shop.max_queue_size,
    'is_full', (v_shop.max_queue_size is not null and (v_waiting_count + v_serving_count) >= v_shop.max_queue_size),
    'avg_rating', v_avg_rating,
    'review_count', v_review_count,
    'last_updated_at', greatest(v_shop.queue_updated_at, v_shop.updated_at)
  );
end;
$$;

revoke all on function public.get_shop_queue_summary(uuid) from public;
grant execute on function public.get_shop_queue_summary(uuid) to anon, authenticated;

-- Upgrade discovery RPC (drop first since return columns expand with ratings)
drop function if exists public.search_shops_with_queue_summary(text, integer);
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
  auto_open_from_hours boolean,
  max_queue_size integer,
  active_services_count bigint,
  waiting_count bigint,
  serving_count bigint,
  estimated_wait_minutes integer,
  is_full boolean,
  avg_rating numeric,
  review_count bigint,
  last_updated_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  with filtered_shops as (
    select
      s.*,
      public.shop_effective_is_open(s) as eff_open,
      public.shop_effective_queue_status(s) as eff_status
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
        when public.shop_effective_is_open(s) and public.shop_effective_queue_status(s) = 'active' then 0
        when public.shop_effective_is_open(s) and public.shop_effective_queue_status(s) = 'paused' then 1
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
    fs.eff_open as is_open,
    fs.eff_status as queue_status,
    fs.auto_open_from_hours,
    fs.max_queue_size,
    (
      select count(*) from public.shop_services ss
      where ss.shop_id = fs.id and ss.is_active = true
    ) as active_services_count,
    coalesce(q.waiting_count, 0) as waiting_count,
    coalesce(q.serving_count, 0) as serving_count,
    coalesce(public.estimate_next_wait_minutes(q.session_id), 0) as estimated_wait_minutes,
    (fs.max_queue_size is not null and (coalesce(q.waiting_count, 0) + coalesce(q.serving_count, 0)) >= fs.max_queue_size) as is_full,
    rev.avg_rating,
    coalesce(rev.review_count, 0) as review_count,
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
  ) q on true
  left join lateral (
    select
      round(avg(r.rating)::numeric, 1) as avg_rating,
      count(*) as review_count
    from public.customer_reviews r
    where r.shop_id = fs.id
  ) rev on true;
$$;

revoke all on function public.search_shops_with_queue_summary(text, integer) from public;
grant execute on function public.search_shops_with_queue_summary(text, integer) to anon, authenticated;

-- Upgrade join_queue to respect auto_open_from_hours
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
  v_eff_open boolean;
  v_eff_status text;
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

  if v_clean_req_id is not null then
    select * into v_existing
    from public.queue_tokens
    where customer_id = v_user_id and client_request_id = v_clean_req_id;
    if v_existing.id is not null then
      return v_existing;
    end if;
  end if;

  select * into v_profile from public.profiles where id = v_user_id;
  if v_profile.id is null then
    raise exception 'Please complete your profile before joining a queue.';
  end if;

  select * into v_shop from public.shops where id = p_shop_id and is_published = true for update;
  if v_shop.id is null then
    raise exception 'Shop not found.';
  end if;

  v_eff_open := public.shop_effective_is_open(v_shop);
  v_eff_status := public.shop_effective_queue_status(v_shop);

  if not v_eff_open or v_eff_status = 'closed' then
    raise exception 'This shop is currently closed and not accepting tokens.';
  end if;

  if v_eff_status = 'paused' then
    raise exception 'This queue is temporarily paused. Please try again shortly.';
  end if;

  select * into v_service
  from public.shop_services
  where id = p_service_id and shop_id = p_shop_id and is_active = true;

  if v_service.id is null then
    raise exception 'Selected service is no longer available.';
  end if;

  v_queue_date := (now() at time zone v_shop.timezone)::date;

  insert into public.queue_sessions (shop_id, queue_date, last_token_number)
  values (p_shop_id, v_queue_date, 0)
  on conflict (shop_id, queue_date) do nothing;

  select * into v_session
  from public.queue_sessions
  where shop_id = p_shop_id and queue_date = v_queue_date
  for update;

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

  if v_shop.max_queue_size is not null then
    select count(*) into v_active_count
    from public.queue_tokens
    where queue_session_id = v_session.id
      and status in ('waiting', 'called', 'serving');

    if v_active_count >= v_shop.max_queue_size then
      raise exception 'This queue has reached its maximum capacity right now.';
    end if;
  end if;

  update public.queue_sessions
  set last_token_number = last_token_number + 1, updated_at = now()
  where id = v_session.id
  returning * into v_session;

  insert into public.queue_tokens (
    shop_id, queue_session_id, customer_id, service_id, token_number,
    customer_name, customer_email, customer_phone,
    service_name_snapshot, service_duration_snapshot, service_price_snapshot,
    source, status, client_request_id, joined_at
  ) values (
    p_shop_id, v_session.id, v_user_id, v_service.id, v_session.last_token_number,
    v_clean_name, v_profile.email, v_clean_phone,
    v_service.name, v_service.duration_minutes, v_service.price,
    'online', 'waiting', v_clean_req_id, now()
  )
  returning * into v_token;

  insert into public.queue_events (
    shop_id, token_id, actor_user_id, event_type, old_status, new_status, metadata
  ) values (
    p_shop_id, v_token.id, v_user_id, 'token_joined', null, 'waiting',
    jsonb_build_object(
      'source', 'online',
      'token_number', v_token.token_number,
      'service_name', v_service.name,
      'duration_minutes', v_service.duration_minutes
    )
  );

  perform public.recalculate_session_eta_internal(v_session.id);

  select * into v_token from public.queue_tokens where id = v_token.id;
  return v_token;
end;
$$;

revoke all on function public.join_queue(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.join_queue(uuid, uuid, text, text, text) to authenticated;

-- Upgrade get_owner_reports to include shop average rating & review count
create or replace function public.get_owner_reports(
  p_shop_id uuid,
  p_start_date date,
  p_end_date date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer := 0;
  v_completed integer := 0;
  v_cancelled integer := 0;
  v_skipped integer := 0;
  v_no_show integer := 0;
  v_online integer := 0;
  v_walk_in integer := 0;
  v_avg_service_min numeric(10, 1) := null;
  v_avg_wait_min numeric(10, 1) := null;
  v_avg_rating numeric(3, 1) := null;
  v_review_count integer := 0;
  v_daily jsonb := '[]'::jsonb;
begin
  perform public.assert_shop_owner(p_shop_id);

  if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
    raise exception 'Invalid date range for reports.';
  end if;

  if (p_end_date - p_start_date) > 366 then
    raise exception 'Date range cannot exceed 366 days.';
  end if;

  select
    count(*),
    count(*) filter (where t.status = 'completed'),
    count(*) filter (where t.status = 'cancelled'),
    count(*) filter (where t.status = 'skipped'),
    count(*) filter (where t.status = 'no_show'),
    count(*) filter (where t.source = 'online'),
    count(*) filter (where t.source = 'walk_in'),
    round(
      avg(extract(epoch from (t.completed_at - t.started_at)) / 60.0)
      filter (where t.status = 'completed' and t.started_at is not null and t.completed_at is not null and t.completed_at >= t.started_at)::numeric,
      1
    ),
    round(
      avg(extract(epoch from (t.started_at - t.joined_at)) / 60.0)
      filter (where t.started_at is not null and t.started_at >= t.joined_at)::numeric,
      1
    )
  into
    v_total, v_completed, v_cancelled, v_skipped, v_no_show,
    v_online, v_walk_in, v_avg_service_min, v_avg_wait_min
  from public.queue_tokens t
  join public.queue_sessions qs on qs.id = t.queue_session_id
  where t.shop_id = p_shop_id
    and qs.queue_date between p_start_date and p_end_date;

  select round(avg(rating)::numeric, 1), count(*)
  into v_avg_rating, v_review_count
  from public.customer_reviews
  where shop_id = p_shop_id
    and (created_at::date between p_start_date and p_end_date);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'queue_date', d.queue_date,
        'total', d.total,
        'completed', d.completed,
        'cancelled', d.cancelled,
        'skipped', d.skipped
      )
      order by d.queue_date desc
    ),
    '[]'::jsonb
  )
  into v_daily
  from (
    select
      qs.queue_date,
      count(t.id) as total,
      count(t.id) filter (where t.status = 'completed') as completed,
      count(t.id) filter (where t.status = 'cancelled') as cancelled,
      count(t.id) filter (where t.status = 'skipped') as skipped
    from public.queue_sessions qs
    left join public.queue_tokens t on t.queue_session_id = qs.id
    where qs.shop_id = p_shop_id
      and qs.queue_date between p_start_date and p_end_date
    group by qs.queue_date
  ) d;

  return jsonb_build_object(
    'start_date', p_start_date,
    'end_date', p_end_date,
    'total_customers', v_total,
    'completed_count', v_completed,
    'cancelled_count', v_cancelled,
    'skipped_count', v_skipped,
    'no_show_count', v_no_show,
    'online_count', v_online,
    'walk_in_count', v_walk_in,
    'avg_service_duration_minutes', v_avg_service_min,
    'avg_wait_minutes', v_avg_wait_min,
    'avg_rating', v_avg_rating,
    'review_count', v_review_count,
    'daily_breakdown', v_daily,
    'generated_at', now()
  );
end;
$$;

revoke all on function public.get_owner_reports(uuid, date, date) from public, anon;
grant execute on function public.get_owner_reports(uuid, date, date) to authenticated;
