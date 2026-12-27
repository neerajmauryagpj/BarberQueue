import { z } from 'zod';

export const barberNameSchema = z
  .string()
  .trim()
  .min(2, 'Barber name must be at least 2 characters.')
  .max(80, 'Barber name must be 80 characters or fewer.');

export const walkInFormSchema = z.object({
  serviceId: z.string().uuid('Select a service for this walk-in.'),
  customerName: z
    .string()
    .trim()
    .min(2, 'Customer name must be at least 2 characters.')
    .max(100, 'Customer name must be 100 characters or fewer.'),
  customerPhone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s\-()]/g, ''))
    .refine(
      (v) => v.length === 0 || /^\+?\d{7,15}$/.test(v),
      'Enter a valid phone number (7–15 digits) or leave blank.',
    ),
  customerEmail: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .refine(
      (v) => v.length === 0 || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v),
      'Enter a valid email address or leave blank.',
    ),
  barberId: z.string().nullable(),
});
