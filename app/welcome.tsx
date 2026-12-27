import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AlertBanner, Badge, BrandLogo, Button, Card, Screen } from '@/components';
import { LegalModal, type LegalDocType } from '@/features/auth/components/LegalConsent';
import { getPostAuthRoute } from '@/features/auth/routing';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { AppMode } from '@/types/app';

export default function WelcomeScreen() {
  const router = useRouter();
  const { isOffline } = useNetworkStatus();
  const supabaseReachable = useAppStore((state) => state.supabaseReachable);
  const setSelectedMode = useAppStore((state) => state.setSelectedMode);
  const session = useAuthStore((state) => state.session);
  const profile = useAuthStore((state) => state.profile);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);

  const handleSelectMode = (mode: AppMode) => {
    setSelectedMode(mode);

    if (session) {
      router.replace(getPostAuthRoute(profile, mode));
      return;
    }

    router.push({
      pathname: '/(auth)/login',
      params: { mode },
    });
  };

  return (
    <Screen scroll edges={['top', 'bottom', 'left', 'right']} contentContainerStyle={styles.content}>
      <View style={styles.brandSection}>
        <BrandLogo />
        {isOffline ? (
          <Badge label="Offline" tone="warning" />
        ) : supabaseReachable ? (
          <Badge label="Live & Connected" tone="success" />
        ) : (
          <Badge label="Checking connection" tone="info" />
        )}
      </View>

      <View style={styles.hero}>
        <Text style={styles.headline}>Join the queue from your phone.</Text>
        <Text style={styles.subheadline}>
          Skip the waiting room. Track your live token and arrive right when your turn is near.
        </Text>
      </View>

      <View style={styles.cards}>
        <Card
          variant="highlighted"
          onPress={() => handleSelectMode('customer')}
          accessibilityLabel="I'm a Customer"
          accessibilityHint="Find a barber shop and join its virtual queue"
          style={styles.modeCard}
        >
          <View style={styles.cardRow}>
            <View style={[styles.modeIcon, styles.customerIcon]}>
              <Ionicons name="person-outline" size={24} color={colors.textOnPrimary} />
            </View>
            <View style={styles.cardTextBlock}>
              <Text style={styles.cardTitle}>I’m a Customer</Text>
              <Text style={styles.cardDescription}>
                Discover shops, get a token, and track live estimated wait times.
              </Text>
            </View>
            <View style={styles.arrowCircle}>
              <Ionicons name="chevron-forward" size={18} color={colors.primary} />
            </View>
          </View>
        </Card>

        <Card
          variant="elevated"
          onPress={() => handleSelectMode('owner')}
          accessibilityLabel="I own a Shop"
          accessibilityHint="Manage your barber shop queue, walk-ins, and services"
          style={styles.modeCard}
        >
          <View style={styles.cardRow}>
            <View style={[styles.modeIcon, styles.ownerIcon]}>
              <Ionicons name="storefront-outline" size={24} color={colors.primary} />
            </View>
            <View style={styles.cardTextBlock}>
              <Text style={styles.cardTitle}>I own a Shop</Text>
              <Text style={styles.cardDescription}>
                Manage online and walk-in queues, services, and barbers easily.
              </Text>
            </View>
            <View style={styles.arrowCircleMuted}>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </View>
          </View>
        </Card>
      </View>

      <View style={styles.quickLinks}>
        <Button
          title="Browse Public Barber Shops"
          variant="outline"
          onPress={() => router.push('/shops')}
          leftIcon={<Ionicons name="search-outline" size={18} color={colors.textPrimary} />}
        />

        <View style={styles.registerLinks}>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() =>
              router.push({ pathname: '/(auth)/register', params: { mode: 'customer' } })
            }
          >
            <Text style={styles.link}>Customer Register</Text>
          </Pressable>
          <Text style={styles.dot}>•</Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() =>
              router.push({ pathname: '/(auth)/register', params: { mode: 'owner' } })
            }
          >
            <Text style={styles.link}>Register Shop Owner</Text>
          </Pressable>
        </View>
      </View>

      <AlertBanner
        variant="info"
        icon="mail-outline"
        message="Sign-in uses secure Email OTP verification. Phone SMS OTP is not used."
      />

      <View style={styles.footer}>
        {isOffline ? (
          <Button
            title="Check Network Status"
            variant="outline"
            onPress={() =>
              router.push({ pathname: '/network-error', params: { reason: 'offline' } })
            }
          />
        ) : null}

        <View style={styles.legalRow}>
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => setLegalDoc('terms')}>
            <Text style={styles.legalLink}>Terms of Service</Text>
          </Pressable>
          <Text style={styles.dot}>•</Text>
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => setLegalDoc('privacy')}>
            <Text style={styles.legalLink}>Privacy Policy</Text>
          </Pressable>
        </View>
      </View>

      <LegalModal visibleDoc={legalDoc} onClose={() => setLegalDoc(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingVertical: spacing['2xl'],
    gap: spacing.xl,
  },
  brandSection: {
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  hero: {
    gap: spacing.xs + 2,
  },
  headline: {
    ...typography.title,
    fontSize: 26,
    lineHeight: 32,
    color: colors.textPrimary,
  },
  subheadline: {
    ...typography.body,
    color: colors.textSecondary,
  },
  cards: {
    gap: spacing.md,
  },
  modeCard: {
    padding: spacing.lg,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  modeIcon: {
    width: 50,
    height: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerIcon: {
    backgroundColor: colors.primary,
  },
  ownerIcon: {
    backgroundColor: colors.infoSoft,
    borderWidth: 1,
    borderColor: colors.infoBorder,
  },
  cardTextBlock: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  cardDescription: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  arrowCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowCircleMuted: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLinks: {
    gap: spacing.md,
  },
  registerLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  link: {
    ...typography.label,
    color: colors.primary,
  },
  footer: {
    gap: spacing.md,
    marginTop: 'auto',
    paddingTop: spacing.xs,
  },
  legalRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  legalLink: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  dot: {
    ...typography.caption,
    color: colors.textPlaceholder,
  },
});
