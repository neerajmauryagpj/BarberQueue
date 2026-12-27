import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';

export type RealtimeStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

export interface RealtimeTableSubscription {
  table: 'queue_tokens' | 'shops';
  filter?: string;
}

interface UseRealtimeSyncOptions {
  channelName: string;
  subscriptions: RealtimeTableSubscription[];
  enabled?: boolean;
  onSync: () => void | Promise<void>;
}

/**
 * Subscribe to RLS-scoped Supabase Realtime changes and guarantee
 * authoritative server re-fetches on reconnect, foreground resume, and network recovery.
 */
export function useRealtimeSync({
  channelName,
  subscriptions,
  enabled = true,
  onSync,
}: UseRealtimeSyncOptions): {
  status: RealtimeStatus;
  justUpdated: boolean;
} {
  const { isOffline } = useNetworkStatus();
  const [channelStatus, setChannelStatus] = useState<'connecting' | 'live' | 'reconnecting'>(
    'connecting',
  );
  const [justUpdated, setJustUpdated] = useState(false);

  const onSyncRef = useRef(onSync);
  const hasSubscribedOnceRef = useRef(false);
  const wasOfflineRef = useRef(false);
  const updateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  const filterKey = subscriptions
    .map((s) => `${s.table}:${s.filter ?? '*'}`)
    .join('|');

  useEffect(() => {
    if (!enabled || !supabase || subscriptions.length === 0) {
      return;
    }

    const client = supabase;
    hasSubscribedOnceRef.current = false;

    const triggerSync = (markUpdated: boolean) => {
      if (syncDebounceRef.current) {
        clearTimeout(syncDebounceRef.current);
      }
      syncDebounceRef.current = setTimeout(() => {
        void onSyncRef.current();
        if (markUpdated) {
          setJustUpdated(true);
          if (updateTimerRef.current) clearTimeout(updateTimerRef.current);
          updateTimerRef.current = setTimeout(() => {
            setJustUpdated(false);
          }, 3000);
        }
      }, 200);
    };

    let channel: RealtimeChannel = client.channel(channelName);

    for (const sub of subscriptions) {
      channel = channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: sub.table,
          ...(sub.filter ? { filter: sub.filter } : {}),
        },
        () => {
          triggerSync(true);
        },
      );
    }

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        setChannelStatus('live');
        if (hasSubscribedOnceRef.current) {
          // Authoritative re-fetch after reconnect so missed events are recovered
          triggerSync(true);
        } else {
          hasSubscribedOnceRef.current = true;
        }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        setChannelStatus('reconnecting');
      }
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        triggerSync(false);
      }
    });

    return () => {
      appStateSub.remove();
      if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
      if (updateTimerRef.current) clearTimeout(updateTimerRef.current);
      void client.removeChannel(channel);
    };
    // filterKey intentionally encodes the subscription array deterministically
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, enabled, filterKey]);

  // Recover immediately when device transitions from offline back to online
  useEffect(() => {
    if (isOffline) {
      wasOfflineRef.current = true;
      return;
    }

    if (wasOfflineRef.current && enabled) {
      wasOfflineRef.current = false;
      void onSyncRef.current();
    }
  }, [enabled, isOffline]);

  const effectiveStatus: RealtimeStatus = isOffline ? 'offline' : channelStatus;

  return {
    status: effectiveStatus,
    justUpdated,
  };
}
