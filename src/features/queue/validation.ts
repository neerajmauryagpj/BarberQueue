import { z } from 'zod';

export const joinQueueFormSchema = z.object({
  serviceId: z.string().uuid('Please select a service.'),
  customerName: z
    .string()
    .trim()
    .min(2, 'Enter your name (at least 2 characters).')
    .max(100, 'Name must be 100 characters or fewer.'),
  customerPhone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s\-()]/g, ''))
    .refine(
      (v) => v.length === 0 || /^\+?\d{7,15}$/.test(v),
      'Enter a valid phone number (7–15 digits) or leave blank.',
    ),
});
