import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '@/theme';

interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <View style={[styles.container, compact && styles.compact]}>
      <View style={[styles.iconBox, compact && styles.iconBoxCompact]}>
        <Ionicons
          name="cut"
          size={compact ? 22 : 30}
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
    width: 54,
    height: 54,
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
    ...typography.heading,
  },
  brandAccent: {
    color: colors.primary,
  },
  tagline: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
});
