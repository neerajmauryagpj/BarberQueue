import type { Session, User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import type { AppMode, UserProfile } from '@/types/app';
import {
  fetchCurrentSession,
  fetchUserProfile,
  formatAuthError,
  signOutUser,
} from '@/features/auth/authService';
import { useShopStore } from '@/store/useShopStore';
import { useCustomerQueueStore } from '@/store/useCustomerQueueStore';
import { useOwnerQueueStore } from '@/store/useOwnerQueueStore';

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  initialized: boolean;
  profileError: string | null;
  isSigningOut: boolean;
  pendingOtpEmail: string | null;
  pendingOtpMode: AppMode;
  pendingOtpSentAt: number | null;
  hydrate: () => Promise<UserProfile | null>;
  refreshProfile: (userId?: string) => Promise<UserProfile | null>;
  setSession: (session: Session | null) => void;
  setProfile: (profile: UserProfile | null) => void;
  setPendingOtp: (email: string, mode: AppMode) => void;
  markOtpResent: () => void;
  clearPendingOtp: () => void;
  signOut: () => Promise<void>;
}

let authSubscriptionAttached = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  profile: null,
  initialized: false,
  profileError: null,
  isSigningOut: false,
  pendingOtpEmail: null,
  pendingOtpMode: 'customer',
  pendingOtpSentAt: null,

  hydrate: async () => {
    if (!supabase) {
      set({ initialized: true, session: null, user: null, profile: null });
      return null;
    }

    if (!authSubscriptionAttached) {
      authSubscriptionAttached = true;
      supabase.auth.onAuthStateChange((_event, nextSession) => {
        set({
          session: nextSession,
          user: nextSession?.user ?? null,
        });

        if (!nextSession) {
          set({ profile: null, profileError: null });
        }
      });
    }

    try {
      const session = await fetchCurrentSession();
      if (!session?.user) {
        set({
          session: null,
          user: null,
          profile: null,
          profileError: null,
          initialized: true,
        });
        return null;
      }

      set({ session, user: session.user, profileError: null });

      try {
        const profile = await fetchUserProfile(session.user.id);
        set({ profile, profileError: null, initialized: true });
        return profile;
      } catch (profileErr) {
        set({
          profile: null,
          profileError: formatAuthError(profileErr),
          initialized: true,
        });
        return null;
      }
    } catch (err) {
      set({
        session: null,
        user: null,
        profile: null,
        profileError: formatAuthError(err),
        initialized: true,
      });
      return null;
    }
  },

  refreshProfile: async (explicitUserId) => {
    const userId = explicitUserId ?? get().user?.id;
    if (!userId) {
      set({ profile: null, profileError: null });
      return null;
    }

    try {
      const profile = await fetchUserProfile(userId);
      set({ profile, profileError: null });
      return profile;
    } catch (err) {
      const message = formatAuthError(err);
      set({ profileError: message });
      throw new Error(message);
    }
  },

  setSession: (session) =>
    set({
      session,
      user: session?.user ?? null,
      ...(session ? {} : { profile: null, profileError: null }),
    }),

  setProfile: (profile) => set({ profile, profileError: null }),

  setPendingOtp: (pendingOtpEmail, pendingOtpMode) =>
    set({
      pendingOtpEmail,
      pendingOtpMode,
      pendingOtpSentAt: Date.now(),
    }),

  markOtpResent: () => set({ pendingOtpSentAt: Date.now() }),

  clearPendingOtp: () =>
    set({
      pendingOtpEmail: null,
      pendingOtpSentAt: null,
    }),

  signOut: async () => {
    set({ isSigningOut: true });
    try {
      await signOutUser();
    } finally {
      useShopStore.getState().clear();
      useCustomerQueueStore.getState().clear();
      useOwnerQueueStore.getState().clear();
      set({
        session: null,
        user: null,
        profile: null,
        profileError: null,
        pendingOtpEmail: null,
        pendingOtpSentAt: null,
        isSigningOut: false,
      });
    }
  },
}));
