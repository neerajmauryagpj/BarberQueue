import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { Button, ErrorState, Header, OfflineState, Screen } from '@/components';
import { envConfigError } from '@/lib/env';
import { checkSupabaseConnection } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';
import { spacing } from '@/theme';

export default function NetworkErrorScreen() {
  const router = useRouter();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const lastError = useAppStore((state) => state.lastError);
  const setSupabaseStatus = useAppStore((state) => state.setSupabaseStatus);
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      if (envConfigError) {
        setSupabaseStatus(false, envConfigError);
        return;
      }

      const net = await NetInfo.fetch();
      if (net.isConnected === false || net.isInternetReachable === false) {
        setSupabaseStatus(false, 'Still offline. Check Wi-Fi or mobile data.');
        return;
      }

      const health = await checkSupabaseConnection();
      setSupabaseStatus(health.ok, health.ok ? null : health.message);
      if (health.ok) {
        router.replace('/welcome');
      }
    } finally {
      setRetrying(false);
    }
  };

  const isConfigError = reason === 'config' || Boolean(envConfigError);
  const isOffline = reason === 'offline';

  return (
    <Screen padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Connection Issue"
        onBack={router.canGoBack() ? () => router.back() : undefined}
      />
      <View style={styles.body}>
        {isConfigError ? (
          <ErrorState
            title="Configuration Required"
            message={
              envConfigError ??
              'Check EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY in your .env file.'
            }
          />
        ) : isOffline ? (
          <OfflineState
            message={
              lastError ??
              'No internet connection detected. Reconnect to Wi-Fi or mobile data and try again.'
            }
            onRetry={retrying ? undefined : handleRetry}
          />
        ) : (
          <ErrorState
            title="Unable to Reach Server"
            message={
              lastError ??
              'Could not connect to BarberQueue services. Please check your connection and retry.'
            }
            onRetry={retrying ? undefined : handleRetry}
          />
        )}

        <View style={styles.secondaryAction}>
          <Button
            title={retrying ? 'Checking...' : 'Back to Welcome'}
            variant="outline"
            disabled={retrying}
            onPress={() => router.replace('/welcome')}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    justifyContent: 'center',
  },
  secondaryAction: {
    paddingHorizontal: spacing['2xl'],
    paddingBottom: spacing['2xl'],
  },
});
