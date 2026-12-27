import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Header,
  Input,
  Screen,
} from '@/components';
import { formatAuthError, sendEmailOtp, verifyEmailOtp } from '@/features/auth/authService';
import { getPostAuthRoute } from '@/features/auth/routing';
import {
  OTP_MAX_LENGTH,
  OTP_MIN_LENGTH,
  OTP_RESEND_COOLDOWN_SECONDS,
  otpSchema,
} from '@/features/auth/validation';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { AppMode } from '@/types/app';

export default function VerifyOtpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; mode?: string }>();

  const pendingOtpEmail = useAuthStore((state) => state.pendingOtpEmail);
  const pendingOtpMode = useAuthStore((state) => state.pendingOtpMode);
  const pendingOtpSentAt = useAuthStore((state) => state.pendingOtpSentAt);
  const setSession = useAuthStore((state) => state.setSession);
  const refreshProfile = useAuthStore((state) => state.refreshProfile);
  const clearPendingOtp = useAuthStore((state) => state.clearPendingOtp);
  const markOtpResent = useAuthStore((state) => state.markOtpResent);

  const email = useMemo(
    () => (params.email ?? pendingOtpEmail ?? '').trim().toLowerCase(),
    [params.email, pendingOtpEmail],
  );
  const intendedMode: AppMode =
    params.mode === 'owner' ? 'owner' : params.mode === 'customer' ? 'customer' : pendingOtpMode;

  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const cooldownRemaining = useMemo(() => {
    if (!pendingOtpSentAt) return 0;
    const elapsedSec = Math.floor((now - pendingOtpSentAt) / 1000);
    return Math.max(0, OTP_RESEND_COOLDOWN_SECONDS - elapsedSec);
  }, [now, pendingOtpSentAt]);

  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownRemaining]);

  const handleVerify = async () => {
    setCodeError(undefined);
    setServerError(null);
    setInfoMessage(null);

    if (!email) {
      setServerError('Email address is missing. Please go back and request a new code.');
      return;
    }

    const parsed = otpSchema.safeParse(code);
    if (!parsed.success) {
      setCodeError(
        parsed.error.issues[0]?.message ?? 'Enter the 8-digit verification code.',
      );
      return;
    }

    setVerifying(true);
    try {
      const { session, user } = await verifyEmailOtp(email, parsed.data);
      if (!session || !user) {
        setServerError('Verification succeeded, but no active session was returned.');
        return;
      }

      setSession(session);
      clearPendingOtp();

      let profile = null;
      try {
        profile = await refreshProfile(user.id);
      } catch (profileErr) {
        setServerError(
          formatAuthError(
            profileErr,
            'Signed in, but could not load your profile. Make sure the SQL migrations are applied.',
          ),
        );
        return;
      }

      if (!profile || !profile.profile_completed) {
        router.replace({
          pathname: '/(auth)/complete-profile',
          params: { mode: intendedMode },
        });
        return;
      }

      router.replace(getPostAuthRoute(profile, intendedMode));
    } catch (error) {
      setServerError(formatAuthError(error, 'Verification failed. Please try again.'));
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (cooldownRemaining > 0 || !email) return;

    setServerError(null);
    setInfoMessage(null);
    setCodeError(undefined);
    setResending(true);

    try {
      await sendEmailOtp(email);
      markOtpResent();
      setNow(Date.now());
      setCode('');
      setInfoMessage('A new verification code has been sent to your email.');
    } catch (error) {
      setServerError(formatAuthError(error, 'Unable to resend verification code.'));
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen scroll padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title="Verify Email OTP"
        subtitle={intendedMode === 'owner' ? 'Shop Owner Mode' : 'Customer Mode'}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
      />

      <View style={styles.content}>
        <Card variant="elevated" style={styles.card}>
          <View style={styles.hero}>
            <View style={styles.iconCircle}>
              <Ionicons name="shield-checkmark-outline" size={28} color={colors.primary} />
            </View>
            <Badge label="Step 2 of 2" tone="info" />
            <Text style={styles.title}>Check your inbox</Text>
            <Text style={styles.subtitle}>
              Enter the verification code sent to{' '}
              <Text style={styles.emailHighlight}>{email || 'your email address'}</Text>.
            </Text>
          </View>

          <Input
            label="Verification code"
            required
            placeholder="••••••••"
            value={code}
            onChangeText={(text) => {
              const digitsOnly = text.replace(/\D/g, '').slice(0, OTP_MAX_LENGTH);
              setCode(digitsOnly);
              if (codeError) setCodeError(undefined);
              if (serverError) setServerError(null);
            }}
            error={codeError}
            helperText="Check spam/junk if the email doesn't arrive within a minute."
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={OTP_MAX_LENGTH}
            autoFocus
            editable={!verifying}
            style={styles.otpInput}
            returnKeyType="done"
            onSubmitEditing={() => void handleVerify()}
          />

          {serverError ? <AlertBanner variant="error" message={serverError} /> : null}
          {infoMessage ? <AlertBanner variant="success" message={infoMessage} /> : null}

          <Button
            title="Verify & Continue"
            onPress={() => void handleVerify()}
            loading={verifying}
            disabled={code.length < OTP_MIN_LENGTH || resending}
          />

          <View style={styles.resendBox}>
            {cooldownRemaining > 0 ? (
              <Badge label={`Resend available in ${cooldownRemaining}s`} tone="warning" />
            ) : (
              <Pressable
                accessibilityRole="button"
                disabled={resending || verifying || !email}
                hitSlop={8}
                onPress={() => void handleResend()}
              >
                <Text style={styles.link}>
                  {resending ? 'Sending new code...' : 'Resend OTP code'}
                </Text>
              </Pressable>
            )}
          </View>
        </Card>

        <View style={styles.changeEmailCard}>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() =>
              router.replace({
                pathname: '/(auth)/login',
                params: { mode: intendedMode },
              })
            }
          >
            <Text style={styles.secondaryLink}>← Use a different email address</Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing['2xl'],
    gap: spacing.lg,
  },
  card: {
    padding: spacing.xl,
    gap: spacing.xl,
  },
  hero: {
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.infoSoft,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  emailHighlight: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  otpInput: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 6,
    textAlign: 'center',
  },
  resendBox: {
    alignItems: 'center',
    paddingTop: spacing.xs,
  },
  link: {
    ...typography.label,
    color: colors.primary,
  },
  changeEmailCard: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryLink: {
    ...typography.label,
    color: colors.textSecondary,
  },
});
