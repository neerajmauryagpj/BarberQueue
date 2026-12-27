import { getSupabaseClient } from '@/lib/supabase';
import { formatQueueError } from '@/features/queue/queueService';
import type { Barber, OwnerDashboardSummary, OwnerReport, QueueToken, Shop } from '@/types/app';

const OWNER_TOKEN_COLUMNS =
  'id, shop_id, queue_session_id, customer_id, service_id, barber_id, token_number, customer_name, customer_email, customer_phone, service_name_snapshot, service_duration_snapshot, service_price_snapshot, source, status, queue_position, estimated_wait_minutes, estimated_start_at, eta_version, eta_updated_at, client_request_id, cancel_reason, joined_at, called_at, started_at, completed_at, cancelled_at, skipped_at, recalled_at, created_at, updated_at';

const BARBER_COLUMNS = 'id, shop_id, display_name, is_available, is_active, created_at, updated_at';

function normalizeToken(row: QueueToken): QueueToken {
  return {
    ...row,
    service_price_snapshot: Number(row.service_price_snapshot),
  };
}

export async function fetchOwnerDashboardSummary(shopId: string): Promise<OwnerDashboardSummary> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_owner_dashboard_summary', {
    p_shop_id: shopId,
  });

  if (error) {
    throw new Error(formatQueueError(error, 'Unable to load dashboard summary.'));
  }

  return data as OwnerDashboardSummary;
}

export async function fetchShopBarbers(shopId: string): Promise<Barber[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('barbers')
    .select(BARBER_COLUMNS)
    .eq('shop_id', shopId)
    .order('is_active', { ascending: false })
    .order('display_name', { ascending: true });

  if (error) {
    throw new Error(formatQueueError(error, 'Unable to load barber profiles.'));
  }

  return (data as Barber[] | null) ?? [];
}

export async function fetchTodayShopTokens(
  shopId: string,
  queueDate: string,
): Promise<QueueToken[]> {
  const supabase = getSupabaseClient();
  const { data: session, error: sessionErr } = await supabase
    .from('queue_sessions')
    .select('id')
    .eq('shop_id', shopId)
    .eq('queue_date', queueDate)
    .maybeSingle();

  if (sessionErr) {
    throw new Error(formatQueueError(sessionErr, 'Unable to load queue session.'));
  }

  if (!session?.id) {
    return [];
  }

  const { data, error } = await supabase
    .from('queue_tokens')
    .select(OWNER_TOKEN_COLUMNS)
    .eq('queue_session_id', session.id)
    .order('token_number', { ascending: true });

  if (error) {
    throw new Error(formatQueueError(error, 'Unable to load queue tokens.'));
  }

  return ((data as QueueToken[] | null) ?? []).map(normalizeToken);
}

export async function createBarber(shopId: string, displayName: string): Promise<Barber> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('create_barber', {
    p_shop_id: shopId,
    p_display_name: displayName.trim(),
  });

  if (error) {
    throw new Error(formatQueueError(error, 'Could not add barber.'));
  }

  return data as Barber;
}

export async function updateBarber(input: {
  barberId: string;
  displayName: string;
  isAvailable: boolean;
  isActive: boolean;
}): Promise<Barber> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('update_barber', {
    p_barber_id: input.barberId,
    p_display_name: input.displayName.trim(),
    p_is_available: input.isAvailable,
    p_is_active: input.isActive,
  });

  if (error) {
    throw new Error(formatQueueError(error, 'Could not update barber.'));
  }

  return data as Barber;
}

export async function updateBarberAvailability(
  barberId: string,
  isAvailable: boolean,
): Promise<Barber> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('update_barber_availability', {
    p_barber_id: barberId,
    p_is_available: isAvailable,
  });

  if (error) {
    throw new Error(formatQueueError(error, 'Could not update barber availability.'));
  }

  return data as Barber;
}

export async function addWalkInToken(input: {
  shopId: string;
  serviceId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  barberId: string | null;
}): Promise<QueueToken> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('add_walk_in', {
    p_shop_id: input.shopId,
    p_service_id: input.serviceId,
    p_customer_name: input.customerName.trim(),
    p_customer_phone: input.customerPhone.trim() || null,
    p_customer_email: input.customerEmail.trim().toLowerCase() || null,
    p_barber_id: input.barberId || null,
  });

  if (error) {
    throw new Error(formatQueueError(error, 'Could not add walk-in customer.'));
  }

  return normalizeToken(data as QueueToken);
}

export async function callToken(tokenId: string): Promise<QueueToken> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('call_token', { p_token_id: tokenId });
  if (error) throw new Error(formatQueueError(error, 'Could not call token.'));
  return normalizeToken(data as QueueToken);
}

export async function startService(tokenId: string, barberId?: string | null): Promise<QueueToken> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('start_service', {
    p_token_id: tokenId,
    p_barber_id: barberId ?? null,
  });
  if (error) throw new Error(formatQueueError(error, 'Could not start service.'));
  return normalizeToken(data as QueueToken);
}

export async function completeService(tokenId: string): Promise<QueueToken> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('complete_service', { p_token_id: tokenId });
  if (error) throw new Error(formatQueueError(error, 'Could not complete service.'));
  return normalizeToken(data as QueueToken);
}

export async function skipToken(tokenId: string): Promise<QueueToken> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('skip_token', { p_token_id: tokenId });
  if (error) throw new Error(formatQueueError(error, 'Could not skip token.'));
  return normalizeToken(data as QueueToken);
}

export async function recallToken(tokenId: string): Promise<QueueToken> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('recall_token', { p_token_id: tokenId });
  if (error) throw new Error(formatQueueError(error, 'Could not recall token.'));
  return normalizeToken(data as QueueToken);
}

export async function markNoShow(tokenId: string): Promise<QueueToken> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('mark_no_show', { p_token_id: tokenId });
  if (error) throw new Error(formatQueueError(error, 'Could not mark token as no-show.'));
  return normalizeToken(data as QueueToken);
}

export async function cancelOwnerToken(tokenId: string, reason?: string): Promise<QueueToken> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('cancel_owner_token', {
    p_token_id: tokenId,
    p_reason: reason?.trim() || null,
  });
  if (error) throw new Error(formatQueueError(error, 'Could not cancel token.'));
  return normalizeToken(data as QueueToken);
}

export async function assignBarber(tokenId: string, barberId: string | null): Promise<QueueToken> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('assign_barber', {
    p_token_id: tokenId,
    p_barber_id: barberId,
  });
  if (error) throw new Error(formatQueueError(error, 'Could not assign barber.'));
  return normalizeToken(data as QueueToken);
}

export async function pauseQueue(shopId: string): Promise<Shop> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('pause_queue', { p_shop_id: shopId });
  if (error) throw new Error(formatQueueError(error, 'Could not pause queue.'));
  return data as Shop;
}

export async function resumeQueue(shopId: string): Promise<Shop> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('resume_queue', { p_shop_id: shopId });
  if (error) throw new Error(formatQueueError(error, 'Could not resume queue.'));
  return data as Shop;
}

export async function closeQueue(shopId: string): Promise<Shop> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('close_queue', { p_shop_id: shopId });
  if (error) throw new Error(formatQueueError(error, 'Could not close queue.'));
  return data as Shop;
}

export async function recalculateQueueEta(shopId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('recalculate_queue_eta', { p_shop_id: shopId });
  if (error) throw new Error(formatQueueError(error, 'Could not recalculate ETA.'));
}

export async function fetchOwnerReports(
  shopId: string,
  startDate: string,
  endDate: string,
): Promise<OwnerReport> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_owner_reports', {
    p_shop_id: shopId,
    p_start_date: startDate,
    p_end_date: endDate,
  });

  if (error) {
    throw new Error(formatQueueError(error, 'Unable to load shop reports.'));
  }

  return data as OwnerReport;
}
