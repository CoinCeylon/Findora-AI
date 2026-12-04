/**
 * IndexedDB Auto-Offline Audio Cache (`offline_audio_cache`)
 * Stores streamed audio Blobs locally so subsequent plays work 100% offline instantaneously.
 */

const DB_NAME = 'offline_audio_cache';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';
const MAX_CACHE_BYTES = 120 * 1024 * 1024; // 120 MB soft LRU budget
const MAX_SINGLE_TRACK_BYTES = 28 * 1024 * 1024; // 28 MB per track cap

export interface CachedAudioRecord {
  trackId: string;
  blob: Blob;
  mimeType: string;
  title: string;
  artist: string;
  artwork?: string;
  sizeBytes: number;
  cachedAt: number;
  lastAccessedAt: number;
}

const activeObjectUrls = new Map<string, string>();
const inflightDownloads = new Map<string, Promise<boolean>>();

function openAudioCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'trackId' });
          store.createIndex('lastAccessedAt', 'lastAccessedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function getRecord(trackId: string): Promise<CachedAudioRecord | null> {
  const db = await openAudioCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(trackId);
      req.onsuccess = () => resolve((req.result as CachedAudioRecord) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putRecord(record: CachedAudioRecord): Promise<boolean> {
  const db = await openAudioCacheDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function enforceCacheBudget(): Promise<void> {
  const db = await openAudioCacheDb();
  if (!db) return;

  const records = await new Promise<CachedAudioRecord[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

  let totalBytes = records.reduce((sum, r) => sum + (r.sizeBytes || 0), 0);
  if (totalBytes <= MAX_CACHE_BYTES) return;

  const sortedOldest = [...records].sort((a, b) => (a.lastAccessedAt || a.cachedAt) - (b.lastAccessedAt || b.cachedAt));
  const idsToDelete: string[] = [];
  for (const rec of sortedOldest) {
    if (totalBytes <= MAX_CACHE_BYTES * 0.8) break;
    idsToDelete.push(rec.trackId);
    totalBytes -= rec.sizeBytes || 0;
  }

  if (idsToDelete.length === 0) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const id of idsToDelete) {
        store.delete(id);
        const existingUrl = activeObjectUrls.get(id);
        if (existingUrl) {
          URL.revokeObjectURL(existingUrl);
          activeObjectUrls.delete(id);
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listCachedTrackIds(): Promise<Set<string>> {
  const db = await openAudioCacheDb();
  if (!db) return new Set();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result.map(String) : [];
        resolve(new Set(keys));
      };
      req.onerror = () => resolve(new Set());
    } catch {
      resolve(new Set());
    }
  });
}

export async function hasCachedTrack(trackId: string): Promise<boolean> {
  if (!trackId) return false;
  const rec = await getRecord(trackId);
  return Boolean(rec && rec.blob && rec.blob.size > 0);
}

/**
 * Returns an instant local `blob:` URL from IndexedDB if cached, updating LRU access timestamp.
 */
export async function getCachedTrackBlobUrl(trackId: string): Promise<string | null> {
  if (!trackId) return null;
  const cachedUrl = activeObjectUrls.get(trackId);
  if (cachedUrl) return cachedUrl;

  const rec = await getRecord(trackId);
  if (!rec || !(rec.blob instanceof Blob) || rec.blob.size === 0) return null;

  const url = URL.createObjectURL(rec.blob);
  activeObjectUrls.set(trackId, url);

  // Touch LRU timestamp asynchronously
  void putRecord({
    ...rec,
    lastAccessedAt: Date.now(),
  });

  return url;
}

/**
 * Fetches an audio track in the background while streaming and persists its Blob into IndexedDB (`offline_audio_cache`).
 * Automatically falls back to the CORS-safe backend `/api/music/proxy-stream` when direct CDN CORS blocks fetch.
 */
export async function cacheTrackAudioInBackground(params: {
  trackId: string;
  streamUrl: string;
  title: string;
  artist: string;
  artwork?: string;
}): Promise<boolean> {
  const { trackId, streamUrl, title, artist, artwork } = params;
  if (!trackId || !streamUrl || typeof fetch === 'undefined') return false;

  if (await hasCachedTrack(trackId)) return true;

  const existingPromise = inflightDownloads.get(trackId);
  if (existingPromise) return existingPromise;

  const job = (async (): Promise<boolean> => {
    const candidateUrls: string[] = [streamUrl];
    if (streamUrl.startsWith('https://')) {
      candidateUrls.push(`/api/music/proxy-stream?url=${encodeURIComponent(streamUrl)}`);
    }

    for (const url of candidateUrls) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 25000);
      try {
        const response = await fetch(url, {
          method: 'GET',
          signal: controller.signal,
          mode: url.startsWith('/') ? 'same-origin' : 'cors',
        });
        if (!response.ok) continue;

        const blob = await response.blob();
        if (!blob || blob.size < 4096 || blob.size > MAX_SINGLE_TRACK_BYTES) continue;

        const mimeType = blob.type && blob.type.startsWith('audio/') ? blob.type : 'audio/mp4';
        const saved = await putRecord({
          trackId,
          blob,
          mimeType,
          title,
          artist,
          artwork,
          sizeBytes: blob.size,
          cachedAt: Date.now(),
          lastAccessedAt: Date.now(),
        });

        if (saved) {
          void enforceCacheBudget();
          return true;
        }
      } catch {
        // Try next candidate (e.g. CORS-safe backend proxy)
      } finally {
        window.clearTimeout(timer);
      }
    }

    return false;
  })().finally(() => {
    inflightDownloads.delete(trackId);
  });

  inflightDownloads.set(trackId, job);
  return job;
}

export function revokeAllCachedBlobUrls(): void {
  for (const url of activeObjectUrls.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore
    }
  }
  activeObjectUrls.clear();
}
