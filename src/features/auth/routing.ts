import type { Href } from 'expo-router';
import type { AppMode, UserProfile } from '@/types/app';

/**
 * Determine the safe landing route for an authenticated user based on
 * server-verified profile state (never trusting client mode alone).
 */
export function getPostAuthRoute(profile: UserProfile | null, intendedMode?: AppMode): Href {
  if (!profile || !profile.profile_completed) {
    const mode = intendedMode ?? profile?.default_mode ?? 'customer';
    return {
      pathname: '/(auth)/complete-profile',
      params: { mode },
    };
  }

  // Only allow Shop Owner Mode if the server confirms is_owner = true.
  const targetMode: AppMode =
    intendedMode === 'owner' && profile.is_owner
      ? 'owner'
      : intendedMode === 'customer'
        ? 'customer'
        : profile.default_mode === 'owner' && profile.is_owner
          ? 'owner'
          : 'customer';

  if (targetMode === 'owner') {
    return '/(owner)/dashboard';
  }

  return '/(customer)/home';
}
