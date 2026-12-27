import { z } from 'zod';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const dayHoursSchema = z
  .object({
    isOpen: z.boolean(),
    open: z.string().regex(timeRegex, 'Use 24-hour format HH:MM (e.g. 09:00).'),
    close: z.string().regex(timeRegex, 'Use 24-hour format HH:MM (e.g. 21:00).'),
  })
  .refine((day) => !day.isOpen || day.open < day.close, {
    message: 'Closing time must be later than opening time.',
  });

export const openingHoursSchema = z.object({
  mon: dayHoursSchema,
  tue: dayHoursSchema,
  wed: dayHoursSchema,
  thu: dayHoursSchema,
  fri: dayHoursSchema,
  sat: dayHoursSchema,
  sun: dayHoursSchema,
});

export const shopProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Shop name must be at least 2 characters.')
    .max(100, 'Shop name must be 100 characters or fewer.'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be 500 characters or fewer.'),
  address: z
    .string()
    .trim()
    .min(5, 'Enter the full shop address.')
    .max(300, 'Address must be 300 characters or fewer.'),
  locality: z
    .string()
    .trim()
    .min(2, 'Enter the locality or neighborhood.')
    .max(120, 'Locality must be 120 characters or fewer.'),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s\-()]/g, ''))
    .refine(
      (v) => v.length === 0 || /^\+?\d{7,15}$/.test(v),
      'Enter a valid contact phone number (7–15 digits) or leave blank.',
    ),
  email: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .refine(
      (v) => v.length === 0 || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v),
      'Enter a valid contact email or leave blank.',
    ),
});

export const queueSettingsSchema = z.object({
  timezone: z.string().trim().min(2, 'Timezone is required.'),
  allowDuplicateTokens: z.boolean(),
  maxQueueSize: z
    .string()
    .trim()
    .refine(
      (v) => v.length === 0 || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 500),
      'Enter a number between 1 and 500, or leave blank for unlimited.',
    )
    .transform((v) => (v.length === 0 ? null : Number(v))),
  allowManualReorder: z.boolean(),
  cancellationCutoffMinutes: z
    .string()
    .trim()
    .refine(
      (v) => /^\d+$/.test(v) && Number(v) >= 0 && Number(v) <= 180,
      'Enter a whole number between 0 and 180 minutes.',
    )
    .transform((v) => Number(v)),
  reminderMinutesBefore: z.union([z.literal(15), z.literal(30)]),
});

export const shopServiceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Service name must be at least 2 characters.')
    .max(80, 'Service name must be 80 characters or fewer.'),
  description: z
    .string()
    .trim()
    .max(300, 'Description must be 300 characters or fewer.'),
  durationMinutes: z
    .string()
    .trim()
    .refine(
      (v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 480,
      'Duration must be a positive whole number (1–480 minutes).',
    )
    .transform((v) => Number(v)),
  price: z
    .string()
    .trim()
    .refine(
      (v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) >= 0,
      'Price must be 0 or greater (up to 2 decimal places).',
    )
    .transform((v) => Number(v)),
  isActive: z.boolean(),
});
