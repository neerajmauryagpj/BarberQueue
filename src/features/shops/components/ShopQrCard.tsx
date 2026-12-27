import React from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card } from '@/components';
import { getShopShareUrl } from '@/features/shops/constants';
import { colors, radius, spacing, typography } from '@/theme';

interface ShopQrCardProps {
  shopId: string;
  shopName: string;
  locality: string;
  onPreviewPublic?: () => void;
}

export function ShopQrCard({ shopId, shopName, locality, onPreviewPublic }: ShopQrCardProps) {
  const shareUrl = getShopShareUrl(shopId);

  const handleShare = async () => {
    try {
      await Share.share({
        title: `${shopName} — BarberQueue`,
        message: `Join the virtual queue at ${shopName} (${locality}) on BarberQueue:\n${shareUrl}`,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <Card style={styles.card}>
      <Text style={styles.shopName}>{shopName}</Text>
      <Text style={styles.locality}>{locality}</Text>

      <View style={styles.qrFrame}>
        <QRCode value={shareUrl} size={210} color={colors.textPrimary} backgroundColor={colors.surface} />
      </View>

      <Text style={styles.hint}>
        Display this QR code at your counter so customers can open your shop profile and join the queue.
      </Text>

      <View style={styles.linkBox}>
        <Ionicons name="link-outline" size={16} color={colors.primary} />
        <Text selectable numberOfLines={2} style={styles.linkText}>
          {shareUrl}
        </Text>
      </View>

      <View style={styles.actions}>
        <Button
          title="Share Shop Link"
          onPress={() => void handleShare()}
          leftIcon={<Ionicons name="share-social-outline" size={18} color={colors.textOnPrimary} />}
        />
        {onPreviewPublic ? (
          <Button
            title="Preview Public Shop Profile"
            variant="outline"
            onPress={onPreviewPublic}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: spacing.md,
  },
  shopName: {
    ...typography.heading,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  locality: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: -spacing.xs,
  },
  qrFrame: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginVertical: spacing.sm,
  },
  hint: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 300,
  },
  linkBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    width: '100%',
  },
  linkText: {
    ...typography.small,
    color: colors.primary,
    flex: 1,
  },
  actions: {
    width: '100%',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
