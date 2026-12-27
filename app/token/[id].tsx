import React, { useCallback, useEffect, useState } from 'react';
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Header,
  LoadingState,
  ModalSheet,
  RealtimeStatusBanner,
  Screen,
} from '@/components';
import { useRealtimeSync } from '@/features/realtime/useRealtimeSync';
import { formatDuration, formatPrice } from '@/features/shops/constants';
import {
  cancelCustomerToken,
  fetchTokenById,
  formatQueueError,
} from '@/features/queue/queueService';
import {
  formatClockTime,
  formatEstimatedWait,
  formatTokenNumber,
  getTokenStatusMeta,
} from '@/features/queue/utils';
import { useCustomerQueueStore } from '@/store/useCustomerQueueStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { QueueToken } from '@/types/app';

export default function TokenDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const upsertToken = useCustomerQueueStore((state) => state.upsertToken);

  const [token, setToken] = useState<QueueToken | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const refreshToken = useCallback(async () => {
    if (!id) return;
    setRefreshing(true);
    try {
      const data = await fetchTokenById(id);
      setToken(data);
      if (data) upsertToken(data);
      setError(null);
    } catch (err) {
      setError(formatQueueError(err, 'Unable to refresh token.'));
    } finally {
      setRefreshing(false);
    }
  }, [id, upsertToken]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!id) {
        if (!cancelled) {
          setError('Invalid token link.');
          setLoading(false);
        }
        return;
      }

      try {
        const data = await fetchTokenById(id);
        if (!cancelled) {
          setToken(data);
          if (data) upsertToken(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(formatQueueError(err, 'Unable to load token details.'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [id, upsertToken]);

  const { status: realtimeStatus, justUpdated } = useRealtimeSync({
    channelName: `token-${id ?? 'none'}`,
    subscriptions: id ? [{ table: 'queue_tokens', filter: `id=eq.${id}` }] : [],
    enabled: Boolean(id),
    onSync: async () => {
      if (!id) return;
      const data = await fetchTokenById(id);
      setToken(data);
      if (data) upsertToken(data);
    },
  });

  const handleCancel = async () => {
    if (!token) return;
    setCancelError(null);
    setCancelling(true);
    try {
      const updated = await cancelCustomerToken(token.id, 'Cancelled by customer');
      const merged: QueueToken = { ...updated, shop: token.shop };
      setToken(merged);
      upsertToken(merged);
      setShowCancelModal(false);
    } catch (err) {
      setCancelError(formatQueueError(err, 'Could not cancel token.'));
    } finally {
      setCancelling(false);
    }
  };

  const canCancel = token?.status === 'waiting' || token?.status === 'called';
  const statusMeta = token ? getTokenStatusMeta(token.status) : null;
  const peopleAhead =
    token?.status === 'serving'
      ? 0
      : token?.queue_position
        ? Math.max(0, token.queue_position - 1)
        : null;

  return (
    <Screen padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Queue Token"
        subtitle={token?.shop?.name ?? 'Live token status'}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(customer)/my-queue'))}
      />

      {loading ? (
        <LoadingState message="Loading your token..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void refreshToken()} />
      ) : !token ? (
        <EmptyState
          icon="ticket-outline"
          title="Token not found"
          message="You may not have permission to view this token."
          actionLabel="Go to My Queue"
          onAction={() => router.replace('/(customer)/my-queue')}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void refreshToken()}
              tintColor={colors.primary}
            />
          }
        >
          <Card style={styles.heroCard}>
            <RealtimeStatusBanner status={realtimeStatus} justUpdated={justUpdated} />
            {statusMeta ? <Badge label={statusMeta.label} tone={statusMeta.tone} /> : null}
            <Text style={styles.tokenLabel}>Your Token Number</Text>
            <Text style={styles.tokenNumber}>{formatTokenNumber(token.token_number)}</Text>
            <Text style={styles.shopName}>{token.shop?.name ?? 'Barber Shop'}</Text>
            <Text style={styles.serviceSummary}>
              {token.service_name_snapshot} · {formatDuration(token.service_duration_snapshot)} ·{' '}
              {formatPrice(token.service_price_snapshot)}
            </Text>

            {token.status === 'waiting' || token.status === 'called' || token.status === 'serving' ? (
              <View style={styles.metricsBox}>
                <View style={styles.metric}>
                  <Text style={styles.metricLabel}>People Ahead</Text>
                  <Text style={styles.metricValue}>
                    {peopleAhead === null ? '—' : String(peopleAhead)}
                  </Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metric}>
                  <Text style={styles.metricLabel}>Estimated Wait</Text>
                  <Text style={styles.metricValue}>
                    {token.status === 'serving'
                      ? 'Now'
                      : formatEstimatedWait(token.estimated_wait_minutes)}
                  </Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metric}>
                  <Text style={styles.metricLabel}>Est. Start</Text>
                  <Text style={styles.metricValue}>
                    {formatClockTime(token.estimated_start_at)}
                  </Text>
                </View>
              </View>
            ) : null}

            <Text style={styles.updatedNote}>
              Last updated {formatClockTime(token.eta_updated_at)} · Estimated wait times are not
              guaranteed.
            </Text>
          </Card>

          <Card style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Ionicons name="notifications-outline" size={18} color={colors.primary} />
              <Text style={styles.infoText}>
                We’ll notify you before your turn arrives. Live updates are active automatically.
              </Text>
            </View>
            <Button
              title="Manage Reminders"
              variant="secondary"
              onPress={() => router.push('/(customer)/notifications')}
            />
          </Card>

          {cancelError ? <AlertBanner variant="error" message={cancelError} /> : null}

          <View style={styles.actions}>
            {token.shop?.phone ? (
              <Button
                title="Call Shop"
                variant="outline"
                onPress={() => void Linking.openURL(`tel:${token.shop?.phone}`)}
                leftIcon={<Ionicons name="call-outline" size={18} color={colors.textPrimary} />}
              />
            ) : null}

            <Button
              title="View My Queue"
              variant="secondary"
              onPress={() => router.replace('/(customer)/my-queue')}
            />

            {canCancel ? (
              <Button
                title="Cancel Token"
                variant="danger"
                onPress={() => setShowCancelModal(true)}
              />
            ) : null}
          </View>
        </ScrollView>
      )}

      <ModalSheet
        visible={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        title="Cancel your token?"
      >
        <Text style={styles.modalText}>
          You will lose your current position in the queue. If you want to rejoin later, a new token
          number will be issued.
        </Text>
        <View style={styles.modalActions}>
          <Button
            title="Keep Token"
            variant="outline"
            onPress={() => setShowCancelModal(false)}
            fullWidth={false}
            style={styles.modalBtn}
          />
          <Button
            title="Yes, Cancel"
            variant="danger"
            loading={cancelling}
            onPress={() => void handleCancel()}
            fullWidth={false}
            style={styles.modalBtn}
          />
        </View>
      </ModalSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  heroCard: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing['2xl'],
  },
  tokenLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  tokenNumber: {
    fontSize: 48,
    lineHeight: 54,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 1,
  },
  shopName: {
    ...typography.heading,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  serviceSummary: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  metricsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    marginTop: spacing.md,
  },
  metric: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricDivider: {
    width: 1,
    height: 30,
    backgroundColor: colors.border,
  },
  metricLabel: {
    ...typography.small,
    color: colors.textSecondary,
  },
  metricValue: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  updatedNote: {
    ...typography.small,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  infoCard: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
    gap: spacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  infoText: {
    ...typography.caption,
    color: colors.textPrimary,
    flex: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
  },
  actions: {
    gap: spacing.sm,
  },
  modalText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  modalBtn: {
    flex: 1,
  },
});
