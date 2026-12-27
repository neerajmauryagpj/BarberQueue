import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Card,
  EmptyState,
  ErrorState,
  Header,
  LoadingState,
  RatingBadge,
  Screen,
  StatTile,
} from '@/components';
import { fetchOwnerReports } from '@/features/owner/ownerQueueService';
import { formatQueueError } from '@/features/queue/queueService';
import { useShopStore } from '@/store/useShopStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { OwnerReport } from '@/types/app';

type RangePreset = 'today' | '7d' | '30d';

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDateRange(preset: RangePreset): { start: string; end: string } {
  const end = new Date();
  const start = new Date();
  if (preset === '7d') {
    start.setDate(end.getDate() - 6);
  } else if (preset === '30d') {
    start.setDate(end.getDate() - 29);
  }
  return { start: toIsoDate(start), end: toIsoDate(end) };
}

export default function OwnerReportsScreen() {
  const router = useRouter();
  const shop = useShopStore((state) => state.shop);
  const shopId = shop?.id;

  const [preset, setPreset] = useState<RangePreset>('7d');
  const [report, setReport] = useState<OwnerReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const range = useMemo(() => getDateRange(preset), [preset]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!shopId) {
        if (!cancelled) setLoading(false);
        return;
      }

      try {
        const data = await fetchOwnerReports(shopId, range.start, range.end);
        if (!cancelled) {
          setReport(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(formatQueueError(err, 'Unable to load reports.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [range.end, range.start, shopId]);

  const onRefresh = useCallback(async () => {
    if (!shopId) return;
    setRefreshing(true);
    try {
      const data = await fetchOwnerReports(shopId, range.start, range.end);
      setReport(data);
      setError(null);
    } catch (err) {
      setError(formatQueueError(err));
    } finally {
      setRefreshing(false);
    }
  }, [range.end, range.start, shopId]);

  const maxDailyTotal = useMemo(() => {
    if (!report || report.daily_breakdown.length === 0) return 1;
    return Math.max(1, ...report.daily_breakdown.map((d) => d.total));
  }, [report]);

  return (
    <Screen padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Shop Reports"
        subtitle={shop?.name ?? 'Queue performance'}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(owner)/dashboard'))}
      />

      {!shopId ? (
        <EmptyState
          icon="bar-chart-outline"
          title="Shop required"
          message="Create your shop first to view daily and historical queue reports."
          actionLabel="Start Shop Setup"
          onAction={() => router.replace('/(owner)/onboarding')}
        />
      ) : (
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
                { key: 'today', label: 'Today' },
                { key: '7d', label: 'Last 7 Days' },
                { key: '30d', label: 'Last 30 Days' },
              ] as const
            ).map((item) => {
              const active = preset === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setLoading(true);
                    setPreset(item.key);
                  }}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.rangeNote}>
            Range: {range.start} to {range.end}
          </Text>

          {loading ? (
            <LoadingState message="Calculating report..." />
          ) : error ? (
            <Card>
              <ErrorState message={error} onRetry={() => void onRefresh()} />
            </Card>
          ) : !report ? (
            <EmptyState
              icon="bar-chart-outline"
              title="No data yet"
              message="Queue metrics will appear as customers join or walk in."
            />
          ) : (
            <>
              <View style={styles.kpiGrid}>
                <StatTile
                  label="Total Customers"
                  value={report.total_customers}
                  icon="people-outline"
                  tint="primary"
                />
                <StatTile
                  label="Completed"
                  value={report.completed_count}
                  icon="checkmark-circle-outline"
                  tint="success"
                />
              </View>

              <View style={styles.kpiGrid}>
                <StatTile
                  label="Cancelled"
                  value={report.cancelled_count}
                  icon="close-circle-outline"
                  tint="danger"
                />
                <StatTile
                  label="Skipped / No-Show"
                  value={report.skipped_count + report.no_show_count}
                  icon="alert-circle-outline"
                  tint="warning"
                />
              </View>

              <Card style={styles.section}>
                <View style={styles.ratingHeader}>
                  <Text style={styles.sectionTitle}>Customer Feedback</Text>
                  <RatingBadge rating={report.avg_rating} count={report.review_count ?? 0} />
                </View>
                <Text style={styles.mutedText}>
                  {report.review_count && report.review_count > 0
                    ? `Based on ${report.review_count} verified completed visit${report.review_count === 1 ? '' : 's'} in this range.`
                    : 'No customer ratings recorded in this date range yet.'}
                </Text>
              </Card>

              <Card style={styles.section}>
                <Text style={styles.sectionTitle}>Service & Wait Averages</Text>
                <View style={styles.statRow}>
                  <Text style={styles.statLabel}>Avg. actual service duration</Text>
                  <Text style={styles.statValue}>
                    {report.avg_service_duration_minutes !== null
                      ? `${report.avg_service_duration_minutes} min`
                      : 'Not enough data'}
                  </Text>
                </View>
                <View style={styles.statRow}>
                  <Text style={styles.statLabel}>Avg. actual customer wait</Text>
                  <Text style={styles.statValue}>
                    {report.avg_wait_minutes !== null
                      ? `${report.avg_wait_minutes} min`
                      : 'Not enough data'}
                  </Text>
                </View>
                <View style={styles.statRow}>
                  <Text style={styles.statLabel}>Online vs Walk-in</Text>
                  <Text style={styles.statValue}>
                    {report.online_count} online · {report.walk_in_count} walk-in
                  </Text>
                </View>
              </Card>

              <Card style={styles.section}>
                <Text style={styles.sectionTitle}>Daily Breakdown</Text>
                {report.daily_breakdown.length === 0 ? (
                  <Text style={styles.mutedText}>No queue sessions recorded in this range.</Text>
                ) : (
                  report.daily_breakdown.map((day, idx) => {
                    const widthPct = `${Math.max(4, Math.round((day.total / maxDailyTotal) * 100))}%` as const;
                    return (
                      <View
                        key={day.queue_date}
                        style={[styles.dayRow, idx > 0 && styles.dayDivider]}
                      >
                        <View style={styles.dayTop}>
                          <Text style={styles.dayDate}>{day.queue_date}</Text>
                          <Text style={styles.dayTotal}>{day.total} visits</Text>
                        </View>
                        <View style={styles.barTrack}>
                          <View style={[styles.barFill, { width: widthPct }]} />
                        </View>
                        <Text style={styles.dayMeta}>
                          {day.completed} completed · {day.cancelled} cancelled · {day.skipped}{' '}
                          skipped
                        </Text>
                      </View>
                    );
                  })
                )}
              </Card>
            </>
          )}
        </ScrollView>
      )}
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
  rangeNote: {
    ...typography.small,
    color: colors.textMuted,
  },
  kpiGrid: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  section: {
    gap: spacing.sm,
  },
  ratingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 2,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
  statValue: {
    ...typography.label,
    color: colors.textPrimary,
  },
  mutedText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  dayRow: {
    paddingTop: spacing.sm,
    gap: 6,
  },
  dayDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dayTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dayDate: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  dayTotal: {
    ...typography.label,
    color: colors.primary,
  },
  barTrack: {
    height: 8,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  dayMeta: {
    ...typography.small,
    color: colors.textSecondary,
  },
});
