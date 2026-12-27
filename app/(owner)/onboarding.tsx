import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Badge, Button, Card, Header, LoadingState, Screen } from '@/components';
import { DEFAULT_OPENING_HOURS, DEFAULT_TIMEZONE } from '@/features/shops/constants';
import {
  createShop,
  createShopService,
  formatShopError,
  updateShopHoursAndSettings,
} from '@/features/shops/shopService';
import { openingHoursSchema } from '@/features/shops/validation';
import { OpeningHoursEditor } from '@/features/shops/components/OpeningHoursEditor';
import {
  ServiceForm,
  type ServiceFormValues,
} from '@/features/shops/components/ServiceForm';
import {
  ShopProfileForm,
  type ShopProfileFormValues,
} from '@/features/shops/components/ShopProfileForm';
import { ShopQrCard } from '@/features/shops/components/ShopQrCard';
import { useAuthStore } from '@/store/useAuthStore';
import { useShopStore } from '@/store/useShopStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { OpeningHours, WeekdayKey } from '@/types/app';

type WizardStep = 1 | 2 | 3 | 4;

export default function OwnerOnboardingScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const shop = useShopStore((state) => state.shop);
  const services = useShopStore((state) => state.services);
  const loadingShop = useShopStore((state) => state.loading);
  const loadOwnerShop = useShopStore((state) => state.loadOwnerShop);
  const setShop = useShopStore((state) => state.setShop);
  const upsertService = useShopStore((state) => state.upsertService);

  const [step, setStep] = useState<WizardStep>(1);
  const [hours, setHours] = useState<OpeningHours>(DEFAULT_OPENING_HOURS);
  const [dayErrors, setDayErrors] = useState<Partial<Record<WeekdayKey, string>>>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    void loadOwnerShop(user.id).then((existingShop) => {
      if (existingShop) {
        setHours(existingShop.opening_hours);
        if (useShopStore.getState().services.length > 0) {
          setStep(4);
        } else {
          setStep(3);
        }
      }
    });
  }, [loadOwnerShop, user?.id]);

  if (loadingShop && !shop) {
    return (
      <Screen edges={['top', 'bottom', 'left', 'right']}>
        <LoadingState message="Checking shop setup..." />
      </Screen>
    );
  }

  const handleCreateShop = async (values: ShopProfileFormValues) => {
    setServerError(null);
    setSaving(true);
    try {
      const created = await createShop({
        name: values.name,
        address: values.address,
        locality: values.locality,
        description: values.description,
        phone: values.phone,
        email: values.email,
        openingHours: hours,
        timezone: DEFAULT_TIMEZONE,
      });
      setShop(created);
      setStep(2);
    } catch (error) {
      setServerError(formatShopError(error, 'Could not create your shop.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveHours = async () => {
    if (!shop) return;
    setServerError(null);
    setDayErrors({});

    const parsed = openingHoursSchema.safeParse(hours);
    if (!parsed.success) {
      const nextErrors: Partial<Record<WeekdayKey, string>> = {};
      for (const issue of parsed.error.issues) {
        const day = issue.path[0] as WeekdayKey | undefined;
        if (day && !nextErrors[day]) {
          nextErrors[day] = issue.message;
        }
      }
      setDayErrors(nextErrors);
      setServerError('Please fix the highlighted business hours.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateShopHoursAndSettings({
        shopId: shop.id,
        openingHours: parsed.data,
        timezone: shop.timezone,
        allowDuplicateTokens: shop.allow_duplicate_tokens,
        maxQueueSize: shop.max_queue_size,
        allowManualReorder: shop.allow_manual_reorder,
        cancellationCutoffMinutes: shop.cancellation_cutoff_minutes,
        reminderMinutesBefore: shop.reminder_minutes_before,
      });
      setShop(updated);
      setStep(3);
    } catch (error) {
      setServerError(formatShopError(error, 'Could not save business hours.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateFirstService = async (values: ServiceFormValues) => {
    if (!shop) return;
    setServerError(null);
    setSaving(true);
    try {
      const service = await createShopService({
        shopId: shop.id,
        name: values.name,
        description: values.description,
        durationMinutes: values.durationMinutes,
        price: values.price,
      });
      upsertService(service);
      setStep(4);
    } catch (error) {
      setServerError(formatShopError(error, 'Could not add service.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Shop Setup Wizard"
        subtitle={`Step ${Math.min(step, 3)} of 3`}
        onBack={
          step === 1
            ? () => router.replace('/(owner)/dashboard')
            : undefined
        }
      />

      <View style={styles.content}>
        <View style={styles.progressRow}>
          {[1, 2, 3].map((idx) => (
            <View
              key={idx}
              style={[
                styles.progressBar,
                step >= idx ? styles.progressActive : styles.progressIdle,
              ]}
            />
          ))}
        </View>

        {step === 1 ? (
          <View style={styles.section}>
            <Badge label="Step 1 · Shop Profile" tone="primary" />
            <Text style={styles.title}>Tell us about your shop</Text>
            <Text style={styles.subtitle}>
              Customers will see these details when discovering your shop or scanning your QR code.
            </Text>
            <Card>
              <ShopProfileForm
                submitLabel="Create Shop & Continue"
                loading={saving}
                serverError={serverError}
                onSubmit={(values) => void handleCreateShop(values)}
              />
            </Card>
          </View>
        ) : null}

        {step === 2 ? (
          <View style={styles.section}>
            <Badge label="Step 2 · Business Hours" tone="primary" />
            <Text style={styles.title}>Set your opening hours</Text>
            <Text style={styles.subtitle}>
              You can adjust queue rules and reminders anytime from Settings.
            </Text>
            <Card style={styles.hoursCard}>
              <OpeningHoursEditor
                value={hours}
                onChange={setHours}
                disabled={saving}
                dayErrors={dayErrors}
              />
              {serverError ? <Text style={styles.errorText}>{serverError}</Text> : null}
              <Button
                title="Save Hours & Continue"
                onPress={() => void handleSaveHours()}
                loading={saving}
              />
            </Card>
          </View>
        ) : null}

        {step === 3 ? (
          <View style={styles.section}>
            <Badge label="Step 3 · First Service" tone="primary" />
            <Text style={styles.title}>Add your first service</Text>
            <Text style={styles.subtitle}>
              At least one active service is required before opening your queue to customers.
            </Text>
            <Card>
              <ServiceForm
                submitLabel="Add Service & Finish"
                loading={saving}
                serverError={serverError}
                onSubmit={(values) => void handleCreateFirstService(values)}
              />
            </Card>
          </View>
        ) : null}

        {step === 4 && shop ? (
          <View style={styles.section}>
            <Badge label="Shop Ready" tone="success" />
            <Text style={styles.title}>Your shop is set up!</Text>
            <Text style={styles.subtitle}>
              {services.filter((s) => s.is_active).length} active service(s) ready. Share your QR
              code and open your queue from the dashboard when you’re ready.
            </Text>
            <ShopQrCard
              shopId={shop.id}
              shopName={shop.name}
              locality={shop.locality}
              onPreviewPublic={() => router.push(`/shop/${shop.id}` as Href)}
            />
            <Button
              title="Go to Owner Dashboard"
              onPress={() => router.replace('/(owner)/dashboard')}
            />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
    gap: spacing.xl,
  },
  progressRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  progressBar: {
    flex: 1,
    height: 6,
    borderRadius: radius.full,
  },
  progressActive: {
    backgroundColor: colors.primary,
  },
  progressIdle: {
    backgroundColor: colors.border,
  },
  section: {
    gap: spacing.md,
    alignItems: 'stretch',
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  hoursCard: {
    gap: spacing.lg,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
});
