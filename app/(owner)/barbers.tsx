import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AlertBanner, Badge, Button, Card, EmptyState, Header, Input, Screen } from '@/components';
import {
  createBarber,
  updateBarberAvailability,
} from '@/features/owner/ownerQueueService';
import { barberNameSchema } from '@/features/owner/validation';
import { formatQueueError } from '@/features/queue/queueService';
import { useShopStore } from '@/store/useShopStore';
import { useOwnerQueueStore } from '@/store/useOwnerQueueStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { Barber } from '@/types/app';

export default function BarberManagementScreen() {
  const router = useRouter();
  const shop = useShopStore((state) => state.shop);
  const barbers = useOwnerQueueStore((state) => state.barbers);
  const refreshBarbers = useOwnerQueueStore((state) => state.refreshBarbers);
  const upsertBarber = useOwnerQueueStore((state) => state.upsertBarber);

  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    if (shop?.id) {
      void refreshBarbers(shop.id);
    }
  }, [refreshBarbers, shop?.id]);

  const handleAdd = async () => {
    if (!shop) return;
    setNameError(undefined);
    setServerError(null);

    const parsed = barberNameSchema.safeParse(newName);
    if (!parsed.success) {
      setNameError(parsed.error.issues[0]?.message ?? 'Enter a valid name.');
      return;
    }

    setAdding(true);
    try {
      const created = await createBarber(shop.id, parsed.data);
      upsertBarber(created);
      setNewName('');
    } catch (err) {
      setServerError(formatQueueError(err));
    } finally {
      setAdding(false);
    }
  };

  const handleToggleAvailability = async (barber: Barber, nextAvailable: boolean) => {
    setServerError(null);
    setTogglingId(barber.id);
    try {
      const updated = await updateBarberAvailability(barber.id, nextAvailable);
      upsertBarber(updated);
    } catch (err) {
      setServerError(formatQueueError(err));
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <Screen padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Barber Profiles"
        subtitle="Managed inside Shop Owner Mode"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(owner)/settings'))}
      />

      {!shop ? (
        <EmptyState
          icon="storefront-outline"
          title="Shop required"
          message="Create your shop first to add barber profiles."
          actionLabel="Start Shop Setup"
          onAction={() => router.replace('/(owner)/onboarding')}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Card style={styles.addCard}>
            <Text style={styles.sectionTitle}>Add Barber Profile</Text>
            <Text style={styles.note}>
              Barbers do not have separate logins in BarberQueue. You assign tokens and toggle
              availability from here.
            </Text>
            <Input
              label="Display name"
              placeholder="e.g. Ravi Kumar"
              value={newName}
              onChangeText={(text) => {
                setNewName(text);
                if (nameError) setNameError(undefined);
              }}
              error={nameError}
              editable={!adding}
            />
            <Button
              title="Add Barber"
              loading={adding}
              onPress={() => void handleAdd()}
            />
          </Card>

          {serverError ? <AlertBanner variant="error" message={serverError} /> : null}

          <Text style={styles.sectionTitle}>Your Barbers ({barbers.length})</Text>
          {barbers.length === 0 ? (
            <Card>
              <EmptyState
                icon="people-outline"
                title="No barber profiles yet"
                message="Add barbers to assign tokens and improve multi-barber ETA estimates in Sprint 5."
              />
            </Card>
          ) : (
            barbers.map((barber) => (
              <Card key={barber.id} style={styles.barberCard}>
                <View style={styles.barberRow}>
                  <View style={styles.barberInfo}>
                    <Text style={styles.barberName}>{barber.display_name}</Text>
                    <Badge
                      label={barber.is_available ? 'Available' : 'Unavailable'}
                      tone={barber.is_available ? 'success' : 'warning'}
                    />
                  </View>
                  <Switch
                    value={barber.is_available}
                    disabled={togglingId === barber.id}
                    onValueChange={(val) => void handleToggleAvailability(barber, val)}
                    trackColor={{ false: colors.borderStrong, true: colors.primaryBorder }}
                    thumbColor={barber.is_available ? colors.primary : colors.surface}
                  />
                </View>
              </Card>
            ))
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  addCard: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  note: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
  },
  barberCard: {
    padding: spacing.md,
  },
  barberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  barberInfo: {
    gap: spacing.xs,
    flex: 1,
  },
  barberName: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
});
