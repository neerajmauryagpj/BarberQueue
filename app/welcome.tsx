import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Badge, BrandLogo, Button, Card, ModalSheet, Screen } from '@/components';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { AppMode } from '@/types/app';

export default function WelcomeScreen() {
  const router = useRouter();
  const { isOffline } = useNetworkStatus();
  const supabaseReachable = useAppStore((state) => state.supabaseReachable);
  const setSelectedMode = useAppStore((state) => state.setSelectedMode);
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  const handleSelectMode = (mode: AppMode) => {
    setSelectedMode(mode);
    router.push({
      pathname: '/mode-entry',
      params: { mode },
    });
  };

  return (
    <Screen scroll edges={['top', 'bottom', 'left', 'right']} contentContainerStyle={styles.content}>
      <View style={styles.topRow}>
        <BrandLogo />
      </View>

      <View style={styles.statusRow}>
        {isOffline ? (
          <Badge label="Offline" tone="warning" />
        ) : supabaseReachable ? (
          <Badge label="Connected" tone="success" />
        ) : (
          <Badge label="Checking connection" tone="neutral" />
        )}
      </View>

      <View style={styles.hero}>
        <Text style={styles.headline}>Join the queue from your phone.</Text>
        <Text style={styles.subheadline}>
          Reach the shop when your turn is near. Choose how you want to continue.
        </Text>
      </View>

      <View style={styles.cards}>
        <Card
          onPress={() => handleSelectMode('customer')}
          accessibilityLabel="I'm a Customer"
          accessibilityHint="Find a barber shop and join its virtual queue"
          style={styles.customerCard}
        >
          <View style={styles.cardHeader}>
            <View style={[styles.modeIcon, styles.customerIcon]}>
              <Ionicons name="person-outline" size={24} color={colors.textOnPrimary} />
            </View>
            <View style={styles.cardTextBlock}>
              <Text style={styles.cardTitle}>I’m a Customer</Text>
              <Text style={styles.cardDescription}>
                Discover shops, get a live token, and track your estimated wait time.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.primary} />
          </View>
        </Card>

        <Card
          onPress={() => handleSelectMode('owner')}
          accessibilityLabel="I own a Shop"
          accessibilityHint="Manage your barber shop queue, walk-ins, and services"
        >
          <View style={styles.cardHeader}>
            <View style={[styles.modeIcon, styles.ownerIcon]}>
              <Ionicons name="storefront-outline" size={24} color={colors.primary} />
            </View>
            <View style={styles.cardTextBlock}>
              <Text style={styles.cardTitle}>I own a Shop</Text>
              <Text style={styles.cardDescription}>
                Manage online and walk-in tokens, services, and barbers in one place.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </View>
        </Card>
      </View>

      <View style={styles.noteCard}>
        <Ionicons name="mail-outline" size={18} color={colors.primary} />
        <Text style={styles.noteText}>
          Sign-in uses secure Email OTP verification. No phone SMS OTP required.
        </Text>
      </View>

      <View style={styles.footer}>
        {isOffline ? (
          <Button
            title="Check Network Status"
            variant="outline"
            onPress={() => router.push({ pathname: '/network-error', params: { reason: 'offline' } })}
          />
        ) : null}

        <View style={styles.legalRow}>
          <Pressable
            accessibilityRole="link"
            hitSlop={8}
            onPress={() => setLegalModal('terms')}
          >
            <Text style={styles.legalLink}>Terms of Service</Text>
          </Pressable>
          <Text style={styles.legalSeparator}>•</Text>
          <Pressable
            accessibilityRole="link"
            hitSlop={8}
            onPress={() => setLegalModal('privacy')}
          >
            <Text style={styles.legalLink}>Privacy Policy</Text>
          </Pressable>
        </View>
      </View>

      <ModalSheet
        visible={legalModal !== null}
        onClose={() => setLegalModal(null)}
        title={legalModal === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
      >
        <Text style={styles.modalBody}>
          {legalModal === 'terms'
            ? 'BarberQueue provides virtual queue management for participating barber shops. Estimated waiting times are informational estimates and not guaranteed appointments.'
            : 'BarberQueue uses your email address for OTP authentication and optional contact information solely to manage your queue tokens and reminders. Your private contact details are never displayed in public queue views.'}
        </Text>
        <Button title="Close" onPress={() => setLegalModal(null)} />
      </ModalSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    justifyContent: 'space-between',
    gap: spacing.xl,
  },
  topRow: {
    marginTop: spacing.sm,
  },
  statusRow: {
    marginTop: -spacing.sm,
  },
  hero: {
    gap: spacing.sm,
  },
  headline: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subheadline: {
    ...typography.body,
    color: colors.textSecondary,
  },
  cards: {
    gap: spacing.md,
  },
  customerCard: {
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  modeIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerIcon: {
    backgroundColor: colors.primary,
  },
  ownerIcon: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  cardTextBlock: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  cardDescription: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  noteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  noteText: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
  footer: {
    gap: spacing.md,
    marginTop: 'auto',
    paddingBottom: spacing.sm,
  },
  legalRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  legalLink: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  legalSeparator: {
    ...typography.caption,
    color: colors.textMuted,
  },
  modalBody: {
    ...typography.body,
    color: colors.textSecondary,
  },
});
