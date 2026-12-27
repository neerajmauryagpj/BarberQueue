import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Card, EmptyState, Header, Screen } from '@/components';
import {
  createShopService,
  formatShopError,
  updateShopService,
} from '@/features/shops/shopService';
import {
  ServiceForm,
  type ServiceFormValues,
} from '@/features/shops/components/ServiceForm';
import { useShopStore } from '@/store/useShopStore';
import { spacing } from '@/theme';

export default function ServiceFormScreen() {
  const router = useRouter();
  const { serviceId } = useLocalSearchParams<{ serviceId?: string }>();
  const shop = useShopStore((state) => state.shop);
  const services = useShopStore((state) => state.services);
  const upsertService = useShopStore((state) => state.upsertService);

  const existing = useMemo(
    () => (serviceId ? services.find((s) => s.id === serviceId) ?? null : null),
    [serviceId, services],
  );
  const isEdit = Boolean(serviceId);

  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const handleSubmit = async (values: ServiceFormValues) => {
    if (!shop) return;
    setServerError(null);
    setSaving(true);

    try {
      const saved =
        isEdit && existing
          ? await updateShopService({
              serviceId: existing.id,
              name: values.name,
              description: values.description,
              durationMinutes: values.durationMinutes,
              price: values.price,
              isActive: values.isActive,
            })
          : await createShopService({
              shopId: shop.id,
              name: values.name,
              description: values.description,
              durationMinutes: values.durationMinutes,
              price: values.price,
            });

      upsertService(saved);
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(owner)/services');
      }
    } catch (error) {
      setServerError(formatShopError(error, 'Could not save service.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title={isEdit ? 'Edit Service' : 'Add Service'}
        subtitle={shop?.name ?? 'Shop service'}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(owner)/services'))}
      />

      <View style={styles.content}>
        {!shop ? (
          <EmptyState
            icon="storefront-outline"
            title="Shop required"
            message="Complete the shop setup wizard before adding services."
            actionLabel="Start Shop Setup"
            onAction={() => router.replace('/(owner)/onboarding')}
          />
        ) : isEdit && !existing ? (
          <EmptyState
            icon="alert-circle-outline"
            title="Service not found"
            message="This service may have been removed or has not loaded yet."
            actionLabel="Back to Services"
            onAction={() => router.replace('/(owner)/services')}
          />
        ) : (
          <Card>
            <ServiceForm
              initialValues={
                existing
                  ? {
                      name: existing.name,
                      description: existing.description,
                      durationMinutes: existing.duration_minutes,
                      price: existing.price,
                      isActive: existing.is_active,
                    }
                  : undefined
              }
              showActiveToggle={isEdit}
              submitLabel={isEdit ? 'Save Changes' : 'Add Service'}
              loading={saving}
              serverError={serverError}
              onSubmit={(values) => void handleSubmit(values)}
            />
          </Card>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
  },
});
