-- =============================================================================
-- BarberQueue - Sprint 1 Fix: Explicit Table & Schema Grants for public.profiles
-- Reason: Newer Supabase projects / locked-down default privileges require
-- explicit GRANT SELECT/UPDATE for `authenticated` in addition to RLS policies.
-- Without this, clients receive: "permission denied for table profiles" (42501).
-- =============================================================================

-- Ensure API roles can resolve objects in the public schema
grant usage on schema public to anon, authenticated;

-- Explicitly deny anonymous/public access to private profile rows
revoke all on table public.profiles from public, anon;

-- Grant minimum required privileges to authenticated users (still bounded by RLS)
grant select on table public.profiles to authenticated;
grant update (full_name, phone, default_mode, updated_at) on table public.profiles to authenticated;

-- Re-confirm RPC execute permissions
revoke all on function public.complete_user_profile(text, text, text, boolean) from public, anon;
grant execute on function public.complete_user_profile(text, text, text, boolean) to authenticated;

revoke all on function public.update_user_profile(text, text) from public, anon;
grant execute on function public.update_user_profile(text, text) to authenticated;

revoke all on function public.set_active_mode(text) from public, anon;
grant execute on function public.set_active_mode(text) to authenticated;

-- Backfill profiles for any auth.users created before Sprint 1 trigger existed
insert into public.profiles (id, email, full_name, default_mode, is_owner, profile_completed)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(u.raw_user_meta_data ->> 'full_name', ''),
  'customer',
  false,
  false
from auth.users u
on conflict (id) do nothing;
