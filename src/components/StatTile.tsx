import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, shadows, spacing, typography } from '@/theme';

interface StatTileProps {
  label: string;
  value: string | number;
  icon: keyof typeof Ionicons.glyphMap;
  tint?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
}

const tintMap = {
  primary: { bg: colors.primarySoft, border: colors.primaryBorder, color: colors.primary },
  success: { bg: colors.successSoft, border: colors.successBorder, color: colors.success },
  warning: { bg: colors.warningSoft, border: colors.warningBorder, color: colors.warning },
  danger: { bg: colors.dangerSoft, border: colors.dangerBorder, color: colors.danger },
  neutral: { bg: colors.surfaceMuted, border: colors.border, color: colors.textSecondary },
} as const;

export function StatTile({ label, value, icon, tint = 'primary' }: StatTileProps) {
  const palette = tintMap[tint];

  return (
    <View style={[styles.tile, shadows.sm]}>
      <View style={[styles.iconWrap, { backgroundColor: palette.bg, borderColor: palette.border }]}>
        <Ionicons name={icon} size={18} color={palette.color} />
      </View>
      <Text style={styles.value}>{value}</Text>
      <Text numberOfLines={1} style={styles.label}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  value: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  label: {
    ...typography.small,
    color: colors.textSecondary,
  },
});
