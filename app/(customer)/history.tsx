import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Header,
  Input,
  LoadingState,
  ModalSheet,
  RatingBadge,
  Screen,
  StarRatingInput,
} from '@/components';
import { formatPrice } from '@/features/shops/constants';
import { fetchCustomerReviews, formatShopError, submitCustomerReview } from '@/features/shops/shopService';
import { fetchCustomerHistory, formatQueueError } from '@/features/queue/queueService';
import { formatTokenNumber, getTokenStatusMeta } from '@/features/queue/utils';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { CustomerReview, QueueToken } from '@/types/app';

type HistoryFilter = 'all' | 'completed' | 'cancelled';

function computeMinutesBetween(startIso: string | null, endIso: string | null): number | null {
  if (!startIso || !endIso) return null;
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.round((end - start) / 60000);
}

function formatVisitDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function CustomerHistoryScreen() {
  const router = useRouter();
  const userId = useAuthStore((state) => state.user?.id);

  const [tokens, setTokens] = useState<QueueToken[]>([]);
  const [reviewsByToken, setReviewsByToken] = useState<Record<string, CustomerReview>>({});
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Review modal state
  const [reviewToken, setReviewToken] = useState<QueueToken | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const mapReviews = (list: CustomerReview[]) => {
    const map: Record<string, CustomerReview> = {};
    for (const r of list) {
      map[r.token_id] = r;
    }
    return map;
  };

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!userId) {
        if (!cancelled) setLoading(false);
        return;
      }

      try {
        const [rows, reviews] = await Promise.all([
          fetchCustomerHistory(userId),
          fetchCustomerReviews(userId),
        ]);
        if (!cancelled) {
          setTokens(rows);
          setReviewsByToken(mapReviews(reviews));
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(formatQueueError(err, 'Unable to load queue history.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const onRefresh = useCallback(async () => {
    if (!userId) return;
    setRefreshing(true);
    try {
      const [rows, reviews] = await Promise.all([
        fetchCustomerHistory(userId),
        fetchCustomerReviews(userId),
      ]);
      setTokens(rows);
      setReviewsByToken(mapReviews(reviews));
      setError(null);
    } catch (err) {
      setError(formatQueueError(err));
    } finally {
      setRefreshing(false);
    }
  }, [userId]);

  const openReviewModal = (token: QueueToken) => {
    const existing = reviewsByToken[token.id];
    setRating(existing?.rating ?? 5);
    setComment(existing?.comment ?? '');
    setReviewError(null);
    setReviewToken(token);
  };

  const handleSubmitReview = async () => {
    if (!reviewToken) return;
    setSubmittingReview(true);
    setReviewError(null);
    try {
      const saved = await submitCustomerReview({
        tokenId: reviewToken.id,
        rating,
        comment,
      });
      setReviewsByToken((prev) => ({ ...prev, [saved.token_id]: saved }));
      setReviewToken(null);
    } catch (err) {
      setReviewError(formatShopError(err, 'Could not submit rating.'));
    } finally {
      setSubmittingReview(false);
    }
  };

  const filteredTokens = useMemo(() => {
    if (filter === 'completed') return tokens.filter((t) => t.status === 'completed');
    if (filter === 'cancelled') {
      return tokens.filter(
        (t) => t.status === 'cancelled' || t.status === 'skipped' || t.status === 'no_show',
      );
    }
    return tokens;
  }, [filter, tokens]);

  return (
    <Screen padded={false} edges={['top', 'left', 'right']}>
      <Header title="History" subtitle="Past queue visits & ratings" />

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
        <View style={styles.filterRow}>
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'completed', label: 'Completed' },
              { key: 'cancelled', label: 'Cancelled / Missed' },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(item.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {loading ? (
          <LoadingState message="Loading your history..." />
        ) : error ? (
          <Card>
            <ErrorState message={error} onRetry={() => void onRefresh()} />
          </Card>
        ) : filteredTokens.length === 0 ? (
          <Card style={styles.emptyCard}>
            <EmptyState
              icon="time-outline"
              title="No past visits found"
              message={
                filter === 'all'
                  ? 'Completed and cancelled tokens will appear here with shop details.'
                  : `No ${filter} tokens in your history yet.`
              }
              actionLabel={filter === 'all' ? 'Browse Shops' : 'Show All'}
              onAction={() => {
                if (filter === 'all') {
                  router.push('/(customer)/home');
                } else {
                  setFilter('all');
                }
              }}
            />
          </Card>
        ) : (
          filteredTokens.map((token) => {
            const meta = getTokenStatusMeta(token.status);
            const actualWait = computeMinutesBetween(token.joined_at, token.started_at);
            const actualService = computeMinutesBetween(token.started_at, token.completed_at);
            const existingReview = reviewsByToken[token.id];

            return (
              <Card key={token.id} style={styles.card}>
                <View style={styles.topRow}>
                  <View style={styles.titleBlock}>
                    <Text style={styles.shopName}>{token.shop?.name ?? 'Barber Shop'}</Text>
                    <Text style={styles.dateText}>
                      {formatVisitDate(token.joined_at)} · {formatTokenNumber(token.token_number)}
                    </Text>
                  </View>
                  <Badge label={meta.label} tone={meta.tone} />
                </View>

                <Text style={styles.serviceText}>
                  {token.service_name_snapshot} · {formatPrice(token.service_price_snapshot)}
                </Text>

                {actualWait !== null || actualService !== null || existingReview ? (
                  <View style={styles.metaRow}>
                    {actualWait !== null ? (
                      <Text style={styles.metricText}>Wait: {actualWait} min</Text>
                    ) : null}
                    {actualService !== null ? (
                      <Text style={styles.metricText}>Service: {actualService} min</Text>
                    ) : null}
                    {existingReview ? <RatingBadge rating={existingReview.rating} /> : null}
                  </View>
                ) : null}

                <View style={styles.cardActions}>
                  {token.status === 'completed' ? (
                    <Button
                      title={existingReview ? 'Edit Rating' : 'Rate Visit'}
                      variant="outline"
                      fullWidth={false}
                      style={styles.actionBtn}
                      leftIcon={<Ionicons name="star-outline" size={16} color={colors.star} />}
                      onPress={() => openReviewModal(token)}
                    />
                  ) : null}

                  {token.shop?.id ? (
                    <Button
                      title="Rejoin Queue"
                      variant="secondary"
                      fullWidth={false}
                      style={styles.actionBtn}
                      onPress={() => router.push(`/shop/${token.shop?.id}` as Href)}
                    />
                  ) : null}
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>

      <ModalSheet
        visible={reviewToken !== null}
        onClose={() => setReviewToken(null)}
        title={`Rate ${reviewToken?.shop?.name ?? 'Visit'}`}
      >
        <Text style={styles.modalSub}>
          How was your experience for Token{' '}
          {reviewToken ? formatTokenNumber(reviewToken.token_number) : ''}?
        </Text>
        <StarRatingInput value={rating} onChange={setRating} />
        <Input
          label="Comment (optional)"
          placeholder="Share quick feedback about the service or wait time"
          value={comment}
          onChangeText={setComment}
          multiline
          numberOfLines={3}
          maxLength={500}
          style={styles.commentInput}
          editable={!submittingReview}
        />
        {reviewError ? <Text style={styles.errorText}>{reviewError}</Text> : null}
        <Button
          title="Submit Review"
          loading={submittingReview}
          onPress={() => void handleSubmitReview()}
        />
      </ModalSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
    gap: spacing.md,
    flexGrow: 1,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  filterChip: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  filterChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  filterText: {
    ...typography.small,
    color: colors.textSecondary,
  },
  filterTextActive: {
    color: colors.textOnPrimary,
  },
  emptyCard: {
    flex: 1,
    justifyContent: 'center',
  },
  card: {
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  shopName: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  dateText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  serviceText: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metricText: {
    ...typography.small,
    color: colors.textSecondary,
  },
  cardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  actionBtn: {
    flex: 1,
  },
  modalSub: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  commentInput: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
});
