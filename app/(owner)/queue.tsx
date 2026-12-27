import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Header,
  LoadingState,
  RealtimeStatusBanner,
  Screen,
} from '@/components';
import { useRealtimeSync } from '@/features/realtime/useRealtimeSync';
import { recalculateQueueEta } from '@/features/owner/ownerQueueService';
import { formatQueueError } from '@/features/queue/queueService';
import { getQueueStatusMeta } from '@/features/shops/constants';
import { formatClockTime, formatTokenNumber, getTokenStatusMeta } from '@/features/queue/utils';
import { TokenActionSheet } from '@/features/owner/components/TokenActionSheet';
import { useAuthStore } from '@/store/useAuthStore';
import { useShopStore } from '@/store/useShopStore';
import { useOwnerQueueStore } from '@/store/useOwnerQueueStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { QueueToken } from '@/types/app';

export default function OwnerQueueScreen() {
  const router = useRouter();
  const userId = useAuthStore((state) => state.user?.id);
  const shop = useShopStore((state) => state.shop);
  const shopId = shop?.id;
  const loadOwnerShop = useShopStore((state) => state.loadOwnerShop);
  const tokens = useOwnerQueueStore((state) => state.tokens);
  const barbers = useOwnerQueueStore((state) => state.barbers);
  const loading = useOwnerQueueStore((state) => state.loading);
  const error = useOwnerQueueStore((state) => state.error);
  const loadAll = useOwnerQueueStore((state) => state.loadAll);

  const [refreshing, setRefreshing] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [etaError, setEtaError] = useState<string | null>(null);
  const [selectedToken, setSelectedToken] = useState<QueueToken | null>(null);
  const [showSkipped, setShowSkipped] = useState(false);
  const [showFinished, setShowFinished] = useState(false);

  const { status: realtimeStatus, justUpdated } = useRealtimeSync({
    channelName: `owner-queue-${shopId ?? 'none'}`,
    subscriptions: shopId
      ? [
          { table: 'queue_tokens', filter: `shop_id=eq.${shopId}` },
          { table: 'shops', filter: `id=eq.${shopId}` },
        ]
      : [],
    enabled: Boolean(shopId),
    onSync: async () => {
      if (shopId) await loadAll(shopId);
    },
  });

  const handleRecalculateEta = async () => {
    if (!shopId) return;
    setEtaError(null);
    setRecalculating(true);
    try {
      await recalculateQueueEta(shopId);
      await loadAll(shopId);
    } catch (err) {
      setEtaError(formatQueueError(err, 'Could not recalculate ETA.'));
    } finally {
      setRecalculating(false);
    }
  };

  useEffect(() => {
    if (userId && !shop) {
      void loadOwnerShop(userId);
    }
  }, [loadOwnerShop, shop, userId]);

  useEffect(() => {
    if (shopId) {
      void loadAll(shopId);
    }
  }, [loadAll, shopId]);

  const onRefresh = useCallback(async () => {
    if (!shopId) return;
    setRefreshing(true);
    await loadAll(shopId);
    setRefreshing(false);
  }, [loadAll, shopId]);

  const barberMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of barbers) {
      map.set(b.id, b.display_name);
    }
    return map;
  }, [barbers]);

  const servingTokens = useMemo(
    () => tokens.filter((t) => t.status === 'serving'),
    [tokens],
  );
  const waitingTokens = useMemo(
    () =>
      tokens
        .filter((t) => t.status === 'called' || t.status === 'waiting')
        .sort((a, b) => (a.queue_position ?? 9999) - (b.queue_position ?? 9999)),
    [tokens],
  );
  const skippedTokens = useMemo(
    () => tokens.filter((t) => t.status === 'skipped'),
    [tokens],
  );
  const finishedTokens = useMemo(
    () =>
      tokens
        .filter(
          (t) => t.status === 'completed' || t.status === 'cancelled' || t.status === 'no_show',
        )
        .reverse(),
    [tokens],
  );

  const renderTokenCard = (token: QueueToken) => {
    const meta = getTokenStatusMeta(token.status);
    const assignedName = token.barber_id ? barberMap.get(token.barber_id) : undefined;

    return (
      <Card
        key={token.id}
        onPress={() => setSelectedToken(token)}
        style={styles.tokenCard}
      >
        <View style={styles.tokenTop}>
          <View style={styles.tokenBadge}>
            <Text style={styles.tokenNum}>{formatTokenNumber(token.token_number)}</Text>
          </View>
          <View style={styles.tokenMain}>
            <Text style={styles.customerName}>{token.customer_name}</Text>
            <Text style={styles.serviceText}>
              {token.service_name_snapshot} · {token.service_duration_snapshot} min
            </Text>
          </View>
          <Badge label={meta.label} tone={meta.tone} />
        </View>

        <View style={styles.tokenFooter}>
          <Text style={styles.metaText}>
            {token.source === 'walk_in' ? 'Walk-in' : 'Online'} · Joined{' '}
            {formatClockTime(token.joined_at)}
            {assignedName ? ` · ${assignedName}` : ''}
          </Text>
          {token.estimated_start_at &&
          (token.status === 'waiting' || token.status === 'called') ? (
            <Text style={styles.estText}>Est. {formatClockTime(token.estimated_start_at)}</Text>
          ) : null}
        </View>
      </Card>
    );
  };

  const statusMeta = shop ? getQueueStatusMeta(shop.is_open, shop.queue_status) : null;

  return (
    <Screen padded={false} edges={['top', 'left', 'right']}>
      <Header
        title="Live Queue"
        subtitle={shop ? statusMeta?.label : 'Online & walk-in tokens'}
        rightAction={
          shop ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add walk-in customer"
              hitSlop={8}
              onPress={() => router.push('/(owner)/add-walk-in')}
              style={styles.addBtn}
            >
              <Ionicons name="person-add-outline" size={18} color={colors.textOnPrimary} />
            </Pressable>
          ) : undefined
        }
      />

      {!shop ? (
        <EmptyState
          icon="storefront-outline"
          title="Set up your shop first"
          message="Complete shop setup to start managing online and walk-in tokens."
          actionLabel="Start Shop Setup"
          onAction={() => router.push('/(owner)/onboarding')}
        />
      ) : loading && tokens.length === 0 ? (
        <LoadingState message="Loading live queue..." />
      ) : error && tokens.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadAll(shop.id)} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void onRefresh()}
              tintColor={colors.primary}
            />
          }
        >
          <View style={styles.liveRow}>
            <RealtimeStatusBanner status={realtimeStatus} justUpdated={justUpdated} />
            <Pressable
              accessibilityRole="button"
              disabled={recalculating}
              hitSlop={8}
              onPress={() => void handleRecalculateEta()}
            >
              <Text style={styles.recalcLink}>
                {recalculating ? 'Updating ETA...' : 'Recalculate ETA'}
              </Text>
            </Pressable>
          </View>
          {etaError ? <Text style={styles.etaError}>{etaError}</Text> : null}

          <View style={styles.quickRow}>
            <Button
              title="Add Walk-in"
              onPress={() => router.push('/(owner)/add-walk-in')}
              leftIcon={<Ionicons name="person-add-outline" size={18} color={colors.textOnPrimary} />}
              fullWidth={false}
              style={styles.flexBtn}
            />
            <Button
              title="Barbers"
              variant="outline"
              onPress={() => router.push('/(owner)/barbers')}
              leftIcon={<Ionicons name="people-outline" size={18} color={colors.textPrimary} />}
              fullWidth={false}
              style={styles.flexBtn}
            />
          </View>

          <Text style={styles.groupTitle}>Currently Serving ({servingTokens.length})</Text>
          {servingTokens.length === 0 ? (
            <Card style={styles.emptyGroup}>
              <Text style={styles.emptyGroupText}>No token is currently being served.</Text>
            </Card>
          ) : (
            servingTokens.map(renderTokenCard)
          )}

          <Text style={styles.groupTitle}>Waiting ({waitingTokens.length})</Text>
          {waitingTokens.length === 0 ? (
            <Card style={styles.emptyGroup}>
              <Text style={styles.emptyGroupText}>
                No waiting customers right now. Add a walk-in or wait for online bookings.
              </Text>
            </Card>
          ) : (
            waitingTokens.map(renderTokenCard)
          )}

          <Pressable
            accessibilityRole="button"
            onPress={() => setShowSkipped((prev) => !prev)}
            style={styles.collapseHeader}
          >
            <Text style={styles.groupTitle}>Skipped ({skippedTokens.length})</Text>
            <Ionicons
              name={showSkipped ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={colors.textSecondary}
            />
          </Pressable>
          {showSkipped
            ? skippedTokens.length === 0
              ? (
                <Card style={styles.emptyGroup}>
                  <Text style={styles.emptyGroupText}>No skipped tokens.</Text>
                </Card>
              )
              : skippedTokens.map(renderTokenCard)
            : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => setShowFinished((prev) => !prev)}
            style={styles.collapseHeader}
          >
            <Text style={styles.groupTitle}>
              Completed & Cancelled ({finishedTokens.length})
            </Text>
            <Ionicons
              name={showFinished ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={colors.textSecondary}
            />
          </Pressable>
          {showFinished
            ? finishedTokens.length === 0
              ? (
                <Card style={styles.emptyGroup}>
                  <Text style={styles.emptyGroupText}>No finished tokens today.</Text>
                </Card>
              )
              : finishedTokens.map(renderTokenCard)
            : null}
        </ScrollView>
      )}

      <TokenActionSheet
        token={selectedToken}
        barbers={barbers}
        onClose={() => setSelectedToken(null)}
        onUpdated={async () => {
          if (shop?.id) {
            await loadAll(shop.id);
          }
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: spacing.xl,
    gap: spacing.md,
    flexGrow: 1,
  },
  quickRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  recalcLink: {
    ...typography.small,
    color: colors.primary,
    fontWeight: '600',
  },
  etaError: {
    ...typography.caption,
    color: colors.danger,
  },
  flexBtn: {
    flex: 1,
  },
  groupTitle: {
    ...typography.heading,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  collapseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  emptyGroup: {
    backgroundColor: colors.surfaceMuted,
  },
  emptyGroupText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  tokenCard: {
    gap: spacing.sm,
  },
  tokenTop: {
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
  tokenNum: {
    ...typography.subtitle,
    color: colors.primary,
  },
  tokenMain: {
    flex: 1,
    gap: 2,
  },
  customerName: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  serviceText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  tokenFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
  },
  metaText: {
    ...typography.small,
    color: colors.textSecondary,
    flex: 1,
  },
  estText: {
    ...typography.small,
    color: colors.primary,
    fontWeight: '600',
  },
});
