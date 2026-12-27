import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { env } from './env';

let client: SupabaseClient | null = null;

if (env) {
  client = createClient(env.supabaseUrl, env.supabaseKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  // Pause/resume auth auto-refresh with app foreground state on native platforms.
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (state) => {
      if (!client) return;
      if (state === 'active') {
        void client.auth.startAutoRefresh();
      } else {
        void client.auth.stopAutoRefresh();
      }
    });
  }
}

export const supabase = client;

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Check EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY in .env.',
    );
  }
  return supabase;
}

export interface SupabaseHealthResult {
  ok: boolean;
  message: string;
}

/**
 * Lightweight connectivity check against Supabase Auth health endpoint
 * using only the public anon/publishable key.
 */
export async function checkSupabaseConnection(): Promise<SupabaseHealthResult> {
  if (!env) {
    return {
      ok: false,
      message: 'Supabase environment variables are missing or invalid.',
    };
  }

  try {
    const response = await fetch(`${env.supabaseUrl}/auth/v1/health`, {
      method: 'GET',
      headers: {
        apikey: env.supabaseKey,
      },
    });

    if (!response.ok) {
      return {
        ok: false,
        message: `Supabase health check returned status ${response.status}.`,
      };
    }

    return {
      ok: true,
      message: 'Connected to Supabase.',
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Unable to reach Supabase.',
    };
  }
}
