-- =============================================================================
-- BarberQueue - Sprint 4 RLS & Security Verification Script
-- Run manually in Supabase SQL Editor AFTER applying 0005_sprint4_owner_queue_barbers.sql
-- =============================================================================

-- 1. Confirm RLS is enabled on barbers
select tablename, rowsecurity
from pg_tables
where schemaname = 'public' and tablename = 'barbers';

-- 2. Confirm anon has ZERO privileges on barbers
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'barbers'
  and grantee in ('anon', 'authenticated');

-- 3. Confirm owner RPCs are authenticated-only
select
  p.proname as function_name,
  has_function_privilege('anon', p.oid, 'execute') as anon_can_exec,
  has_function_privilege('authenticated', p.oid, 'execute') as auth_can_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'create_barber',
    'update_barber',
    'update_barber_availability',
    'add_walk_in',
    'call_token',
    'start_service',
    'complete_service',
    'skip_token',
    'recall_token',
    'mark_no_show',
    'cancel_owner_token',
    'assign_barber',
    'pause_queue',
    'resume_queue',
    'close_queue',
    'get_owner_dashboard_summary',
    'transition_token_status_internal'
  )
order by p.proname;
