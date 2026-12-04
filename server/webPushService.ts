import * as webPush from 'web-push';
import crypto from 'node:crypto';

export type PushPayload = { title: string; body: string; url: string; tag: string };

export type WebPushConfigDiagnostics = {
  configured: boolean;
  publicKey: string | null;
  missingEnvVars: string[];
  invalidEnvVars: string[];
  warnings: string[];
};

export type PushTargetOutcome = {
  eventKey: string;
  status: 'sent' | 'skipped' | 'failed' | 'queued';
  reason?: string;
  deliveredCount: number;
  removedExpiredCount: number;
  errorStatus?: number;
};

let loggedStartupStatus = false;

function normalizeVapidSubject(raw: string): {
  subject: string;
  valid: boolean;
  normalizedFromBareEmail: boolean;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { subject: '', valid: false, normalizedFromBareEmail: false };
  }
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmed)) {
    return { subject: `mailto:${trimmed.slice(7)}`, valid: true, normalizedFromBareEmail: false };
  }
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' && parsed.hostname) {
        return { subject: parsed.toString(), valid: true, normalizedFromBareEmail: false };
      }
    } catch {
      return { subject: '', valid: false, normalizedFromBareEmail: false };
    }
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { subject: `mailto:${trimmed}`, valid: true, normalizedFromBareEmail: true };
  }
  return { subject: '', valid: false, normalizedFromBareEmail: false };
}

function validateVapidKeyPair(publicKey: string, privateKey: string): {
  publicKeyValid: boolean;
  privateKeyValid: boolean;
  keysMatch: boolean;
} {
  let publicKeyValid = false;
  let privateKeyValid = false;
  let keysMatch = false;

  try {
    const pubBuf = Buffer.from(publicKey, 'base64url');
    publicKeyValid = pubBuf.length === 65 && pubBuf[0] === 0x04;
  } catch {
    publicKeyValid = false;
  }

  try {
    const privBuf = Buffer.from(privateKey, 'base64url');
    if (privBuf.length === 32) {
      const ecdh = crypto.createECDH('prime256v1');
      ecdh.setPrivateKey(privBuf);
      privateKeyValid = true;
      if (publicKeyValid) {
        const derivedPub = ecdh.getPublicKey(null, 'uncompressed').toString('base64url');
        keysMatch = derivedPub === publicKey;
      }
    }
  } catch {
    privateKeyValid = false;
    keysMatch = false;
  }

  return { publicKeyValid, privateKeyValid, keysMatch };
}

function resolveVapidRuntime(): {
  diagnostics: WebPushConfigDiagnostics;
  subject: string;
  publicKey: string;
  privateKey: string;
} {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const rawSubject = (process.env.VAPID_SUBJECT || '').trim();

  const missingEnvVars: string[] = [];
  const invalidEnvVars: string[] = [];
  const warnings: string[] = [];

  if (!publicKey) missingEnvVars.push('VAPID_PUBLIC_KEY');
  if (!privateKey) missingEnvVars.push('VAPID_PRIVATE_KEY');
  if (!rawSubject) missingEnvVars.push('VAPID_SUBJECT');

  const subjectInfo = normalizeVapidSubject(rawSubject);
  if (rawSubject && !subjectInfo.valid) {
    invalidEnvVars.push('VAPID_SUBJECT');
  } else if (subjectInfo.normalizedFromBareEmail) {
    warnings.push('VAPID_SUBJECT is set without a mailto: prefix; update the server secret to use mailto:.');
  }

  const keyCheck = validateVapidKeyPair(publicKey, privateKey);
  if (publicKey && !keyCheck.publicKeyValid) {
    invalidEnvVars.push('VAPID_PUBLIC_KEY');
  }
  if (privateKey && !keyCheck.privateKeyValid) {
    invalidEnvVars.push('VAPID_PRIVATE_KEY');
  }
  if (publicKey && privateKey && keyCheck.publicKeyValid && keyCheck.privateKeyValid && !keyCheck.keysMatch) {
    invalidEnvVars.push('VAPID_KEY_PAIR_MISMATCH');
  }

  let vapidLibraryAccepted = false;
  if (
    missingEnvVars.length === 0 &&
    invalidEnvVars.length === 0 &&
    subjectInfo.valid &&
    keyCheck.keysMatch
  ) {
    try {
      webPush.setVapidDetails(subjectInfo.subject, publicKey, privateKey);
      vapidLibraryAccepted = true;
    } catch {
      invalidEnvVars.push('VAPID_CONFIGURATION');
    }
  }

  const configured = vapidLibraryAccepted;
  return {
    diagnostics: {
      configured,
      publicKey: configured ? publicKey : null,
      missingEnvVars,
      invalidEnvVars,
      warnings,
    },
    subject: subjectInfo.subject,
    publicKey,
    privateKey,
  };
}

export function getWebPushConfig(): WebPushConfigDiagnostics {
  return resolveVapidRuntime().diagnostics;
}

export function logWebPushStartupStatus() {
  if (loggedStartupStatus) return;
  loggedStartupStatus = true;
  const diag = getWebPushConfig();
  if (!diag.configured) {
    const parts: string[] = [];
    if (diag.missingEnvVars.length > 0) parts.push(`missing=[${diag.missingEnvVars.join(', ')}]`);
    if (diag.invalidEnvVars.length > 0) parts.push(`invalid=[${diag.invalidEnvVars.join(', ')}]`);
    console.warn(`[Web Push] Server VAPID setup incomplete (${parts.join('; ')}).`);
    return;
  }
  if (diag.warnings.length > 0) {
    console.warn(`[Web Push] Enabled with warning: ${diag.warnings.join(' ')}`);
  } else {
    console.info('[Web Push] VAPID server configuration verified.');
  }
}

function configureWebPush() {
  const resolved = resolveVapidRuntime();
  if (!resolved.diagnostics.configured) {
    throw new Error('Web Push is not configured on the server.');
  }
  webPush.setVapidDetails(resolved.subject, resolved.publicKey, resolved.privateKey);
}

export function validatePushSubscription(input: any) {
  const endpoint = String(input?.endpoint || '').trim();
  const p256dh = String(input?.keys?.p256dh || '').trim();
  const auth = String(input?.keys?.auth || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error('Invalid push endpoint.');
  }
  const host = parsed.hostname.toLowerCase();
  const trustedPushHost =
    host === 'fcm.googleapis.com' ||
    host === 'android.googleapis.com' ||
    host.endsWith('.push.services.mozilla.com') ||
    host.endsWith('.push.apple.com') ||
    host.endsWith('.notify.windows.com');
  if (parsed.protocol !== 'https:' || !trustedPushHost || !p256dh || !auth || endpoint.length > 4096) {
    throw new Error('Invalid push subscription data.');
  }
  const normalizedB64 = (v: string) => v.replace(/-/g, '+').replace(/_/g, '/');
  const p256dhBytes = Buffer.from(normalizedB64(p256dh), 'base64');
  const authBytes = Buffer.from(normalizedB64(auth), 'base64');
  if (p256dhBytes.length < 65 || authBytes.length < 16) {
    throw new Error('Invalid push subscription encryption keys.');
  }
  return {
    endpoint,
    p256dh,
    auth_secret: auth,
    user_agent: String(input?.userAgent || '').slice(0, 500) || null,
  };
}

export async function enqueuePushNotification(
  db: any,
  recipientUserId: string,
  eventKey: string,
  eventType: string,
  payload: PushPayload
) {
  if (!db || !recipientUserId || !eventKey) return false;
  const { error } = await db.from('web_push_notifications').upsert(
    {
      event_key: eventKey,
      recipient_user_id: recipientUserId,
      event_type: eventType,
      title: payload.title.slice(0, 80),
      body: payload.body.slice(0, 180),
      target_url: payload.url,
      tag: payload.tag.slice(0, 120),
      status: 'queued',
      available_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'event_key', ignoreDuplicates: true }
  );
  if (error) {
    console.warn('Web Push notification could not be queued:', error.code || 'database_error');
    return false;
  }
  return true;
}

export async function processPushQueue(
  db: any,
  batchSize = 12,
  targetEventKey?: string
): Promise<{ processed: number; targetResult?: PushTargetOutcome }> {
  if (!db || !getWebPushConfig().configured) {
    return { processed: 0 };
  }
  configureWebPush();

  const staleBefore = new Date(Date.now() - 5 * 60_000).toISOString();
  await db
    .from('web_push_notifications')
    .update({
      status: 'queued',
      available_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('status', 'sending')
    .lt('updated_at', staleBefore);

  const now = new Date().toISOString();
  let queue: any[] = [];
  if (targetEventKey) {
    const { data: targetJob, error: targetErr } = await db
      .from('web_push_notifications')
      .select('*')
      .eq('event_key', targetEventKey)
      .maybeSingle();
    if (targetErr) {
      console.warn('Web Push target job lookup failed:', targetErr.code || 'database_error');
      return { processed: 0 };
    }
    if (targetJob && targetJob.status === 'queued') {
      queue = [targetJob];
    }
  } else {
    const { data, error } = await db
      .from('web_push_notifications')
      .select('*')
      .eq('status', 'queued')
      .lte('available_at', now)
      .order('created_at', { ascending: true })
      .limit(batchSize);
    if (error || !Array.isArray(data)) {
      if (error) console.warn('Web Push queue lookup failed:', error.code || 'database_error');
      return { processed: 0 };
    }
    queue = data;
  }

  let processed = 0;
  let targetResult: PushTargetOutcome | undefined;

  for (const job of queue) {
    const attempt = Number(job.attempt_count || 0) + 1;
    const { data: claimed, error: claimError } = await db
      .from('web_push_notifications')
      .update({ status: 'sending', attempt_count: attempt, updated_at: new Date().toISOString() })
      .eq('id', job.id)
      .eq('status', 'queued')
      .select('id')
      .maybeSingle();
    if (claimError || !claimed) continue;

    processed += 1;

    const { data: subscriptions, error: subscriptionError } = await db
      .from('web_push_subscriptions')
      .select('id, endpoint, p256dh, auth_secret')
      .eq('user_id', job.recipient_user_id);

    if (subscriptionError) {
      await db
        .from('web_push_notifications')
        .update({
          status: 'queued',
          available_at: new Date(Date.now() + 60_000).toISOString(),
          last_error_code: 'subscription_lookup_failed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);
      if (targetEventKey && job.event_key === targetEventKey) {
        targetResult = {
          eventKey: job.event_key,
          status: 'failed',
          reason: 'subscription_lookup_failed',
          deliveredCount: 0,
          removedExpiredCount: 0,
        };
      }
      continue;
    }

    if (!subscriptions?.length) {
      await db
        .from('web_push_notifications')
        .update({
          status: 'skipped',
          last_error_code: 'no_subscription',
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);
      if (targetEventKey && job.event_key === targetEventKey) {
        targetResult = {
          eventKey: job.event_key,
          status: 'skipped',
          reason: 'no_subscription',
          deliveredCount: 0,
          removedExpiredCount: 0,
        };
      }
      continue;
    }

    const payload = JSON.stringify({
      title: job.title,
      body: job.body,
      url: job.target_url,
      tag: job.tag,
    });

    let deliveredCount = 0;
    let removedExpiredCount = 0;
    let transientFailure = false;
    let authRejected = false;
    let lastErrorStatus = 0;

    for (const subscription of subscriptions) {
      try {
        await webPush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth_secret },
          },
          payload,
          { TTL: 3600 }
        );
        deliveredCount += 1;
      } catch (sendError: any) {
        const status = Number(sendError?.statusCode || 0);
        lastErrorStatus = status;
        if (status === 404 || status === 410) {
          await db.from('web_push_subscriptions').delete().eq('id', subscription.id);
          removedExpiredCount += 1;
        } else if (status === 401 || status === 403) {
          authRejected = true;
        } else {
          transientFailure = true;
        }
      }
    }

    if (deliveredCount > 0) {
      await db
        .from('web_push_notifications')
        .update({
          status: 'sent',
          sent_at: new Date().toISOString(),
          last_error_code: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);
      if (targetEventKey && job.event_key === targetEventKey) {
        targetResult = {
          eventKey: job.event_key,
          status: 'sent',
          deliveredCount,
          removedExpiredCount,
        };
      }
    } else if (removedExpiredCount === subscriptions.length) {
      await db
        .from('web_push_notifications')
        .update({
          status: 'skipped',
          last_error_code: 'expired_subscription_removed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);
      if (targetEventKey && job.event_key === targetEventKey) {
        targetResult = {
          eventKey: job.event_key,
          status: 'skipped',
          reason: 'expired_subscription_removed',
          deliveredCount: 0,
          removedExpiredCount,
          errorStatus: lastErrorStatus || 410,
        };
      }
    } else if (authRejected) {
      await db
        .from('web_push_notifications')
        .update({
          status: 'failed',
          last_error_code: 'vapid_auth_rejected',
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);
      if (targetEventKey && job.event_key === targetEventKey) {
        targetResult = {
          eventKey: job.event_key,
          status: 'failed',
          reason: 'vapid_auth_rejected',
          deliveredCount: 0,
          removedExpiredCount,
          errorStatus: lastErrorStatus,
        };
      }
    } else if (transientFailure && job.event_type !== 'test' && attempt < Number(job.max_attempts || 5)) {
      const delayMs = Math.min(30 * 60_000, 30_000 * 2 ** Math.max(0, attempt - 1));
      await db
        .from('web_push_notifications')
        .update({
          status: 'queued',
          available_at: new Date(Date.now() + delayMs).toISOString(),
          last_error_code: 'provider_temporary_failure',
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);
      if (targetEventKey && job.event_key === targetEventKey) {
        targetResult = {
          eventKey: job.event_key,
          status: 'queued',
          reason: 'provider_temporary_failure',
          deliveredCount: 0,
          removedExpiredCount,
          errorStatus: lastErrorStatus || undefined,
        };
      }
    } else {
      await db
        .from('web_push_notifications')
        .update({
          status: 'failed',
          last_error_code: 'delivery_failed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);
      if (targetEventKey && job.event_key === targetEventKey) {
        targetResult = {
          eventKey: job.event_key,
          status: 'failed',
          reason: 'delivery_failed',
          deliveredCount: 0,
          removedExpiredCount,
          errorStatus: lastErrorStatus || undefined,
        };
      }
    }
  }

  return { processed, targetResult };
}

export function makeTestPushEventKey(userId: string) {
  return `test:${userId}:${crypto.randomUUID()}`;
}
