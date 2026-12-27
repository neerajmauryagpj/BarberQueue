import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { getSupabaseClient } from '@/lib/supabase';
import { formatAuthError } from '@/features/auth/authService';
import type { NotificationJob, UserProfile } from '@/types/app';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface PushRegistrationResult {
  status: 'registered' | 'denied' | 'simulator' | 'missing_project_id' | 'error';
  token?: string;
  message: string;
}

function getEasProjectId(): string | null {
  const raw =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId ??
    null;

  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'YOUR_EAS_PROJECT_ID') return null;
  return trimmed;
}

export async function getPermissionStatus(): Promise<Notifications.PermissionStatus> {
  const perms = await Notifications.getPermissionsAsync();
  return perms.status;
}

export async function requestAndRegisterPushToken(): Promise<PushRegistrationResult> {
  if (!Device.isDevice) {
    return {
      status: 'simulator',
      message: 'Push tokens require a physical Android or iOS device. In-app alerts still work.',
    };
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Queue Reminders',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#2563EB',
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;

    if (finalStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return {
        status: 'denied',
        message:
          'Notification permission is disabled. Enable it in device settings to get turn reminders.',
      };
    }

    const projectId = getEasProjectId();
    if (!projectId) {
      return {
        status: 'missing_project_id',
        message:
          'Notifications allowed on this device! Add your real EAS projectId in app.json to receive remote push reminders.',
      };
    }

    const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
    const expoPushToken = tokenResponse.data;

    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('register_push_token', {
      p_expo_push_token: expoPushToken,
      p_platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'web' ? 'web' : 'android',
    });

    if (error) {
      return {
        status: 'error',
        message: formatAuthError(error, 'Could not register device push token.'),
      };
    }

    return {
      status: 'registered',
      token: expoPushToken,
      message: 'Push reminders are enabled on this device.',
    };
  } catch (err) {
    return {
      status: 'error',
      message: formatAuthError(err, 'Unable to enable push notifications right now.'),
    };
  }
}

export async function updateNotificationPreferences(input: {
  notify15m: boolean;
  notify30m: boolean;
  notifyEtaChanges: boolean;
}): Promise<UserProfile> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('update_notification_preferences', {
    p_notify_15m: input.notify15m,
    p_notify_30m: input.notify30m,
    p_notify_eta_changes: input.notifyEtaChanges,
  });

  if (error) {
    throw new Error(formatAuthError(error, 'Unable to save reminder preferences.'));
  }

  return data as UserProfile;
}

export async function fetchMyNotifications(userId: string): Promise<NotificationJob[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('notification_jobs')
    .select(
      'id, token_id, user_id, notification_type, eta_version, title, body, data, scheduled_for, status, attempt_count, sent_at, read_at, created_at',
    )
    .eq('user_id', userId)
    .neq('status', 'cancelled')
    .order('created_at', { ascending: false })
    .limit(40);

  if (error) {
    throw new Error(formatAuthError(error, 'Unable to load notifications.'));
  }

  return (data as NotificationJob[] | null) ?? [];
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('mark_notification_read', {
    p_notification_id: notificationId,
  });

  if (error) {
    throw new Error(formatAuthError(error, 'Could not mark notification as read.'));
  }
}
