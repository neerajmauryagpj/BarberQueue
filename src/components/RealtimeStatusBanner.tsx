import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { RealtimeStatus } from '@/features/realtime/useRealtimeSync';
import { colors, radius, spacing, typography } from '@/theme';

interface RealtimeStatusBannerProps {
  status: RealtimeStatus;
  justUpdated?: boolean;
}

export function RealtimeStatusBanner({
  status,
  justUpdated = false,
}: RealtimeStatusBannerProps) {
  if (status === 'offline') {
    return (
      <View accessibilityRole="alert" style={[styles.bar, styles.offline]}>
        <Ionicons name="cloud-offline-outline" size={14} color={colors.danger} />
        <Text style={[styles.text, styles.offlineText]}>
          Offline — showing last synced queue
        </Text>
      </View>
    );
  }

  if (status === 'reconnecting') {
    return (
      <View accessibilityLiveRegion="polite" style={[styles.bar, styles.reconnecting]}>
        <Ionicons name="sync-outline" size={14} color={colors.warning} />
        <Text style={[styles.text, styles.reconnectingText]}>
          Reconnecting to live queue...
        </Text>
      </View>
    );
  }

  if (justUpdated) {
    return (
      <View accessibilityLiveRegion="polite" style={[styles.bar, styles.updated]}>
        <Ionicons name="checkmark-circle-outline" size={14} color={colors.primary} />
        <Text style={[styles.text, styles.updatedText]}>Queue updated</Text>
      </View>
    );
  }

  if (status === 'live') {
    return (
      <View style={[styles.bar, styles.live]}>
        <View style={styles.liveDot} />
        <Text style={[styles.text, styles.liveText]}>Live updates active</Text>
      </View>
    );
  }

  return (
    <View style={[styles.bar, styles.connecting]}>
      <Text style={[styles.text, styles.connectingText]}>Connecting...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  text: {
    ...typography.small,
  },
  live: {
    backgroundColor: colors.successSoft,
    borderColor: colors.successBorder,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: radius.full,
    backgroundColor: colors.success,
  },
  liveText: {
    color: colors.success,
  },
  updated: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
  },
  updatedText: {
    color: colors.primary,
  },
  reconnecting: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warningBorder,
  },
  reconnectingText: {
    color: colors.warning,
  },
  offline: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
  },
  offlineText: {
    color: colors.danger,
  },
  connecting: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
  },
  connectingText: {
    color: colors.textSecondary,
  },
});
