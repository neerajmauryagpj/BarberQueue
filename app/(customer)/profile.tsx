import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Badge, Button, Card, Header, ModalSheet, Screen } from '@/components';
import {
  formatAuthError,
  switchActiveMode,
  updateUserProfile,
} from '@/features/auth/authService';
import { LegalModal, type LegalDocType } from '@/features/auth/components/LegalConsent';
import { ProfileForm } from '@/features/auth/components/ProfileForm';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, spacing, typography } from '@/theme';

export default function CustomerProfileScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const setProfile = useAuthStore((state) => state.setProfile);
  const signOut = useAuthStore((state) => state.signOut);
  const isSigningOut = useAuthStore((state) => state.isSigningOut);

  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showSignOutModal, setShowSignOutModal] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);

  const handleSave = async (values: { fullName: string; phone: string }) => {
    setServerError(null);
    setSuccessMessage(null);
    setSaving(true);
    try {
      const updated = await updateUserProfile({
        fullName: values.fullName,
        phone: values.phone,
      });
      setProfile(updated);
      setSuccessMessage('Profile updated successfully.');
    } catch (error) {
      setServerError(formatAuthError(error, 'Unable to update your profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchToOwner = async () => {
    setServerError(null);
    setSwitching(true);
    try {
      const updated = await switchActiveMode('owner');
      setProfile(updated);
      router.replace('/(owner)/dashboard');
    } catch (error) {
      setServerError(formatAuthError(error, 'Unable to switch to Shop Owner Mode.'));
    } finally {
      setSwitching(false);
    }
  };

  const handleConfirmSignOut = async () => {
    setShowSignOutModal(false);
    await signOut();
    router.replace('/welcome');
  };

  return (
    <Screen scroll padded={false} edges={['top', 'left', 'right']}>
      <Header title="Profile" subtitle="Customer account settings" />

      <View style={styles.content}>
        <Card style={styles.section}>
          <View style={styles.badgeRow}>
            <Badge label="Customer Mode" tone="primary" />
            {profile?.is_owner ? <Badge label="Shop Owner Authorized" tone="success" /> : null}
          </View>
          <ProfileForm
            email={user?.email ?? profile?.email ?? ''}
            initialFullName={profile?.full_name ?? ''}
            initialPhone={profile?.phone ?? ''}
            submitLabel="Save Profile Changes"
            loading={saving}
            serverError={serverError}
            successMessage={successMessage}
            onSubmit={(values) => void handleSave(values)}
          />
        </Card>

        {profile?.is_owner ? (
          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Shop Owner Access</Text>
            <Text style={styles.sectionDesc}>
              Switch back to Shop Owner Mode to manage your shop queue and services.
            </Text>
            <Button
              title="Switch to Shop Owner Mode"
              variant="secondary"
              loading={switching}
              onPress={() => void handleSwitchToOwner()}
            />
          </Card>
        ) : null}

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Reminders & Alerts</Text>
          <Text style={styles.sectionDesc}>
            Enable push notifications and configure your 15-minute or 30-minute turn reminders.
          </Text>
          <Button
            title="Notification Settings & Inbox"
            variant="secondary"
            onPress={() => router.push('/(customer)/notifications')}
          />
        </Card>

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Legal & Account</Text>
          <View style={styles.linkRow}>
            <Pressable hitSlop={8} onPress={() => setLegalDoc('terms')}>
              <Text style={styles.link}>Terms of Service</Text>
            </Pressable>
            <Text style={styles.dot}>•</Text>
            <Pressable hitSlop={8} onPress={() => setLegalDoc('privacy')}>
              <Text style={styles.link}>Privacy Policy</Text>
            </Pressable>
          </View>
          <Button
            title="Sign Out"
            variant="outline"
            loading={isSigningOut}
            onPress={() => setShowSignOutModal(true)}
          />
        </Card>
      </View>

      <ModalSheet
        visible={showSignOutModal}
        onClose={() => setShowSignOutModal(false)}
        title="Sign out of BarberQueue?"
      >
        <Text style={styles.modalText}>
          You will need to verify your email with a new OTP code the next time you sign in.
        </Text>
        <View style={styles.modalActions}>
          <Button
            title="Cancel"
            variant="outline"
            onPress={() => setShowSignOutModal(false)}
            fullWidth={false}
            style={styles.modalBtn}
          />
          <Button
            title="Sign Out"
            variant="danger"
            onPress={() => void handleConfirmSignOut()}
            fullWidth={false}
            style={styles.modalBtn}
          />
        </View>
      </ModalSheet>

      <LegalModal visibleDoc={legalDoc} onClose={() => setLegalDoc(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.md,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  sectionDesc: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  link: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  dot: {
    ...typography.caption,
    color: colors.textMuted,
  },
  modalText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'flex-end',
  },
  modalBtn: {
    flex: 1,
  },
});
