-- =============================================================================
-- BarberQueue - Sprint 2 RLS & Security Verification Script
-- Run manually in Supabase SQL Editor AFTER applying 0003_sprint2_shops_services.sql
-- =============================================================================

-- 1. Confirm RLS is enabled on shops & shop_services
select tablename, rowsecurity
from pg_tables
where schemaname = 'public' and tablename in ('shops', 'shop_services');

-- 2. Confirm policies
select tablename, policyname, cmd, roles, qual
from pg_policies
where schemaname = 'public' and tablename in ('shops', 'shop_services')
order by tablename, policyname;

-- 3. Confirm direct table privileges (anon/authenticated SELECT only, no direct writes)
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('shops', 'shop_services')
  and grantee in ('anon', 'authenticated')
order by table_name, grantee, privilege_type;

-- 4. Confirm RPCs are restricted to authenticated (anon = false)
select
  p.proname as function_name,
  has_function_privilege('anon', p.oid, 'execute') as anon_can_exec,
  has_function_privilege('authenticated', p.oid, 'execute') as auth_can_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'create_shop',
    'update_shop_profile',
    'update_shop_hours_and_settings',
    'set_shop_open_and_queue_status',
    'create_shop_service',
    'update_shop_service'
  )
order by p.proname;
