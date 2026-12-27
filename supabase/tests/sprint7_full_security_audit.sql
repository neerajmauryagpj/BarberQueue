-- =============================================================================
-- BarberQueue - Sprint 7 Full Security & RLS Audit Script
-- Run manually in Supabase SQL Editor after pushing ALL migrations (0001–0008)
-- =============================================================================

-- 1. EVERY table in public schema must have RLS enabled (expect rowsecurity = true for ALL)
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;

-- 2. Confirm anon has NO privileges on PII or mutation tables
--    Expected: anon should ONLY appear on `shops` and `shop_services` with SELECT.
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee = 'anon'
order by table_name, privilege_type;

-- 3. Confirm authenticated has NO direct INSERT/DELETE privileges anywhere
--    (only column-limited UPDATE on profiles allowed; all other mutations go via RPCs)
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee = 'authenticated'
  and privilege_type in ('INSERT', 'DELETE', 'TRUNCATE')
order by table_name, privilege_type;

-- 4. List all public RPC functions and verify anon cannot invoke privileged ops
--    Expected: ONLY `get_shop_queue_summary` and `search_shops_with_queue_summary`
--    have anon_can_exec = true.
select
  p.proname as function_name,
  has_function_privilege('anon', p.oid, 'execute') as anon_can_exec,
  has_function_privilege('authenticated', p.oid, 'execute') as auth_can_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind = 'f'
order by anon_can_exec desc, p.proname asc;

-- 5. Confirm all RLS policies across the entire schema
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 6. Confirm Realtime publication exposes only `shops` and `queue_tokens`
select pubname, schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
order by schemaname, tablename;
