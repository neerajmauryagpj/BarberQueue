import type { OpeningHours, QueueStatus, WeekdayKey } from '@/types/app';
import type { BadgeTone } from '@/components';

export const WEEKDAYS: readonly { key: WeekdayKey; label: string; short: string }[] = [
  { key: 'mon', label: 'Monday', short: 'Mon' },
  { key: 'tue', label: 'Tuesday', short: 'Tue' },
  { key: 'wed', label: 'Wednesday', short: 'Wed' },
  { key: 'thu', label: 'Thursday', short: 'Thu' },
  { key: 'fri', label: 'Friday', short: 'Fri' },
  { key: 'sat', label: 'Saturday', short: 'Sat' },
  { key: 'sun', label: 'Sunday', short: 'Sun' },
] as const;

export const DEFAULT_OPENING_HOURS: OpeningHours = {
  mon: { isOpen: true, open: '09:00', close: '21:00' },
  tue: { isOpen: true, open: '09:00', close: '21:00' },
  wed: { isOpen: true, open: '09:00', close: '21:00' },
  thu: { isOpen: true, open: '09:00', close: '21:00' },
  fri: { isOpen: true, open: '09:00', close: '21:00' },
  sat: { isOpen: true, open: '09:00', close: '21:00' },
  sun: { isOpen: false, open: '10:00', close: '18:00' },
};

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export interface TimezoneOption {
  value: string;
  label: string;
  subtitle: string;
}

export const TIMEZONE_OPTIONS: readonly TimezoneOption[] = [
  {
    value: 'Asia/Kolkata',
    label: 'Asia/Kolkata (IST)',
    subtitle: 'India Standard Time · UTC+05:30',
  },
  {
    value: 'Asia/Dubai',
    label: 'Asia/Dubai (GST)',
    subtitle: 'Gulf Standard Time · UTC+04:00',
  },
  {
    value: 'Asia/Singapore',
    label: 'Asia/Singapore (SGT)',
    subtitle: 'Singapore Time · UTC+08:00',
  },
  {
    value: 'Europe/London',
    label: 'Europe/London (GMT/BST)',
    subtitle: 'United Kingdom · UTC+00:00 / +01:00',
  },
  {
    value: 'America/New_York',
    label: 'America/New_York (ET)',
    subtitle: 'Eastern Time · UTC-05:00 / -04:00',
  },
  {
    value: 'UTC',
    label: 'UTC',
    subtitle: 'Coordinated Universal Time · UTC+00:00',
  },
] as const;

export function getTimezoneLabel(value: string): string {
  return TIMEZONE_OPTIONS.find((tz) => tz.value === value)?.label ?? value;
}

export function getTodayWeekdayKey(): WeekdayKey {
  const keys: WeekdayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return keys[new Date().getDay()] ?? 'mon';
}

/**
 * Convert stored 24-hour `HH:MM` (e.g. "21:00") to user-friendly 12-hour AM/PM ("9:00 PM").
 */
export function formatTime12Hour(time24: string | null | undefined): string {
  if (!time24) return '—';
  const parts = time24.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return time24;
  }
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const mins = String(m).padStart(2, '0');
  return `${hour12}:${mins} ${period}`;
}

export interface TimeSlotOption {
  value: string; // 24-hour "HH:MM" stored in DB
  label: string; // 12-hour "9:00 AM"
  period: 'AM' | 'PM';
}

export const TIME_SLOTS_30_MIN: readonly TimeSlotOption[] = Array.from({ length: 48 }, (_, i) => {
  const hour = Math.floor(i / 2);
  const minute = i % 2 === 0 ? 0 : 30;
  const value = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return {
    value,
    label: formatTime12Hour(value),
    period: hour < 12 ? 'AM' : 'PM',
  };
});

export function getShopShareUrl(shopId: string): string {
  return `barberqueue://shop/${shopId}`;
}

export function getQueueStatusMeta(
  isOpen: boolean,
  queueStatus: QueueStatus,
): { label: string; tone: BadgeTone } {
  if (!isOpen || queueStatus === 'closed') {
    return { label: 'Closed', tone: 'danger' };
  }
  if (queueStatus === 'paused') {
    return { label: 'Queue Paused', tone: 'warning' };
  }
  return { label: 'Accepting Queue', tone: 'success' };
}

export function formatPrice(price: number): string {
  const numeric = Number(price);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 'Free';
  }
  return `₹${numeric % 1 === 0 ? numeric.toFixed(0) : numeric.toFixed(2)}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs} hr` : `${hrs} hr ${mins} min`;
}
