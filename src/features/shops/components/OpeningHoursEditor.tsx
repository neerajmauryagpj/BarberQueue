import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, ModalSheet } from '@/components';
import {
  formatTime12Hour,
  TIME_SLOTS_30_MIN,
  WEEKDAYS,
} from '@/features/shops/constants';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';
import type { OpeningHours, WeekdayKey } from '@/types/app';

interface OpeningHoursEditorProps {
  value: OpeningHours;
  onChange: (next: OpeningHours) => void;
  disabled?: boolean;
  dayErrors?: Partial<Record<WeekdayKey, string>>;
}

interface PickerState {
  dayKey: WeekdayKey;
  dayLabel: string;
  field: 'open' | 'close';
  period: 'AM' | 'PM';
}

export function OpeningHoursEditor({
  value,
  onChange,
  disabled = false,
  dayErrors,
}: OpeningHoursEditorProps) {
  const [picker, setPicker] = useState<PickerState | null>(null);

  const updateDay = (key: WeekdayKey, patch: Partial<OpeningHours[WeekdayKey]>) => {
    onChange({
      ...value,
      [key]: {
        ...value[key],
        ...patch,
      },
    });
  };

  const applyPreset = (open: string, close: string, includeSunday: boolean) => {
    onChange({
      mon: { isOpen: true, open, close },
      tue: { isOpen: true, open, close },
      wed: { isOpen: true, open, close },
      thu: { isOpen: true, open, close },
      fri: { isOpen: true, open, close },
      sat: { isOpen: true, open, close },
      sun: { isOpen: includeSunday, open, close },
    });
  };

  const copyMondayToWeekdays = () => {
    const mon = value.mon;
    onChange({
      ...value,
      tue: { ...mon },
      wed: { ...mon },
      thu: { ...mon },
      fri: { ...mon },
      sat: { ...mon },
    });
  };

  const openPicker = (dayKey: WeekdayKey, dayLabel: string, field: 'open' | 'close') => {
    if (disabled) return;
    const current = value[dayKey][field];
    const hour = Number(current.split(':')[0]);
    const period: 'AM' | 'PM' = Number.isFinite(hour) && hour >= 12 ? 'PM' : 'AM';
    setPicker({ dayKey, dayLabel, field, period });
  };

  const filteredSlots = useMemo(() => {
    if (!picker) return [];
    return TIME_SLOTS_30_MIN.filter((slot) => slot.period === picker.period);
  }, [picker]);

  const currentSelectedTime = picker ? value[picker.dayKey][picker.field] : null;

  return (
    <View style={styles.container}>
      <View style={styles.presetSection}>
        <Text style={styles.helper}>Quick presets (IST · 12-hour AM/PM)</Text>
        <View style={styles.presetRow}>
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => applyPreset('09:00', '21:00', false)}
            style={styles.presetChip}
          >
            <Text style={styles.presetText}>9 AM – 9 PM (Mon–Sat)</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => applyPreset('10:00', '20:00', true)}
            style={styles.presetChip}
          >
            <Text style={styles.presetText}>10 AM – 8 PM (Daily)</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={copyMondayToWeekdays}
            style={[styles.presetChip, styles.copyChip]}
          >
            <Text style={[styles.presetText, styles.copyChipText]}>Copy Mon → Sat</Text>
          </Pressable>
        </View>
      </View>

      {WEEKDAYS.map(({ key, label }) => {
        const day = value[key];
        const error = dayErrors?.[key];

        return (
          <View key={key} style={[styles.dayRow, error ? styles.dayRowError : null]}>
            <View style={styles.dayHeader}>
              <Text style={styles.dayLabel}>{label}</Text>
              <View style={styles.toggleRow}>
                <Text style={styles.statusText}>{day.isOpen ? 'Open' : 'Closed'}</Text>
                <Switch
                  value={day.isOpen}
                  disabled={disabled}
                  onValueChange={(isOpen) => updateDay(key, { isOpen })}
                  trackColor={{ false: colors.borderStrong, true: colors.primaryBorder }}
                  thumbColor={day.isOpen ? colors.primary : colors.surface}
                />
              </View>
            </View>

            {day.isOpen ? (
              <View style={styles.timeInputs}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${label} opening time ${formatTime12Hour(day.open)}`}
                  disabled={disabled}
                  onPress={() => openPicker(key, label, 'open')}
                  style={({ pressed }) => [styles.timeButton, pressed && styles.timeButtonPressed]}
                >
                  <Text style={styles.timeButtonLabel}>Opens</Text>
                  <View style={styles.timeButtonValueRow}>
                    <Text style={styles.timeButtonValue}>{formatTime12Hour(day.open)}</Text>
                    <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
                  </View>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${label} closing time ${formatTime12Hour(day.close)}`}
                  disabled={disabled}
                  onPress={() => openPicker(key, label, 'close')}
                  style={({ pressed }) => [styles.timeButton, pressed && styles.timeButtonPressed]}
                >
                  <Text style={styles.timeButtonLabel}>Closes</Text>
                  <View style={styles.timeButtonValueRow}>
                    <Text style={styles.timeButtonValue}>{formatTime12Hour(day.close)}</Text>
                    <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
                  </View>
                </Pressable>
              </View>
            ) : null}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </View>
        );
      })}

      <ModalSheet
        visible={picker !== null}
        onClose={() => setPicker(null)}
        title={
          picker
            ? `${picker.dayLabel} · ${picker.field === 'open' ? 'Opening' : 'Closing'} Time`
            : 'Select Time'
        }
      >
        {picker ? (
          <View style={styles.modalContent}>
            <View style={styles.periodToggle}>
              {(['AM', 'PM'] as const).map((period) => {
                const active = picker.period === period;
                return (
                  <Pressable
                    key={period}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setPicker({ ...picker, period })}
                    style={[styles.periodBtn, active && styles.periodBtnActive]}
                  >
                    <Text style={[styles.periodText, active && styles.periodTextActive]}>
                      {period}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <ScrollView style={styles.slotList} contentContainerStyle={styles.slotGrid}>
              {filteredSlots.map((slot) => {
                const selected = currentSelectedTime === slot.value;
                return (
                  <Pressable
                    key={slot.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      updateDay(picker.dayKey, { [picker.field]: slot.value });
                      setPicker(null);
                    }}
                    style={[styles.slotItem, selected && styles.slotItemSelected]}
                  >
                    <Text style={[styles.slotText, selected && styles.slotTextSelected]}>
                      {slot.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Button title="Cancel" variant="outline" onPress={() => setPicker(null)} />
          </View>
        ) : null}
      </ModalSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  presetSection: {
    gap: spacing.sm,
  },
  helper: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  presetChip: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  presetText: {
    ...typography.small,
    color: colors.textPrimary,
  },
  copyChip: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
  },
  copyChipText: {
    color: colors.primary,
  },
  dayRow: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.background,
    gap: spacing.sm,
  },
  dayRowError: {
    borderColor: colors.danger,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayLabel: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  timeInputs: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  timeButton: {
    flex: 1,
    minHeight: touchTarget.minHeight + 6,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: 'center',
    gap: 2,
  },
  timeButtonPressed: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
  },
  timeButtonLabel: {
    ...typography.small,
    color: colors.textSecondary,
  },
  timeButtonValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeButtonValue: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
  modalContent: {
    gap: spacing.md,
  },
  periodToggle: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
  },
  periodBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodBtnActive: {
    backgroundColor: colors.primary,
  },
  periodText: {
    ...typography.subtitle,
    color: colors.textSecondary,
  },
  periodTextActive: {
    color: colors.textOnPrimary,
  },
  slotList: {
    maxHeight: 280,
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  slotItem: {
    width: '48%',
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  slotItemSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  slotText: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  slotTextSelected: {
    color: colors.primary,
    fontWeight: '700',
  },
});
