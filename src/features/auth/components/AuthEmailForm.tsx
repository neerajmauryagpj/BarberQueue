import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AlertBanner,
  BrandLogo,
  Button,
  Card,
  Header,
  Input,
  Screen,
} from '@/components';
import { formatAuthError, sendEmailOtp } from '@/features/auth/authService';
import { authEmailFormSchema, emailSchema } from '@/features/auth/validation';
import {
  ConsentCheckbox,
  LegalModal,
  type LegalDocType,
} from '@/features/auth/components/LegalConsent';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, spacing, typography } from '@/theme';
import type { AppMode } from '@/types/app';

interface AuthEmailFormProps {
  mode: AppMode;
  intent: 'login' | 'register';
}

export function AuthEmailForm({ mode, intent }: AuthEmailFormProps) {
  const router = useRouter();
  const setPendingOtp = useAuthStore((state) => state.setPendingOtp);

  const isOwner = mode === 'owner';
  const isRegister = intent === 'register';

  const [email, setEmail] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(!isRegister);
  const [emailError, setEmailError] = useState<string | undefined>();
  const [termsError, setTermsError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);

  const handleModeSwitch = (nextMode: AppMode) => {
    if (nextMode === mode || loading) return;
    router.replace({
      pathname: isRegister ? '/(auth)/register' : '/(auth)/login',
      params: { mode: nextMode },
    });
  };

  const handleSubmit = async () => {
    setEmailError(undefined);
    setTermsError(undefined);
    setSubmitError(null);

    let normalizedEmail = '';
    if (isRegister) {
      const parsed = authEmailFormSchema.safeParse({ email, acceptedTerms });
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          if (issue.path[0] === 'email') setEmailError(issue.message);
          if (issue.path[0] === 'acceptedTerms') setTermsError(issue.message);
        }
        return;
      }
      normalizedEmail = parsed.data.email;
    } else {
      const parsed = emailSchema.safeParse(email);
      if (!parsed.success) {
        setEmailError(parsed.error.issues[0]?.message ?? 'Enter a valid email address.');
        return;
      }
      normalizedEmail = parsed.data;
    }

    setLoading(true);
    try {
      await sendEmailOtp(normalizedEmail);
      setPendingOtp(normalizedEmail, mode);
      router.push({
        pathname: '/(auth)/verify-otp',
        params: { email: normalizedEmail, mode },
      });
    } catch (error) {
      setSubmitError(formatAuthError(error, 'Could not send verification code.'));
    } finally {
      setLoading(false);
    }
  };

  const title = isRegister
    ? isOwner
      ? 'Register your shop account'
      : 'Create your account'
    : isOwner
      ? 'Shop Owner Sign In'
      : 'Welcome back';

  const subtitle = isRegister
    ? isOwner
      ? 'Set up your owner login with a quick Email OTP to manage queues, walk-ins, and services.'
      : 'Join barber shop queues remotely and get notified before your turn.'
    : isOwner
      ? 'Sign in with your verified email to manage your live shop queue.'
      : 'Enter your email address to receive a secure one-time sign-in code.';

  const alternatePath = isRegister ? '/(auth)/login' : '/(auth)/register';

  return (
    <Screen scroll padded={false} edges={['top', 'bottom', 'left', 'right']}>
      <Header
        title={isRegister ? 'Create Account' : 'Sign In'}
        subtitle={isOwner ? 'Shop Owner Mode' : 'Customer Mode'}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
      />

      <View style={styles.content}>
        <View style={styles.brandRow}>
          <BrandLogo compact />
        </View>

        <View style={styles.modeSwitcher} accessibilityRole="tablist">
          {(
            [
              { key: 'customer', label: 'Customer', icon: 'person-outline' },
              { key: 'owner', label: 'Shop Owner', icon: 'storefront-outline' },
            ] as const
          ).map((item) => {
            const active = mode === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                disabled={loading}
                onPress={() => handleModeSwitch(item.key)}
                style={[styles.modeTab, active && styles.modeTabActive]}
              >
                <Ionicons
                  name={item.icon}
                  size={16}
                  color={active ? colors.primary : colors.textSecondary}
                />
                <Text style={[styles.modeTabText, active && styles.modeTabTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Card variant="elevated" style={styles.card}>
          <View style={styles.cardIntro}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
          </View>

          <View style={styles.formFields}>
            <Input
              label="Email address"
              required
              placeholder="name@example.com"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (emailError) setEmailError(undefined);
                if (submitError) setSubmitError(null);
              }}
              error={emailError}
              helperText="We’ll send an 8-digit one-time verification code."
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => void handleSubmit()}
              editable={!loading}
              leftAccessory={
                <Ionicons name="mail-outline" size={19} color={colors.textMuted} />
              }
            />

            {isRegister ? (
              <ConsentCheckbox
                checked={acceptedTerms}
                onToggle={() => {
                  setAcceptedTerms((prev) => !prev);
                  if (termsError) setTermsError(undefined);
                }}
                onOpenLegal={(doc) => setLegalDoc(doc)}
                error={termsError}
              />
            ) : (
              <Text style={styles.loginLegalNote}>
                By continuing, you agree to our{' '}
                <Text onPress={() => setLegalDoc('terms')} style={styles.link}>
                  Terms of Service
                </Text>{' '}
                and{' '}
                <Text onPress={() => setLegalDoc('privacy')} style={styles.link}>
                  Privacy Policy
                </Text>
                .
              </Text>
            )}
          </View>

          {submitError ? <AlertBanner variant="error" message={submitError} /> : null}

          <Button
            title={isRegister ? 'Send Verification Code' : 'Continue with Email OTP'}
            onPress={() => void handleSubmit()}
            loading={loading}
            leftIcon={
              <Ionicons
                name="arrow-forward-circle-outline"
                size={20}
                color={colors.textOnPrimary}
              />
            }
          />
        </Card>

        <View style={styles.trustRow}>
          <View style={styles.trustItem}>
            <Ionicons name="lock-closed-outline" size={14} color={colors.success} />
            <Text style={styles.trustText}>Passwordless</Text>
          </View>
          <View style={styles.trustDot} />
          <View style={styles.trustItem}>
            <Ionicons name="mail-unread-outline" size={14} color={colors.info} />
            <Text style={styles.trustText}>Email OTP Only</Text>
          </View>
          <View style={styles.trustDot} />
          <View style={styles.trustItem}>
            <Ionicons name="shield-checkmark-outline" size={14} color={colors.success} />
            <Text style={styles.trustText}>Private & Secure</Text>
          </View>
        </View>

        <View style={styles.switchCard}>
          <Text style={styles.switchLabel}>
            {isRegister ? 'Already have an account?' : 'New to BarberQueue?'}
          </Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() =>
              router.replace({
                pathname: alternatePath,
                params: { mode },
              })
            }
          >
            <Text style={styles.switchAction}>
              {isRegister ? 'Sign in instead' : 'Create an account'}
            </Text>
          </Pressable>
        </View>
      </View>

      <LegalModal visibleDoc={legalDoc} onClose={() => setLegalDoc(null)} />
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
  brandRow: {
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  modeSwitcher: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: 42,
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  modeTabActive: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  modeTabText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  modeTabTextActive: {
    color: colors.primary,
  },
  card: {
    padding: spacing.xl,
    gap: spacing.xl,
  },
  cardIntro: {
    gap: spacing.xs + 2,
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  formFields: {
    gap: spacing.md,
  },
  loginLegalNote: {
    ...typography.caption,
    color: colors.textMuted,
    lineHeight: 19,
  },
  link: {
    ...typography.caption,
    color: colors.info,
    fontWeight: '600',
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  trustItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  trustText: {
    ...typography.small,
    color: colors.textSecondary,
  },
  trustDot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
  },
  switchCard: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 'auto',
  },
  switchLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  switchAction: {
    ...typography.label,
    color: colors.primary,
  },
});
