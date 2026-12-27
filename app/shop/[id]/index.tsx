import React, { useCallback, useEffect, useState } from 'react';
import { Linking, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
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
  RatingBadge,
  RealtimeStatusBanner,
  Screen,
} from '@/components';
import { useRealtimeSync } from '@/features/realtime/useRealtimeSync';
import {
  formatDuration,
  formatPrice,
  formatTime12Hour,
  getQueueStatusMeta,
  getShopShareUrl,
  getTodayWeekdayKey,
  WEEKDAYS,
} from '@/features/shops/constants';
import {
  fetchPublicShop,
  fetchPublicShopServices,
  fetchShopReviews,
  formatShopError,
} from '@/features/shops/shopService';
import { fetchShopQueueSummary } from '@/features/queue/queueService';
import { formatClockTime, formatEstimatedWait, formatTokenNumber } from '@/features/queue/utils';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { PublicShopReview, Shop, ShopQueueSummary, ShopService } from '@/types/app';

export default function PublicShopProfileScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const session = useAuthStore((state) => state.session);

  const [shop, setShop] = useState<Shop | null>(null);
  const [services, setServices] = useState<ShopService[]>([]);
  const [summary, setSummary] = useState<ShopQueueSummary | null>(null);
  const [reviews, setReviews] = useState<PublicShopReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const todayKey = getTodayWeekdayKey();

  const loadShop = useCallback(async () => {
    if (!id) {
      setError('Invalid shop link.');
      setRefreshing(false);
      return;
    }

    setRefreshing(true);
    setError(null);

    try {
      const [shopData, serviceList, queueSummary, reviewList] = await Promise.all([
        fetchPublicShop(id),
        fetchPublicShopServices(id),
        fetchShopQueueSummary(id).catch(() => null),
        fetchShopReviews(id, 10).catch(() => []),
      ]);
      setShop(shopData);
      setServices(serviceList);
      setSummary(queueSummary);
      setReviews(reviewList);
    } catch (err) {
      setError(formatShopError(err, 'Unable to load shop profile.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;

    async function fetchInitial() {
      if (!id) {
        if (!cancelled) {
          setError('Invalid shop link.');
          setLoading(false);
        }
        return;
      }

      try {
        const [shopData, serviceList, queueSummary, reviewList] = await Promise.all([
          fetchPublicShop(id),
          fetchPublicShopServices(id),
          fetchShopQueueSummary(id).catch(() => null),
          fetchShopReviews(id, 10).catch(() => []),
        ]);
        if (!cancelled) {
          setShop(shopData);
          setServices(serviceList);
          setSummary(queueSummary);
          setReviews(reviewList);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(formatShopError(err, 'Unable to load shop profile.'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchInitial();

    return () => {
      cancelled = true;
    };
  }, [id]);

  // Non-PII public subscription: watches only shops.queue_updated_at / status
  const { status: realtimeStatus, justUpdated } = useRealtimeSync({
    channelName: `public-shop-${id ?? 'none'}`,
    subscriptions: id ? [{ table: 'shops', filter: `id=eq.${id}` }] : [],
    enabled: Boolean(id),
    onSync: async () => {
      if (!id) return;
      const [shopData, queueSummary] = await Promise.all([
        fetchPublicShop(id),
        fetchShopQueueSummary(id).catch(() => null),
      ]);
      if (shopData) setShop(shopData);
      if (queueSummary) setSummary(queueSummary);
    },
  });

  const effectiveOpen = summary ? summary.is_open : shop?.is_open ?? false;
  const effectiveStatus = summary ? summary.queue_status : shop?.queue_status ?? 'closed';
  const statusMeta = shop ? getQueueStatusMeta(effectiveOpen, effectiveStatus) : null;

  const unavailableReason = !shop
    ? 'Shop unavailable.'
    : !effectiveOpen || effectiveStatus === 'closed'
      ? 'This shop is currently closed and not accepting queue entries.'
      : effectiveStatus === 'paused'
        ? 'The queue is temporarily paused by the shop owner.'
        : services.length === 0
          ? 'This shop has no active services available right now.'
          : summary?.is_full
            ? 'This queue has reached its maximum capacity right now.'
            : null;

  const handleJoinPress = () => {
    if (!shop || unavailableReason) return;

    if (!session) {
      router.push({ pathname: '/(auth)/login', params: { mode: 'customer' } });
      return;
    }

    router.push(`/shop/${shop.id}/join` as Href);
  };

  return (
    <Screen padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title={shop?.name ?? 'Shop Profile'}
        subtitle={shop?.locality}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
      />

      {loading ? (
        <LoadingState message="Loading shop details..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadShop()} />
      ) : !shop ? (
        <EmptyState
          icon="storefront-outline"
          title="Shop not found"
          message="This shop link may be invalid or no longer published."
          actionLabel="Go Back"
          onAction={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadShop()}
              tintColor={colors.primary}
            />
          }
        >
          <Card style={styles.heroCard}>
            <View style={styles.heroHeader}>
              <View style={styles.shopIcon}>
                <Ionicons name="storefront-outline" size={26} color={colors.primary} />
              </View>
              <View style={styles.heroText}>
                <Text style={styles.shopName}>{shop.name}</Text>
                <Text style={styles.locality}>{shop.locality}</Text>
              </View>
            </View>

            <View style={styles.badgeRow}>
              {statusMeta ? <Badge label={statusMeta.label} tone={statusMeta.tone} /> : null}
              <RatingBadge rating={summary?.avg_rating} count={summary?.review_count ?? 0} />
            </View>
            <RealtimeStatusBanner status={realtimeStatus} justUpdated={justUpdated} />

            {shop.description ? <Text style={styles.description}>{shop.description}</Text> : null}

            <View style={styles.infoRow}>
              <Ionicons name="location-outline" size={18} color={colors.textSecondary} />
              <Text style={styles.infoText}>{shop.address}</Text>
            </View>

            {shop.phone ? (
              <View style={styles.infoRow}>
                <Ionicons name="call-outline" size={18} color={colors.textSecondary} />
                <Text
                  style={styles.linkText}
                  onPress={() => void Linking.openURL(`tel:${shop.phone}`)}
                >
                  {shop.phone}
                </Text>
              </View>
            ) : null}

            {summary ? (
              <View style={styles.queueSummaryBox}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Waiting</Text>
                  <Text style={styles.summaryValue}>{summary.waiting_count}</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Est. Wait</Text>
                  <Text style={styles.summaryValue}>
                    {unavailableReason ? '—' : formatEstimatedWait(summary.estimated_wait_minutes)}
                  </Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Serving</Text>
                  <Text style={styles.summaryValue}>
                    {summary.current_token_number
                      ? formatTokenNumber(summary.current_token_number)
                      : '—'}
                  </Text>
                </View>
              </View>
            ) : null}

            {summary ? (
              <Text style={styles.updatedNote}>
                Queue summary updated {formatClockTime(summary.last_updated_at)} · Estimates are not
                guaranteed.
              </Text>
            ) : null}

            {unavailableReason ? (
              <AlertBanner variant="warning" message={unavailableReason} />
            ) : null}

            <Button
              title={
                unavailableReason
                  ? 'Queue Currently Unavailable'
                  : session
                    ? 'Join Queue'
                    : 'Sign In to Join Queue'
              }
              disabled={Boolean(unavailableReason)}
              onPress={handleJoinPress}
            />

            <Button
              title="Share Shop Link"
              variant="outline"
              onPress={() => {
                void Share.share({
                  title: `${shop.name} — BarberQueue`,
                  message: `Check live wait times at ${shop.name} (${shop.locality}) on BarberQueue:\n${getShopShareUrl(shop.id)}`,
                });
              }}
              leftIcon={<Ionicons name="share-social-outline" size={18} color={colors.textPrimary} />}
            />
          </Card>

          <Card style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Services ({services.length})</Text>
            {services.length === 0 ? (
              <Text style={styles.mutedText}>No active services listed right now.</Text>
            ) : (
              services.map((service, index) => (
                <View
                  key={service.id}
                  style={[styles.serviceRow, index > 0 && styles.serviceDivider]}
                >
                  <View style={styles.serviceLeft}>
                    <Text style={styles.serviceName}>{service.name}</Text>
                    <Text style={styles.serviceMeta}>
                      {formatDuration(service.duration_minutes)}
                    </Text>
                    {service.description ? (
                      <Text style={styles.serviceDesc}>{service.description}</Text>
                    ) : null}
                  </View>
                  <Text style={styles.servicePrice}>{formatPrice(service.price)}</Text>
                </View>
              ))
            )}
          </Card>

          <Card style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Opening Hours</Text>
            {WEEKDAYS.map(({ key, label }) => {
              const day = shop.opening_hours?.[key];
              const isToday = key === todayKey;
              return (
                <View key={key} style={[styles.hoursRow, isToday && styles.todayRow]}>
                  <Text style={[styles.dayLabel, isToday && styles.todayText]}>
                    {label}
                    {isToday ? ' (Today)' : ''}
                  </Text>
                  <Text
                    style={[
                      styles.hoursText,
                      isToday && styles.todayText,
                      !day?.isOpen && styles.closedText,
                    ]}
                  >
                    {day?.isOpen
                      ? `${formatTime12Hour(day.open)} – ${formatTime12Hour(day.close)}`
                      : 'Closed'}
                  </Text>
                </View>
              );
            })}
          </Card>

          <Card style={styles.sectionCard}>
            <View style={styles.reviewsHeader}>
              <Text style={styles.sectionTitle}>Customer Reviews</Text>
              <RatingBadge rating={summary?.avg_rating} count={summary?.review_count ?? 0} />
            </View>
            {reviews.length === 0 ? (
              <Text style={styles.mutedText}>
                No customer reviews yet. Rate your visit from History after your service!
              </Text>
            ) : (
              reviews.map((rev, index) => (
                <View
                  key={rev.id}
                  style={[styles.reviewRow, index > 0 && styles.serviceDivider]}
                >
                  <View style={styles.reviewTop}>
                    <Text style={styles.reviewerName}>{rev.reviewer_name}</Text>
                    <RatingBadge rating={rev.rating} />
                  </View>
                  {rev.comment ? <Text style={styles.reviewComment}>{rev.comment}</Text> : null}
                </View>
              ))
            )}
          </Card>
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  heroCard: {
    gap: spacing.md,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  shopIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: {
    flex: 1,
  },
  shopName: {
    ...typography.title,
    color: colors.textPrimary,
  },
  locality: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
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
  linkText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  queueSummaryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  summaryDivider: {
    width: 1,
    height: 30,
    backgroundColor: colors.border,
  },
  summaryLabel: {
    ...typography.small,
    color: colors.textSecondary,
  },
  summaryValue: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  updatedNote: {
    ...typography.small,
    color: colors.textMuted,
    textAlign: 'center',
  },
  unavailableBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.warningBorder,
  },
  unavailableText: {
    ...typography.caption,
    color: colors.warning,
    flex: 1,
  },
  sectionCard: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  mutedText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  serviceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
  serviceDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  serviceLeft: {
    flex: 1,
    gap: 2,
  },
  serviceName: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  serviceMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  serviceDesc: {
    ...typography.caption,
    color: colors.textMuted,
  },
  servicePrice: {
    ...typography.heading,
    color: colors.primary,
  },
  hoursRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  todayRow: {
    backgroundColor: colors.primarySoft,
  },
  todayText: {
    color: colors.primary,
    fontWeight: '700',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  reviewsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewRow: {
    paddingTop: spacing.sm,
    gap: 4,
  },
  reviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewerName: {
    ...typography.label,
    color: colors.textPrimary,
  },
  reviewComment: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  dayLabel: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  hoursText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  closedText: {
    color: colors.danger,
  },
});
