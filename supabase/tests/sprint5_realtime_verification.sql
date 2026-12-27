-- =============================================================================
-- BarberQueue - Sprint 5 Realtime & ETA Engine Verification Script
-- Run manually in Supabase SQL Editor AFTER applying 0006_sprint5_eta_realtime.sql
-- =============================================================================

-- 1. Confirm shops & queue_tokens are in supabase_realtime publication
select pubname, schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename in ('shops', 'queue_tokens');

-- 2. Confirm RPC access scopes
select
  p.proname as function_name,
  has_function_privilege('anon', p.oid, 'execute') as anon_can_exec,
  has_function_privilege('authenticated', p.oid, 'execute') as auth_can_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'recalculate_queue_eta',
    'recalculate_session_eta_internal',
    'estimate_next_wait_minutes',
    'get_shop_queue_summary',
    'search_shops_with_queue_summary'
  )
order by p.proname;
