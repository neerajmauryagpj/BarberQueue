-- =============================================================================
-- BarberQueue - Sprint 1: Authentication & User Profiles Migration
-- Target: Supabase PostgreSQL
-- Auth: Email OTP ONLY (signInWithOtp / verifyOtp)
-- Modes: 'customer' and 'owner' (no separate staff/barber login in MVP)
-- =============================================================================

-- Ensure pgcrypto is available for UUID utilities if needed
create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Profiles table
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  default_mode text not null default 'customer' check (default_mode in ('customer', 'owner')),
  is_owner boolean not null default false,
  profile_completed boolean not null default false,
  accepted_terms_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'User profiles linked 1:1 with auth.users. Phone is optional contact info only; auth is Email OTP.';
comment on column public.profiles.is_owner is
  'True if account is registered/authorized for Shop Owner Mode. Cannot be escalated directly by client UPDATE.';

create index if not exists idx_profiles_email on public.profiles (email);
create index if not exists idx_profiles_is_owner on public.profiles (is_owner) where is_owner = true;

-- -----------------------------------------------------------------------------
-- 2. updated_at trigger helper (reusable across future migrations)
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Protect sensitive columns from direct client-side tampering
-- -----------------------------------------------------------------------------
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
as $$
begin
  -- Allow trusted SECURITY DEFINER functions (running as postgres/definer)
  -- or service_role/dashboard operations; block direct authenticated role tampering.
  if current_user = 'authenticated' then
    if new.is_owner is distinct from old.is_owner then
      raise exception 'Permission denied: is_owner cannot be modified directly.';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Permission denied: email is managed by authentication.';
    end if;
    if new.default_mode = 'owner' and not old.is_owner then
      raise exception 'Permission denied: account is not authorized for Shop Owner Mode.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_columns on public.profiles;
create trigger trg_protect_profile_columns
  before update on public.profiles
  for each row
  execute function public.protect_profile_privileged_columns();

-- -----------------------------------------------------------------------------
-- 4. Auto-create profile row when a new auth.users entry is created
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, default_mode, is_owner, profile_completed)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'customer',
    false,
    false
  )
  on conflict (id) do update
    set email = excluded.email,
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 5. Sync email updates from auth.users to public.profiles
-- -----------------------------------------------------------------------------
create or replace function public.handle_user_email_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
    set email = coalesce(new.email, ''),
        updated_at = now()
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  execute function public.handle_user_email_updated();

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS)
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;

-- Drop existing policies cleanly so migration is re-runnable
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

-- Only the authenticated user can read their own profile
create policy "Users can view own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- Only the authenticated user can update non-privileged fields on their own profile
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Note: No public/anon SELECT policy (private customer data must never be exposed).
-- Note: No direct INSERT/DELETE policy (handled by auth.users trigger & ON DELETE CASCADE).

-- -----------------------------------------------------------------------------
-- 7. Server-side RPCs for profile & mode management
-- -----------------------------------------------------------------------------
create or replace function public.complete_user_profile(
  p_full_name text,
  p_phone text default null,
  p_intended_mode text default 'customer',
  p_accepted_terms boolean default false
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_name text := trim(coalesce(p_full_name, ''));
  v_clean_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_mode text := lower(trim(coalesce(p_intended_mode, 'customer')));
  v_profile public.profiles;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  if length(v_clean_name) < 2 or length(v_clean_name) > 100 then
    raise exception 'Full name must be between 2 and 100 characters.';
  end if;

  if v_clean_phone is not null and (length(v_clean_phone) < 7 or length(v_clean_phone) > 20) then
    raise exception 'Please enter a valid phone number or leave it blank.';
  end if;

  if v_mode not in ('customer', 'owner') then
    raise exception 'Invalid application mode.';
  end if;

  if not p_accepted_terms then
    raise exception 'You must accept the Terms of Service and Privacy Policy.';
  end if;

  -- Ensure profile exists even if trigger did not run for a pre-existing user
  insert into public.profiles (id, email)
  select u.id, coalesce(u.email, '')
  from auth.users u
  where u.id = v_user_id
  on conflict (id) do nothing;

  update public.profiles
  set full_name = v_clean_name,
      phone = v_clean_phone,
      default_mode = v_mode,
      is_owner = case when v_mode = 'owner' then true else is_owner end,
      profile_completed = true,
      accepted_terms_at = coalesce(accepted_terms_at, now()),
      updated_at = now()
  where id = v_user_id
  returning * into v_profile;

  return v_profile;
end;
$$;

revoke all on function public.complete_user_profile(text, text, text, boolean) from public;
grant execute on function public.complete_user_profile(text, text, text, boolean) to authenticated;

create or replace function public.update_user_profile(
  p_full_name text,
  p_phone text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_name text := trim(coalesce(p_full_name, ''));
  v_clean_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_profile public.profiles;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  if length(v_clean_name) < 2 or length(v_clean_name) > 100 then
    raise exception 'Full name must be between 2 and 100 characters.';
  end if;

  if v_clean_phone is not null and (length(v_clean_phone) < 7 or length(v_clean_phone) > 20) then
    raise exception 'Please enter a valid phone number or leave it blank.';
  end if;

  update public.profiles
  set full_name = v_clean_name,
      phone = v_clean_phone,
      updated_at = now()
  where id = v_user_id
  returning * into v_profile;

  if v_profile.id is null then
    raise exception 'Profile not found.';
  end if;

  return v_profile;
end;
$$;

revoke all on function public.update_user_profile(text, text) from public;
grant execute on function public.update_user_profile(text, text) to authenticated;

create or replace function public.set_active_mode(p_mode text)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_mode text := lower(trim(coalesce(p_mode, '')));
  v_profile public.profiles;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  if v_mode not in ('customer', 'owner') then
    raise exception 'Invalid application mode.';
  end if;

  select * into v_profile from public.profiles where id = v_user_id;

  if v_profile.id is null then
    raise exception 'Profile not found.';
  end if;

  if v_mode = 'owner' and not v_profile.is_owner then
    raise exception 'Access denied: this account is not registered for Shop Owner Mode.';
  end if;

  update public.profiles
  set default_mode = v_mode,
      updated_at = now()
  where id = v_user_id
  returning * into v_profile;

  return v_profile;
end;
$$;

revoke all on function public.set_active_mode(text) from public;
grant execute on function public.set_active_mode(text) to authenticated;
