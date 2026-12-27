-- =============================================================================
-- BarberQueue - Sprint 2: Shops, Business Hours, Queue Settings & Services
-- Target: Supabase PostgreSQL
-- Security: Explicit GRANT/REVOKE + RLS + SECURITY DEFINER RPCs
-- Note: MVP allows 1 shop per owner account (multi-branch is out of scope).
-- =============================================================================

grant usage on schema public to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. Helper: default opening hours JSONB (Mon–Sun, 09:00–21:00)
-- -----------------------------------------------------------------------------
create or replace function public.default_opening_hours()
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'mon', jsonb_build_object('isOpen', true,  'open', '09:00', 'close', '21:00'),
    'tue', jsonb_build_object('isOpen', true,  'open', '09:00', 'close', '21:00'),
    'wed', jsonb_build_object('isOpen', true,  'open', '09:00', 'close', '21:00'),
    'thu', jsonb_build_object('isOpen', true,  'open', '09:00', 'close', '21:00'),
    'fri', jsonb_build_object('isOpen', true,  'open', '09:00', 'close', '21:00'),
    'sat', jsonb_build_object('isOpen', true,  'open', '09:00', 'close', '21:00'),
    'sun', jsonb_build_object('isOpen', false, 'open', '10:00', 'close', '18:00')
  );
$$;

-- -----------------------------------------------------------------------------
-- 2. Shops table
-- -----------------------------------------------------------------------------
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 100),
  description text not null default '',
  address text not null check (length(trim(address)) between 5 and 300),
  locality text not null check (length(trim(locality)) between 2 and 120),
  latitude double precision,
  longitude double precision,
  phone text,
  email text,
  logo_path text,
  opening_hours jsonb not null default public.default_opening_hours(),
  is_open boolean not null default false,
  queue_status text not null default 'closed' check (queue_status in ('active', 'paused', 'closed')),
  timezone text not null default 'Asia/Kolkata',
  allow_duplicate_tokens boolean not null default false,
  max_queue_size integer check (max_queue_size is null or max_queue_size > 0),
  allow_manual_reorder boolean not null default false,
  cancellation_cutoff_minutes integer not null default 0 check (cancellation_cutoff_minutes >= 0 and cancellation_cutoff_minutes <= 180),
  reminder_minutes_before integer not null default 15 check (reminder_minutes_before in (15, 30)),
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- MVP scope: one shop per owner (prevents accidental duplicate shop creation)
create unique index if not exists idx_shops_owner_unique on public.shops (owner_id);
create index if not exists idx_shops_locality on public.shops (lower(locality));
create index if not exists idx_shops_public_listing on public.shops (is_published, is_open);

drop trigger if exists trg_shops_updated_at on public.shops;
create trigger trg_shops_updated_at
  before update on public.shops
  for each row
  execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Shop services table
-- -----------------------------------------------------------------------------
create table if not exists public.shop_services (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80),
  description text not null default '',
  duration_minutes integer not null check (duration_minutes > 0 and duration_minutes <= 480),
  price numeric(10, 2) not null default 0 check (price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_shop_services_shop_active on public.shop_services (shop_id, is_active);

drop trigger if exists trg_shop_services_updated_at on public.shop_services;
create trigger trg_shop_services_updated_at
  before update on public.shop_services
  for each row
  execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Explicit Grants & Row Level Security (RLS)
-- -----------------------------------------------------------------------------
alter table public.shops enable row level security;
alter table public.shop_services enable row level security;

-- Lock down direct mutations; clients must call validated SECURITY DEFINER RPCs.
revoke all on table public.shops from public, anon, authenticated;
grant select on table public.shops to anon, authenticated;

revoke all on table public.shop_services from public, anon, authenticated;
grant select on table public.shop_services to anon, authenticated;

-- Public shop view: anyone can see published shops; owner can see their own shop.
drop policy if exists "Public can view published shops" on public.shops;
create policy "Public can view published shops"
  on public.shops
  for select
  to anon, authenticated
  using (is_published = true or owner_id = auth.uid());

-- Public services view: anyone can see ACTIVE services of published shops;
-- shop owner can see ALL (active + inactive) services of their own shop.
drop policy if exists "Public can view active services of published shops" on public.shop_services;
create policy "Public can view active services of published shops"
  on public.shop_services
  for select
  to anon, authenticated
  using (
    (
      is_active = true
      and exists (
        select 1 from public.shops s
        where s.id = shop_services.shop_id
          and s.is_published = true
      )
    )
    or exists (
      select 1 from public.shops s
      where s.id = shop_services.shop_id
        and s.owner_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 5. Internal authorization helper
-- -----------------------------------------------------------------------------
create or replace function public.assert_shop_owner(p_shop_id uuid)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_shop public.shops;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_shop from public.shops where id = p_shop_id;
  if v_shop.id is null then
    raise exception 'Shop not found.';
  end if;

  if v_shop.owner_id <> v_user_id then
    raise exception 'Permission denied: you do not own this shop.';
  end if;

  return v_shop;
end;
$$;

revoke all on function public.assert_shop_owner(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 6. Shop RPCs
-- -----------------------------------------------------------------------------
create or replace function public.create_shop(
  p_name text,
  p_address text,
  p_locality text,
  p_description text default '',
  p_phone text default null,
  p_email text default null,
  p_opening_hours jsonb default null,
  p_timezone text default 'Asia/Kolkata'
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_owner boolean;
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_address text := trim(coalesce(p_address, ''));
  v_clean_locality text := trim(coalesce(p_locality, ''));
  v_clean_desc text := trim(coalesce(p_description, ''));
  v_clean_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_clean_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_clean_tz text := coalesce(nullif(trim(coalesce(p_timezone, '')), ''), 'Asia/Kolkata');
  v_shop public.shops;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  select is_owner into v_is_owner from public.profiles where id = v_user_id;
  if not coalesce(v_is_owner, false) then
    raise exception 'Permission denied: Shop Owner Mode is required to create a shop.';
  end if;

  if exists (select 1 from public.shops where owner_id = v_user_id) then
    raise exception 'You already have a shop registered with this account.';
  end if;

  if length(v_clean_name) < 2 or length(v_clean_name) > 100 then
    raise exception 'Shop name must be between 2 and 100 characters.';
  end if;

  if length(v_clean_address) < 5 or length(v_clean_address) > 300 then
    raise exception 'Shop address must be between 5 and 300 characters.';
  end if;

  if length(v_clean_locality) < 2 or length(v_clean_locality) > 120 then
    raise exception 'Locality must be between 2 and 120 characters.';
  end if;

  if v_clean_phone is not null and (length(v_clean_phone) < 7 or length(v_clean_phone) > 20) then
    raise exception 'Enter a valid contact phone number or leave it blank.';
  end if;

  if v_clean_email is not null and v_clean_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid contact email or leave it blank.';
  end if;

  insert into public.shops (
    owner_id,
    name,
    description,
    address,
    locality,
    phone,
    email,
    opening_hours,
    timezone,
    is_open,
    queue_status
  ) values (
    v_user_id,
    v_clean_name,
    v_clean_desc,
    v_clean_address,
    v_clean_locality,
    v_clean_phone,
    v_clean_email,
    coalesce(p_opening_hours, public.default_opening_hours()),
    v_clean_tz,
    false,
    'closed'
  )
  returning * into v_shop;

  return v_shop;
end;
$$;

revoke all on function public.create_shop(text, text, text, text, text, text, jsonb, text) from public, anon;
grant execute on function public.create_shop(text, text, text, text, text, text, jsonb, text) to authenticated;

create or replace function public.update_shop_profile(
  p_shop_id uuid,
  p_name text,
  p_address text,
  p_locality text,
  p_description text default '',
  p_phone text default null,
  p_email text default null
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_address text := trim(coalesce(p_address, ''));
  v_clean_locality text := trim(coalesce(p_locality, ''));
  v_clean_desc text := trim(coalesce(p_description, ''));
  v_clean_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_clean_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  perform public.assert_shop_owner(p_shop_id);

  if length(v_clean_name) < 2 or length(v_clean_name) > 100 then
    raise exception 'Shop name must be between 2 and 100 characters.';
  end if;

  if length(v_clean_address) < 5 or length(v_clean_address) > 300 then
    raise exception 'Shop address must be between 5 and 300 characters.';
  end if;

  if length(v_clean_locality) < 2 or length(v_clean_locality) > 120 then
    raise exception 'Locality must be between 2 and 120 characters.';
  end if;

  if v_clean_phone is not null and (length(v_clean_phone) < 7 or length(v_clean_phone) > 20) then
    raise exception 'Enter a valid contact phone number or leave it blank.';
  end if;

  if v_clean_email is not null and v_clean_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid contact email or leave it blank.';
  end if;

  update public.shops
  set name = v_clean_name,
      address = v_clean_address,
      locality = v_clean_locality,
      description = v_clean_desc,
      phone = v_clean_phone,
      email = v_clean_email,
      updated_at = now()
  where id = p_shop_id
  returning * into v_shop;

  return v_shop;
end;
$$;

revoke all on function public.update_shop_profile(uuid, text, text, text, text, text, text) from public, anon;
grant execute on function public.update_shop_profile(uuid, text, text, text, text, text, text) to authenticated;

create or replace function public.update_shop_hours_and_settings(
  p_shop_id uuid,
  p_opening_hours jsonb,
  p_timezone text default 'Asia/Kolkata',
  p_allow_duplicate_tokens boolean default false,
  p_max_queue_size integer default null,
  p_allow_manual_reorder boolean default false,
  p_cancellation_cutoff_minutes integer default 0,
  p_reminder_minutes_before integer default 15
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
  v_clean_tz text := coalesce(nullif(trim(coalesce(p_timezone, '')), ''), 'Asia/Kolkata');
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

  update public.shops
  set opening_hours = p_opening_hours,
      timezone = v_clean_tz,
      allow_duplicate_tokens = p_allow_duplicate_tokens,
      max_queue_size = p_max_queue_size,
      allow_manual_reorder = p_allow_manual_reorder,
      cancellation_cutoff_minutes = p_cancellation_cutoff_minutes,
      reminder_minutes_before = p_reminder_minutes_before,
      updated_at = now()
  where id = p_shop_id
  returning * into v_shop;

  return v_shop;
end;
$$;

revoke all on function public.update_shop_hours_and_settings(uuid, jsonb, text, boolean, integer, boolean, integer, integer) from public, anon;
grant execute on function public.update_shop_hours_and_settings(uuid, jsonb, text, boolean, integer, boolean, integer, integer) to authenticated;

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
      updated_at = now()
  where id = p_shop_id
  returning * into v_shop;

  return v_shop;
end;
$$;

revoke all on function public.set_shop_open_and_queue_status(uuid, boolean, text) from public, anon;
grant execute on function public.set_shop_open_and_queue_status(uuid, boolean, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 7. Service RPCs
-- -----------------------------------------------------------------------------
create or replace function public.create_shop_service(
  p_shop_id uuid,
  p_name text,
  p_description text default '',
  p_duration_minutes integer default 30,
  p_price numeric default 0
)
returns public.shop_services
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_desc text := trim(coalesce(p_description, ''));
  v_service public.shop_services;
begin
  perform public.assert_shop_owner(p_shop_id);

  if length(v_clean_name) < 2 or length(v_clean_name) > 80 then
    raise exception 'Service name must be between 2 and 80 characters.';
  end if;

  if p_duration_minutes is null or p_duration_minutes < 1 or p_duration_minutes > 480 then
    raise exception 'Service duration must be between 1 and 480 minutes.';
  end if;

  if p_price is null or p_price < 0 then
    raise exception 'Service price must be 0 or greater.';
  end if;

  insert into public.shop_services (
    shop_id,
    name,
    description,
    duration_minutes,
    price,
    is_active
  ) values (
    p_shop_id,
    v_clean_name,
    v_clean_desc,
    p_duration_minutes,
    round(p_price, 2),
    true
  )
  returning * into v_service;

  return v_service;
end;
$$;

revoke all on function public.create_shop_service(uuid, text, text, integer, numeric) from public, anon;
grant execute on function public.create_shop_service(uuid, text, text, integer, numeric) to authenticated;

create or replace function public.update_shop_service(
  p_service_id uuid,
  p_name text,
  p_description text default '',
  p_duration_minutes integer default 30,
  p_price numeric default 0,
  p_is_active boolean default true
)
returns public.shop_services
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.shop_services;
  v_shop public.shops;
  v_other_active integer;
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_desc text := trim(coalesce(p_description, ''));
  v_service public.shop_services;
begin
  select * into v_existing from public.shop_services where id = p_service_id;
  if v_existing.id is null then
    raise exception 'Service not found.';
  end if;

  v_shop := public.assert_shop_owner(v_existing.shop_id);

  if length(v_clean_name) < 2 or length(v_clean_name) > 80 then
    raise exception 'Service name must be between 2 and 80 characters.';
  end if;

  if p_duration_minutes is null or p_duration_minutes < 1 or p_duration_minutes > 480 then
    raise exception 'Service duration must be between 1 and 480 minutes.';
  end if;

  if p_price is null or p_price < 0 then
    raise exception 'Service price must be 0 or greater.';
  end if;

  -- Prevent deactivating the last active service while queue is actively accepting tokens
  if v_existing.is_active and not p_is_active and v_shop.queue_status = 'active' then
    select count(*) into v_other_active
    from public.shop_services
    where shop_id = v_existing.shop_id
      and is_active = true
      and id <> p_service_id;

    if v_other_active < 1 then
      raise exception 'Pause or close your queue before deactivating the last active service.';
    end if;
  end if;

  update public.shop_services
  set name = v_clean_name,
      description = v_clean_desc,
      duration_minutes = p_duration_minutes,
      price = round(p_price, 2),
      is_active = p_is_active,
      updated_at = now()
  where id = p_service_id
  returning * into v_service;

  return v_service;
end;
$$;

revoke all on function public.update_shop_service(uuid, text, text, integer, numeric, boolean) from public, anon;
grant execute on function public.update_shop_service(uuid, text, text, integer, numeric, boolean) to authenticated;
