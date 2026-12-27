import { getSupabaseClient } from '@/lib/supabase';
import { formatAuthError } from '@/features/auth/authService';
import type { DiscoveredShop, QueueToken, ShopQueueSummary } from '@/types/app';

const TOKEN_COLUMNS =
  'id, shop_id, queue_session_id, customer_id, service_id, barber_id, token_number, customer_name, customer_email, customer_phone, service_name_snapshot, service_duration_snapshot, service_price_snapshot, source, status, queue_position, estimated_wait_minutes, estimated_start_at, eta_version, eta_updated_at, client_request_id, cancel_reason, joined_at, called_at, started_at, completed_at, cancelled_at, created_at, updated_at';

function normalizeToken(row: QueueToken): QueueToken {
  return {
    ...row,
    service_price_snapshot: Number(row.service_price_snapshot),
    shop: Array.isArray(row.shop) ? (row.shop[0] ?? null) : (row.shop ?? null),
  };
}

export function formatQueueError(
  error: unknown,
  fallback = 'Queue operation failed. Please try again.',
): string {
  return formatAuthError(error, fallback);
}

export async function searchShops(query: string, limit = 30): Promise<DiscoveredShop[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('search_shops_with_queue_summary', {
    p_query: query.trim(),
    p_limit: limit,
  });

  if (error) {
    throw new Error(formatQueueError(error, 'Unable to search shops.'));
  }

  return ((data as DiscoveredShop[] | null) ?? []).map((row) => ({
    ...row,
    active_services_count: Number(row.active_services_count),
    waiting_count: Number(row.waiting_count),
    serving_count: Number(row.serving_count),
    estimated_wait_minutes: Number(row.estimated_wait_minutes),
    avg_rating: row.avg_rating !== null && row.avg_rating !== undefined ? Number(row.avg_rating) : null,
    review_count: row.review_count !== undefined ? Number(row.review_count) : 0,
  }));
}

export async function fetchShopQueueSummary(shopId: string): Promise<ShopQueueSummary> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_shop_queue_summary', {
    p_shop_id: shopId,
  });

  if (error) {
    throw new Error(formatQueueError(error, 'Unable to load queue summary.'));
  }

  return data as ShopQueueSummary;
}

export interface JoinQueueInput {
  shopId: string;
  serviceId: string;
  customerName: string;
  customerPhone: string;
  clientRequestId: string;
}

export async function joinQueue(input: JoinQueueInput): Promise<QueueToken> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('join_queue', {
    p_shop_id: input.shopId,
    p_service_id: input.serviceId,
    p_customer_name: input.customerName.trim(),
    p_customer_phone: input.customerPhone.trim() || null,
    p_client_request_id: input.clientRequestId,
  });

  if (error) {
    throw new Error(formatQueueError(error, 'Could not join the queue.'));
  }

  return normalizeToken(data as QueueToken);
}

export async function fetchCustomerActiveTokens(customerId: string): Promise<QueueToken[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('queue_tokens')
    .select(
      `${TOKEN_COLUMNS}, shop:shops ( id, name, locality, address, phone )`,
    )
    .eq('customer_id', customerId)
    .in('status', ['waiting', 'called', 'serving'])
    .order('joined_at', { ascending: false });

  if (error) {
    throw new Error(formatQueueError(error, 'Unable to load your active queue tokens.'));
  }

  return ((data as unknown as QueueToken[] | null) ?? []).map(normalizeToken);
}

export async function fetchTokenById(tokenId: string): Promise<QueueToken | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('queue_tokens')
    .select(
      `${TOKEN_COLUMNS}, shop:shops ( id, name, locality, address, phone )`,
    )
    .eq('id', tokenId)
    .maybeSingle();

  if (error) {
    throw new Error(formatQueueError(error, 'Unable to load token details.'));
  }

  return data ? normalizeToken(data as unknown as QueueToken) : null;
}

export async function cancelCustomerToken(
  tokenId: string,
  reason?: string,
): Promise<QueueToken> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('cancel_customer_token', {
    p_token_id: tokenId,
    p_reason: reason?.trim() || null,
  });

  if (error) {
    throw new Error(formatQueueError(error, 'Unable to cancel token.'));
  }

  return normalizeToken(data as QueueToken);
}

export async function fetchCustomerHistory(customerId: string): Promise<QueueToken[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('queue_tokens')
    .select(
      `${TOKEN_COLUMNS}, shop:shops ( id, name, locality, address, phone )`,
    )
    .eq('customer_id', customerId)
    .in('status', ['completed', 'cancelled', 'skipped', 'no_show'])
    .order('joined_at', { ascending: false })
    .limit(100);

  if (error) {
    throw new Error(formatQueueError(error, 'Unable to load your queue history.'));
  }

  return ((data as unknown as QueueToken[] | null) ?? []).map(normalizeToken);
}
