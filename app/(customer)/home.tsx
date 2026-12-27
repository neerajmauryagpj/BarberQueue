import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  RatingBadge,
  Screen,
} from '@/components';
import { getQueueStatusMeta } from '@/features/shops/constants';
import { formatQueueError, searchShops } from '@/features/queue/queueService';
import { formatEstimatedWait, formatTokenNumber } from '@/features/queue/utils';
import { useAuthStore } from '@/store/useAuthStore';
import { useCustomerQueueStore } from '@/store/useCustomerQueueStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { DiscoveredShop } from '@/types/app';

export default function CustomerHomeScreen() {
  const router = useRouter();
  const profile = useAuthStore((state) => state.profile);
  const userId = useAuthStore((state) => state.user?.id);
  const activeTokens = useCustomerQueueStore((state) => state.activeTokens);
  const loadActiveTokens = useCustomerQueueStore((state) => state.loadActiveTokens);

  const [query, setQuery] = useState('');
  const [shops, setShops] = useState<DiscoveredShop[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const firstName = profile?.full_name?.trim().split(' ')[0] || 'there';

  const runSearch = useCallback(async (searchText: string) => {
    try {
      const results = await searchShops(searchText);
      setShops(results);
      setError(null);
    } catch (err) {
      setError(formatQueueError(err, 'Unable to load barber shops.'));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchShops(query)
        .then((results) => {
          if (!cancelled) {
            setShops(results);
            setError(null);
            setLoading(false);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(formatQueueError(err, 'Unable to load barber shops.'));
            setLoading(false);
          }
        });
    }, query.trim() ? 300 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    if (userId) {
      void loadActiveTokens(userId);
    }
  }, [loadActiveTokens, userId]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      runSearch(query),
      userId ? loadActiveTokens(userId) : Promise.resolve([]),
    ]);
    setRefreshing(false);
  }, [loadActiveTokens, query, runSearch, userId]);

  const leadToken = activeTokens[0] ?? null;

  return (
    <Screen padded={false} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.greeting}>Hi, {firstName}</Text>
            <Text style={styles.subtitle}>Join a queue before you leave home.</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Notifications and reminders"
              hitSlop={8}
              onPress={() => router.push('/(customer)/notifications')}
              style={styles.qrButton}
            >
              <Ionicons name="notifications-outline" size={22} color={colors.primary} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Scan shop QR code"
              hitSlop={8}
              onPress={() => router.push('/(customer)/scan-qr')}
              style={styles.qrButton}
            >
              <Ionicons name="qr-code-outline" size={22} color={colors.primary} />
            </Pressable>
          </View>
        </View>

        {leadToken ? (
          <Card
            onPress={() => router.push({ pathname: '/token/[id]', params: { id: leadToken.id } })}
            style={styles.activeBanner}
          >
            <View style={styles.activeTop}>
              <View style={styles.activeTokenCircle}>
                <Text style={styles.activeTokenNum}>
                  {formatTokenNumber(leadToken.token_number)}
                </Text>
              </View>
              <View style={styles.activeInfo}>
                <Text style={styles.activeTitle}>
                  Active Token · {leadToken.shop?.name ?? 'Barber Shop'}
                </Text>
                <Text style={styles.activeMeta}>
                  {leadToken.status === 'serving'
                    ? 'You are being served now'
                    : leadToken.queue_position
                      ? `${Math.max(0, leadToken.queue_position - 1)} ahead · ${formatEstimatedWait(leadToken.estimated_wait_minutes)}`
                      : formatEstimatedWait(leadToken.estimated_wait_minutes)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.primary} />
            </View>
          </Card>
        ) : null}

        <View style={styles.searchRow}>
          <Input
            placeholder="Search shop name or locality..."
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
            containerStyle={styles.searchInput}
            leftAccessory={<Ionicons name="search-outline" size={18} color={colors.textSecondary} />}
            rightAccessory={
              query ? (
                <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setQuery('')}>
                  <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                </Pressable>
              ) : undefined
            }
          />
        </View>

        <Button
          title="Scan Shop QR Code"
          variant="secondary"
          onPress={() => router.push('/(customer)/scan-qr')}
          leftIcon={<Ionicons name="qr-code-outline" size={18} color={colors.primary} />}
        />

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {query.trim() ? 'Search Results' : 'Available Barber Shops'}
          </Text>
          {!loading && !error ? <Text style={styles.countText}>{shops.length}</Text> : null}
        </View>

        {loading ? (
          <LoadingState message="Finding barber shops..." />
        ) : error ? (
          <Card>
            <ErrorState message={error} onRetry={() => void runSearch(query)} />
          </Card>
        ) : shops.length === 0 ? (
          <Card style={styles.emptyCard}>
            <EmptyState
              icon="storefront-outline"
              title="No shops found."
              message="Search another locality or scan a shop QR code."
              actionLabel={query.trim() ? 'Clear Search' : 'Scan Shop QR'}
              onAction={() => {
                if (query.trim()) {
                  setQuery('');
                } else {
                  router.push('/(customer)/scan-qr');
                }
              }}
            />
          </Card>
        ) : (
          <View style={styles.shopList}>
            {shops.map((shop) => {
              const statusMeta = getQueueStatusMeta(shop.is_open, shop.queue_status);
              return (
                <Card
                  key={shop.id}
                  onPress={() => router.push(`/shop/${shop.id}` as Href)}
                  style={styles.shopCard}
                >
                  <View style={styles.shopTop}>
                    <View style={styles.shopInfo}>
                      <Text style={styles.shopName}>{shop.name}</Text>
                      <View style={styles.localityRow}>
                        <Ionicons name="location-outline" size={14} color={colors.textSecondary} />
                        <Text style={styles.localityText}>{shop.locality}</Text>
                      </View>
                    </View>
                    <Badge label={statusMeta.label} tone={statusMeta.tone} />
                  </View>

                  <View style={styles.metricsRow}>
                    <View style={styles.metricItem}>
                      <Ionicons name="people-outline" size={16} color={colors.textSecondary} />
                      <Text style={styles.metricText}>
                        {shop.waiting_count} waiting
                      </Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
                      <Text style={styles.metricText}>
                        {shop.is_open && shop.queue_status === 'active'
                          ? formatEstimatedWait(shop.estimated_wait_minutes)
                          : 'Unavailable'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.cardFooter}>
                    <View style={styles.footerLeft}>
                      <RatingBadge rating={shop.avg_rating} count={shop.review_count ?? 0} />
                      <Text style={styles.servicesCount}>
                        {shop.active_services_count} service
                        {shop.active_services_count === 1 ? '' : 's'}
                      </Text>
                    </View>
                    <Text style={styles.viewShopLink}>View Shop →</Text>
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.xl,
    gap: spacing.md,
    flexGrow: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  greeting: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  qrButton: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  activeBanner: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
  },
  activeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  activeTokenCircle: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  activeTokenNum: {
    ...typography.subtitle,
    color: colors.textOnPrimary,
  },
  activeInfo: {
    flex: 1,
    gap: 2,
  },
  activeTitle: {
    ...typography.label,
    color: colors.textPrimary,
  },
  activeMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  searchRow: {
    marginTop: spacing.xs,
  },
  searchInput: {
    width: '100%',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  countText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  emptyCard: {
    minHeight: 240,
    justifyContent: 'center',
  },
  shopList: {
    gap: spacing.md,
  },
  shopCard: {
    gap: spacing.md,
  },
  shopTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  shopInfo: {
    flex: 1,
    gap: 4,
  },
  shopName: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  localityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  localityText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  metricItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  metricText: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  servicesCount: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  viewShopLink: {
    ...typography.label,
    color: colors.primary,
  },
});
