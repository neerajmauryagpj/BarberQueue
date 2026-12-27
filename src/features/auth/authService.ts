import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/lib/supabase';
import type { AppMode, UserProfile } from '@/types/app';

export function formatAuthError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : fallback;

  const normalized = message.toLowerCase();

  if (normalized.includes('token has expired') || normalized.includes('otp_expired')) {
    return 'This verification code has expired. Please request a new code.';
  }
  if (normalized.includes('invalid token') || normalized.includes('token is invalid')) {
    return 'That verification code is invalid. Check your email and try again.';
  }
  if (normalized.includes('rate limit') || normalized.includes('over_email_send_rate_limit')) {
    return 'Too many OTP requests. Please wait a minute before trying again.';
  }
  if (normalized.includes('security purposes') || normalized.includes('after')) {
    return 'Please wait a moment before requesting another code.';
  }
  if (normalized.includes('network request failed') || normalized.includes('failed to fetch')) {
    return 'Network error. Please check your internet connection and try again.';
  }
  if (normalized.includes('could not find the table') || normalized.includes('does not exist')) {
    return 'Database setup is pending. Please apply the Sprint 1 SQL migration in Supabase.';
  }
  if (normalized.includes('email not authorized') || normalized.includes('signups not allowed')) {
    return 'Email sign-in is currently restricted in Supabase Auth settings.';
  }

  return message || fallback;
}

/**
 * Send an Email OTP verification code using Supabase Auth (6–8 digits depending on project config).
 * Phone/SMS OTP is intentionally NOT supported in BarberQueue.
 */
export async function sendEmailOtp(email: string): Promise<void> {
  const supabase = getSupabaseClient();
  const cleanEmail = email.trim().toLowerCase();

  const { error } = await supabase.auth.signInWithOtp({
    email: cleanEmail,
    options: {
      shouldCreateUser: true,
    },
  });

  if (error) {
    throw new Error(formatAuthError(error, 'Unable to send OTP email.'));
  }
}

export interface VerifyOtpResult {
  session: Session | null;
  user: User | null;
}

/**
 * Verify an Email OTP token (6–8 digits).
 */
export async function verifyEmailOtp(email: string, token: string): Promise<VerifyOtpResult> {
  const supabase = getSupabaseClient();
  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = token.trim();

  const { data, error } = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: 'email',
  });

  if (error) {
    throw new Error(formatAuthError(error, 'Unable to verify OTP code.'));
  }

  return {
    session: data.session,
    user: data.user,
  };
}

export async function fetchCurrentSession(): Promise<Session | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new Error(formatAuthError(error, 'Unable to restore session.'));
  }
  return data.session;
}

export async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, email, full_name, phone, default_mode, is_owner, profile_completed, accepted_terms_at, notify_15m, notify_30m, notify_eta_changes, created_at, updated_at',
    )
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(formatAuthError(error, 'Unable to load your profile.'));
  }

  return data as UserProfile | null;
}

interface CompleteProfileInput {
  fullName: string;
  phone: string;
  intendedMode: AppMode;
  acceptedTerms: boolean;
}

export async function completeUserProfile(input: CompleteProfileInput): Promise<UserProfile> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('complete_user_profile', {
    p_full_name: input.fullName.trim(),
    p_phone: input.phone.trim() || null,
    p_intended_mode: input.intendedMode,
    p_accepted_terms: input.acceptedTerms,
  });

  if (error) {
    throw new Error(formatAuthError(error, 'Unable to save your profile.'));
  }

  return data as UserProfile;
}

interface UpdateProfileInput {
  fullName: string;
  phone: string;
}

export async function updateUserProfile(input: UpdateProfileInput): Promise<UserProfile> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('update_user_profile', {
    p_full_name: input.fullName.trim(),
    p_phone: input.phone.trim() || null,
  });

  if (error) {
    throw new Error(formatAuthError(error, 'Unable to update your profile.'));
  }

  return data as UserProfile;
}

export async function switchActiveMode(mode: AppMode): Promise<UserProfile> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('set_active_mode', {
    p_mode: mode,
  });

  if (error) {
    throw new Error(formatAuthError(error, 'Unable to switch mode.'));
  }

  return data as UserProfile;
}

export async function signOutUser(): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(formatAuthError(error, 'Unable to sign out.'));
  }
}
