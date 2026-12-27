import { z } from 'zod';

export const OTP_MIN_LENGTH = 6;
export const OTP_MAX_LENGTH = 8;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email address is required.')
  .email('Enter a valid email address.')
  .max(254, 'Email address is too long.')
  .transform((value) => value.toLowerCase());

export const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6,8}$/, 'Enter the 8-digit verification code sent to your email.');

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, 'Full name must be at least 2 characters.')
  .max(100, 'Full name must be 100 characters or fewer.');

export const optionalPhoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s\-()]/g, ''))
  .refine(
    (value) => value.length === 0 || /^\+?\d{7,15}$/.test(value),
    'Enter a valid contact phone number (7–15 digits) or leave blank.',
  );

export const authEmailFormSchema = z.object({
  email: emailSchema,
  acceptedTerms: z.boolean().refine((value) => value, {
    message: 'Please accept the Terms of Service and Privacy Policy to continue.',
  }),
});

export const profileCompletionSchema = z.object({
  fullName: fullNameSchema,
  phone: optionalPhoneSchema,
  acceptedTerms: z.boolean().refine((value) => value, {
    message: 'Please accept the Terms of Service and Privacy Policy to continue.',
  }),
});

export const profileUpdateSchema = z.object({
  fullName: fullNameSchema,
  phone: optionalPhoneSchema,
});
