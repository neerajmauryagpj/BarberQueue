-- =============================================================================
-- BarberQueue - Sprint 6: Push Notifications & Idempotent Reminder Scheduler
-- Target: Supabase PostgreSQL + Expo Push API (via Edge Function)
-- Security: Explicit GRANT/REVOKE + RLS + server-side idempotency keys
-- =============================================================================

grant usage on schema public to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. User notification preference columns on public.profiles
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists notify_15m boolean not null default true,
  add column if not exists notify_30m boolean not null default false,
  add column if not exists notify_eta_changes boolean not null default true;

-- -----------------------------------------------------------------------------
-- 2. Device Push Tokens
-- -----------------------------------------------------------------------------
create table if not exists public.device_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  expo_push_token text not null unique,
  platform text not null check (platform in ('android', 'ios', 'web')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_device_push_tokens_user_active
  on public.device_push_tokens (user_id, is_active)
  where is_active = true;

drop trigger if exists trg_device_push_tokens_updated_at on public.device_push_tokens;
create trigger trg_device_push_tokens_updated_at
  before update on public.device_push_tokens
  for each row
  execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Notification Jobs Queue (idempotent, versioned by eta_version)
-- -----------------------------------------------------------------------------
create table if not exists public.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  token_id uuid not null references public.queue_tokens (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  notification_type text not null check (
    notification_type in (
      'token_confirmed',
      'eta_updated',
      'reminder_30m',
      'reminder_15m',
      'you_are_next',
      'turn_started',
      'token_cancelled'
    )
  ),
  eta_version integer not null default 1 check (eta_version >= 1),
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  scheduled_for timestamptz not null,
  status text not null default 'pending' check (
    status in ('pending', 'sending', 'sent', 'failed', 'cancelled')
  ),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_error text,
  sent_at timestamptz,
  read_at timestamptz,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_notification_jobs_due
  on public.notification_jobs (status, scheduled_for)
  where status in ('pending', 'failed');

create index if not exists idx_notification_jobs_user_created
  on public.notification_jobs (user_id, created_at desc);

create index if not exists idx_notification_jobs_token_pending
  on public.notification_jobs (token_id, notification_type, status)
  where status = 'pending';

drop trigger if exists trg_notification_jobs_updated_at on public.notification_jobs;
create trigger trg_notification_jobs_updated_at
  before update on public.notification_jobs
  for each row
  execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Explicit Grants & Row Level Security (RLS)
-- -----------------------------------------------------------------------------
alter table public.device_push_tokens enable row level security;
alter table public.notification_jobs enable row level security;

revoke all on table public.device_push_tokens from public, anon, authenticated;
grant select on table public.device_push_tokens to authenticated;

revoke all on table public.notification_jobs from public, anon, authenticated;
grant select on table public.notification_jobs to authenticated;

drop policy if exists "Users can view own push tokens" on public.device_push_tokens;
create policy "Users can view own push tokens"
  on public.device_push_tokens
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users can view own notification jobs" on public.notification_jobs;
create policy "Users can view own notification jobs"
  on public.notification_jobs
  for select
  to authenticated
  using (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 5. Client-callable RPCs for push tokens, preferences & inbox
-- -----------------------------------------------------------------------------
create or replace function public.register_push_token(
  p_expo_push_token text,
  p_platform text default 'android'
)
returns public.device_push_tokens
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_token text := trim(coalesce(p_expo_push_token, ''));
  v_platform text := lower(trim(coalesce(p_platform, 'android')));
  v_row public.device_push_tokens;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  if length(v_clean_token) < 10 then
    raise exception 'Invalid Expo push token.';
  end if;

  if v_platform not in ('android', 'ios', 'web') then
    v_platform := 'android';
  end if;

  insert into public.device_push_tokens (user_id, expo_push_token, platform, is_active)
  values (v_user_id, v_clean_token, v_platform, true)
  on conflict (expo_push_token) do update
    set user_id = v_user_id,
        platform = excluded.platform,
        is_active = true,
        updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

create or replace function public.unregister_push_token(p_expo_push_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  update public.device_push_tokens
  set is_active = false,
      updated_at = now()
  where user_id = auth.uid()
    and expo_push_token = trim(coalesce(p_expo_push_token, ''));
end;
$$;

revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.unregister_push_token(text) to authenticated;

create or replace function public.update_notification_preferences(
  p_notify_15m boolean,
  p_notify_30m boolean,
  p_notify_eta_changes boolean
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  update public.profiles
  set notify_15m = coalesce(p_notify_15m, true),
      notify_30m = coalesce(p_notify_30m, false),
      notify_eta_changes = coalesce(p_notify_eta_changes, true),
      updated_at = now()
  where id = auth.uid()
  returning * into v_profile;

  return v_profile;
end;
$$;

revoke all on function public.update_notification_preferences(boolean, boolean, boolean) from public, anon;
grant execute on function public.update_notification_preferences(boolean, boolean, boolean) to authenticated;

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  update public.notification_jobs
  set read_at = coalesce(read_at, now()),
      updated_at = now()
  where id = p_notification_id
    and user_id = auth.uid();
end;
$$;

revoke all on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Internal helper: Schedule & invalidate idempotent notification jobs
-- -----------------------------------------------------------------------------
create or replace function public.schedule_token_notifications_internal(
  p_token_id uuid,
  p_event_kind text default 'eta_changed',
  p_old_wait_minutes integer default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token public.queue_tokens;
  v_shop_name text;
  v_prefs record;
  v_token_label text;
  v_now timestamptz := now();
  v_reminder_at timestamptz;
begin
  select * into v_token from public.queue_tokens where id = p_token_id;
  if v_token.id is null or v_token.customer_id is null then
    -- Walk-in guests without app accounts do not receive push notifications
    return;
  end if;

  select name into v_shop_name from public.shops where id = v_token.shop_id;
  select notify_15m, notify_30m, notify_eta_changes into v_prefs
  from public.profiles where id = v_token.customer_id;

  v_token_label := '#' || lpad(v_token.token_number::text, 3, '0');

  -- Terminal states cancel all obsolete pending reminders
  if v_token.status in ('completed', 'cancelled', 'no_show', 'skipped') then
    update public.notification_jobs
    set status = 'cancelled',
        updated_at = v_now
    where token_id = v_token.id
      and status = 'pending';

    if v_token.status = 'cancelled' and p_event_kind = 'owner_cancelled' then
      insert into public.notification_jobs (
        token_id, user_id, notification_type, eta_version,
        title, body, data, scheduled_for, status, idempotency_key
      ) values (
        v_token.id,
        v_token.customer_id,
        'token_cancelled',
        v_token.eta_version,
        'Token ' || v_token_label || ' cancelled',
        'Your token at ' || coalesce(v_shop_name, 'the barber shop') || ' was cancelled by the shop.' ||
          case when v_token.cancel_reason is not null then ' Reason: ' || v_token.cancel_reason else '' end,
        jsonb_build_object('tokenId', v_token.id, 'shopId', v_token.shop_id, 'type', 'token_cancelled'),
        v_now,
        'pending',
        v_token.id::text || ':token_cancelled'
      )
      on conflict (idempotency_key) do nothing;
    end if;

    return;
  end if;

  -- Confirmation when newly joined
  if p_event_kind = 'joined' then
    insert into public.notification_jobs (
      token_id, user_id, notification_type, eta_version,
      title, body, data, scheduled_for, status, idempotency_key
    ) values (
      v_token.id,
      v_token.customer_id,
      'token_confirmed',
      v_token.eta_version,
      'Token ' || v_token_label || ' confirmed',
      'You are in the queue at ' || coalesce(v_shop_name, 'BarberQueue') ||
        case
          when v_token.estimated_wait_minutes is not null
            then '. Estimated wait: ~' || v_token.estimated_wait_minutes || ' min.'
          else '.'
        end,
      jsonb_build_object('tokenId', v_token.id, 'shopId', v_token.shop_id, 'type', 'token_confirmed'),
      v_now,
      'pending',
      v_token.id::text || ':token_confirmed'
    )
    on conflict (idempotency_key) do nothing;
  end if;

  -- Turn started / called
  if v_token.status in ('called', 'serving') then
    update public.notification_jobs
    set status = 'cancelled',
        updated_at = v_now
    where token_id = v_token.id
      and notification_type in ('reminder_15m', 'reminder_30m', 'eta_updated')
      and status = 'pending';

    insert into public.notification_jobs (
      token_id, user_id, notification_type, eta_version,
      title, body, data, scheduled_for, status, idempotency_key
    ) values (
      v_token.id,
      v_token.customer_id,
      'turn_started',
      v_token.eta_version,
      case when v_token.status = 'called' then 'It’s your turn! ' || v_token_label else 'Service started · ' || v_token_label end,
      'Please proceed to ' || coalesce(v_shop_name, 'the barber shop') || ' for your turn.',
      jsonb_build_object('tokenId', v_token.id, 'shopId', v_token.shop_id, 'type', 'turn_started'),
      v_now,
      'pending',
      v_token.id::text || ':turn_started:' || v_token.status
    )
    on conflict (idempotency_key) do nothing;

    return;
  end if;

  -- Waiting status: notify "You are next" when position = 1
  if v_token.status = 'waiting' and v_token.queue_position = 1 then
    insert into public.notification_jobs (
      token_id, user_id, notification_type, eta_version,
      title, body, data, scheduled_for, status, idempotency_key
    ) values (
      v_token.id,
      v_token.customer_id,
      'you_are_next',
      v_token.eta_version,
      'You’re next! Token ' || v_token_label,
      'Head towards ' || coalesce(v_shop_name, 'the barber shop') || ' — your turn is coming up next.',
      jsonb_build_object('tokenId', v_token.id, 'shopId', v_token.shop_id, 'type', 'you_are_next'),
      v_now,
      'pending',
      v_token.id::text || ':you_are_next'
    )
    on conflict (idempotency_key) do nothing;
  end if;

  -- Significant ETA shift notification (>= 5 minutes)
  if p_event_kind = 'eta_changed'
     and coalesce(v_prefs.notify_eta_changes, true)
     and p_old_wait_minutes is not null
     and v_token.estimated_wait_minutes is not null
     and abs(v_token.estimated_wait_minutes - p_old_wait_minutes) >= 5 then
    insert into public.notification_jobs (
      token_id, user_id, notification_type, eta_version,
      title, body, data, scheduled_for, status, idempotency_key
    ) values (
      v_token.id,
      v_token.customer_id,
      'eta_updated',
      v_token.eta_version,
      'Wait time updated · ' || v_token_label,
      'Estimated wait at ' || coalesce(v_shop_name, 'the shop') ||
        ' is now ~' || v_token.estimated_wait_minutes || ' min.',
      jsonb_build_object('tokenId', v_token.id, 'shopId', v_token.shop_id, 'type', 'eta_updated'),
      v_now,
      'pending',
      v_token.id::text || ':eta_updated:v' || v_token.eta_version
    )
    on conflict (idempotency_key) do nothing;
  end if;

  -- Cancel obsolete pending reminders before rescheduling for current eta_version
  update public.notification_jobs
  set status = 'cancelled',
      updated_at = v_now
  where token_id = v_token.id
    and notification_type in ('reminder_15m', 'reminder_30m')
    and status = 'pending';

  if v_token.estimated_start_at is not null then
    -- 30-minute reminder (if opted in & estimated wait > 30m)
    if coalesce(v_prefs.notify_30m, false) and coalesce(v_token.estimated_wait_minutes, 0) > 30 then
      v_reminder_at := greatest(v_now, v_token.estimated_start_at - interval '30 minutes');
      insert into public.notification_jobs (
        token_id, user_id, notification_type, eta_version,
        title, body, data, scheduled_for, status, idempotency_key
      ) values (
        v_token.id,
        v_token.customer_id,
        'reminder_30m',
        v_token.eta_version,
        '~30 min until your turn · ' || v_token_label,
        'Get ready for your visit to ' || coalesce(v_shop_name, 'the barber shop') || '.',
        jsonb_build_object('tokenId', v_token.id, 'shopId', v_token.shop_id, 'type', 'reminder_30m'),
        v_reminder_at,
        'pending',
        v_token.id::text || ':reminder_30m:v' || v_token.eta_version
      )
      on conflict (idempotency_key) do nothing;
    end if;

    -- 15-minute reminder (default ON & estimated wait > 15m)
    if coalesce(v_prefs.notify_15m, true) and coalesce(v_token.estimated_wait_minutes, 0) > 15 then
      v_reminder_at := greatest(v_now, v_token.estimated_start_at - interval '15 minutes');
      insert into public.notification_jobs (
        token_id, user_id, notification_type, eta_version,
        title, body, data, scheduled_for, status, idempotency_key
      ) values (
        v_token.id,
        v_token.customer_id,
        'reminder_15m',
        v_token.eta_version,
        '~15 min until your turn · ' || v_token_label,
        'Time to head to ' || coalesce(v_shop_name, 'the barber shop') || '!',
        jsonb_build_object('tokenId', v_token.id, 'shopId', v_token.shop_id, 'type', 'reminder_15m'),
        v_reminder_at,
        'pending',
        v_token.id::text || ':reminder_15m:v' || v_token.eta_version
      )
      on conflict (idempotency_key) do nothing;
    end if;
  end if;
end;
$$;

revoke all on function public.schedule_token_notifications_internal(uuid, text, integer) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. Trigger hook on queue_tokens so EVERY join, ETA change, or status change
--    automatically keeps notification_jobs in sync without modifying old RPCs!
-- -----------------------------------------------------------------------------
create or replace function public.trg_sync_token_notifications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.schedule_token_notifications_internal(new.id, 'joined', null);
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'cancelled' and new.cancel_reason is distinct from 'Cancelled by customer' then
      perform public.schedule_token_notifications_internal(new.id, 'owner_cancelled', old.estimated_wait_minutes);
    else
      perform public.schedule_token_notifications_internal(new.id, 'status_changed', old.estimated_wait_minutes);
    end if;
  elsif new.eta_version is distinct from old.eta_version
        or new.queue_position is distinct from old.queue_position then
    perform public.schedule_token_notifications_internal(new.id, 'eta_changed', old.estimated_wait_minutes);
  end if;

  return new;
end;
$$;

drop trigger if exists trg_queue_tokens_sync_notifications on public.queue_tokens;
create trigger trg_queue_tokens_sync_notifications
  after insert or update of status, eta_version, queue_position on public.queue_tokens
  for each row
  execute function public.trg_sync_token_notifications();
