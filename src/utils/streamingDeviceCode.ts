import { supabase } from './supabaseClient';

const STORAGE_KEY = 'findora_streaming_device_code_v1';
const IDB_NAME = 'findora_persistent_vault';
const IDB_STORE = 'device_identity';
const IDB_KEY = 'streaming_device_code';
const CACHE_NAME = 'findora-persistent-vault-v1';
const CACHE_URL = '/__findora_persistent_device_code__.json';

// Unambiguous Crockford-like uppercase alphabet (no O/0/I/1 confusion)
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Formats a canonical permanent Device Secret Code like "FND-84K2"
 * (normalized internally to 7 chars "FND84K2" or accepts any 6–8 char alphanumeric code).
 */
export function normalizeDeviceCode(raw: string): string {
  const stripped = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!stripped) return '';
  if (stripped.startsWith('FND') && stripped.length === 7) {
    return `FND-${stripped.slice(3)}`;
  }
  if (stripped.length === 6) {
    return stripped;
  }
  if (stripped.length === 7) {
    return `${stripped.slice(0, 3)}-${stripped.slice(3)}`;
  }
  return stripped.slice(0, 8);
}

export function isValidDeviceCode(raw: string): boolean {
  const stripped = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{6,8}$/.test(stripped);
}

export function toPeerChannelKey(rawCode: string): string {
  return String(rawCode || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function generatePermanentDeviceCode(): string {
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `FND-${suffix}`;
}

function readLocalStorageCode(): string | null {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val && isValidDeviceCode(val)) {
      return normalizeDeviceCode(val);
    }
  } catch {
    // Ignore storage access restrictions
  }
  return null;
}

function writeLocalStorageCode(code: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIndexedDbCode(): Promise<string | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const getReq = store.get(IDB_KEY);
      getReq.onsuccess = () => {
        const raw = typeof getReq.result === 'string' ? getReq.result : '';
        db.close();
        resolve(raw && isValidDeviceCode(raw) ? normalizeDeviceCode(raw) : null);
      };
      getReq.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve(null);
    }
  });
}

async function writeIndexedDbCode(code: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(code, IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}

async function readCacheStorageCode(): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    const matched = await cache.match(CACHE_URL);
    if (!matched) return null;
    const data = await matched.json();
    if (data && typeof data.code === 'string' && isValidDeviceCode(data.code)) {
      return normalizeDeviceCode(data.code);
    }
  } catch {
    // Ignore CacheStorage unavailability in restricted contexts
  }
  return null;
}

async function writeCacheStorageCode(code: string): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    const payload = new Response(JSON.stringify({ code, savedAt: Date.now() }), {
      headers: { 'Content-Type': 'application/json' },
    });
    await cache.put(CACHE_URL, payload);
  } catch {
    // Ignore CacheStorage unavailability
  }
}

async function readSupabaseCode(userId?: string | null): Promise<string | null> {
  if (!supabase || !userId) return null;
  try {
    // 1. Try profiles.streaming_device_code (if migration applied)
    const { data: profileData, error: profileErr } = await supabase
      .from('profiles')
      .select('streaming_device_code')
      .eq('id', userId)
      .maybeSingle();

    if (!profileErr && profileData?.streaming_device_code && isValidDeviceCode(profileData.streaming_device_code)) {
      return normalizeDeviceCode(profileData.streaming_device_code);
    }
  } catch {
    // Column may not exist yet — gracefully fall through to user_metadata
  }

  try {
    const { data: userRes } = await supabase.auth.getUser();
    const metaCode = userRes?.user?.user_metadata?.streaming_device_code;
    if (typeof metaCode === 'string' && isValidDeviceCode(metaCode)) {
      return normalizeDeviceCode(metaCode);
    }
  } catch {
    // Ignore auth read failure
  }

  return null;
}

async function persistSupabaseCode(userId: string | null | undefined, code: string): Promise<void> {
  if (!supabase || !userId) return;

  // Persist to auth user_metadata (works universally even before optional SQL migration)
  try {
    await supabase.auth.updateUser({
      data: { streaming_device_code: code },
    });
  } catch {
    // Ignore transient auth metadata update error
  }

  // Also persist to profiles.streaming_device_code if column exists
  try {
    await supabase
      .from('profiles')
      .update({ streaming_device_code: code })
      .eq('id', userId);
  } catch {
    // Ignore if column not yet migrated
  }
}

/**
 * Resolves the user's permanent Device Secret Code across 4 durable layers:
 *  1. Supabase profile / user_metadata (when authenticated)
 *  2. IndexedDB (`findora_persistent_vault`)
 *  3. CacheStorage (`findora-persistent-vault-v1`)
 *  4. localStorage
 * Automatically mirrors the resolved code back into every layer so clearing browser history,
 * cookies, or any single storage bucket self-heals seamlessly.
 */
export async function resolveOrCreatePermanentDeviceCode(
  userId?: string | null
): Promise<{ code: string; source: 'supabase' | 'indexeddb' | 'cache' | 'local' | 'generated' }> {
  // Layer 1: Supabase account (highest priority for signed-in users across devices/cache clears)
  const supabaseCode = await readSupabaseCode(userId);
  if (supabaseCode) {
    writeLocalStorageCode(supabaseCode);
    await Promise.all([writeIndexedDbCode(supabaseCode), writeCacheStorageCode(supabaseCode)]);
    return { code: supabaseCode, source: 'supabase' };
  }

  // Layer 2–4: Multi-bucket client persistence
  const [idbCode, cacheCode] = await Promise.all([readIndexedDbCode(), readCacheStorageCode()]);
  const localCode = readLocalStorageCode();

  let resolved = idbCode || cacheCode || localCode;
  let source: 'supabase' | 'indexeddb' | 'cache' | 'local' | 'generated' = idbCode
    ? 'indexeddb'
    : cacheCode
      ? 'cache'
      : localCode
        ? 'local'
        : 'generated';

  if (!resolved) {
    resolved = generatePermanentDeviceCode();
    source = 'generated';
  }

  // Mirror across all durable buckets + Supabase profile if signed in
  writeLocalStorageCode(resolved);
  await Promise.all([
    writeIndexedDbCode(resolved),
    writeCacheStorageCode(resolved),
    persistSupabaseCode(userId, resolved),
  ]);

  return { code: resolved, source };
}

/** Synchronous fast-path peek for instant first paint before async vault hydration completes. */
export function peekCachedDeviceCode(): string | null {
  return readLocalStorageCode();
}
