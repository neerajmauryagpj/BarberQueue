export type AppMode = 'customer' | 'owner';

export type QueueStatus = 'active' | 'paused' | 'closed';

export type TokenStatus =
  | 'waiting'
  | 'called'
  | 'serving'
  | 'completed'
  | 'skipped'
  | 'cancelled'
  | 'no_show';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  default_mode: AppMode;
  is_owner: boolean;
  profile_completed: boolean;
  accepted_terms_at: string | null;
  notify_15m?: boolean;
  notify_30m?: boolean;
  notify_eta_changes?: boolean;
  created_at: string;
  updated_at: string;
}

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface DayHours {
  isOpen: boolean;
  open: string;
  close: string;
}

export type OpeningHours = Record<WeekdayKey, DayHours>;

export interface Shop {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  address: string;
  locality: string;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  email: string | null;
  logo_path: string | null;
  opening_hours: OpeningHours;
  is_open: boolean;
  queue_status: QueueStatus;
  timezone: string;
  allow_duplicate_tokens: boolean;
  max_queue_size: number | null;
  allow_manual_reorder: boolean;
  cancellation_cutoff_minutes: number;
  reminder_minutes_before: 15 | 30;
  auto_open_from_hours?: boolean;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface ShopService {
  id: string;
  shop_id: string;
  name: string;
  description: string;
  duration_minutes: number;
  price: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type TokenSource = 'online' | 'walk_in';

export interface ShopQueueSummary {
  shop_id: string;
  is_open: boolean;
  queue_status: QueueStatus;
  auto_open_from_hours?: boolean;
  queue_date: string;
  waiting_count: number;
  serving_count: number;
  current_token_number: number | null;
  estimated_wait_minutes: number;
  active_services_count: number;
  max_queue_size: number | null;
  is_full: boolean;
  avg_rating?: number | null;
  review_count?: number;
  last_updated_at: string;
}

export interface DiscoveredShop {
  id: string;
  name: string;
  locality: string;
  address: string;
  description: string;
  phone: string | null;
  is_open: boolean;
  queue_status: QueueStatus;
  auto_open_from_hours?: boolean;
  max_queue_size: number | null;
  active_services_count: number;
  waiting_count: number;
  serving_count: number;
  estimated_wait_minutes: number;
  is_full: boolean;
  avg_rating?: number | null;
  review_count?: number;
  last_updated_at: string;
}

export interface QueueToken {
  id: string;
  shop_id: string;
  queue_session_id: string;
  customer_id: string | null;
  service_id: string | null;
  barber_id: string | null;
  token_number: number;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  service_name_snapshot: string;
  service_duration_snapshot: number;
  service_price_snapshot: number;
  source: TokenSource;
  status: TokenStatus;
  queue_position: number | null;
  estimated_wait_minutes: number | null;
  estimated_start_at: string | null;
  eta_version: number;
  eta_updated_at: string;
  client_request_id: string | null;
  cancel_reason: string | null;
  joined_at: string;
  called_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  skipped_at?: string | null;
  recalled_at?: string | null;
  created_at: string;
  updated_at: string;
  shop?: {
    id: string;
    name: string;
    locality: string;
    address: string;
    phone: string | null;
  } | null;
}

export interface Barber {
  id: string;
  shop_id: string;
  display_name: string;
  is_available: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OwnerDashboardSummary {
  queue_date: string;
  waiting_count: number;
  waiting_only: number;
  called_count: number;
  serving_count: number;
  completed_today: number;
  skipped_today: number;
  cancelled_today: number;
  no_show_today: number;
  total_today: number;
  available_barbers: number;
  total_barbers: number;
  last_updated_at: string;
}

export type NotificationType =
  | 'token_confirmed'
  | 'eta_updated'
  | 'reminder_30m'
  | 'reminder_15m'
  | 'you_are_next'
  | 'turn_started'
  | 'token_cancelled';

export interface NotificationJob {
  id: string;
  token_id: string;
  user_id: string;
  notification_type: NotificationType;
  eta_version: number;
  title: string;
  body: string;
  data: Record<string, unknown>;
  scheduled_for: string;
  status: 'pending' | 'sending' | 'sent' | 'failed' | 'cancelled';
  attempt_count: number;
  sent_at: string | null;
  read_at: string | null;
  created_at: string;
}

export interface DailyReportRow {
  queue_date: string;
  total: number;
  completed: number;
  cancelled: number;
  skipped: number;
}

export interface OwnerReport {
  start_date: string;
  end_date: string;
  total_customers: number;
  completed_count: number;
  cancelled_count: number;
  skipped_count: number;
  no_show_count: number;
  online_count: number;
  walk_in_count: number;
  avg_service_duration_minutes: number | null;
  avg_wait_minutes: number | null;
  avg_rating?: number | null;
  review_count?: number;
  daily_breakdown: DailyReportRow[];
  generated_at: string;
}

export interface PublicShopReview {
  id: string;
  rating: number;
  comment: string;
  reviewer_name: string;
  created_at: string;
}

export interface CustomerReview {
  id: string;
  shop_id: string;
  token_id: string;
  customer_id: string;
  rating: number;
  comment: string;
  created_at: string;
  updated_at: string;
}
