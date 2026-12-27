import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, radius, shadows, spacing } from '@/theme';

export type CardVariant = 'default' | 'elevated' | 'muted' | 'highlighted';

interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
  variant?: CardVariant;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export function Card({
  children,
  onPress,
  style,
  elevated = true,
  variant = 'default',
  accessibilityLabel,
  accessibilityHint,
}: CardProps) {
  const cardStyle = [
    styles.card,
    variantStyles[variant],
    elevated && variant !== 'muted' && (variant === 'elevated' ? shadows.md : shadows.sm),
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        style={({ pressed }) => [cardStyle, pressed && styles.pressed]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={cardStyle}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  pressed: {
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
  },
});

const variantStyles: Record<CardVariant, ViewStyle> = {
  default: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  elevated: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  muted: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
  },
  highlighted: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
  },
};
