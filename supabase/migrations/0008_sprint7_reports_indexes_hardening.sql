-- =============================================================================
-- BarberQueue - Sprint 7: Reports RPC, History Indexes & Security Hardening
-- Target: Supabase PostgreSQL
-- Security: Explicit GRANT/REVOKE + strict shop-owner authorization
-- Note: Avoids revenue KPIs since payments are out of scope for MVP.
-- =============================================================================

-- 1. Performance indexes for Customer History & Owner Date-Filtered Reports
create index if not exists idx_queue_tokens_customer_history
  on public.queue_tokens (customer_id, created_at desc)
  where customer_id is not null;

create index if not exists idx_queue_tokens_shop_completed
  on public.queue_tokens (shop_id, completed_at desc)
  where status = 'completed';

create index if not exists idx_queue_sessions_shop_range
  on public.queue_sessions (shop_id, queue_date);

-- -----------------------------------------------------------------------------
-- 2. Owner Reports RPC (date-filtered summary + daily breakdown)
-- -----------------------------------------------------------------------------
create or replace function public.get_owner_reports(
  p_shop_id uuid,
  p_start_date date,
  p_end_date date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer := 0;
  v_completed integer := 0;
  v_cancelled integer := 0;
  v_skipped integer := 0;
  v_no_show integer := 0;
  v_online integer := 0;
  v_walk_in integer := 0;
  v_avg_service_min numeric(10, 1) := null;
  v_avg_wait_min numeric(10, 1) := null;
  v_daily jsonb := '[]'::jsonb;
begin
  perform public.assert_shop_owner(p_shop_id);

  if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
    raise exception 'Invalid date range for reports.';
  end if;

  if (p_end_date - p_start_date) > 366 then
    raise exception 'Date range cannot exceed 366 days.';
  end if;

  select
    count(*),
    count(*) filter (where t.status = 'completed'),
    count(*) filter (where t.status = 'cancelled'),
    count(*) filter (where t.status = 'skipped'),
    count(*) filter (where t.status = 'no_show'),
    count(*) filter (where t.source = 'online'),
    count(*) filter (where t.source = 'walk_in'),
    round(
      avg(
        extract(epoch from (t.completed_at - t.started_at)) / 60.0
      ) filter (
        where t.status = 'completed'
          and t.started_at is not null
          and t.completed_at is not null
          and t.completed_at >= t.started_at
      )::numeric,
      1
    ),
    round(
      avg(
        extract(epoch from (t.started_at - t.joined_at)) / 60.0
      ) filter (
        where t.started_at is not null
          and t.started_at >= t.joined_at
      )::numeric,
      1
    )
  into
    v_total,
    v_completed,
    v_cancelled,
    v_skipped,
    v_no_show,
    v_online,
    v_walk_in,
    v_avg_service_min,
    v_avg_wait_min
  from public.queue_tokens t
  join public.queue_sessions qs on qs.id = t.queue_session_id
  where t.shop_id = p_shop_id
    and qs.queue_date between p_start_date and p_end_date;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'queue_date', d.queue_date,
        'total', d.total,
        'completed', d.completed,
        'cancelled', d.cancelled,
        'skipped', d.skipped
      )
      order by d.queue_date desc
    ),
    '[]'::jsonb
  )
  into v_daily
  from (
    select
      qs.queue_date,
      count(t.id) as total,
      count(t.id) filter (where t.status = 'completed') as completed,
      count(t.id) filter (where t.status = 'cancelled') as cancelled,
      count(t.id) filter (where t.status = 'skipped') as skipped
    from public.queue_sessions qs
    left join public.queue_tokens t on t.queue_session_id = qs.id
    where qs.shop_id = p_shop_id
      and qs.queue_date between p_start_date and p_end_date
    group by qs.queue_date
  ) d;

  return jsonb_build_object(
    'start_date', p_start_date,
    'end_date', p_end_date,
    'total_customers', v_total,
    'completed_count', v_completed,
    'cancelled_count', v_cancelled,
    'skipped_count', v_skipped,
    'no_show_count', v_no_show,
    'online_count', v_online,
    'walk_in_count', v_walk_in,
    'avg_service_duration_minutes', v_avg_service_min,
    'avg_wait_minutes', v_avg_wait_min,
    'daily_breakdown', v_daily,
    'generated_at', now()
  );
end;
$$;

revoke all on function public.get_owner_reports(uuid, date, date) from public, anon;
grant execute on function public.get_owner_reports(uuid, date, date) to authenticated;
