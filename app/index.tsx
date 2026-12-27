import React, { useCallback, useEffect } from 'react';
import { ImageBackground, StyleSheet, Text, View, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { envConfigError } from '@/lib/env';
import { checkSupabaseConnection } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';
import { colors, spacing, typography } from '@/theme';

const splashImage = require('../assets/images/splash.jpg');

export default function InitialLoadingScreen() {
  const router = useRouter();
  const setSupabaseStatus = useAppStore((state) => state.setSupabaseStatus);

  const bootstrap = useCallback(async () => {
    const startTime = Date.now();

    if (envConfigError) {
      setSupabaseStatus(false, envConfigError);
      router.replace({
        pathname: '/network-error',
        params: { reason: 'config' },
      });
      return;
    }

    const netState = await NetInfo.fetch();
    if (netState.isConnected === false || netState.isInternetReachable === false) {
      setSupabaseStatus(false, 'No active internet connection detected.');
      router.replace({
        pathname: '/network-error',
        params: { reason: 'offline' },
      });
      return;
    }

    const health = await checkSupabaseConnection();
    setSupabaseStatus(health.ok, health.ok ? null : health.message);

    // Keep loading screen brief so branding displays smoothly without unnecessary delay.
    const elapsed = Date.now() - startTime;
    const minDisplayMs = 800;
    if (elapsed < minDisplayMs) {
      await new Promise((resolve) => setTimeout(resolve, minDisplayMs - elapsed));
    }

    if (!health.ok) {
      router.replace({
        pathname: '/network-error',
        params: { reason: 'server' },
      });
      return;
    }

    router.replace('/welcome');
  }, [router, setSupabaseStatus]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <View style={styles.root}>
      <ImageBackground source={splashImage} resizeMode="contain" style={styles.image}>
        <View style={styles.footer}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text accessibilityLiveRegion="polite" style={styles.statusText}>
            Starting BarberQueue...
          </Text>
        </View>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  image: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing['2xl'],
    paddingHorizontal: spacing.xl,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
  },
  statusText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
