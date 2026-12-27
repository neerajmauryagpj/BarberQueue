# BarberQueue — Pilot Launch, Backup & QA Runbook

## 1. Supabase Free Plan Limitations & Backup Procedure

The Supabase Free Plan is suitable for MVP development and a 3–5 shop pilot, with these caveats:
- **Inactivity pausing:** Free projects may pause after inactivity. Keep pilot shops active or upgrade to Pro before wider launch.
- **No automated point-in-time recovery (PITR):** Run regular manual backups before pilot milestones.

### Manual Database Backup (Recommended Weekly During Pilot)
Using the Supabase CLI (authenticated locally; never commit dump files or passwords):

```powershell
# Export schema + data
npx supabase db dump --remote -f backup_schema.sql
npx supabase db dump --remote --data-only -f backup_data.sql
```

Store encrypted backups outside this repository (e.g., private cloud drive with MFA).

### Rollback / Upgrade Path
- Track database size, Realtime concurrent connections, and Edge Function invocations in the Supabase Dashboard.
- Upgrade to Supabase Pro before onboarding more than 5–10 active shops to enable daily automated backups and avoid project pausing.

## 2. Deployment Checklist

1. Push all migrations (`0001`–`0008`):
   ```powershell
   npx supabase db push --remote
   ```
2. Run [sprint7_full_security_audit.sql](../supabase/tests/sprint7_full_security_audit.sql) in the SQL Editor and verify:
   - `rowsecurity = true` on **every** `public` table.
   - `anon` can only `SELECT` `shops` and `shop_services` and execute `get_shop_queue_summary` / `search_shops_with_queue_summary`.
   - Zero `INSERT` / `DELETE` table grants for `authenticated`.
3. Configure Auth Email Templates:
   - Both **Confirm signup** and **Magic Link** use `{{ .Token }}` (8-digit OTP code).
   - Phone/SMS OTP remains disabled.
4. Deploy Push Edge Function & secrets:
   ```powershell
   npx supabase functions deploy send-push-notifications
   npx supabase secrets set EXPO_ACCESS_TOKEN=your_expo_access_token CRON_SECRET=your_random_secret
   ```
   Configure a 1-minute scheduler (`pg_cron` + `pg_net` or external cron) sending `x-cron-secret` to the function URL.
5. Update `app.json` before building with EAS:
   - Replace `"YOUR_EAS_PROJECT_ID"` with your real EAS project ID.
   - Replace splash image with a clean artwork version (without drawn status bar or static spinner).
   - Add square PNG app icon and adaptive icon assets.

## 3. Physical Android QA Checklist (MVP Sign-off)

### Customer Flow
- [ ] Register & sign in via Email OTP (new user gets `Confirm signup` OTP template; returning user gets `Magic Link` OTP template).
- [ ] Restart app and confirm session persists.
- [ ] Browse Public Shops (guest + signed-in) and open a shop page.
- [ ] Scan a shop QR code (`barberqueue://shop/<id>`) and open the correct shop.
- [ ] Join queue → receive unique token → double-tap/retry creates only 1 token.
- [ ] Verify live ETA updates automatically when owner starts/completes/skips tokens.
- [ ] Turn airplane mode on/off → banner shows `Offline` / `Reconnecting` and recovers latest state.
- [ ] Cancel token → confirm position removed and future reminders cancelled.
- [ ] View Queue History filters (`All`, `Completed`, `Cancelled`) and tap **Rejoin Shop Queue**.
- [ ] Enable push notifications and receive reminder on a physical Android device.

### Shop Owner Flow
- [ ] Create shop, set AM/PM business hours (default `Asia/Kolkata`), add services, generate QR code.
- [ ] Customer account cannot access `/(owner)/*` screens.
- [ ] Open queue (blocked if 0 active services).
- [ ] Add walk-in customer into same combined queue and confirm consecutive unique token numbers alongside online joins.
- [ ] Execute Call → Start → Complete, Skip → Recall, Assign Barber, Cancel with reason.
- [ ] Verify invalid transitions (e.g., completing a `waiting` token or reopening a `completed` token) are rejected server-side.
- [ ] Pause, resume, and close queue.
- [ ] Open **Reports** and verify `Today`, `Last 7 Days`, `Last 30 Days`, actual avg service duration, and avg wait.

### Security & Isolation
- [ ] Confirm Customer A cannot read Customer B's token or phone/email.
- [ ] Confirm Owner A cannot read or mutate Owner B's shop, barbers, or tokens.
- [ ] Confirm no `service_role` key, DB password, or `credientials.txt` exists in Git history.

## 4. Pilot Plan (3–5 Barber Shops)
- Compare `estimated_wait_minutes` vs actual wait (`started_at - joined_at`).
- Compare `service_duration_snapshot` vs actual service duration (`completed_at - started_at`).
- Track cancellation and no-show rates weekly via **Owner Reports**.
- Gather owner and customer usability feedback before opening public signups.
