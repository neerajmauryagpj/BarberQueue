import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';

interface InputProps extends TextInputProps {
  label?: string;
  required?: boolean;
  error?: string;
  helperText?: string;
  containerStyle?: StyleProp<ViewStyle>;
  leftAccessory?: React.ReactNode;
  rightAccessory?: React.ReactNode;
}

export function Input({
  label,
  required = false,
  error,
  helperText,
  containerStyle,
  leftAccessory,
  rightAccessory,
  style,
  editable = true,
  onFocus,
  onBlur,
  ...props
}: InputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <View style={styles.labelRow}>
          <Text
            style={[
              styles.label,
              focused && !error ? styles.labelFocused : null,
              error ? styles.labelError : null,
            ]}
          >
            {label}
          </Text>
          {required ? <Text style={styles.requiredMark}>*</Text> : null}
        </View>
      ) : null}

      <View
        style={[
          styles.focusHalo,
          focused && !error ? styles.focusHaloActive : null,
          focused && error ? styles.focusHaloError : null,
        ]}
      >
        <View
          style={[
            styles.inputWrapper,
            focused && !error ? styles.inputFocused : null,
            error ? styles.inputError : null,
            !editable ? styles.disabled : null,
          ]}
        >
          {leftAccessory ? <View style={styles.leftAccessory}>{leftAccessory}</View> : null}
          <TextInput
            placeholderTextColor={colors.textPlaceholder}
            editable={editable}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            style={[styles.input, style]}
            {...props}
          />
          {rightAccessory ? <View style={styles.rightAccessory}>{rightAccessory}</View> : null}
        </View>
      </View>

      {error ? (
        <View style={styles.feedbackRow}>
          <Ionicons name="alert-circle" size={14} color={colors.danger} />
          <Text accessibilityRole="alert" style={styles.errorText}>
            {error}
          </Text>
        </View>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  label: {
    ...typography.label,
    color: colors.textPrimary,
  },
  labelFocused: {
    color: colors.primary,
  },
  labelError: {
    color: colors.danger,
  },
  requiredMark: {
    ...typography.label,
    color: colors.danger,
  },
  focusHalo: {
    borderRadius: radius.md + 3,
    padding: 3,
    margin: -3,
    borderWidth: 0,
    backgroundColor: 'transparent',
  },
  focusHaloActive: {
    backgroundColor: colors.focusRing,
  },
  focusHaloError: {
    backgroundColor: 'rgba(220, 38, 38, 0.12)',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  inputFocused: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  inputError: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  disabled: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    opacity: 0.85,
  },
  leftAccessory: {
    marginRight: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightAccessory: {
    marginLeft: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    paddingVertical: spacing.sm + 2,
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  errorText: {
    ...typography.caption,
    color: colors.dangerText,
    flex: 1,
  },
  helperText: {
    ...typography.caption,
    color: colors.textMuted,
  },
});
