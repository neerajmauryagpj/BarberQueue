import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, shadows, spacing, typography } from '@/theme';

interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <View style={[styles.container, compact && styles.compact]}>
      <View style={[styles.iconBox, compact && styles.iconBoxCompact, shadows.primary]}>
        <Ionicons
          name="cut"
          size={compact ? 20 : 28}
          color={colors.textOnPrimary}
        />
      </View>
      <View>
        <Text style={[styles.brand, compact && styles.brandCompact]}>
          Barber<Text style={styles.brandAccent}>Queue</Text>
        </Text>
        {!compact ? <Text style={styles.tagline}>Your Turn, Your Time.</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  compact: {
    gap: spacing.sm,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxCompact: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
  },
  brand: {
    ...typography.display,
    color: colors.textPrimary,
  },
  brandCompact: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  brandAccent: {
    color: colors.primary,
  },
  tagline: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '500',
    marginTop: 1,
  },
});
