-- =============================================================================
-- BarberQueue - Sprint 6 Notifications & Idempotency Verification Script
-- Run manually in Supabase SQL Editor AFTER applying 0007_sprint6_notifications.sql
-- =============================================================================

-- 1. Confirm RLS is enabled
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('device_push_tokens', 'notification_jobs');

-- 2. Confirm anon has ZERO direct access
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('device_push_tokens', 'notification_jobs')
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
    'register_push_token',
    'unregister_push_token',
    'update_notification_preferences',
    'mark_notification_read',
    'schedule_token_notifications_internal'
  )
order by p.proname;
