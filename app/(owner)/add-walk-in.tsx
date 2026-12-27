import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  Header,
  Input,
  Screen,
} from '@/components';
import { formatDuration, formatPrice } from '@/features/shops/constants';
import { addWalkInToken } from '@/features/owner/ownerQueueService';
import { walkInFormSchema } from '@/features/owner/validation';
import { formatEstimatedWait, formatTokenNumber } from '@/features/queue/utils';
import { formatQueueError } from '@/features/queue/queueService';
import { useShopStore } from '@/store/useShopStore';
import { useOwnerQueueStore } from '@/store/useOwnerQueueStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { QueueToken } from '@/types/app';

export default function AddWalkInScreen() {
  const router = useRouter();
  const shop = useShopStore((state) => state.shop);
  const services = useShopStore((state) => state.services);
  const barbers = useOwnerQueueStore((state) => state.barbers);
  const loadAll = useOwnerQueueStore((state) => state.loadAll);

  const activeServices = services.filter((s) => s.is_active);
  const activeBarbers = barbers.filter((b) => b.is_active);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [serviceId, setServiceId] = useState(activeServices[0]?.id ?? '');
  const [barberId, setBarberId] = useState<string | null>(null);
  const [errors, setErrors] = useState<{
    serviceId?: string;
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
  }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdToken, setCreatedToken] = useState<QueueToken | null>(null);

  useEffect(() => {
    if (shop?.id && barbers.length === 0) {
      void loadAll(shop.id);
    }
  }, [barbers.length, loadAll, shop?.id]);

  const handleReset = () => {
    setCreatedToken(null);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setBarberId(null);
    setErrors({});
    setServerError(null);
  };

  const handleSubmit = async () => {
    if (!shop || submitting) return;
    setErrors({});
    setServerError(null);

    const parsed = walkInFormSchema.safeParse({
      serviceId: serviceId || activeServices[0]?.id || '',
      customerName,
      customerPhone,
      customerEmail,
      barberId,
    });

    if (!parsed.success) {
      const nextErrors: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof typeof errors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const token = await addWalkInToken({
        shopId: shop.id,
        ...parsed.data,
      });
      await loadAll(shop.id);
      setCreatedToken(token);
    } catch (err) {
      setServerError(formatQueueError(err, 'Could not add walk-in customer.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen scroll padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Add Walk-in"
        subtitle={shop?.name ?? 'Add customer to combined queue'}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(owner)/queue'))}
      />

      <View style={styles.content}>
        {!shop ? (
          <EmptyState
            icon="storefront-outline"
            title="Shop required"
            message="Complete shop setup first."
            actionLabel="Start Shop Setup"
            onAction={() => router.replace('/(owner)/onboarding')}
          />
        ) : activeServices.length === 0 ? (
          <EmptyState
            icon="cut-outline"
            title="No active services"
            message="Add at least one active service before creating walk-in tokens."
            actionLabel="Add Service"
            onAction={() => router.push('/(owner)/service-form')}
          />
        ) : createdToken ? (
          <Card style={styles.successCard}>
            <Badge label="Walk-in Added" tone="success" />
            <Text style={styles.tokenNumber}>{formatTokenNumber(createdToken.token_number)}</Text>
            <Text style={styles.customerName}>{createdToken.customer_name}</Text>
            <Text style={styles.detailText}>
              {createdToken.service_name_snapshot} ·{' '}
              {formatEstimatedWait(createdToken.estimated_wait_minutes)}
            </Text>
            <View style={styles.successActions}>
              <Button title="Add Another Walk-in" onPress={handleReset} />
              <Button
                title="View Live Queue"
                variant="outline"
                onPress={() => router.replace('/(owner)/queue')}
              />
            </View>
          </Card>
        ) : (
          <Card style={styles.formCard}>
            {shop.queue_status === 'closed' ? (
              <AlertBanner
                variant="warning"
                message="Your queue is currently closed. Open or resume it from Dashboard first."
              />
            ) : null}

            <Input
              label="Customer name"
              placeholder="Walk-in customer name"
              value={customerName}
              onChangeText={(text) => {
                setCustomerName(text);
                if (errors.customerName) setErrors((p) => ({ ...p, customerName: undefined }));
              }}
              error={errors.customerName}
              editable={!submitting}
            />

            <Input
              label="Phone number (optional)"
              placeholder="+91 98765 43210"
              value={customerPhone}
              onChangeText={(text) => {
                setCustomerPhone(text);
                if (errors.customerPhone) setErrors((p) => ({ ...p, customerPhone: undefined }));
              }}
              error={errors.customerPhone}
              keyboardType="phone-pad"
              editable={!submitting}
            />

            <Input
              label="Email (optional)"
              placeholder="customer@example.com"
              value={customerEmail}
              onChangeText={(text) => {
                setCustomerEmail(text);
                if (errors.customerEmail) setErrors((p) => ({ ...p, customerEmail: undefined }));
              }}
              error={errors.customerEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              editable={!submitting}
            />

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Service</Text>
              {activeServices.map((service) => {
                const selected = (serviceId || activeServices[0]?.id) === service.id;
                return (
                  <Pressable
                    key={service.id}
                    onPress={() => setServiceId(service.id)}
                    style={[styles.optionRow, selected && styles.optionSelected]}
                  >
                    <View style={styles.optionLeft}>
                      <Text style={styles.optionTitle}>{service.name}</Text>
                      <Text style={styles.detailText}>
                        {formatDuration(service.duration_minutes)} · {formatPrice(service.price)}
                      </Text>
                    </View>
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={selected ? colors.primary : colors.textMuted}
                    />
                  </Pressable>
                );
              })}
              {errors.serviceId ? <Text style={styles.errorText}>{errors.serviceId}</Text> : null}
            </View>

            {activeBarbers.length > 0 ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Assign Barber (optional)</Text>
                <Pressable
                  onPress={() => setBarberId(null)}
                  style={[styles.optionRow, barberId === null && styles.optionSelected]}
                >
                  <Text style={styles.optionTitle}>Any available barber</Text>
                  <Ionicons
                    name={barberId === null ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={barberId === null ? colors.primary : colors.textMuted}
                  />
                </Pressable>
                {activeBarbers.map((barber) => {
                  const selected = barberId === barber.id;
                  return (
                    <Pressable
                      key={barber.id}
                      onPress={() => setBarberId(barber.id)}
                      style={[styles.optionRow, selected && styles.optionSelected]}
                    >
                      <Text style={styles.optionTitle}>
                        {barber.display_name}
                        {!barber.is_available ? ' (Unavailable)' : ''}
                      </Text>
                      <Ionicons
                        name={selected ? 'radio-button-on' : 'radio-button-off'}
                        size={20}
                        color={selected ? colors.primary : colors.textMuted}
                      />
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {serverError ? <AlertBanner variant="error" message={serverError} /> : null}

            <Button
              title="Add to Queue"
              loading={submitting}
              disabled={shop.queue_status === 'closed'}
              onPress={() => void handleSubmit()}
            />
          </Card>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
  },
  formCard: {
    gap: spacing.lg,
  },
  successCard: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing['2xl'],
  },
  tokenNumber: {
    fontSize: 48,
    lineHeight: 54,
    fontWeight: '800',
    color: colors.primary,
  },
  customerName: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  detailText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  successActions: {
    width: '100%',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  fieldGroup: {
    gap: spacing.sm,
  },
  fieldLabel: {
    ...typography.label,
    color: colors.textPrimary,
  },
  optionRow: {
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
  optionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  optionLeft: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  warningText: {
    ...typography.caption,
    color: colors.warning,
    flex: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
  },
});
