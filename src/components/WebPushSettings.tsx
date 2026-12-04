import React, { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, CheckCircle2, LoaderCircle, RefreshCw, Send, ShieldAlert } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import { useApp } from '../context/AppContext';

type PushConfig = {
  configured: boolean;
  vapidConfigured: boolean;
  databaseReady: boolean;
  missingEnvVars: string[];
  invalidEnvVars: string[];
  missingTables: string[];
  warnings: string[];
  publicKey: string | null;
  subscriptionCount: number;
};

function decodeApplicationServerKey(value: string) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function encodeArrayBufferBase64Url(buffer: ArrayBuffer | null | undefined): string | null {
  if (!buffer) return null;
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function getReadyPushServiceWorker(timeoutMs = 7000): Promise<ServiceWorkerRegistration> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    throw new Error('This browser does not support service workers for notifications.');
  }
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing?.active) return existing;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Notification service worker is not active yet. Reload the page and try again.'));
        }, timeoutMs);
      }),
    ]);
    return registration;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function WebPushSettings() {
  const { currentUser } = useApp();
  const [config, setConfig] = useState<PushConfig | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [browserSubscribed, setBrowserSubscribed] = useState(false);
  const [staleKeyDetected, setStaleKeyDetected] = useState(false);
  const [swError, setSwError] = useState('');
  const [permissionState, setPermissionState] = useState<NotificationPermission>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const eligible = Boolean(
    currentUser &&
      (currentUser.isMasterAdmin ||
        currentUser.isPlatformApprover ||
        (currentUser.approvalStatus === 'approved' && currentUser.accountType !== 'customer'))
  );

  const isSecure = typeof window === 'undefined' ? true : Boolean(window.isSecureContext);
  const browserSupported =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;
  const iosInstallRequired =
    typeof navigator !== 'undefined' &&
    typeof window !== 'undefined' &&
    /iphone|ipad|ipod/i.test(navigator.userAgent || '') &&
    !(window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);

  const request = useCallback(async (path: string, method = 'GET', body?: unknown) => {
    const { data } = (await supabase?.auth.getSession()) || { data: { session: null } };
    const token = data.session?.access_token;
    if (!token) throw new Error('Sign in again to manage notifications.');
    const response = await fetch(path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success === false) {
      const err = new Error(result.error || 'Could not update notification settings.') as Error & {
        code?: string;
        status?: number;
      };
      err.code = result.code;
      err.status = response.status;
      throw err;
    }
    return result;
  }, []);

  const refresh = useCallback(async () => {
    if (!eligible) return;
    setLoadingConfig(true);
    setError('');
    setSwError('');
    if (typeof Notification !== 'undefined') {
      setPermissionState(Notification.permission);
    }

    try {
      const result = await request('/api/push/config');
      const nextConfig: PushConfig = {
        configured: Boolean(result.configured),
        vapidConfigured: Boolean(result.vapidConfigured ?? result.configured),
        databaseReady: Boolean(result.databaseReady ?? true),
        missingEnvVars: Array.isArray(result.missingEnvVars) ? result.missingEnvVars : [],
        invalidEnvVars: Array.isArray(result.invalidEnvVars) ? result.invalidEnvVars : [],
        missingTables: Array.isArray(result.missingTables) ? result.missingTables : [],
        warnings: Array.isArray(result.warnings) ? result.warnings : [],
        publicKey: result.publicKey || null,
        subscriptionCount: Number(result.subscriptionCount || 0),
      };
      setConfig(nextConfig);

      if (browserSupported && isSecure) {
        try {
          const registration = await getReadyPushServiceWorker(5000);
          const subscription = await registration.pushManager.getSubscription();
          if (!subscription) {
            setBrowserSubscribed(false);
            setStaleKeyDetected(false);
          } else {
            const subKey = encodeArrayBufferBase64Url(subscription.options?.applicationServerKey);
            const matchesServerKey = Boolean(nextConfig.publicKey && (!subKey || subKey === nextConfig.publicKey));
            setStaleKeyDetected(Boolean(nextConfig.publicKey && subKey && subKey !== nextConfig.publicKey));
            setBrowserSubscribed(
              matchesServerKey &&
                nextConfig.configured &&
                nextConfig.subscriptionCount > 0 &&
                (typeof Notification === 'undefined' || Notification.permission === 'granted')
            );
          }
        } catch (swErr: any) {
          setBrowserSubscribed(false);
          setSwError(swErr?.message || 'Service worker is not ready yet.');
        }
      } else {
        setBrowserSubscribed(false);
      }
    } catch (err: any) {
      setBrowserSubscribed(false);
      setError(err?.message || 'Could not load notification settings.');
    } finally {
      setLoadingConfig(false);
    }
  }, [browserSupported, eligible, isSecure, request]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!eligible) return;
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [eligible, refresh]);

  const enable = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (!isSecure) {
        throw new Error('Web Push requires a secure HTTPS connection.');
      }
      if (!browserSupported) {
        throw new Error('This browser does not support Web Push notifications.');
      }
      if (!config?.configured || !config.publicKey) {
        throw new Error('Web Push server setup is incomplete. Refresh status after configuring the server.');
      }
      if (Notification.permission === 'denied') {
        setPermissionState('denied');
        throw new Error('Notifications are blocked in browser settings. Allow Findora notifications there, then try again.');
      }

      const registration = await getReadyPushServiceWorker(7000);
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      setPermissionState(permission);
      if (permission !== 'granted') {
        throw new Error('Allow notifications to receive alerts when Findora is closed.');
      }

      const existingSubscription = await registration.pushManager.getSubscription();
      if (existingSubscription) {
        const existingKey = encodeArrayBufferBase64Url(existingSubscription.options?.applicationServerKey);
        if (existingKey && existingKey !== config.publicKey) {
          await existingSubscription.unsubscribe().catch(() => false);
        }
      }

      const activeExisting = await registration.pushManager.getSubscription();
      const subscription =
        activeExisting ||
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeApplicationServerKey(config.publicKey),
        }));

      try {
        await request('/api/push/subscriptions', 'POST', {
          subscription: { ...subscription.toJSON(), userAgent: navigator.userAgent },
        });
      } catch (saveError) {
        if (!activeExisting) {
          await subscription.unsubscribe().catch(() => false);
        }
        throw saveError;
      }

      setStaleKeyDetected(false);
      setBrowserSubscribed(true);
      setMessage('Notifications are enabled on this device.');
      await refresh();
    } catch (err: any) {
      setBrowserSubscribed(false);
      setError(err?.message || 'Could not enable notifications.');
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const registration = await getReadyPushServiceWorker(7000);
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await request('/api/push/subscriptions', 'DELETE', { endpoint: subscription.endpoint });
        await subscription.unsubscribe();
      }
      setBrowserSubscribed(false);
      setStaleKeyDetected(false);
      setMessage('Notifications are disabled on this device.');
      await refresh();
    } catch (err: any) {
      setError(err?.message || 'Could not disable notifications.');
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await request('/api/push/test', 'POST', {});
      if (res.delivered) {
        setMessage('Test notification sent! Check your browser or system notifications.');
      } else {
        setMessage('Test notification processed.');
      }
    } catch (err: any) {
      setError(err?.message || 'Could not send a test notification.');
      if (err?.code === 'expired_subscription_removed' || err?.code === 'no_subscription') {
        setBrowserSubscribed(false);
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  if (!eligible) return null;

  const canShowEnableButton =
    Boolean(config?.configured) &&
    browserSupported &&
    isSecure &&
    !iosInstallRequired &&
    !swError &&
    permissionState !== 'denied' &&
    !browserSubscribed;

  const buildSetupIncompleteMessage = (cfg: PushConfig) => {
    const issues: string[] = [];
    if (!cfg.vapidConfigured) {
      const varDetails: string[] = [];
      if (cfg.missingEnvVars.length > 0) varDetails.push(`missing ${cfg.missingEnvVars.join(', ')}`);
      if (cfg.invalidEnvVars.length > 0) varDetails.push(`invalid ${cfg.invalidEnvVars.join(', ')}`);
      issues.push(
        varDetails.length > 0
          ? `Server VAPID settings need attention (${varDetails.join('; ')}).`
          : 'Server VAPID keys are not configured yet.'
      );
    }
    if (!cfg.databaseReady) {
      issues.push('Apply the Web Push database migration on Supabase.');
    }
    return `Server setup is incomplete. ${issues.join(' ')}`.trim();
  };

  return (
    <section className="mb-4 rounded-2xl findora-glass px-4 py-3.5 sm:px-5 text-[#31372B]" aria-label="Push notification settings">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8DEC8]/60 text-[#C93B2B]">
            <Bell className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 font-semibold text-[#31372B]">
              <span>Order &amp; request alerts</span>
              {browserSubscribed && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> On
                </span>
              )}
            </div>
            <p className="text-sm text-[#5C6355]">Get a notification when a new order or service request arrives.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {browserSubscribed && (
            <>
              <button
                type="button"
                disabled={busy || loadingConfig}
                onClick={() => void sendTest()}
                className="inline-flex items-center gap-2 rounded-xl glass-btn-secondary px-3 py-2 text-sm font-medium disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Test
              </button>
              <button
                type="button"
                disabled={busy || loadingConfig}
                onClick={() => void disable()}
                className="inline-flex items-center gap-2 rounded-xl glass-btn-secondary px-3 py-2 text-sm font-medium disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                <BellOff className="h-4 w-4" /> Turn off
              </button>
            </>
          )}

          {canShowEnableButton && (
            <button
              type="button"
              disabled={busy || loadingConfig}
              onClick={() => void enable()}
              className="inline-flex items-center gap-2 rounded-xl findora-btn-coral px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />} Enable notifications
            </button>
          )}

          {(loadingConfig || (config && !config.configured) || Boolean(error) || Boolean(swError)) && (
            <button
              type="button"
              disabled={busy || loadingConfig}
              onClick={() => void refresh()}
              className="inline-flex items-center gap-1.5 rounded-xl glass-btn-secondary px-3 py-2 text-xs font-medium disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingConfig ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
        </div>
      </div>

      {!isSecure && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#E8DEC8]/45 backdrop-blur-md p-3 text-sm text-[#31372B] shadow-[0_6px_18px_-8px_rgba(49,55,43,0.12)]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#C93B2B]" />
          Push notifications require an HTTPS connection.
        </p>
      )}
      {isSecure && !browserSupported && (
        <p className="mt-3 text-sm text-[#5C6355]">This browser does not support Web Push notifications.</p>
      )}
      {isSecure && browserSupported && permissionState === 'denied' && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#E8DEC8]/45 backdrop-blur-md p-3 text-sm text-[#31372B] shadow-[0_6px_18px_-8px_rgba(49,55,43,0.12)]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#C93B2B]" />
          Notifications are blocked for Findora in your browser site settings. Allow notifications in your browser, then click Refresh.
        </p>
      )}
      {config && !config.configured && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#E8DEC8]/45 backdrop-blur-md p-3 text-sm text-[#31372B] shadow-[0_6px_18px_-8px_rgba(49,55,43,0.12)]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#C93B2B]" />
          {buildSetupIncompleteMessage(config)}
        </p>
      )}
      {config?.configured && staleKeyDetected && !browserSubscribed && (
        <p className="mt-3 text-sm text-[#5C6355]">
          Server notification keys were updated. Click Enable notifications to refresh this device&apos;s subscription.
        </p>
      )}
      {swError && !error && <p className="mt-3 text-sm text-amber-800">{swError}</p>}
      {iosInstallRequired && (
        <p className="mt-3 text-sm text-[#5C6355]">
          On iPhone or iPad, add Findora to the Home Screen and open the installed app before enabling notifications.
        </p>
      )}
      {error && (
        <p className="mt-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-3 text-sm text-emerald-700" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
