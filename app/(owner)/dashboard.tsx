import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  Header,
  LoadingState,
  RealtimeStatusBanner,
  Screen,
  StatTile,
} from '@/components';
import { useRealtimeSync } from '@/features/realtime/useRealtimeSync';
import { getQueueStatusMeta } from '@/features/shops/constants';
import { formatShopError } from '@/features/shops/shopService';
import { closeQueue, pauseQueue, resumeQueue } from '@/features/owner/ownerQueueService';
import { formatTokenNumber } from '@/features/queue/utils';
import { useAuthStore } from '@/store/useAuthStore';
import { useShopStore } from '@/store/useShopStore';
import { useOwnerQueueStore } from '@/store/useOwnerQueueStore';
import { colors, radius, spacing, typography } from '@/theme';

export default function OwnerDashboardScreen() {
  const router = useRouter();
  const profile = useAuthStore((state) => state.profile);
  const userId = useAuthStore((state) => state.user?.id);
  const shop = useShopStore((state) => state.shop);
  const shopId = shop?.id;
  const services = useShopStore((state) => state.services);
  const loading = useShopStore((state) => state.loading);
  const storeError = useShopStore((state) => state.error);
  const loadOwnerShop = useShopStore((state) => state.loadOwnerShop);
  const setShop = useShopStore((state) => state.setShop);
  const summary = useOwnerQueueStore((state) => state.summary);
  const tokens = useOwnerQueueStore((state) => state.tokens);
  const loadQueueAll = useOwnerQueueStore((state) => state.loadAll);

  const [refreshing, setRefreshing] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const firstName = profile?.full_name?.trim().split(' ')[0] || 'Owner';

  const { status: realtimeStatus, justUpdated } = useRealtimeSync({
    channelName: `owner-dashboard-${shopId ?? 'none'}`,
    subscriptions: shopId
      ? [
        { table: 'queue_tokens', filter: `shop_id=eq.${shopId}` },
        { table: 'shops', filter: `id=eq.${shopId}` },
      ]
      : [],
    enabled: Boolean(shopId),
    onSync: async () => {
      if (shopId) await loadQueueAll(shopId);
    },
  });

  useEffect(() => {
    if (userId) {
      void loadOwnerShop(userId);
    }
  }, [loadOwnerShop, userId]);

  useEffect(() => {
    if (shopId) {
      void loadQueueAll(shopId);
    }
  }, [loadQueueAll, shopId]);

  const onRefresh = useCallback(async () => {
    if (!userId) return;
    setRefreshing(true);
    setStatusError(null);
    const loadedShop = await loadOwnerShop(userId, true);
    if (loadedShop?.id) {
      await loadQueueAll(loadedShop.id);
    }
    setRefreshing(false);
  }, [loadOwnerShop, loadQueueAll, userId]);

  const handleQueueAction = async (action: 'resume' | 'pause' | 'close') => {
    if (!shop) return;
    setStatusError(null);
    setUpdatingStatus(true);
    try {
      const updated =
        action === 'resume'
          ? await resumeQueue(shop.id)
          : action === 'pause'
            ? await pauseQueue(shop.id)
            : await closeQueue(shop.id);
      setShop(updated);
      await loadQueueAll(shop.id);
    } catch (error) {
      setStatusError(formatShopError(error, 'Unable to update queue status.'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const activeServicesCount = services.filter((s) => s.is_active).length;
  const currentServing = tokens.find((t) => t.status === 'serving') ?? null;
  const nextWaiting = tokens
    .filter((t) => t.status === 'called' || t.status === 'waiting')
    .sort((a, b) => (a.queue_position ?? 9999) - (b.queue_position ?? 9999))
    .slice(0, 3);

  return (
    <Screen padded={false} edges={['top', 'left', 'right']}>
      <Header
        title={`Welcome, ${firstName}`}
        subtitle={
          shop ? `${shop.name} · ${shop.locality}` : 'Set up your barber shop to get started.'
        }
      />

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.header}>
          <View style={styles.badgeRow}>
            <Badge label="Shop Owner Mode" tone="primary" />
            {shop ? (
              <Badge
                label={getQueueStatusMeta(shop.is_open, shop.queue_status).label}
                tone={getQueueStatusMeta(shop.is_open, shop.queue_status).tone}
              />
            ) : null}
          </View>
          {shop ? (
            <RealtimeStatusBanner status={realtimeStatus} justUpdated={justUpdated} />
          ) : null}
        </View>

        {loading && !shop ? (
          <LoadingState message="Loading your shop..." />
        ) : storeError ? (
          <Card>
            <EmptyState
              icon="alert-circle-outline"
              title="Could not load shop"
              message={storeError}
              actionLabel="Retry"
              onAction={() => userId && void loadOwnerShop(userId, true)}
            />
          </Card>
        ) : !shop ? (
          <Card style={styles.setupCard}>
            <EmptyState
              icon="storefront-outline"
              title="Create your barber shop"
              message="Add your shop details, opening hours, first service, and generate a scannable QR code in 3 quick steps."
              actionLabel="Start Shop Setup"
              onAction={() => router.push('/(owner)/onboarding')}
            />
          </Card>
        ) : (
          <>
            {activeServicesCount === 0 ? (
              <AlertBanner
                variant="warning"
                message="Add at least one active service before opening your queue."
              />
            ) : null}

            {statusError ? <AlertBanner variant="error" message={statusError} /> : null}

            <View style={styles.kpiGrid}>
              <StatTile
                label="Waiting Now"
                value={summary?.waiting_count ?? 0}
                icon="time-outline"
                tint="warning"
              />
              <StatTile
                label="Serving"
                value={summary?.serving_count ?? 0}
                icon="cut-outline"
                tint="primary"
              />
            </View>
            <View style={styles.kpiGrid}>
              <StatTile
                label="Completed Today"
                value={summary?.completed_today ?? 0}
                icon="checkmark-circle-outline"
                tint="success"
              />
              <StatTile
                label="Total Today"
                value={summary?.total_today ?? 0}
                icon="people-outline"
                tint="neutral"
              />
            </View>

            {shop.auto_open_from_hours ? (
              <AlertBanner
                variant="info"
                icon="calendar-outline"
                message={`Auto-open/close from business hours is enabled (${shop.timezone}).`}
              />
            ) : null}

            <View style={styles.primaryActions}>
              <Button
                title="Open Live Queue"
                onPress={() => router.push('/(owner)/queue')}
                leftIcon={<Ionicons name="list-outline" size={18} color={colors.textOnPrimary} />}
              />
              <Button
                title="Add Walk-in"
                variant="secondary"
                onPress={() => router.push('/(owner)/add-walk-in')}
                leftIcon={<Ionicons name="person-add-outline" size={18} color={colors.primary} />}
              />
            </View>

            <Card style={styles.controlsCard}>
              <Text style={styles.sectionTitle}>Queue Controls</Text>
              <View style={styles.controlButtons}>
                {shop.is_open && shop.queue_status === 'active' ? (
                  <>
                    <Button
                      title="Pause Queue"
                      variant="secondary"
                      loading={updatingStatus}
                      onPress={() => void handleQueueAction('pause')}
                      fullWidth={false}
                      style={styles.flexBtn}
                    />
                    <Button
                      title="Close Queue"
                      variant="outline"
                      loading={updatingStatus}
                      onPress={() => void handleQueueAction('close')}
                      fullWidth={false}
                      style={styles.flexBtn}
                    />
                  </>
                ) : (
                  <>
                    <Button
                      title={shop.queue_status === 'paused' ? 'Resume Queue' : 'Open Queue'}
                      loading={updatingStatus}
                      onPress={() => void handleQueueAction('resume')}
                      fullWidth={false}
                      style={styles.flexBtn}
                    />
                    {shop.is_open ? (
                      <Button
                        title="Close Queue"
                        variant="outline"
                        loading={updatingStatus}
                        onPress={() => void handleQueueAction('close')}
                        fullWidth={false}
                        style={styles.flexBtn}
                      />
                    ) : null}
                  </>
                )}
              </View>
            </Card>

            <Card style={styles.snapshotCard}>
              <Text style={styles.sectionTitle}>Live Snapshot</Text>
              <Text style={styles.snapshotLine}>
                Now Serving:{' '}
                <Text style={styles.boldText}>
                  {currentServing
                    ? `${formatTokenNumber(currentServing.token_number)} · ${currentServing.customer_name}`
                    : 'None'}
                </Text>
              </Text>
              {nextWaiting.length > 0 ? (
                <View style={styles.nextList}>
                  <Text style={styles.nextLabel}>Next Up:</Text>
                  {nextWaiting.map((t) => (
                    <Text key={t.id} style={styles.nextItem}>
                      {formatTokenNumber(t.token_number)} · {t.customer_name} (
                      {t.source === 'walk_in' ? 'Walk-in' : 'Online'})
                    </Text>
                  ))}
                </View>
              ) : (
                <Text style={styles.snapshotLine}>No customers waiting right now.</Text>
              )}
            </Card>

            <Card style={styles.actionsCard}>
              <Text style={styles.sectionTitle}>Shop Shortcuts</Text>
              <Button
                title={`Manage Barbers (${summary?.available_barbers ?? 0}/${summary?.total_barbers ?? 0} available)`}
                variant="outline"
                onPress={() => router.push('/(owner)/barbers')}
                leftIcon={<Ionicons name="people-outline" size={18} color={colors.textPrimary} />}
              />
              <Button
                title="Manage Services"
                variant="outline"
                onPress={() => router.push('/(owner)/services')}
                leftIcon={<Ionicons name="cut-outline" size={18} color={colors.textPrimary} />}
              />
              <Button
                title="Show Shop QR Code"
                variant="outline"
                onPress={() => router.push('/(owner)/shop-qr')}
                leftIcon={<Ionicons name="qr-code-outline" size={18} color={colors.textPrimary} />}
              />
              <Button
                title="View Reports"
                variant="outline"
                onPress={() => router.push('/(owner)/reports')}
                leftIcon={<Ionicons name="bar-chart-outline" size={18} color={colors.textPrimary} />}
              />
              <Button
                title="Preview Public Shop Page"
                variant="ghost"
                onPress={() => router.push(`/shop/${shop.id}` as Href)}
              />
            </Card>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.xl,
    gap: spacing.lg,
    flexGrow: 1,
  },
  header: {
    gap: spacing.xs,
  },
  greeting: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  setupCard: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 300,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.warningBorder,
  },
  warningText: {
    ...typography.caption,
    color: colors.warning,
    flex: 1,
    fontWeight: '600',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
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
  kpiGrid: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  autoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  autoNoteText: {
    ...typography.small,
    color: colors.primary,
    flex: 1,
  },
  primaryActions: {
    gap: spacing.sm,
  },
  controlsCard: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  controlButtons: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flexBtn: {
    flex: 1,
  },
  snapshotCard: {
    gap: spacing.sm,
  },
  snapshotLine: {
    ...typography.body,
    color: colors.textSecondary,
  },
  boldText: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  nextList: {
    gap: 4,
    marginTop: spacing.xs,
  },
  nextLabel: {
    ...typography.label,
    color: colors.textPrimary,
  },
  nextItem: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  actionsCard: {
    gap: spacing.sm,
  },
});
