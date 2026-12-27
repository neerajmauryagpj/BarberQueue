import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Badge, Button, Card, Header, ModalSheet, Screen } from '@/components';
import { Ionicons } from '@expo/vector-icons';
import {
  formatAuthError,
  switchActiveMode,
  updateUserProfile,
} from '@/features/auth/authService';
import { LegalModal, type LegalDocType } from '@/features/auth/components/LegalConsent';
import { ProfileForm } from '@/features/auth/components/ProfileForm';
import { useAuthStore } from '@/store/useAuthStore';
import { useShopStore } from '@/store/useShopStore';
import { colors, spacing, typography } from '@/theme';

export default function OwnerSettingsScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const shop = useShopStore((state) => state.shop);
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
      setSuccessMessage('Owner profile updated successfully.');
    } catch (error) {
      setServerError(formatAuthError(error, 'Unable to update your profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchToCustomer = async () => {
    setServerError(null);
    setSwitching(true);
    try {
      const updated = await switchActiveMode('customer');
      setProfile(updated);
      router.replace('/(customer)/home');
    } catch (error) {
      setServerError(formatAuthError(error, 'Unable to switch to Customer Mode.'));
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
      <Header title="Settings" subtitle="Owner profile & shop configuration" />

      <View style={styles.content}>
        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Shop Management</Text>
          {shop ? (
            <>
              <Text style={styles.sectionDesc}>
                {shop.name} · {shop.locality}
              </Text>
              <Button
                title="Edit Shop Profile"
                variant="outline"
                onPress={() => router.push('/(owner)/shop-profile')}
                leftIcon={<Ionicons name="storefront-outline" size={18} color={colors.textPrimary} />}
              />
              <Button
                title="Business Hours & Queue Rules"
                variant="outline"
                onPress={() => router.push('/(owner)/business-hours')}
                leftIcon={<Ionicons name="time-outline" size={18} color={colors.textPrimary} />}
              />
              <Button
                title="Manage Barbers"
                variant="outline"
                onPress={() => router.push('/(owner)/barbers')}
                leftIcon={<Ionicons name="people-outline" size={18} color={colors.textPrimary} />}
              />
              <Button
                title="Shop QR Code & Share Link"
                variant="outline"
                onPress={() => router.push('/(owner)/shop-qr')}
                leftIcon={<Ionicons name="qr-code-outline" size={18} color={colors.textPrimary} />}
              />
              <Button
                title="Queue Reports"
                variant="outline"
                onPress={() => router.push('/(owner)/reports')}
                leftIcon={<Ionicons name="bar-chart-outline" size={18} color={colors.textPrimary} />}
              />
            </>
          ) : (
            <Button
              title="Set Up Your Shop"
              onPress={() => router.push('/(owner)/onboarding')}
            />
          )}
        </Card>

        <Card style={styles.section}>
          <Badge label="Shop Owner Mode" tone="success" />
          <ProfileForm
            email={user?.email ?? profile?.email ?? ''}
            initialFullName={profile?.full_name ?? ''}
            initialPhone={profile?.phone ?? ''}
            submitLabel="Save Owner Profile"
            loading={saving}
            serverError={serverError}
            successMessage={successMessage}
            onSubmit={(values) => void handleSave(values)}
          />
        </Card>

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Switch Mode</Text>
          <Text style={styles.sectionDesc}>
            Need to join another shop’s queue as a customer? Switch cleanly without signing out.
          </Text>
          <Button
            title="Switch to Customer Mode"
            variant="secondary"
            loading={switching}
            onPress={() => void handleSwitchToCustomer()}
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
