import React, { useEffect, useRef, useState } from 'react';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { Ionicons } from '@expo/vector-icons';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Header,
  Input,
  LoadingState,
  Screen,
} from '@/components';
import { formatDuration, formatPrice } from '@/features/shops/constants';
import { fetchPublicShop, fetchPublicShopServices } from '@/features/shops/shopService';
import { fetchShopQueueSummary, formatQueueError, joinQueue } from '@/features/queue/queueService';
import { formatEstimatedWait } from '@/features/queue/utils';
import { joinQueueFormSchema } from '@/features/queue/validation';
import { useAuthStore } from '@/store/useAuthStore';
import { useCustomerQueueStore } from '@/store/useCustomerQueueStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { Shop, ShopQueueSummary, ShopService } from '@/types/app';

export default function JoinQueueScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const session = useAuthStore((state) => state.session);
  const profile = useAuthStore((state) => state.profile);
  const upsertToken = useCustomerQueueStore((state) => state.upsertToken);

  // One stable idempotency key per join attempt screen prevents duplicate tokens on double-tap/retry
  const clientRequestIdRef = useRef<string>(Crypto.randomUUID());

  const [shop, setShop] = useState<Shop | null>(null);
  const [services, setServices] = useState<ShopService[]>([]);
  const [summary, setSummary] = useState<ShopQueueSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [customerName, setCustomerName] = useState(profile?.full_name ?? '');
  const [customerPhone, setCustomerPhone] = useState(profile?.phone ?? '');
  const [fieldErrors, setFieldErrors] = useState<{
    serviceId?: string;
    customerName?: string;
    customerPhone?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!id) {
        if (!cancelled) {
          setLoadError('Invalid shop link.');
          setLoading(false);
        }
        return;
      }

      try {
        const [shopData, serviceList, queueSummary] = await Promise.all([
          fetchPublicShop(id),
          fetchPublicShopServices(id),
          fetchShopQueueSummary(id).catch(() => null),
        ]);
        if (!cancelled) {
          setShop(shopData);
          setServices(serviceList);
          setSummary(queueSummary);
          if (serviceList[0]) {
            setSelectedServiceId(serviceList[0].id);
          }
          setLoadError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(formatQueueError(err, 'Unable to load shop queue details.'));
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
  }, [id]);

  if (!session) {
    return <Redirect href={{ pathname: '/(auth)/login', params: { mode: 'customer' } }} />;
  }

  const unavailableReason = !shop
    ? 'Shop not found.'
    : !shop.is_open || shop.queue_status === 'closed'
      ? 'This shop is closed right now.'
      : shop.queue_status === 'paused'
        ? 'The queue is temporarily paused.'
        : services.length === 0
          ? 'No active services are available.'
          : summary?.is_full
            ? 'This queue is currently at maximum capacity.'
            : null;

  const selectedService = services.find((s) => s.id === selectedServiceId) ?? null;

  const handleConfirm = async () => {
    if (!shop || unavailableReason || submitting) return;
    setFieldErrors({});
    setSubmitError(null);

    const parsed = joinQueueFormSchema.safeParse({
      serviceId: selectedServiceId,
      customerName,
      customerPhone,
    });

    if (!parsed.success) {
      const nextErrors: typeof fieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof typeof fieldErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const token = await joinQueue({
        shopId: shop.id,
        serviceId: parsed.data.serviceId,
        customerName: parsed.data.customerName,
        customerPhone: parsed.data.customerPhone,
        clientRequestId: clientRequestIdRef.current,
      });

      upsertToken({
        ...token,
        shop: {
          id: shop.id,
          name: shop.name,
          locality: shop.locality,
          address: shop.address,
          phone: shop.phone,
        },
      });

      router.replace({ pathname: '/token/[id]', params: { id: token.id } });
    } catch (err) {
      setSubmitError(formatQueueError(err, 'Could not join the queue. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen scroll padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Join Queue"
        subtitle={shop?.name ?? 'Confirm queue entry'}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(customer)/home'))}
      />

      <View style={styles.content}>
        {loading ? (
          <LoadingState message="Loading services..." />
        ) : loadError ? (
          <ErrorState message={loadError} />
        ) : unavailableReason ? (
          <Card>
            <EmptyState
              icon="pause-circle-outline"
              title="Queue Unavailable"
              message={unavailableReason}
              actionLabel="Back to Shop"
              onAction={() => (router.canGoBack() ? router.back() : router.replace('/(customer)/home'))}
            />
          </Card>
        ) : (
          <>
            <Card style={styles.section}>
              <Text style={styles.sectionTitle}>1. Select a service</Text>
              <View style={styles.serviceList}>
                {services.map((service) => {
                  const selected = service.id === selectedServiceId;
                  return (
                    <Pressable
                      key={service.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => {
                        setSelectedServiceId(service.id);
                        if (fieldErrors.serviceId) {
                          setFieldErrors((prev) => ({ ...prev, serviceId: undefined }));
                        }
                      }}
                      style={[styles.serviceOption, selected && styles.serviceSelected]}
                    >
                      <View style={styles.serviceOptionLeft}>
                        <Text style={styles.serviceName}>{service.name}</Text>
                        <Text style={styles.serviceMeta}>
                          {formatDuration(service.duration_minutes)}
                        </Text>
                      </View>
                      <View style={styles.serviceOptionRight}>
                        <Text style={styles.servicePrice}>{formatPrice(service.price)}</Text>
                        <Ionicons
                          name={selected ? 'radio-button-on' : 'radio-button-off'}
                          size={22}
                          color={selected ? colors.primary : colors.textMuted}
                        />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              {fieldErrors.serviceId ? (
                <Text style={styles.errorText}>{fieldErrors.serviceId}</Text>
              ) : null}
            </Card>

            <Card style={styles.section}>
              <Text style={styles.sectionTitle}>2. Confirm your details</Text>
              <Input
                label="Display name"
                placeholder="Your name"
                value={customerName}
                onChangeText={(text) => {
                  setCustomerName(text);
                  if (fieldErrors.customerName) {
                    setFieldErrors((prev) => ({ ...prev, customerName: undefined }));
                  }
                }}
                error={fieldErrors.customerName}
                editable={!submitting}
              />
              <Input
                label="Verified email"
                value={profile?.email ?? session.user.email ?? ''}
                editable={false}
                helperText="Never shown publicly in the shop queue."
              />
              <Input
                label="Contact phone (optional)"
                placeholder="+91 98765 43210"
                value={customerPhone}
                onChangeText={(text) => {
                  setCustomerPhone(text);
                  if (fieldErrors.customerPhone) {
                    setFieldErrors((prev) => ({ ...prev, customerPhone: undefined }));
                  }
                }}
                error={fieldErrors.customerPhone}
                helperText="Shared only with this shop owner to coordinate your turn."
                keyboardType="phone-pad"
                editable={!submitting}
              />
            </Card>

            <Card style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Selected service</Text>
                <Text style={styles.summaryValue}>{selectedService?.name ?? '—'}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Estimated wait right now</Text>
                <Badge
                  label={formatEstimatedWait(summary?.estimated_wait_minutes ?? 0)}
                  tone="warning"
                />
              </View>
              <Text style={styles.disclaimer}>
                Estimated waiting time is an estimate, not a guaranteed appointment. Please arrive a
                few minutes before your turn.
              </Text>
            </Card>

            {submitError ? <AlertBanner variant="error" message={submitError} /> : null}

            <Button
              title="Confirm Join Queue"
              onPress={() => void handleConfirm()}
              loading={submitting}
              disabled={submitting || !selectedServiceId}
            />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  serviceList: {
    gap: spacing.sm,
  },
  serviceOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.background,
  },
  serviceSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  serviceOptionLeft: {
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
  serviceOptionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  servicePrice: {
    ...typography.subtitle,
    color: colors.primary,
  },
  summaryCard: {
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  summaryLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  summaryValue: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  disclaimer: {
    ...typography.small,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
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
  errorBannerText: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
  },
});
