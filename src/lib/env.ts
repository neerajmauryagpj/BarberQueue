import { z } from 'zod';

const envSchema = z.object({
  EXPO_PUBLIC_SUPABASE_URL: z
    .string()
    .url('EXPO_PUBLIC_SUPABASE_URL must be a valid URL.'),
  EXPO_PUBLIC_SUPABASE_KEY: z
    .string()
    .min(1, 'EXPO_PUBLIC_SUPABASE_KEY is required.')
    .refine(
      (key) => !key.startsWith('sb_secret_') && !key.includes('service_role'),
      'Security error: never place a service-role or secret key in the mobile app.',
    ),
});

const rawEnv = {
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_KEY: process.env.EXPO_PUBLIC_SUPABASE_KEY,
};

const parsed = envSchema.safeParse(rawEnv);

export const envConfigError = parsed.success
  ? null
  : parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('\n');

export const env = parsed.success
  ? {
      supabaseUrl: parsed.data.EXPO_PUBLIC_SUPABASE_URL,
      supabaseKey: parsed.data.EXPO_PUBLIC_SUPABASE_KEY,
    }
  : null;
