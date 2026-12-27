-- =============================================================================
-- BarberQueue - Sprint 3 RLS & Security Verification Script
-- Run manually in Supabase SQL Editor AFTER applying 0004_sprint3_queue_joining.sql
-- =============================================================================

-- 1. Confirm RLS is enabled on queue tables
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('queue_sessions', 'queue_tokens', 'queue_events');

-- 2. Confirm anon has ZERO direct privileges on PII queue tables
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('queue_sessions', 'queue_tokens', 'queue_events')
  and grantee in ('anon', 'authenticated')
order by table_name, grantee, privilege_type;

-- 3. Confirm RPC access scopes
select
  p.proname as function_name,
  has_function_privilege('anon', p.oid, 'execute') as anon_can_exec,
  has_function_privilege('authenticated', p.oid, 'execute') as auth_can_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'get_shop_queue_summary',
    'search_shops_with_queue_summary',
    'join_queue',
    'cancel_customer_token',
    'recalculate_session_eta_internal'
  )
order by p.proname;
