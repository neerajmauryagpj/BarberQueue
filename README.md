# BarberQueue

Virtual Queue Management SaaS for barber shops — built with **React Native (Expo)**, **TypeScript**, **Expo Router**, and **Supabase**.

## Product Modes
BarberQueue has exactly two application modes (no separate Barber/Staff login):
1. **Customer Mode** — discover shops, join queues, track live tokens & ETA, receive reminders.
2. **Shop Owner Mode** — manage online & walk-in tokens, services, barbers, and queue controls.

Authentication uses **Supabase Email OTP only** (`signInWithOtp` / `verifyOtp`).

## Tech Stack
- **Mobile:** React Native, Expo SDK 58, TypeScript (`strict`), Expo Router
- **Backend:** Supabase (PostgreSQL, Row Level Security, Realtime, RPCs, Edge Functions)
- **State & Validation:** Zustand, Zod
- **Push Notifications:** Expo Notifications (Sprint 6)

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your Supabase project values:
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   EXPO_PUBLIC_SUPABASE_KEY=your-supabase-publishable-or-anon-key
   ```
   > Never place a Supabase `service_role` or secret key in `.env` or inside the mobile app.

3. **Start the development server:**
   ```bash
   npx expo start
   ```
   - Press `a` to open on an Android emulator.
   - Or scan the QR code with Expo Go on a physical Android device.

4. **Quality checks:**
   ```bash
   npm run typecheck
   npm run lint
   npm run format:check
   ```

## Security Notes
- `.env`, `.env.local`, and `credientials.txt` are gitignored and must never be committed.
- Never commit database passwords, service-role keys, or Expo access tokens.

## Project Status
- **Sprint 0 — Foundation:** In progress / complete upon device verification.
- **Next:** Sprint 1 — Authentication (Email OTP) & User Modes.

See `BarberQueue_Sprint_Requirements.md` for full sprint requirements, UI design system, database schema, and acceptance criteria.
