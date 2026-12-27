import React, { useCallback, useEffect, useState } from 'react';
import { Linking, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Card, EmptyState, Header, LoadingState, Screen } from '@/components';
import {
  fetchMyNotifications,
  getPermissionStatus,
  markNotificationRead,
  requestAndRegisterPushToken,
  updateNotificationPreferences,
} from '@/features/notifications/notificationService';
import { formatAuthError } from '@/features/auth/authService';
import { formatClockTime } from '@/features/queue/utils';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { NotificationJob } from '@/types/app';

export default function NotificationsScreen() {
  const router = useRouter();
  const userId = useAuthStore((state) => state.user?.id);
  const profile = useAuthStore((state) => state.profile);
  const setProfile = useAuthStore((state) => state.setProfile);

  const [permission, setPermission] = useState<'granted' | 'denied' | 'undetermined'>('undetermined');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [enabling, setEnabling] = useState(false);

  const [notify15m, setNotify15m] = useState(profile?.notify_15m ?? true);
  const [notify30m, setNotify30m] = useState(profile?.notify_30m ?? false);
  const [notifyEtaChanges, setNotifyEtaChanges] = useState(profile?.notify_eta_changes ?? true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsFeedback, setPrefsFeedback] = useState<string | null>(null);

  const [items, setItems] = useState<NotificationJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const permStatus = await getPermissionStatus();
        if (!cancelled) {
          setPermission(permStatus);
        }
        if (userId) {
          const rows = await fetchMyNotifications(userId);
          if (!cancelled) {
            setItems(rows);
            setError(null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(formatAuthError(err, 'Unable to load notifications.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const onRefresh = useCallback(async () => {
    if (!userId) return;
    setRefreshing(true);
    try {
      const [permStatus, rows] = await Promise.all([
        getPermissionStatus(),
        fetchMyNotifications(userId),
      ]);
      setPermission(permStatus);
      setItems(rows);
      setError(null);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setRefreshing(false);
    }
  }, [userId]);

  const handleEnablePush = async () => {
    setEnabling(true);
    setStatusMessage(null);
    try {
      const res = await requestAndRegisterPushToken();
      setStatusMessage(res.message);
      if (res.status === 'registered' || res.status === 'missing_project_id') {
        setPermission('granted');
      } else if (res.status === 'denied') {
        setPermission('denied');
      }
    } finally {
      setEnabling(false);
    }
  };

  const handleSavePrefs = async (next: {
    notify15m: boolean;
    notify30m: boolean;
    notifyEtaChanges: boolean;
  }) => {
    setNotify15m(next.notify15m);
    setNotify30m(next.notify30m);
    setNotifyEtaChanges(next.notifyEtaChanges);
    setPrefsFeedback(null);
    setSavingPrefs(true);
    try {
      const updated = await updateNotificationPreferences(next);
      setProfile(updated);
      setPrefsFeedback('Reminder preferences saved.');
    } catch (err) {
      setPrefsFeedback(formatAuthError(err, 'Could not save preferences.'));
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleOpenNotification = async (job: NotificationJob) => {
    if (!job.read_at) {
      try {
        await markNotificationRead(job.id);
        setItems((prev) =>
          prev.map((item) =>
            item.id === job.id ? { ...item, read_at: new Date().toISOString() } : item,
          ),
        );
      } catch {
        // Non-blocking
      }
    }

    if (job.token_id) {
      router.push(`/token/${job.token_id}` as Href);
    }
  };

  return (
    <Screen padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Notifications"
        subtitle="Turn reminders & inbox"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(customer)/profile'))}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={colors.primary}
          />
        }
      >
        <Card style={styles.section}>
          <View style={styles.permHeader}>
            <View style={styles.iconBox}>
              <Ionicons
                name={permission === 'granted' ? 'notifications' : 'notifications-outline'}
                size={22}
                color={permission === 'granted' ? colors.success : colors.primary}
              />
            </View>
            <View style={styles.permText}>
              <Text style={styles.sectionTitle}>Push Reminders</Text>
              <Badge
                label={
                  permission === 'granted'
                    ? 'Enabled'
                    : permission === 'denied'
                      ? 'Disabled'
                      : 'Not Set Up'
                }
                tone={
                  permission === 'granted'
                    ? 'success'
                    : permission === 'denied'
                      ? 'danger'
                      : 'warning'
                }
              />
            </View>
          </View>

          <Text style={styles.desc}>
            Get alerted before your expected turn so you can reach the shop on time. Delivery
            depends on OS settings and network availability.
          </Text>

          {statusMessage ? (
            <Text style={styles.statusNote}>{statusMessage}</Text>
          ) : null}

          {permission === 'denied' ? (
            <Button
              title="Open Device Settings"
              variant="outline"
              onPress={() => void Linking.openSettings()}
            />
          ) : (
            <Button
              title={permission === 'granted' ? 'Refresh Device Push Token' : 'Enable Notifications'}
              variant={permission === 'granted' ? 'secondary' : 'primary'}
              loading={enabling}
              onPress={() => void handleEnablePush()}
            />
          )}
        </Card>

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Reminder Preferences</Text>

          <View style={styles.toggleRow}>
            <View style={styles.toggleText}>
              <Text style={styles.toggleTitle}>15-minute reminder</Text>
              <Text style={styles.toggleSub}>Recommended alert before your estimated turn.</Text>
            </View>
            <Switch
              value={notify15m}
              disabled={savingPrefs}
              onValueChange={(val) =>
                void handleSavePrefs({ notify15m: val, notify30m, notifyEtaChanges })
              }
              trackColor={{ false: colors.borderStrong, true: colors.primaryBorder }}
              thumbColor={notify15m ? colors.primary : colors.surface}
            />
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.toggleText}>
              <Text style={styles.toggleTitle}>30-minute reminder</Text>
              <Text style={styles.toggleSub}>Helpful if you live farther from the shop.</Text>
            </View>
            <Switch
              value={notify30m}
              disabled={savingPrefs}
              onValueChange={(val) =>
                void handleSavePrefs({ notify15m, notify30m: val, notifyEtaChanges })
              }
              trackColor={{ false: colors.borderStrong, true: colors.primaryBorder }}
              thumbColor={notify30m ? colors.primary : colors.surface}
            />
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.toggleText}>
              <Text style={styles.toggleTitle}>Significant ETA changes</Text>
              <Text style={styles.toggleSub}>Notify when wait shifts by 5 minutes or more.</Text>
            </View>
            <Switch
              value={notifyEtaChanges}
              disabled={savingPrefs}
              onValueChange={(val) =>
                void handleSavePrefs({ notify15m, notify30m, notifyEtaChanges: val })
              }
              trackColor={{ false: colors.borderStrong, true: colors.primaryBorder }}
              thumbColor={notifyEtaChanges ? colors.primary : colors.surface}
            />
          </View>

          {prefsFeedback ? <Text style={styles.feedbackText}>{prefsFeedback}</Text> : null}
        </Card>

        <Text style={styles.sectionTitle}>Recent Alerts</Text>
        {loading ? (
          <LoadingState message="Loading notification inbox..." />
        ) : error ? (
          <Card>
            <Text style={styles.errorText}>{error}</Text>
          </Card>
        ) : items.length === 0 ? (
          <Card>
            <EmptyState
              icon="notifications-off-outline"
              title="No alerts yet"
              message="Token confirmations, ETA updates, and reminders will appear here after you join a queue."
            />
          </Card>
        ) : (
          items.map((job) => (
            <Card
              key={job.id}
              onPress={() => void handleOpenNotification(job)}
              style={[styles.jobCard, !job.read_at && styles.unreadCard]}
            >
              <View style={styles.jobHeader}>
                <Text style={styles.jobTitle}>{job.title}</Text>
                <Text style={styles.jobTime}>
                  {formatClockTime(job.sent_at ?? job.scheduled_for)}
                </Text>
              </View>
              <Text style={styles.jobBody}>{job.body}</Text>
              <Badge
                label={
                  job.status === 'sent'
                    ? 'Delivered'
                    : job.status === 'pending'
                      ? 'Scheduled'
                      : job.status
                }
                tone={job.status === 'sent' ? 'success' : job.status === 'failed' ? 'danger' : 'warning'}
              />
            </Card>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  section: {
    gap: spacing.md,
  },
  permHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permText: {
    gap: 4,
    flex: 1,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  desc: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  statusNote: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  toggleText: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    ...typography.label,
    color: colors.textPrimary,
  },
  toggleSub: {
    ...typography.small,
    color: colors.textSecondary,
  },
  feedbackText: {
    ...typography.caption,
    color: colors.success,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
  jobCard: {
    gap: spacing.xs,
  },
  unreadCard: {
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
  },
  jobHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  jobTitle: {
    ...typography.subtitle,
    color: colors.textPrimary,
    flex: 1,
  },
  jobTime: {
    ...typography.small,
    color: colors.textMuted,
  },
  jobBody: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
