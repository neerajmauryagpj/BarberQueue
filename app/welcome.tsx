import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import { Button, ModalSheet } from '@/components';
import { LegalModal, type LegalDocType } from '@/features/auth/components/LegalConsent';
import { getPostAuthRoute } from '@/features/auth/routing';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import type { AppMode } from '@/types/app';

// Welcome Homepage Palette (scoped per design specification)
const HOME_COLORS = {
  primary: '#075BEE',
  primaryLight: '#1B76FF',
  primaryDark: '#063DA6',
  navy: '#071D65',
  navyMid: '#0D2F8E',
  accentBlue: '#EAF3FF',
  accentBlueBorder: '#C7DFFF',
  ownerPurple: '#6938D3',
  ownerPurpleSoft: '#F3EDFF',
  ownerPurpleBorder: '#D9C8F7',
  background: '#F5F8FF',
  surface: '#FFFFFF',
  textPrimary: '#0B1633',
  textSecondary: '#4B5B78',
  border: '#E0E8F5',
  success: '#16A34A',
  successSoft: '#EAFBF0',
  successBorder: '#B9ECCA',
  successText: '#15803D',
  warning: '#D97706',
  warningSoft: '#FFFBEB',
  warningBorder: '#FDE68A',
  warningText: '#B45309',
} as const;

function MinimalClockIllustration() {
  return (
    <View style={styles.illustrationWrap} accessible={false}>
      <Svg width={80} height={80} viewBox="0 0 80 80" fill="none">
        <Defs>
          <LinearGradient id="clockBg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#EAF3FF" />
            <Stop offset="1" stopColor="#D6E8FF" />
          </LinearGradient>
          <LinearGradient id="clockRing" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#1B76FF" />
            <Stop offset="1" stopColor="#075BEE" />
          </LinearGradient>
        </Defs>
        {/* Outer soft halo */}
        <Circle cx="40" cy="40" r="38" fill="url(#clockBg)" />
        {/* Dashed progress arc */}
        <Circle
          cx="40"
          cy="40"
          r="30"
          stroke="#9CC2FF"
          strokeWidth="2.5"
          strokeDasharray="6 5"
        />
        {/* Active clock body */}
        <Circle cx="40" cy="40" r="24" fill="#FFFFFF" stroke="url(#clockRing)" strokeWidth="3" />
        {/* Hour ticks */}
        <Line x1="40" y1="21" x2="40" y2="24" stroke="#9CC2FF" strokeWidth="2" strokeLinecap="round" />
        <Line x1="40" y1="56" x2="40" y2="59" stroke="#9CC2FF" strokeWidth="2" strokeLinecap="round" />
        <Line x1="21" y1="40" x2="24" y2="40" stroke="#9CC2FF" strokeWidth="2" strokeLinecap="round" />
        <Line x1="56" y1="40" x2="59" y2="40" stroke="#9CC2FF" strokeWidth="2" strokeLinecap="round" />
        {/* Hands */}
        <Line x1="40" y1="40" x2="40" y2="29" stroke="#071D65" strokeWidth="3" strokeLinecap="round" />
        <Line x1="40" y1="40" x2="49" y2="44" stroke="#075BEE" strokeWidth="2.5" strokeLinecap="round" />
        <Circle cx="40" cy="40" r="3.2" fill="#075BEE" />
        {/* Small green live dot accent */}
        <Circle cx="62" cy="18" r="6" fill="#FFFFFF" />
        <Circle cx="62" cy="18" r="3.8" fill="#16A34A" />
      </Svg>
    </View>
  );
}

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isOffline } = useNetworkStatus();
  const supabaseReachable = useAppStore((state) => state.supabaseReachable);
  const setSelectedMode = useAppStore((state) => state.setSelectedMode);
  const session = useAuthStore((state) => state.session);
  const profile = useAuthStore((state) => state.profile);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);
  const [showBellInfo, setShowBellInfo] = useState(false);

  const topInset =
    insets.top > 0
      ? insets.top
      : Platform.OS === 'android'
        ? (StatusBar.currentHeight ?? 0)
        : 0;
  const bottomInset = Math.max(insets.bottom, 12);

  const handleSelectMode = (mode: AppMode) => {
    setSelectedMode(mode);

    if (session) {
      router.replace(getPostAuthRoute(profile, mode));
      return;
    }

    router.push({
      pathname: '/(auth)/login',
      params: { mode },
    });
  };

  const handleBellPress = () => {
    if (session) {
      router.push('/(customer)/notifications');
      return;
    }
    setShowBellInfo(true);
  };

  return (
    <View style={styles.root}>
      {/* Sticky crisp top header extending cleanly to y = 0 */}
      <View style={[styles.headerShell, { paddingTop: topInset + 10 }]}>
        <View style={styles.headerRow}>
          <View style={styles.brandGroup}>
            <View style={styles.logoTile}>
              <Svg width={44} height={44} viewBox="0 0 44 44" style={StyleSheet.absoluteFill}>
                <Defs>
                  <LinearGradient id="logoGrad" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0" stopColor={HOME_COLORS.primaryLight} />
                    <Stop offset="1" stopColor={HOME_COLORS.primary} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="44" height="44" rx="12" fill="url(#logoGrad)" />
              </Svg>
              <Ionicons name="cut" size={22} color="#FFFFFF" />
            </View>
            <View style={styles.brandTextWrap}>
              <Text style={styles.brandTitle}>
                Barber<Text style={styles.brandAccent}>Queue</Text>
              </Text>
              <Text style={styles.brandTagline}>Your Turn, Your Time.</Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            hitSlop={8}
            onPress={handleBellPress}
            style={({ pressed }) => [styles.bellButton, pressed && styles.bellPressed]}
          >
            <Ionicons name="notifications-outline" size={20} color={HOME_COLORS.navy} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.mainBody}>
          {/* Live Status Badge */}
          <View style={styles.statusRow}>
            {isOffline ? (
              <View style={[styles.statusBadge, styles.statusOffline]}>
                <Ionicons name="cloud-offline-outline" size={14} color={HOME_COLORS.warning} />
                <Text style={[styles.statusText, styles.statusOfflineText]}>Offline</Text>
              </View>
            ) : supabaseReachable ? (
              <View style={[styles.statusBadge, styles.statusLive]}>
                <Ionicons name="wifi" size={14} color={HOME_COLORS.success} />
                <Text style={[styles.statusText, styles.statusLiveText]}>Live & Connected</Text>
              </View>
            ) : (
              <View style={[styles.statusBadge, styles.statusChecking]}>
                <Ionicons name="wifi-outline" size={14} color={HOME_COLORS.primary} />
                <Text style={[styles.statusText, styles.statusCheckingText]}>
                  Connecting...
                </Text>
              </View>
            )}
          </View>

          {/* Hero Section with minimal clock vector */}
          <View style={styles.heroRow}>
            <View style={styles.heroText}>
              <Text style={styles.heroHeading}>
                Join the queue from your{' '}
                <Text style={styles.heroHighlight}>phone</Text>.
              </Text>
              <Text style={styles.heroDesc}>
                Skip the waiting room. Track your live token and arrive right when your turn is
                near.
              </Text>
            </View>
            <MinimalClockIllustration />
          </View>

          {/* Mode Cards */}
          <View style={styles.cardsStack}>
            {/* Customer Card — Prominent Royal Blue Gradient */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="I'm a Customer"
              accessibilityHint="Discover shops, get a token, and track live estimated wait times"
              onPress={() => handleSelectMode('customer')}
              style={({ pressed }) => [
                styles.customerCardOuter,
                pressed && styles.cardPressedScale,
              ]}
            >
              <Svg
                width="100%"
                height="100%"
                preserveAspectRatio="none"
                viewBox="0 0 360 112"
                style={StyleSheet.absoluteFill}
              >
                <Defs>
                  <LinearGradient id="custGrad" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0" stopColor="#1B76FF" />
                    <Stop offset="0.55" stopColor={HOME_COLORS.primary} />
                    <Stop offset="1" stopColor={HOME_COLORS.primaryDark} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="360" height="112" rx="18" fill="url(#custGrad)" />
                {/* Subtle decorative arc */}
                <Circle cx="330" cy="14" r="64" fill="rgba(255,255,255,0.08)" />
                <Circle cx="30" cy="112" r="46" fill="rgba(255,255,255,0.05)" />
              </Svg>

              <View style={styles.cardInner}>
                <View style={styles.customerIconBox}>
                  <Ionicons name="person-outline" size={24} color="#FFFFFF" />
                </View>
                <View style={styles.cardTextCol}>
                  <Text style={styles.customerTitle}>I’m a Customer</Text>
                  <Text style={styles.customerDesc}>
                    Discover shops, get a token, and track live estimated wait times.
                  </Text>
                </View>
                <View style={styles.customerArrowCircle}>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </View>
              </View>
            </Pressable>

            {/* Shop Owner Card — White with Elegant Purple Accent */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="I own a Shop"
              accessibilityHint="Manage online and walk-in queues, services, and barbers easily"
              onPress={() => handleSelectMode('owner')}
              style={({ pressed }) => [
                styles.ownerCard,
                pressed && styles.ownerCardPressed,
              ]}
            >
              <View style={styles.cardInner}>
                <View style={styles.ownerIconBox}>
                  <Ionicons name="storefront-outline" size={24} color={HOME_COLORS.ownerPurple} />
                </View>
                <View style={styles.cardTextCol}>
                  <Text style={styles.ownerTitle}>I own a Shop</Text>
                  <Text style={styles.ownerDesc}>
                    Manage online and walk-in queues, services, and barbers easily.
                  </Text>
                </View>
                <View style={styles.ownerArrowCircle}>
                  <Ionicons name="arrow-forward" size={18} color={HOME_COLORS.ownerPurple} />
                </View>
              </View>
            </Pressable>
          </View>

          {/* Browse Public Shops Full-width Search Button */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Browse Public Barber Shops"
            onPress={() => router.push('/shops')}
            style={({ pressed }) => [styles.browseButton, pressed && styles.browsePressed]}
          >
            <View style={styles.browseLeft}>
              <View style={styles.browseIconCircle}>
                <Ionicons name="search" size={17} color={HOME_COLORS.primary} />
              </View>
              <Text style={styles.browseText}>Browse Public Barber Shops</Text>
            </View>
            <Ionicons name="arrow-forward" size={18} color={HOME_COLORS.primary} />
          </Pressable>

          {/* Horizontal Registration Links with Vertical Divider */}
          <View style={styles.registerBar}>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() =>
                router.push({ pathname: '/(auth)/register', params: { mode: 'customer' } })
              }
              style={styles.registerLink}
            >
              <Ionicons name="person-add-outline" size={16} color={HOME_COLORS.primary} />
              <Text style={styles.registerLinkText}>Customer Register</Text>
            </Pressable>

            <View style={styles.verticalDivider} />

            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() =>
                router.push({ pathname: '/(auth)/register', params: { mode: 'owner' } })
              }
              style={styles.registerLink}
            >
              <Ionicons name="storefront-outline" size={16} color={HOME_COLORS.primary} />
              <Text style={styles.registerLinkText}>Register Shop Owner</Text>
            </Pressable>
          </View>

          {/* Light-Blue Security Information Card */}
          <View style={styles.securityCard}>
            <View style={styles.securityIconBox}>
              <Ionicons name="shield-checkmark" size={18} color={HOME_COLORS.primary} />
            </View>
            <Text style={styles.securityText}>
              Sign-in uses secure Email OTP verification. Phone SMS OTP is not used.
            </Text>
          </View>

          {isOffline ? (
            <Button
              title="Check Network Status"
              variant="outline"
              onPress={() =>
                router.push({ pathname: '/network-error', params: { reason: 'offline' } })
              }
            />
          ) : null}
        </View>

        {/* Deep Navy Footer with Subtle Curved Blue Gradient Decoration */}
        <View style={styles.footerOuter}>
          <Svg
            width="100%"
            height={28}
            preserveAspectRatio="none"
            viewBox="0 0 360 28"
            style={styles.footerCurve}
          >
            <Defs>
              <LinearGradient id="curveGrad" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={HOME_COLORS.primaryDark} />
                <Stop offset="0.5" stopColor={HOME_COLORS.navyMid} />
                <Stop offset="1" stopColor={HOME_COLORS.navy} />
              </LinearGradient>
            </Defs>
            <Path d="M0,28 Q180,-8 360,28 L360,28 L0,28 Z" fill="url(#curveGrad)" />
          </Svg>

          <View style={[styles.footerBody, { paddingBottom: bottomInset + 8 }]}>
            <View style={styles.footerLinks}>
              <Pressable accessibilityRole="link" hitSlop={8} onPress={() => setLegalDoc('terms')}>
                <Text style={styles.footerLinkText}>Terms of Service</Text>
              </Pressable>
              <View style={styles.footerDot} />
              <Pressable
                accessibilityRole="link"
                hitSlop={8}
                onPress={() => setLegalDoc('privacy')}
              >
                <Text style={styles.footerLinkText}>Privacy Policy</Text>
              </Pressable>
            </View>
            <Text style={styles.footerCopy}>BarberQueue · Your Turn, Your Time.</Text>
          </View>
        </View>
      </ScrollView>

      <ModalSheet
        visible={showBellInfo}
        onClose={() => setShowBellInfo(false)}
        title="Turn Reminders & Alerts"
      >
        <Text style={styles.modalText}>
          Sign in with your email OTP to enable 15-minute and 30-minute push reminders before your
          barber turn.
        </Text>
        <Button
          title="Sign In as Customer"
          onPress={() => {
            setShowBellInfo(false);
            handleSelectMode('customer');
          }}
        />
      </ModalSheet>

      <LegalModal visibleDoc={legalDoc} onClose={() => setLegalDoc(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: HOME_COLORS.background,
  },
  headerShell: {
    backgroundColor: HOME_COLORS.surface,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: HOME_COLORS.border,
    shadowColor: HOME_COLORS.navy,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    zIndex: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoTile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: HOME_COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 3,
  },
  brandTextWrap: {
    gap: 1,
  },
  brandTitle: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: HOME_COLORS.navy,
    letterSpacing: -0.3,
  },
  brandAccent: {
    color: HOME_COLORS.primary,
  },
  brandTagline: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: HOME_COLORS.textSecondary,
  },
  bellButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: HOME_COLORS.background,
    borderWidth: 1,
    borderColor: HOME_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellPressed: {
    backgroundColor: HOME_COLORS.accentBlue,
    borderColor: HOME_COLORS.accentBlueBorder,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  mainBody: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 20,
    gap: 16,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  statusLive: {
    backgroundColor: HOME_COLORS.successSoft,
    borderColor: HOME_COLORS.successBorder,
  },
  statusOffline: {
    backgroundColor: HOME_COLORS.warningSoft,
    borderColor: HOME_COLORS.warningBorder,
  },
  statusChecking: {
    backgroundColor: HOME_COLORS.accentBlue,
    borderColor: HOME_COLORS.accentBlueBorder,
  },
  statusText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  statusLiveText: {
    color: HOME_COLORS.successText,
  },
  statusOfflineText: {
    color: HOME_COLORS.warningText,
  },
  statusCheckingText: {
    color: HOME_COLORS.primary,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroText: {
    flex: 1,
    gap: 6,
  },
  heroHeading: {
    fontSize: 25,
    lineHeight: 31,
    fontWeight: '800',
    color: HOME_COLORS.navy,
    letterSpacing: -0.5,
  },
  heroHighlight: {
    color: HOME_COLORS.primary,
  },
  heroDesc: {
    fontSize: 14,
    lineHeight: 20,
    color: HOME_COLORS.textSecondary,
  },
  illustrationWrap: {
    width: 80,
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardsStack: {
    gap: 12,
  },
  customerCardOuter: {
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: HOME_COLORS.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 5,
  },
  cardPressedScale: {
    opacity: 0.94,
    transform: [{ scale: 0.99 }],
  },
  cardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 14,
    minHeight: 100,
  },
  customerIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTextCol: {
    flex: 1,
    gap: 4,
  },
  customerTitle: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  customerDesc: {
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255, 255, 255, 0.88)',
  },
  customerArrowCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ownerCard: {
    backgroundColor: HOME_COLORS.surface,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: HOME_COLORS.ownerPurpleBorder,
    shadowColor: HOME_COLORS.ownerPurple,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 3,
  },
  ownerCardPressed: {
    backgroundColor: HOME_COLORS.ownerPurpleSoft,
  },
  ownerIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: HOME_COLORS.ownerPurpleSoft,
    borderWidth: 1,
    borderColor: HOME_COLORS.ownerPurpleBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ownerTitle: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '800',
    color: HOME_COLORS.navy,
  },
  ownerDesc: {
    fontSize: 13,
    lineHeight: 18,
    color: HOME_COLORS.textSecondary,
  },
  ownerArrowCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: HOME_COLORS.ownerPurpleSoft,
    borderWidth: 1,
    borderColor: HOME_COLORS.ownerPurpleBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  browseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: HOME_COLORS.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: HOME_COLORS.accentBlueBorder,
    paddingHorizontal: 14,
    minHeight: 54,
    shadowColor: HOME_COLORS.navy,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  browsePressed: {
    backgroundColor: HOME_COLORS.accentBlue,
  },
  browseLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  browseIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: HOME_COLORS.accentBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  browseText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: HOME_COLORS.navy,
  },
  registerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  registerLink: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
  },
  registerLinkText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: HOME_COLORS.primary,
  },
  verticalDivider: {
    width: 1,
    height: 22,
    backgroundColor: HOME_COLORS.border,
    marginHorizontal: 8,
  },
  securityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: HOME_COLORS.accentBlue,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: HOME_COLORS.accentBlueBorder,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  securityIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: HOME_COLORS.surface,
    borderWidth: 1,
    borderColor: HOME_COLORS.accentBlueBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  securityText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: HOME_COLORS.navy,
  },
  footerOuter: {
    marginTop: 8,
  },
  footerCurve: {
    marginBottom: -1,
  },
  footerBody: {
    backgroundColor: HOME_COLORS.navy,
    paddingHorizontal: 16,
    paddingTop: 14,
    alignItems: 'center',
    gap: 8,
  },
  footerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  footerLinkText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: '#EAF3FF',
  },
  footerDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#5B87DF',
  },
  footerCopy: {
    fontSize: 11,
    lineHeight: 16,
    color: 'rgba(234, 243, 255, 0.65)',
  },
  modalText: {
    fontSize: 15,
    lineHeight: 22,
    color: HOME_COLORS.textSecondary,
  },
});
