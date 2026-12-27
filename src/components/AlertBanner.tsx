import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '@/theme';

export type AlertVariant = 'info' | 'success' | 'warning' | 'error';

interface AlertBannerProps {
  variant: AlertVariant;
  message: string;
  title?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: StyleProp<ViewStyle>;
}

const variantConfig: Record<
  AlertVariant,
  {
    bg: string;
    border: string;
    iconColor: string;
    textColor: string;
    defaultIcon: keyof typeof Ionicons.glyphMap;
  }
> = {
  info: {
    bg: colors.infoSoft,
    border: colors.infoBorder,
    iconColor: colors.info,
    textColor: colors.infoText,
    defaultIcon: 'information-circle-outline',
  },
  success: {
    bg: colors.successSoft,
    border: colors.successBorder,
    iconColor: colors.success,
    textColor: colors.successText,
    defaultIcon: 'checkmark-circle-outline',
  },
  warning: {
    bg: colors.warningSoft,
    border: colors.warningBorder,
    iconColor: colors.warning,
    textColor: colors.warningText,
    defaultIcon: 'warning-outline',
  },
  error: {
    bg: colors.dangerSoft,
    border: colors.dangerBorder,
    iconColor: colors.danger,
    textColor: colors.dangerText,
    defaultIcon: 'alert-circle-outline',
  },
};

export function AlertBanner({
  variant,
  message,
  title,
  icon,
  style,
}: AlertBannerProps) {
  const cfg = variantConfig[variant];

  return (
    <View
      accessibilityRole={variant === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion={variant === 'error' ? 'assertive' : 'polite'}
      style={[
        styles.container,
        { backgroundColor: cfg.bg, borderColor: cfg.border },
        style,
      ]}
    >
      <Ionicons
        name={icon ?? cfg.defaultIcon}
        size={18}
        color={cfg.iconColor}
        style={styles.icon}
      />
      <View style={styles.textWrap}>
        {title ? (
          <Text style={[styles.title, { color: cfg.textColor }]}>{title}</Text>
        ) : null}
        <Text style={[styles.message, { color: cfg.textColor }]}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  icon: {
    marginTop: 1,
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.label,
  },
  message: {
    ...typography.caption,
    fontWeight: '500',
  },
});
