-- =============================================================================
-- BarberQueue - Sprint 1 RLS & Security Verification Script
-- Run manually in Supabase SQL Editor AFTER applying 0001_sprint1_profiles_auth.sql
-- =============================================================================

-- 1. Confirm RLS is enabled on public.profiles
select tablename, rowsecurity
from pg_tables
where schemaname = 'public' and tablename = 'profiles';

-- 2. Inspect policies on public.profiles
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'profiles';

-- 3. Confirm RPCs exist and are executable only by authenticated role
select
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as args,
  has_function_privilege('anon', p.oid, 'execute') as anon_can_exec,
  has_function_privilege('authenticated', p.oid, 'execute') as auth_can_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('complete_user_profile', 'update_user_profile', 'set_active_mode');

-- 4. Confirm triggers on auth.users and public.profiles
select event_object_schema, event_object_table, trigger_name, event_manipulation
from information_schema.triggers
where trigger_name in (
  'on_auth_user_created',
  'on_auth_user_email_updated',
  'trg_profiles_updated_at',
  'trg_protect_profile_columns'
);
