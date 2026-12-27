import React, { useState } from 'react';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, Card, Header, Screen } from '@/components';
import { completeUserProfile, formatAuthError } from '@/features/auth/authService';
import { ProfileForm } from '@/features/auth/components/ProfileForm';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, spacing, typography } from '@/theme';
import type { AppMode } from '@/types/app';

export default function CompleteProfileScreen() {
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const setProfile = useAuthStore((state) => state.setProfile);

  const intendedMode: AppMode = mode === 'owner' ? 'owner' : 'customer';

  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  if (!user) {
    return <Redirect href="/welcome" />;
  }

  const handleSubmit = async (values: {
    fullName: string;
    phone: string;
    acceptedTerms: boolean;
  }) => {
    setServerError(null);
    setLoading(true);
    try {
      const updated = await completeUserProfile({
        fullName: values.fullName,
        phone: values.phone,
        intendedMode,
        acceptedTerms: values.acceptedTerms,
      });

      setProfile(updated);

      if (intendedMode === 'owner' && updated.is_owner) {
        router.replace('/(owner)/onboarding');
        return;
      }

      router.replace('/(customer)/home');
    } catch (error) {
      setServerError(formatAuthError(error, 'Could not save your profile.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Complete Your Profile"
        subtitle={intendedMode === 'owner' ? 'Shop Owner Mode' : 'Customer Mode'}
      />

      <View style={styles.content}>
        <View style={styles.intro}>
          <Badge
            label={intendedMode === 'owner' ? 'Shop Owner Account' : 'Customer Account'}
            tone="primary"
          />
          <Text style={styles.title}>Almost ready!</Text>
          <Text style={styles.subtitle}>
            {intendedMode === 'owner'
              ? 'Add your owner details so customers and queue audit logs show the right name.'
              : 'Add your name so barber shops can call your token cleanly.'}
          </Text>
        </View>

        <Card>
          <ProfileForm
            email={user.email ?? profile?.email ?? ''}
            initialFullName={profile?.full_name ?? ''}
            initialPhone={profile?.phone ?? ''}
            requireTerms
            submitLabel={
              intendedMode === 'owner' ? 'Save & Continue to Shop Setup' : 'Save & Enter App'
            }
            loading={loading}
            serverError={serverError}
            onSubmit={(values) => void handleSubmit(values)}
          />
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    padding: spacing.xl,
    gap: spacing.xl,
  },
  intro: {
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
});
