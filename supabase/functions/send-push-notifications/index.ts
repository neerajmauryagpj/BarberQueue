// =============================================================================
// BarberQueue - Supabase Edge Function: send-push-notifications
// Dispatches due notification_jobs via the Expo Push API with retry metadata
// and automatic deactivation of unregistered device tokens.
//
// Secrets required (set in Supabase Edge Function Secrets — NEVER in mobile app):
// - SUPABASE_URL (auto-injected by Supabase)
// - SUPABASE_SERVICE_ROLE_KEY (auto-injected by Supabase)
// - EXPO_ACCESS_TOKEN (optional, recommended for enhanced Expo push quotas)
// - CRON_SECRET (optional, recommended if invoked by an external scheduler)
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface NotificationJob {
  id: string;
  user_id: string;
  token_id: string;
  notification_type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  attempt_count: number;
}

interface ExpoTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: {
    error?: string;
  };
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const MAX_BATCH = 50;
const MAX_ATTEMPTS = 3;

Deno.serve(async (req) => {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const cronSecret = Deno.env.get('CRON_SECRET');
  if (cronSecret) {
    const provided = req.headers.get('x-cron-secret');
    if (provided !== cronSecret) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN');

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Missing server configuration' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const nowIso = new Date().toISOString();

  // Fetch due pending jobs or retryable failed jobs
  const { data: jobs, error: fetchError } = await supabase
    .from('notification_jobs')
    .select('id, user_id, token_id, notification_type, title, body, data, attempt_count')
    .in('status', ['pending', 'failed'])
    .lt('attempt_count', MAX_ATTEMPTS)
    .lte('scheduled_for', nowIso)
    .order('scheduled_for', { ascending: true })
    .limit(MAX_BATCH);

  if (fetchError) {
    return new Response(JSON.stringify({ error: fetchError.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!jobs || jobs.length === 0) {
    return new Response(JSON.stringify({ processed: 0, sent: 0, failed: 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const userIds = Array.from(new Set(jobs.map((j: NotificationJob) => j.user_id)));
  const { data: pushTokens, error: tokenError } = await supabase
    .from('device_push_tokens')
    .select('user_id, expo_push_token')
    .in('user_id', userIds)
    .eq('is_active', true);

  if (tokenError) {
    return new Response(JSON.stringify({ error: tokenError.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const tokensByUser = new Map<string, string[]>();
  for (const row of pushTokens ?? []) {
    const existing = tokensByUser.get(row.user_id) ?? [];
    existing.push(row.expo_push_token);
    tokensByUser.set(row.user_id, existing);
  }

  let sentCount = 0;
  let failedCount = 0;

  for (const job of jobs as NotificationJob[]) {
    const deviceTokens = tokensByUser.get(job.user_id) ?? [];
    if (deviceTokens.length === 0) {
      // No active device token registered (user denied permission or logged out);
      // mark sent for in-app inbox visibility without burning retries.
      await supabase
        .from('notification_jobs')
        .update({
          status: 'sent',
          sent_at: nowIso,
          attempt_count: job.attempt_count + 1,
          last_error: 'No active push token registered (inbox only)',
        })
        .eq('id', job.id);
      continue;
    }

    const messages = deviceTokens.map((to) => ({
      to,
      sound: 'default',
      title: job.title,
      body: job.body,
      data: job.data,
      channelId: 'default',
    }));

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (expoAccessToken) {
        headers.Authorization = `Bearer ${expoAccessToken}`;
      }

      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(messages),
      });

      const payload = (await response.json()) as { data?: ExpoTicket[]; errors?: unknown[] };
      const tickets = payload.data ?? [];

      let anyOk = false;
      const errors: string[] = [];

      for (let i = 0; i < tickets.length; i += 1) {
        const ticket = tickets[i];
        const targetToken = deviceTokens[i];
        if (ticket?.status === 'ok') {
          anyOk = true;
        } else if (ticket?.status === 'error') {
          errors.push(ticket.message ?? ticket.details?.error ?? 'Expo push error');
          if (ticket.details?.error === 'DeviceNotRegistered' && targetToken) {
            await supabase
              .from('device_push_tokens')
              .update({ is_active: false })
              .eq('expo_push_token', targetToken);
          }
        }
      }

      if (anyOk) {
        sentCount += 1;
        await supabase
          .from('notification_jobs')
          .update({
            status: 'sent',
            sent_at: new Date().toISOString(),
            attempt_count: job.attempt_count + 1,
            last_error: errors.length > 0 ? errors.join('; ') : null,
          })
          .eq('id', job.id);
      } else {
        failedCount += 1;
        await supabase
          .from('notification_jobs')
          .update({
            status: 'failed',
            attempt_count: job.attempt_count + 1,
            last_error: errors.join('; ') || `HTTP ${response.status}`,
          })
          .eq('id', job.id);
      }
    } catch (err) {
      failedCount += 1;
      await supabase
        .from('notification_jobs')
        .update({
          status: 'failed',
          attempt_count: job.attempt_count + 1,
          last_error: err instanceof Error ? err.message : 'Unexpected push dispatch error',
        })
        .eq('id', job.id);
    }
  }

  return new Response(
    JSON.stringify({ processed: jobs.length, sent: sentCount, failed: failedCount }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    },
  );
});
