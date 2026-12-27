import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, ModalSheet } from '@/components';
import { colors, radius, spacing, typography } from '@/theme';

export type LegalDocType = 'terms' | 'privacy';

interface LegalModalProps {
  visibleDoc: LegalDocType | null;
  onClose: () => void;
}

export function LegalModal({ visibleDoc, onClose }: LegalModalProps) {
  return (
    <ModalSheet
      visible={visibleDoc !== null}
      onClose={onClose}
      title={visibleDoc === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
    >
      <Text style={styles.modalBody}>
        {visibleDoc === 'terms'
          ? 'BarberQueue provides virtual queue management for participating barber shops. Estimated waiting times are informational estimates and not guaranteed appointments. Accounts use Email OTP verification only.'
          : 'BarberQueue uses your email address for secure OTP authentication and optional contact phone number solely to coordinate your queue tokens and reminders. Your private email and phone details are never displayed in public queue views.'}
      </Text>
      <Button title="Close" onPress={onClose} />
    </ModalSheet>
  );
}

interface ConsentCheckboxProps {
  checked: boolean;
  onToggle: () => void;
  onOpenLegal: (doc: LegalDocType) => void;
  error?: string;
}

export function ConsentCheckbox({
  checked,
  onToggle,
  onOpenLegal,
  error,
}: ConsentCheckboxProps) {
  return (
    <View style={styles.consentWrap}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          accessibilityLabel="Accept Terms of Service and Privacy Policy"
          hitSlop={8}
          onPress={onToggle}
          style={[styles.checkbox, checked && styles.checkboxChecked, error && styles.checkboxError]}
        >
          {checked ? <Ionicons name="checkmark" size={16} color={colors.textOnPrimary} /> : null}
        </Pressable>
        <Text style={styles.consentText}>
          I agree to the{' '}
          <Text
            accessibilityRole="link"
            onPress={() => onOpenLegal('terms')}
            style={styles.link}
          >
            Terms of Service
          </Text>{' '}
          and{' '}
          <Text
            accessibilityRole="link"
            onPress={() => onOpenLegal('privacy')}
            style={styles.link}
          >
            Privacy Policy
          </Text>
          .
        </Text>
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  modalBody: {
    ...typography.body,
    color: colors.textSecondary,
  },
  consentWrap: {
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: radius.sm - 2,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkboxError: {
    borderColor: colors.danger,
  },
  consentText: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 20,
  },
  link: {
    color: colors.primary,
    fontWeight: '600',
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
});
