import { useCallback, useEffect, useState } from 'react';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

export interface NetworkStatus {
  isConnected: boolean;
  isInternetReachable: boolean | null;
  isOffline: boolean;
  refresh: () => Promise<NetInfoState>;
}

export function useNetworkStatus(): NetworkStatus {
  const [state, setState] = useState<NetInfoState | null>(null);

  useEffect(() => {
    let isMounted = true;

    void NetInfo.fetch().then((initial) => {
      if (isMounted) setState(initial);
    });

    const unsubscribe = NetInfo.addEventListener((nextState) => {
      if (isMounted) setState(nextState);
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const refresh = useCallback(async () => {
    const next = await NetInfo.fetch();
    setState(next);
    return next;
  }, []);

  const isConnected = state?.isConnected ?? true;
  const isInternetReachable = state?.isInternetReachable ?? null;
  const isOffline = isConnected === false || isInternetReachable === false;

  return {
    isConnected,
    isInternetReachable,
    isOffline,
    refresh,
  };
}
