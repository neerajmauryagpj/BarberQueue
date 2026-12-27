import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, EmptyState, Header, LoadingState, Screen } from '@/components';
import { formatShopError, updateShopProfile } from '@/features/shops/shopService';
import {
  ShopProfileForm,
  type ShopProfileFormValues,
} from '@/features/shops/components/ShopProfileForm';
import { useAuthStore } from '@/store/useAuthStore';
import { useShopStore } from '@/store/useShopStore';
import { spacing } from '@/theme';

export default function EditShopProfileScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const shop = useShopStore((state) => state.shop);
  const loadingShop = useShopStore((state) => state.loading);
  const loadOwnerShop = useShopStore((state) => state.loadOwnerShop);
  const setShop = useShopStore((state) => state.setShop);

  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (user?.id && !shop) {
      void loadOwnerShop(user.id);
    }
  }, [loadOwnerShop, shop, user?.id]);

  const handleSave = async (values: ShopProfileFormValues) => {
    if (!shop) return;
    setServerError(null);
    setSuccessMessage(null);
    setSaving(true);
    try {
      const updated = await updateShopProfile({
        shopId: shop.id,
        ...values,
      });
      setShop(updated);
      setSuccessMessage('Shop profile updated successfully.');
    } catch (error) {
      setServerError(formatShopError(error, 'Could not update shop profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Edit Shop Profile"
        subtitle={shop?.name ?? 'Shop details'}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(owner)/settings'))}
      />

      <View style={styles.content}>
        {loadingShop && !shop ? (
          <LoadingState message="Loading shop profile..." />
        ) : !shop ? (
          <EmptyState
            icon="storefront-outline"
            title="No shop created yet"
            message="Complete the shop setup wizard first."
            actionLabel="Start Shop Setup"
            onAction={() => router.replace('/(owner)/onboarding')}
          />
        ) : (
          <Card>
            <ShopProfileForm
              initialValues={{
                name: shop.name,
                description: shop.description,
                address: shop.address,
                locality: shop.locality,
                phone: shop.phone ?? '',
                email: shop.email ?? '',
              }}
              submitLabel="Save Shop Profile"
              loading={saving}
              serverError={serverError}
              successMessage={successMessage}
              onSubmit={(values) => void handleSave(values)}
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
