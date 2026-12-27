import type { BadgeTone } from '@/components';
import type { TokenStatus } from '@/types/app';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function formatTokenNumber(tokenNumber: number): string {
  return `#${String(tokenNumber).padStart(3, '0')}`;
}

export function formatEstimatedWait(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return 'Calculating...';
  }
  if (minutes <= 0) {
    return 'Right away';
  }
  if (minutes < 60) {
    return `~${minutes} min`;
  }
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `~${hrs} hr` : `~${hrs} hr ${mins} min`;
}

export function formatClockTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function getTokenStatusMeta(status: TokenStatus): { label: string; tone: BadgeTone } {
  switch (status) {
    case 'waiting':
      return { label: 'Waiting', tone: 'warning' };
    case 'called':
      return { label: 'Your Turn', tone: 'primary' };
    case 'serving':
      return { label: 'Serving Now', tone: 'success' };
    case 'completed':
      return { label: 'Completed', tone: 'success' };
    case 'skipped':
      return { label: 'Skipped', tone: 'warning' };
    case 'cancelled':
      return { label: 'Cancelled', tone: 'danger' };
    case 'no_show':
      return { label: 'No Show', tone: 'danger' };
    default:
      return { label: status, tone: 'neutral' };
  }
}

/**
 * Safely parse a BarberQueue QR payload (`barberqueue://shop/<uuid>` or plain UUID).
 */
export function parseShopQrValue(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (UUID_REGEX.test(trimmed)) {
    return trimmed;
  }

  const deepLinkMatch = trimmed.match(/barberqueue:\/\/shop\/([0-9a-f-]{36})/i);
  if (deepLinkMatch?.[1] && UUID_REGEX.test(deepLinkMatch[1])) {
    return deepLinkMatch[1];
  }

  const webMatch = trimmed.match(/\/shop\/([0-9a-f-]{36})/i);
  if (webMatch?.[1] && UUID_REGEX.test(webMatch[1])) {
    return webMatch[1];
  }

  return null;
}
