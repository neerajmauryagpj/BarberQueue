import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Header,
  Input,
  LoadingState,
  RatingBadge,
  Screen,
} from '@/components';
import { getQueueStatusMeta } from '@/features/shops/constants';
import { formatQueueError, searchShops } from '@/features/queue/queueService';
import { formatEstimatedWait } from '@/features/queue/utils';
import { colors, spacing, typography } from '@/theme';
import type { DiscoveredShop } from '@/types/app';

/**
 * Public Barber Shops Directory (accessible without login for discovery & testing).
 * Uses only non-PII RPC data (`search_shops_with_queue_summary`).
 */
export default function PublicShopsDirectoryScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [shops, setShops] = useState<DiscoveredShop[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(async (searchText: string) => {
    try {
      const results = await searchShops(searchText);
      setShops(results);
      setError(null);
    } catch (err) {
      setError(formatQueueError(err, 'Unable to load public barber shops.'));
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
            setError(formatQueueError(err, 'Unable to load public barber shops.'));
            setLoading(false);
          }
        });
    }, query.trim() ? 250 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await runSearch(query);
    setRefreshing(false);
  }, [query, runSearch]);

  return (
    <Screen padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Public Barber Shops"
        subtitle="Browse live wait times without signing in"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
      />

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
        <Input
          placeholder="Search shop name or locality..."
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
          leftAccessory={<Ionicons name="search-outline" size={18} color={colors.textSecondary} />}
          rightAccessory={
            query ? (
              <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setQuery('')}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            ) : undefined
          }
        />

        {loading ? (
          <LoadingState message="Loading public shops..." />
        ) : error ? (
          <Card>
            <ErrorState message={error} onRetry={() => void runSearch(query)} />
          </Card>
        ) : shops.length === 0 ? (
          <Card style={styles.emptyCard}>
            <EmptyState
              icon="storefront-outline"
              title="No published shops found"
              message={
                query.trim()
                  ? 'Try searching a different shop name or locality.'
                  : 'Create a shop from Shop Owner Mode first so it appears on the public directory.'
              }
              actionLabel={query.trim() ? 'Clear Search' : 'Go to Shop Owner Login'}
              onAction={() => {
                if (query.trim()) {
                  setQuery('');
                } else {
                  router.push({ pathname: '/(auth)/login', params: { mode: 'owner' } });
                }
              }}
            />
          </Card>
        ) : (
          <View style={styles.list}>
            {shops.map((shop) => {
              const statusMeta = getQueueStatusMeta(shop.is_open, shop.queue_status);
              return (
                <Card
                  key={shop.id}
                  onPress={() => router.push(`/shop/${shop.id}` as Href)}
                  style={styles.shopCard}
                >
                  <View style={styles.topRow}>
                    <View style={styles.info}>
                      <Text style={styles.shopName}>{shop.name}</Text>
                      <View style={styles.localityRow}>
                        <Ionicons name="location-outline" size={14} color={colors.textSecondary} />
                        <Text style={styles.locality}>{shop.locality}</Text>
                      </View>
                    </View>
                    <Badge label={statusMeta.label} tone={statusMeta.tone} />
                  </View>

                  <View style={styles.metricsRow}>
                    <View style={styles.metric}>
                      <Ionicons name="people-outline" size={16} color={colors.textSecondary} />
                      <Text style={styles.metricText}>{shop.waiting_count} waiting</Text>
                    </View>
                    <View style={styles.metric}>
                      <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
                      <Text style={styles.metricText}>
                        {shop.is_open && shop.queue_status === 'active'
                          ? formatEstimatedWait(shop.estimated_wait_minutes)
                          : 'Unavailable'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.footer}>
                    <View style={styles.footerLeft}>
                      <RatingBadge rating={shop.avg_rating} count={shop.review_count ?? 0} />
                      <Text style={styles.servicesText}>
                        {shop.active_services_count} service
                        {shop.active_services_count === 1 ? '' : 's'}
                      </Text>
                    </View>
                    <Text style={styles.openLink}>Open →</Text>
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
  emptyCard: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 280,
  },
  list: {
    gap: spacing.md,
  },
  shopCard: {
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  info: {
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
  locality: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  metric: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  metricText: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  footer: {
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
  servicesText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  openLink: {
    ...typography.label,
    color: colors.primary,
  },
});
