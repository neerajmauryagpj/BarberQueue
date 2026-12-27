import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Header,
  LoadingState,
  RealtimeStatusBanner,
  Screen,
} from '@/components';
import { useRealtimeSync } from '@/features/realtime/useRealtimeSync';
import {
  formatClockTime,
  formatEstimatedWait,
  formatTokenNumber,
  getTokenStatusMeta,
} from '@/features/queue/utils';
import { useAuthStore } from '@/store/useAuthStore';
import { useCustomerQueueStore } from '@/store/useCustomerQueueStore';
import { colors, radius, spacing, typography } from '@/theme';

export default function CustomerQueueScreen() {
  const router = useRouter();
  const userId = useAuthStore((state) => state.user?.id);
  const activeTokens = useCustomerQueueStore((state) => state.activeTokens);
  const loading = useCustomerQueueStore((state) => state.loading);
  const error = useCustomerQueueStore((state) => state.error);
  const loadActiveTokens = useCustomerQueueStore((state) => state.loadActiveTokens);

  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (userId) {
      void loadActiveTokens(userId);
    }
  }, [loadActiveTokens, userId]);

  const { status: realtimeStatus, justUpdated } = useRealtimeSync({
    channelName: `customer-queue-${userId ?? 'none'}`,
    subscriptions: userId ? [{ table: 'queue_tokens', filter: `customer_id=eq.${userId}` }] : [],
    enabled: Boolean(userId),
    onSync: async () => {
      if (userId) await loadActiveTokens(userId);
    },
  });

  const onRefresh = useCallback(async () => {
    if (!userId) return;
    setRefreshing(true);
    await loadActiveTokens(userId);
    setRefreshing(false);
  }, [loadActiveTokens, userId]);

  return (
    <Screen padded={false} edges={['top', 'left', 'right']}>
      <Header title="My Queue" subtitle="Active tokens" />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={colors.primary}
          />
        }
      >
        {userId ? (
          <RealtimeStatusBanner status={realtimeStatus} justUpdated={justUpdated} />
        ) : null}
        {loading && activeTokens.length === 0 ? (
          <LoadingState message="Loading your queue..." />
        ) : error && activeTokens.length === 0 ? (
          <Card>
            <ErrorState
              message={error}
              onRetry={() => userId && void loadActiveTokens(userId)}
            />
          </Card>
        ) : activeTokens.length === 0 ? (
          <Card style={styles.emptyCard}>
            <EmptyState
              icon="ticket-outline"
              title="No active token yet"
              message="Find a barber shop or scan its QR code to join the queue and get your token."
              actionLabel="Browse Shops"
              onAction={() => router.push('/(customer)/home')}
            />
          </Card>
        ) : (
          activeTokens.map((token) => {
            const meta = getTokenStatusMeta(token.status);
            const peopleAhead =
              token.status === 'serving'
                ? 0
                : token.queue_position
                  ? Math.max(0, token.queue_position - 1)
                  : null;

            return (
              <Card
                key={token.id}
                onPress={() => router.push({ pathname: '/token/[id]', params: { id: token.id } })}
                style={styles.tokenCard}
              >
                <View style={styles.cardTop}>
                  <View style={styles.tokenBadge}>
                    <Text style={styles.tokenNumber}>{formatTokenNumber(token.token_number)}</Text>
                  </View>
                  <View style={styles.cardHeaderText}>
                    <Text style={styles.shopName}>{token.shop?.name ?? 'Barber Shop'}</Text>
                    <Text style={styles.serviceName}>{token.service_name_snapshot}</Text>
                  </View>
                  <Badge label={meta.label} tone={meta.tone} />
                </View>

                <View style={styles.statsRow}>
                  <View style={styles.stat}>
                    <Text style={styles.statLabel}>People Ahead</Text>
                    <Text style={styles.statValue}>
                      {peopleAhead === null ? '—' : String(peopleAhead)}
                    </Text>
                  </View>
                  <View style={styles.stat}>
                    <Text style={styles.statLabel}>Estimated Wait</Text>
                    <Text style={styles.statValue}>
                      {token.status === 'serving'
                        ? 'Now'
                        : formatEstimatedWait(token.estimated_wait_minutes)}
                    </Text>
                  </View>
                  <View style={styles.stat}>
                    <Text style={styles.statLabel}>Est. Start</Text>
                    <Text style={styles.statValue}>
                      {formatClockTime(token.estimated_start_at)}
                    </Text>
                  </View>
                </View>

                <View style={styles.footerRow}>
                  <Text style={styles.updatedNote}>
                    Estimate updated {formatClockTime(token.eta_updated_at)}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.primary} />
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
    gap: spacing.md,
    flexGrow: 1,
  },
  emptyCard: {
    flex: 1,
    justifyContent: 'center',
  },
  tokenCard: {
    gap: spacing.md,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  tokenBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  tokenNumber: {
    ...typography.heading,
    color: colors.primary,
  },
  cardHeaderText: {
    flex: 1,
    gap: 2,
  },
  shopName: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  serviceName: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  stat: {
    flex: 1,
    gap: 2,
  },
  statLabel: {
    ...typography.small,
    color: colors.textSecondary,
  },
  statValue: {
    ...typography.label,
    color: colors.textPrimary,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  updatedNote: {
    ...typography.small,
    color: colors.textMuted,
  },
});
