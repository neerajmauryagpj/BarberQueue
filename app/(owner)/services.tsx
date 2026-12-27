import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  Header,
  LoadingState,
  Screen,
} from '@/components';
import { formatDuration, formatPrice } from '@/features/shops/constants';
import { formatShopError, updateShopService } from '@/features/shops/shopService';
import { useAuthStore } from '@/store/useAuthStore';
import { useShopStore } from '@/store/useShopStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { ShopService } from '@/types/app';

export default function OwnerServicesScreen() {
  const router = useRouter();
  const userId = useAuthStore((state) => state.user?.id);
  const shop = useShopStore((state) => state.shop);
  const services = useShopStore((state) => state.services);
  const loading = useShopStore((state) => state.loading);
  const loadOwnerShop = useShopStore((state) => state.loadOwnerShop);
  const refreshServices = useShopStore((state) => state.refreshServices);
  const upsertService = useShopStore((state) => state.upsertService);

  const [refreshing, setRefreshing] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (userId) {
      void loadOwnerShop(userId);
    }
  }, [loadOwnerShop, userId]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setActionError(null);
    try {
      if (shop) {
        await refreshServices();
      } else if (userId) {
        await loadOwnerShop(userId, true);
      }
    } catch (error) {
      setActionError(formatShopError(error));
    } finally {
      setRefreshing(false);
    }
  }, [loadOwnerShop, refreshServices, shop, userId]);

  const handleToggleActive = async (service: ShopService, nextActive: boolean) => {
    setActionError(null);
    setTogglingId(service.id);
    try {
      const updated = await updateShopService({
        serviceId: service.id,
        name: service.name,
        description: service.description,
        durationMinutes: service.duration_minutes,
        price: service.price,
        isActive: nextActive,
      });
      upsertService(updated);
    } catch (error) {
      setActionError(formatShopError(error, 'Could not update service status.'));
    } finally {
      setTogglingId(null);
    }
  };

  const activeCount = services.filter((s) => s.is_active).length;

  return (
    <Screen padded={false} edges={['top', 'left', 'right']}>
      <Header
        title="Services"
        subtitle={shop ? `${activeCount} active · ${services.length} total` : 'Manage services'}
        rightAction={
          shop ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add service"
              hitSlop={8}
              onPress={() => router.push('/(owner)/service-form')}
              style={styles.addBtn}
            >
              <Ionicons name="add" size={22} color={colors.textOnPrimary} />
            </Pressable>
          ) : undefined
        }
      />

      {loading && !shop ? (
        <LoadingState message="Loading services..." />
      ) : !shop ? (
        <EmptyState
          icon="storefront-outline"
          title="Create your shop first"
          message="Complete the shop setup wizard to add services and open your queue."
          actionLabel="Start Shop Setup"
          onAction={() => router.push('/(owner)/onboarding')}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void onRefresh()}
              tintColor={colors.primary}
            />
          }
        >
          {activeCount === 0 ? (
            <AlertBanner
              variant="warning"
              message="Add at least one active service before opening your queue to customers."
            />
          ) : null}

          {actionError ? <AlertBanner variant="error" message={actionError} /> : null}

          {services.length === 0 ? (
            <Card style={styles.emptyCard}>
              <EmptyState
                icon="cut-outline"
                title="No services yet"
                message="Add haircuts, beard trims, and grooming services with durations and prices."
                actionLabel="Add First Service"
                onAction={() => router.push('/(owner)/service-form')}
              />
            </Card>
          ) : (
            <View style={styles.list}>
              {services.map((service) => (
                <Card
                  key={service.id}
                  onPress={() =>
                    router.push({
                      pathname: '/(owner)/service-form',
                      params: { serviceId: service.id },
                    })
                  }
                  style={[styles.serviceCard, !service.is_active && styles.inactiveCard]}
                >
                  <View style={styles.serviceTop}>
                    <View style={styles.serviceInfo}>
                      <Text style={styles.serviceName}>{service.name}</Text>
                      <View style={styles.metaRow}>
                        <Badge
                          label={service.is_active ? 'Active' : 'Inactive'}
                          tone={service.is_active ? 'success' : 'neutral'}
                        />
                        <Text style={styles.metaText}>
                          {formatDuration(service.duration_minutes)} · {formatPrice(service.price)}
                        </Text>
                      </View>
                    </View>

                    <Switch
                      value={service.is_active}
                      disabled={togglingId === service.id}
                      onValueChange={(val) => void handleToggleActive(service, val)}
                      trackColor={{ false: colors.borderStrong, true: colors.primaryBorder }}
                      thumbColor={service.is_active ? colors.primary : colors.surface}
                    />
                  </View>

                  {service.description ? (
                    <Text numberOfLines={2} style={styles.description}>
                      {service.description}
                    </Text>
                  ) : null}

                  <Text style={styles.editHint}>Tap to edit details</Text>
                </Card>
              ))}

              <Button
                title="Add New Service"
                variant="secondary"
                onPress={() => router.push('/(owner)/service-form')}
                leftIcon={<Ionicons name="add-circle-outline" size={18} color={colors.primary} />}
              />
            </View>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: spacing.xl,
    gap: spacing.md,
    flexGrow: 1,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.warningBorder,
  },
  warningText: {
    ...typography.caption,
    color: colors.warning,
    flex: 1,
    fontWeight: '600',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
  },
  emptyCard: {
    flex: 1,
    justifyContent: 'center',
  },
  list: {
    gap: spacing.md,
  },
  serviceCard: {
    gap: spacing.sm,
  },
  inactiveCard: {
    opacity: 0.78,
    backgroundColor: colors.surfaceMuted,
  },
  serviceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  serviceInfo: {
    flex: 1,
    gap: spacing.xs,
  },
  serviceName: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metaText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  description: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  editHint: {
    ...typography.small,
    color: colors.primary,
  },
});
