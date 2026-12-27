/**
 * BarberQueue Global Design System & Semantic Color Tokens
 *
 * IMPORTANT:
 * Primary brand color (#2563EB) is preserved unchanged across the entire app.
 * Semantic palette:
 * - Primary:     #2563EB (Preserved Brand Blue)
 * - Success:     #16A34A (Green)
 * - Error/Danger:#DC2626 (Red)
 * - Warning:     #D97706 (Amber)
 * - Information: #2563EB (Blue)
 */

export const colors = {
  // Preserved Brand Primary
  primary: '#2563EB',
  primaryPressed: '#1D4ED8',
  primaryDark: '#1E40AF',
  primarySoft: '#EFF6FF',
  primaryBorder: '#BFDBFE',
  focusRing: 'rgba(37, 99, 235, 0.16)',

  // Semantic: Success (Green)
  success: '#16A34A',
  successSoft: '#F0FDF4',
  successBorder: '#BBF7D0',
  successText: '#15803D',

  // Semantic: Warning / Alert (Amber)
  warning: '#D97706',
  warningSoft: '#FFFBEB',
  warningBorder: '#FDE68A',
  warningText: '#B45309',

  // Semantic: Error / Danger (Red)
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  dangerText: '#B91C1C',

  // Semantic: Information (Blue)
  info: '#2563EB',
  infoSoft: '#EFF6FF',
  infoBorder: '#BFDBFE',
  infoText: '#1D4ED8',

  // Accent (Ratings)
  star: '#D97706',
  starSoft: '#FFFBEB',
  starBorder: '#FDE68A',

  // Neutrals
  background: '#F4F7FB',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF2F7',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  textPlaceholder: '#94A3B8',
  textOnPrimary: '#FFFFFF',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  overlay: 'rgba(15, 23, 42, 0.5)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
} as const;

export const radius = {
  sm: 10,
  md: 12,
  lg: 16,
  xl: 22,
  full: 9999,
} as const;

export const typography = {
  display: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800' as const,
    letterSpacing: -0.6,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800' as const,
    letterSpacing: -0.4,
  },
  heading: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700' as const,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600' as const,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400' as const,
  },
  bodyMedium: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500' as const,
  },
  caption: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '400' as const,
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600' as const,
  },
  small: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600' as const,
  },
} as const;

export const shadows = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  sm: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.045,
    shadowRadius: 6,
    elevation: 2,
  },
  md: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  primary: {
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 3,
  },
} as const;

export const touchTarget = {
  minHeight: 50,
} as const;

export const theme = {
  colors,
  spacing,
  radius,
  typography,
  shadows,
  touchTarget,
} as const;

export type Theme = typeof theme;
