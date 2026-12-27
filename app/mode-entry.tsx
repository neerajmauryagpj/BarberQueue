import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Card, Header, Screen } from '@/components';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing, typography } from '@/theme';

export default function ModeEntryScreen() {
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isOwner = mode === 'owner';
  const supabaseReachable = useAppStore((state) => state.supabaseReachable);

  return (
    <Screen padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title={isOwner ? 'Shop Owner Mode' : 'Customer Mode'}
        subtitle="Authentication (Sprint 1)"
        onBack={() => router.back()}
      />
      <View style={styles.content}>
        <Card style={styles.card}>
          <View style={styles.iconWrap}>
            <Ionicons
              name={isOwner ? 'storefront-outline' : 'person-outline'}
              size={28}
              color={colors.primary}
            />
          </View>
          <Badge
            label={supabaseReachable ? 'Supabase Connected' : 'Setup Verified'}
            tone={supabaseReachable ? 'success' : 'neutral'}
          />
          <Text style={styles.title}>
            {isOwner ? 'Shop Owner Email OTP Sign-In' : 'Customer Email OTP Sign-In'}
          </Text>
          <Text style={styles.description}>
            {isOwner
              ? 'Sprint 0 foundation is complete. In Sprint 1, Email OTP login, owner onboarding, and protected owner routes will be added here.'
              : 'Sprint 0 foundation is complete. In Sprint 1, Email OTP login, session persistence, and customer profile setup will be added here.'}
          </Text>
        </Card>

        <View style={styles.footer}>
          <Button title="Choose Another Mode" variant="outline" onPress={() => router.back()} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    padding: spacing.xl,
    justifyContent: 'space-between',
  },
  card: {
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
  },
  footer: {
    gap: spacing.sm,
  },
});
