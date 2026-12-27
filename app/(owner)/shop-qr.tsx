import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { EmptyState, Header, LoadingState, Screen } from '@/components';
import { ShopQrCard } from '@/features/shops/components/ShopQrCard';
import { useAuthStore } from '@/store/useAuthStore';
import { useShopStore } from '@/store/useShopStore';
import { spacing } from '@/theme';

export default function ShopQrScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const shop = useShopStore((state) => state.shop);
  const loading = useShopStore((state) => state.loading);
  const loadOwnerShop = useShopStore((state) => state.loadOwnerShop);

  useEffect(() => {
    if (user?.id && !shop) {
      void loadOwnerShop(user.id);
    }
  }, [loadOwnerShop, shop, user?.id]);

  return (
    <Screen scroll padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Shop QR Code"
        subtitle="Share with customers"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(owner)/dashboard'))}
      />

      <View style={styles.content}>
        {loading && !shop ? (
          <LoadingState message="Generating QR code..." />
        ) : !shop ? (
          <EmptyState
            icon="qr-code-outline"
            title="No shop created yet"
            message="Complete the shop setup wizard to generate your unique shop QR code."
            actionLabel="Start Shop Setup"
            onAction={() => router.replace('/(owner)/onboarding')}
          />
        ) : (
          <ShopQrCard
            shopId={shop.id}
            shopName={shop.name}
            locality={shop.locality}
            onPreviewPublic={() => router.push(`/shop/${shop.id}` as Href)}
          />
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
