import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing, typography } from '@/theme';

export type BadgeTone = 'neutral' | 'primary' | 'info' | 'success' | 'warning' | 'danger';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, tone = 'neutral', style }: BadgeProps) {
  return (
    <View style={[styles.base, toneContainer[tone], style]}>
      <View style={[styles.dot, toneDot[tone]]} />
      <Text style={[styles.text, toneText[tone]]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
  },
  text: {
    ...typography.small,
  },
});

const toneContainer: Record<BadgeTone, ViewStyle> = {
  neutral: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
  },
  primary: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
  },
  info: {
    backgroundColor: colors.infoSoft,
    borderColor: colors.infoBorder,
  },
  success: {
    backgroundColor: colors.successSoft,
    borderColor: colors.successBorder,
  },
  warning: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warningBorder,
  },
  danger: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
  },
};

const toneDot: Record<BadgeTone, ViewStyle> = {
  neutral: { backgroundColor: colors.textSecondary },
  primary: { backgroundColor: colors.primary },
  info: { backgroundColor: colors.info },
  success: { backgroundColor: colors.success },
  warning: { backgroundColor: colors.warning },
  danger: { backgroundColor: colors.danger },
};

const toneText: Record<BadgeTone, { color: string }> = {
  neutral: { color: colors.textSecondary },
  primary: { color: colors.primary },
  info: { color: colors.infoText },
  success: { color: colors.successText },
  warning: { color: colors.warningText },
  danger: { color: colors.dangerText },
};
