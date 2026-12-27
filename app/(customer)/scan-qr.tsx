import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, EmptyState, Header, LoadingState, Screen } from '@/components';
import { parseShopQrValue } from '@/features/queue/utils';
import { colors, radius, spacing, typography } from '@/theme';

export default function ScanQrScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    if (scanned) return;
    const shopId = parseShopQrValue(result.data);
    if (!shopId) {
      setScanError('This QR code is not a valid BarberQueue shop code.');
      return;
    }

    setScanned(true);
    setScanError(null);
    router.replace(`/shop/${shopId}` as Href);
  };

  return (
    <Screen padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Scan Shop QR"
        subtitle="Point camera at the shop's BarberQueue code"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(customer)/home'))}
      />

      {!permission ? (
        <LoadingState message="Checking camera permission..." />
      ) : !permission.granted ? (
        <View style={styles.permissionBox}>
          <EmptyState
            icon="camera-outline"
            title="Camera permission needed"
            message="Allow camera access to scan a barber shop QR code and open its live queue."
            actionLabel="Allow Camera Access"
            onAction={() => void requestPermission()}
          />
        </View>
      ) : (
        <View style={styles.cameraContainer}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
          />

          <View style={styles.overlay}>
            <View style={styles.scanFrame} />
            <Text style={styles.helperText}>
              Align the shop QR code inside the frame
            </Text>

            {scanError ? (
              <View accessibilityRole="alert" style={styles.errorPill}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
                <Text style={styles.errorText}>{scanError}</Text>
              </View>
            ) : null}

            {scanned || scanError ? (
              <Button
                title="Scan Again"
                variant="secondary"
                fullWidth={false}
                onPress={() => {
                  setScanned(false);
                  setScanError(null);
                }}
              />
            ) : null}
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  permissionBox: {
    flex: 1,
    justifyContent: 'center',
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
  },
  scanFrame: {
    width: 240,
    height: 240,
    borderRadius: radius.xl,
    borderWidth: 3,
    borderColor: colors.textOnPrimary,
    backgroundColor: 'transparent',
  },
  helperText: {
    ...typography.subtitle,
    color: colors.textOnPrimary,
    textAlign: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
  errorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
});
