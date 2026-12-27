import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  Header,
  Input,
  LoadingState,
  ModalSheet,
  Screen,
} from '@/components';
import {
  DEFAULT_TIMEZONE,
  getTimezoneLabel,
  TIMEZONE_OPTIONS,
} from '@/features/shops/constants';
import {
  formatShopError,
  updateShopHoursAndSettings,
} from '@/features/shops/shopService';
import { openingHoursSchema, queueSettingsSchema } from '@/features/shops/validation';
import { OpeningHoursEditor } from '@/features/shops/components/OpeningHoursEditor';
import { useAuthStore } from '@/store/useAuthStore';
import { useShopStore } from '@/store/useShopStore';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';
import type { OpeningHours, Shop, WeekdayKey } from '@/types/app';

interface BusinessHoursFormProps {
  shop: Shop;
  onSaved: (updated: Shop) => void;
}

function BusinessHoursSettingsForm({ shop, onSaved }: BusinessHoursFormProps) {
  const [hours, setHours] = useState<OpeningHours>(shop.opening_hours);
  const [timezone, setTimezone] = useState(shop.timezone || DEFAULT_TIMEZONE);
  const [showTzModal, setShowTzModal] = useState(false);
  const [autoOpenFromHours, setAutoOpenFromHours] = useState(Boolean(shop.auto_open_from_hours));
  const [allowDuplicateTokens, setAllowDuplicateTokens] = useState(shop.allow_duplicate_tokens);
  const [maxQueueSize, setMaxQueueSize] = useState(
    shop.max_queue_size ? String(shop.max_queue_size) : '',
  );
  const [allowManualReorder, setAllowManualReorder] = useState(shop.allow_manual_reorder);
  const [cancellationCutoffMinutes, setCancellationCutoffMinutes] = useState(
    String(shop.cancellation_cutoff_minutes),
  );
  const [reminderMinutesBefore, setReminderMinutesBefore] = useState<15 | 30>(
    shop.reminder_minutes_before === 30 ? 30 : 15,
  );

  const [dayErrors, setDayErrors] = useState<Partial<Record<WeekdayKey, string>>>({});
  const [fieldErrors, setFieldErrors] = useState<{
    timezone?: string;
    maxQueueSize?: string;
    cancellationCutoffMinutes?: string;
  }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setServerError(null);
    setSuccessMessage(null);
    setDayErrors({});
    setFieldErrors({});

    const parsedHours = openingHoursSchema.safeParse(hours);
    if (!parsedHours.success) {
      const nextDayErrors: Partial<Record<WeekdayKey, string>> = {};
      for (const issue of parsedHours.error.issues) {
        const day = issue.path[0] as WeekdayKey | undefined;
        if (day && !nextDayErrors[day]) nextDayErrors[day] = issue.message;
      }
      setDayErrors(nextDayErrors);
      setServerError('Fix the invalid business hours before saving.');
      return;
    }

    const parsedSettings = queueSettingsSchema.safeParse({
      timezone,
      allowDuplicateTokens,
      maxQueueSize,
      allowManualReorder,
      cancellationCutoffMinutes,
      reminderMinutesBefore,
    });
    if (!parsedSettings.success) {
      const nextFieldErrors: typeof fieldErrors = {};
      for (const issue of parsedSettings.error.issues) {
        const key = issue.path[0] as keyof typeof fieldErrors | undefined;
        if (key && !nextFieldErrors[key]) nextFieldErrors[key] = issue.message;
      }
      setFieldErrors(nextFieldErrors);
      return;
    }

    setSaving(true);
    try {
      const updated = await updateShopHoursAndSettings({
        shopId: shop.id,
        openingHours: parsedHours.data,
        ...parsedSettings.data,
        autoOpenFromHours,
      });
      onSaved(updated);
      setSuccessMessage('Business hours and queue settings saved.');
    } catch (error) {
      setServerError(formatShopError(error, 'Could not save settings.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>Business Hours</Text>
        <View style={styles.autoHoursBox}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Auto-open & close from business hours</Text>
            <Text style={styles.toggleSub}>
              Automatically mark your shop open and accepting queue during the hours below (in your
              selected timezone). You can still pause anytime from Dashboard.
            </Text>
          </View>
          <Switch
            value={autoOpenFromHours}
            disabled={saving}
            onValueChange={setAutoOpenFromHours}
            trackColor={{ false: colors.borderStrong, true: colors.primaryBorder }}
            thumbColor={autoOpenFromHours ? colors.primary : colors.surface}
          />
        </View>
        <OpeningHoursEditor
          value={hours}
          onChange={setHours}
          disabled={saving}
          dayErrors={dayErrors}
        />
      </Card>

      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>Queue Defaults</Text>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Shop timezone</Text>
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => setShowTzModal(true)}
            style={styles.selectButton}
          >
            <View style={styles.selectTextWrap}>
              <Text style={styles.selectValue}>{getTimezoneLabel(timezone)}</Text>
              <Text style={styles.fieldHelper}>
                Used for daily token reset boundaries (default: Asia/Kolkata — India).
              </Text>
            </View>
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </Pressable>
          {fieldErrors.timezone ? <Text style={styles.errorText}>{fieldErrors.timezone}</Text> : null}
        </View>

        <Input
          label="Max queue size (optional)"
          placeholder="Unlimited"
          value={maxQueueSize}
          onChangeText={(text) => setMaxQueueSize(text.replace(/\D/g, ''))}
          error={fieldErrors.maxQueueSize}
          helperText="Leave blank for unlimited active tokens."
          keyboardType="number-pad"
          editable={!saving}
        />

        <Input
          label="Cancellation cutoff (minutes)"
          value={cancellationCutoffMinutes}
          onChangeText={(text) => setCancellationCutoffMinutes(text.replace(/\D/g, ''))}
          error={fieldErrors.cancellationCutoffMinutes}
          helperText="0 allows customers to cancel anytime while waiting."
          keyboardType="number-pad"
          editable={!saving}
        />

        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Allow duplicate active tokens</Text>
            <Text style={styles.toggleSub}>
              Allow one customer account to hold multiple active tokens at once.
            </Text>
          </View>
          <Switch
            value={allowDuplicateTokens}
            disabled={saving}
            onValueChange={setAllowDuplicateTokens}
            trackColor={{ false: colors.borderStrong, true: colors.primaryBorder }}
            thumbColor={allowDuplicateTokens ? colors.primary : colors.surface}
          />
        </View>

        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Allow manual queue reorder</Text>
            <Text style={styles.toggleSub}>
              All manual reorders are recorded in the audit log.
            </Text>
          </View>
          <Switch
            value={allowManualReorder}
            disabled={saving}
            onValueChange={setAllowManualReorder}
            trackColor={{ false: colors.borderStrong, true: colors.primaryBorder }}
            thumbColor={allowManualReorder ? colors.primary : colors.surface}
          />
        </View>

        <View style={styles.reminderBox}>
          <Text style={styles.toggleTitle}>Default customer reminder</Text>
          <View style={styles.reminderButtons}>
            <Button
              title="15 min before"
              variant={reminderMinutesBefore === 15 ? 'primary' : 'outline'}
              onPress={() => setReminderMinutesBefore(15)}
              fullWidth={false}
              style={styles.reminderBtn}
            />
            <Button
              title="30 min before"
              variant={reminderMinutesBefore === 30 ? 'primary' : 'outline'}
              onPress={() => setReminderMinutesBefore(30)}
              fullWidth={false}
              style={styles.reminderBtn}
            />
          </View>
        </View>
      </Card>

      {serverError ? <AlertBanner variant="error" message={serverError} /> : null}
      {successMessage ? <AlertBanner variant="success" message={successMessage} /> : null}

      <Button
        title="Save Hours & Queue Rules"
        onPress={() => void handleSave()}
        loading={saving}
      />

      <ModalSheet
        visible={showTzModal}
        onClose={() => setShowTzModal(false)}
        title="Select Shop Timezone"
      >
        <View style={styles.tzList}>
          {TIMEZONE_OPTIONS.map((tz) => {
            const selected = timezone === tz.value;
            return (
              <Pressable
                key={tz.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => {
                  setTimezone(tz.value);
                  setShowTzModal(false);
                }}
                style={[styles.tzRow, selected && styles.tzRowSelected]}
              >
                <View style={styles.tzText}>
                  <Text style={[styles.tzLabel, selected && styles.tzLabelSelected]}>
                    {tz.label}
                  </Text>
                  <Text style={styles.tzSub}>{tz.subtitle}</Text>
                </View>
                {selected ? (
                  <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </ModalSheet>
    </>
  );
}

export default function BusinessHoursScreen() {
  const router = useRouter();
  const userId = useAuthStore((state) => state.user?.id);
  const shop = useShopStore((state) => state.shop);
  const loadingShop = useShopStore((state) => state.loading);
  const loadOwnerShop = useShopStore((state) => state.loadOwnerShop);
  const setShop = useShopStore((state) => state.setShop);

  useEffect(() => {
    if (userId && !shop) {
      void loadOwnerShop(userId);
    }
  }, [loadOwnerShop, shop, userId]);

  return (
    <Screen scroll padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Hours & Queue Rules"
        subtitle={shop?.name ?? 'Shop settings'}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(owner)/settings'))}
      />

      <View style={styles.content}>
        {loadingShop && !shop ? (
          <LoadingState message="Loading hours and settings..." />
        ) : !shop ? (
          <EmptyState
            icon="time-outline"
            title="No shop created yet"
            message="Complete shop setup first to configure hours and queue rules."
            actionLabel="Start Shop Setup"
            onAction={() => router.replace('/(owner)/onboarding')}
          />
        ) : (
          <BusinessHoursSettingsForm key={shop.id} shop={shop} onSaved={setShop} />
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
    gap: spacing.lg,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  autoHoursBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  fieldLabel: {
    ...typography.label,
    color: colors.textPrimary,
  },
  fieldHelper: {
    ...typography.small,
    color: colors.textSecondary,
  },
  selectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: touchTarget.minHeight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectTextWrap: {
    flex: 1,
    gap: 2,
  },
  selectValue: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  toggleText: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    ...typography.label,
    color: colors.textPrimary,
  },
  toggleSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  reminderBox: {
    gap: spacing.sm,
  },
  reminderButtons: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  reminderBtn: {
    flex: 1,
  },
  tzList: {
    gap: spacing.sm,
  },
  tzRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    padding: spacing.md,
  },
  tzRowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  tzText: {
    flex: 1,
    gap: 2,
  },
  tzLabel: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  tzLabelSelected: {
    color: colors.primary,
  },
  tzSub: {
    ...typography.small,
    color: colors.textSecondary,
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
  errorText: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.successBorder,
  },
  successText: {
    ...typography.caption,
    color: colors.success,
    flex: 1,
  },
});
