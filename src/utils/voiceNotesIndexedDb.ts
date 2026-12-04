export interface StoredTtsChunk {
  text: string;
  base64: string;
  mimeType: string;
  durationSec: number;
}

interface VoiceNoteRecord {
  messageId: string;
  kind: 'tts' | 'recorded';
  signature?: string;
  chunks?: StoredTtsChunk[];
  audioBase64?: string;
  mimeType?: string;
  durationSec?: number;
  updatedAt: number;
}

const DB_NAME = 'findora_voice_notes_db';
const DB_VERSION = 1;
const STORE_NAME = 'voice_notes';
const MAX_STORED_NOTES = 250;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openVoiceNotesDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'messageId' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => resolve(null);
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

/**
 * Strips any existing data URI prefix and returns a clean base64 payload.
 */
export function stripDataUriPrefix(base64OrDataUri: string): {
  base64: string;
  detectedMime?: string;
} {
  const raw = String(base64OrDataUri || '').trim();
  const match = raw.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) {
    return {
      detectedMime: match[1].split(';')[0].trim(),
      base64: match[2].trim(),
    };
  }
  return { base64: raw };
}

/**
 * Always produces a fresh, non-expiring data:audio/...;base64,... URI on every play click.
 * Never creates volatile blob: URLs that can be revoked or expire.
 */
export function toFreshAudioDataUri(
  base64OrDataUri: string,
  fallbackMimeType = 'audio/mp3'
): string {
  const { base64, detectedMime } = stripDataUriPrefix(base64OrDataUri);
  if (!base64) return '';
  const cleanMime = (detectedMime || fallbackMimeType || 'audio/mp3').split(';')[0].trim();
  return `data:${cleanMime};base64,${base64}`;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

async function pruneOldestIfNeeded(db: IDBDatabase): Promise<void> {
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const countReq = store.count();
    countReq.onsuccess = () => {
      const total = countReq.result;
      if (total <= MAX_STORED_NOTES) return;
      const toRemove = total - MAX_STORED_NOTES;
      const idx = store.index('updatedAt');
      let deleted = 0;
      idx.openCursor().onsuccess = (ev) => {
        const cursor = (ev.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (cursor && deleted < toRemove) {
          cursor.delete();
          deleted += 1;
          cursor.continue();
        }
      };
    };
  } catch {
    // Non-fatal IndexedDB maintenance error
  }
}

export async function saveSynthesizedVoiceNoteChunks(
  messageId: string,
  signature: string,
  chunks: StoredTtsChunk[]
): Promise<void> {
  if (!messageId || !Array.isArray(chunks) || chunks.length === 0) return;
  const db = await openVoiceNotesDb();
  if (!db) return;

  const cleanChunks: StoredTtsChunk[] = chunks.map((c) => {
    const { base64, detectedMime } = stripDataUriPrefix(c.base64);
    return {
      text: c.text,
      base64,
      mimeType: detectedMime || c.mimeType || 'audio/mp3',
      durationSec: c.durationSec,
    };
  });

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: VoiceNoteRecord = {
        messageId: `tts::${messageId}`,
        kind: 'tts',
        signature,
        chunks: cleanChunks,
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => {
        void pruneOldestIfNeeded(db);
        resolve();
      };
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getSynthesizedVoiceNoteChunks(
  messageId: string,
  expectedSignature?: string
): Promise<StoredTtsChunk[] | null> {
  if (!messageId) return null;
  const db = await openVoiceNotesDb();
  if (!db) return null;

  return new Promise<StoredTtsChunk[] | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(`tts::${messageId}`);
      req.onsuccess = () => {
        const rec = req.result as VoiceNoteRecord | undefined;
        if (!rec || rec.kind !== 'tts' || !Array.isArray(rec.chunks) || rec.chunks.length === 0) {
          resolve(null);
          return;
        }
        if (expectedSignature && rec.signature && rec.signature !== expectedSignature) {
          resolve(null);
          return;
        }
        resolve(rec.chunks);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveRecordedVoiceNote(
  messageId: string,
  audioBase64: string,
  mimeType: string,
  durationSec: number
): Promise<void> {
  if (!messageId || !audioBase64) return;
  const db = await openVoiceNotesDb();
  if (!db) return;

  const { base64, detectedMime } = stripDataUriPrefix(audioBase64);
  if (!base64) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: VoiceNoteRecord = {
        messageId: `rec::${messageId}`,
        kind: 'recorded',
        audioBase64: base64,
        mimeType: (detectedMime || mimeType || 'audio/webm').split(';')[0].trim(),
        durationSec: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 1,
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => {
        void pruneOldestIfNeeded(db);
        resolve();
      };
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getRecordedVoiceNote(
  messageId: string
): Promise<{ audioBase64: string; mimeType: string; durationSec: number } | null> {
  if (!messageId) return null;
  const db = await openVoiceNotesDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(`rec::${messageId}`);
      req.onsuccess = () => {
        const rec = req.result as VoiceNoteRecord | undefined;
        if (!rec || rec.kind !== 'recorded' || !rec.audioBase64) {
          resolve(null);
          return;
        }
        resolve({
          audioBase64: rec.audioBase64,
          mimeType: rec.mimeType || 'audio/webm',
          durationSec: rec.durationSec || 1,
        });
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
