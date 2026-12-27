import { getSupabaseClient } from '@/lib/supabase';
import { formatAuthError } from '@/features/auth/authService';
import type {
  CustomerReview,
  OpeningHours,
  PublicShopReview,
  QueueStatus,
  Shop,
  ShopService,
} from '@/types/app';

const SHOP_COLUMNS =
  'id, owner_id, name, description, address, locality, latitude, longitude, phone, email, logo_path, opening_hours, is_open, queue_status, timezone, allow_duplicate_tokens, max_queue_size, allow_manual_reorder, cancellation_cutoff_minutes, reminder_minutes_before, auto_open_from_hours, is_published, created_at, updated_at';

const SERVICE_COLUMNS =
  'id, shop_id, name, description, duration_minutes, price, is_active, created_at, updated_at';

function normalizeService(row: ShopService): ShopService {
  return {
    ...row,
    price: Number(row.price),
  };
}

export function formatShopError(
  error: unknown,
  fallback = 'Unable to complete shop request. Please try again.',
): string {
  return formatAuthError(error, fallback);
}

export async function fetchOwnerShop(ownerId: string): Promise<Shop | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('shops')
    .select(SHOP_COLUMNS)
    .eq('owner_id', ownerId)
    .maybeSingle();

  if (error) {
    throw new Error(formatShopError(error, 'Unable to load your shop.'));
  }

  return (data as Shop | null) ?? null;
}

export async function fetchPublicShop(shopId: string): Promise<Shop | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('shops')
    .select(SHOP_COLUMNS)
    .eq('id', shopId)
    .maybeSingle();

  if (error) {
    throw new Error(formatShopError(error, 'Unable to load shop details.'));
  }

  return (data as Shop | null) ?? null;
}

export async function fetchShopServices(shopId: string): Promise<ShopService[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('shop_services')
    .select(SERVICE_COLUMNS)
    .eq('shop_id', shopId)
    .order('is_active', { ascending: false })
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(formatShopError(error, 'Unable to load shop services.'));
  }

  return ((data as ShopService[] | null) ?? []).map(normalizeService);
}

export async function fetchPublicShopServices(shopId: string): Promise<ShopService[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('shop_services')
    .select(SERVICE_COLUMNS)
    .eq('shop_id', shopId)
    .eq('is_active', true)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(formatShopError(error, 'Unable to load active services.'));
  }

  return ((data as ShopService[] | null) ?? []).map(normalizeService);
}

export interface CreateShopInput {
  name: string;
  address: string;
  locality: string;
  description: string;
  phone: string;
  email: string;
  openingHours?: OpeningHours;
  timezone?: string;
}

export async function createShop(input: CreateShopInput): Promise<Shop> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('create_shop', {
    p_name: input.name.trim(),
    p_address: input.address.trim(),
    p_locality: input.locality.trim(),
    p_description: input.description.trim(),
    p_phone: input.phone.trim() || null,
    p_email: input.email.trim().toLowerCase() || null,
    p_opening_hours: input.openingHours ?? null,
    p_timezone: input.timezone?.trim() || 'Asia/Kolkata',
  });

  if (error) {
    throw new Error(formatShopError(error, 'Unable to create shop.'));
  }

  return data as Shop;
}

export interface UpdateShopProfileInput {
  shopId: string;
  name: string;
  address: string;
  locality: string;
  description: string;
  phone: string;
  email: string;
}

export async function updateShopProfile(input: UpdateShopProfileInput): Promise<Shop> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('update_shop_profile', {
    p_shop_id: input.shopId,
    p_name: input.name.trim(),
    p_address: input.address.trim(),
    p_locality: input.locality.trim(),
    p_description: input.description.trim(),
    p_phone: input.phone.trim() || null,
    p_email: input.email.trim().toLowerCase() || null,
  });

  if (error) {
    throw new Error(formatShopError(error, 'Unable to update shop profile.'));
  }

  return data as Shop;
}

export interface UpdateShopHoursSettingsInput {
  shopId: string;
  openingHours: OpeningHours;
  timezone: string;
  allowDuplicateTokens: boolean;
  maxQueueSize: number | null;
  allowManualReorder: boolean;
  cancellationCutoffMinutes: number;
  reminderMinutesBefore: 15 | 30;
  autoOpenFromHours?: boolean;
}

export async function updateShopHoursAndSettings(
  input: UpdateShopHoursSettingsInput,
): Promise<Shop> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('update_shop_hours_and_settings', {
    p_shop_id: input.shopId,
    p_opening_hours: input.openingHours,
    p_timezone: input.timezone.trim() || 'Asia/Kolkata',
    p_allow_duplicate_tokens: input.allowDuplicateTokens,
    p_max_queue_size: input.maxQueueSize,
    p_allow_manual_reorder: input.allowManualReorder,
    p_cancellation_cutoff_minutes: input.cancellationCutoffMinutes,
    p_reminder_minutes_before: input.reminderMinutesBefore,
    p_auto_open_from_hours: input.autoOpenFromHours ?? false,
  });

  if (error) {
    throw new Error(formatShopError(error, 'Unable to update hours and queue settings.'));
  }

  return data as Shop;
}

export async function setShopOpenAndQueueStatus(
  shopId: string,
  isOpen: boolean,
  queueStatus: QueueStatus,
): Promise<Shop> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('set_shop_open_and_queue_status', {
    p_shop_id: shopId,
    p_is_open: isOpen,
    p_queue_status: queueStatus,
  });

  if (error) {
    throw new Error(formatShopError(error, 'Unable to update shop status.'));
  }

  return data as Shop;
}

export interface CreateServiceInput {
  shopId: string;
  name: string;
  description: string;
  durationMinutes: number;
  price: number;
}

export async function createShopService(input: CreateServiceInput): Promise<ShopService> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('create_shop_service', {
    p_shop_id: input.shopId,
    p_name: input.name.trim(),
    p_description: input.description.trim(),
    p_duration_minutes: input.durationMinutes,
    p_price: input.price,
  });

  if (error) {
    throw new Error(formatShopError(error, 'Unable to create service.'));
  }

  return normalizeService(data as ShopService);
}

export interface UpdateServiceInput {
  serviceId: string;
  name: string;
  description: string;
  durationMinutes: number;
  price: number;
  isActive: boolean;
}

export async function updateShopService(input: UpdateServiceInput): Promise<ShopService> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('update_shop_service', {
    p_service_id: input.serviceId,
    p_name: input.name.trim(),
    p_description: input.description.trim(),
    p_duration_minutes: input.durationMinutes,
    p_price: input.price,
    p_is_active: input.isActive,
  });

  if (error) {
    throw new Error(formatShopError(error, 'Unable to update service.'));
  }

  return normalizeService(data as ShopService);
}

export async function fetchShopReviews(
  shopId: string,
  limit = 20,
): Promise<PublicShopReview[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_shop_reviews', {
    p_shop_id: shopId,
    p_limit: limit,
  });

  if (error) {
    throw new Error(formatShopError(error, 'Unable to load customer reviews.'));
  }

  return (data as PublicShopReview[] | null) ?? [];
}

export async function submitCustomerReview(input: {
  tokenId: string;
  rating: number;
  comment: string;
}): Promise<CustomerReview> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('submit_customer_review', {
    p_token_id: input.tokenId,
    p_rating: input.rating,
    p_comment: input.comment.trim(),
  });

  if (error) {
    throw new Error(formatShopError(error, 'Unable to submit your review.'));
  }

  return data as CustomerReview;
}

export async function fetchCustomerReviews(customerId: string): Promise<CustomerReview[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('customer_reviews')
    .select('id, shop_id, token_id, customer_id, rating, comment, created_at, updated_at')
    .eq('customer_id', customerId);

  if (error) {
    return [];
  }

  return (data as CustomerReview[] | null) ?? [];
}
