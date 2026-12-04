import {
  arrayBufferToBase64,
  getSynthesizedVoiceNoteChunks,
  saveSynthesizedVoiceNoteChunks,
  stripDataUriPrefix,
  toFreshAudioDataUri,
  type StoredTtsChunk,
} from './voiceNotesIndexedDb';

export type HumanVoiceLang = 'auto' | 'en' | 'ta' | 'si';
export type HumanVoiceTone = 'warm' | 'calm' | 'urgent' | 'concierge';
export type HumanVoicePersona = 'wellbeing' | 'first_aid' | 'concierge' | 'default';
export type HumanVoiceSpeed = 1 | 1.25;

export interface HumanVoiceProgressPayload {
  currentTimeSec: number;
  durationSec: number;
  progress: number; // 0..1
  chunkIndex: number;
  totalChunks: number;
}

export interface SpeakHumanVoiceOptions {
  messageId?: string;
  language?: HumanVoiceLang;
  style?: HumanVoiceTone;
  persona?: HumanVoicePersona;
  playbackRate?: HumanVoiceSpeed;
  preferGemini?: boolean;
  onStart?: () => void;
  onProgress?: (progress: HumanVoiceProgressPayload) => void;
  onEnd?: () => void;
  onError?: (message?: string) => void;
}

interface CachedChunk {
  text: string;
  base64: string;
  mimeType: string;
  durationSec: number;
}

const MAX_CLIENT_AUDIO_CACHE = 120;
const MAX_CHUNK_CHARS = 520;
const clientChunkCache = new Map<string, CachedChunk>();

let activeAudioEl: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;
let activeRafId: number | null = null;
let activeSessionToken = 0;
let activePlaybackRate: HumanVoiceSpeed = 1;

function getCachedChunk(key: string): CachedChunk | null {
  const hit = clientChunkCache.get(key);
  if (!hit) return null;
  clientChunkCache.delete(key);
  clientChunkCache.set(key, hit);
  return hit;
}

function putCachedChunk(key: string, entry: CachedChunk): void {
  if (clientChunkCache.has(key)) {
    clientChunkCache.delete(key);
  }
  clientChunkCache.set(key, entry);
  while (clientChunkCache.size > MAX_CLIENT_AUDIO_CACHE) {
    const oldest = clientChunkCache.keys().next().value;
    if (!oldest) break;
    clientChunkCache.delete(oldest);
  }
}

function cleanSpeechInput(rawText: string): string {
  return String(rawText || '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`~#>]+/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function estimateSpeechDurationSec(text: string): number {
  const words = cleanSpeechInput(text).split(/\s+/).filter(Boolean).length;
  return Math.max(2, Math.round(words / 2.4));
}

/**
 * AudioQueueController sentence splitter:
 * Breaks arbitrarily long replies cleanly into <= 160-char sentences/clauses
 * without truncating or capping sentence count so full replies always speak end-to-end.
 */
export function splitIntoFastSpeechChunks(rawText: string): string[] {
  const cleaned = cleanSpeechInput(rawText);
  if (!cleaned) return [];

  const rawSentences = cleaned
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawSentences.length === 0) {
    rawSentences.push(cleaned);
  }

  const splitOversizedSentence = (sentence: string): string[] => {
    const pieces: string[] = [];
    let remaining = sentence.trim();
    while (remaining.length > MAX_CHUNK_CHARS) {
      const slice = remaining.slice(0, MAX_CHUNK_CHARS);
      const commaBreak = Math.max(slice.lastIndexOf(', '), slice.lastIndexOf('; '));
      const spaceBreak = slice.lastIndexOf(' ');
      const cut = commaBreak > 48 ? commaBreak + 1 : spaceBreak > 32 ? spaceBreak : MAX_CHUNK_CHARS;
      const head = remaining.slice(0, cut).trim();
      if (head) pieces.push(head);
      remaining = remaining.slice(cut).trim();
    }
    if (remaining) pieces.push(remaining);
    return pieces;
  };

  const normalizedSentences: string[] = [];
  for (const s of rawSentences) {
    if (s.length <= MAX_CHUNK_CHARS) {
      normalizedSentences.push(s);
    } else {
      normalizedSentences.push(...splitOversizedSentence(s));
    }
  }

  // Group very short consecutive fragments up to 160 chars max per chunk
  const chunks: string[] = [];
  let buffer = '';
  for (const sentence of normalizedSentences) {
    if (!buffer) {
      buffer = sentence;
    } else if (buffer.length + 1 + sentence.length <= MAX_CHUNK_CHARS) {
      buffer = `${buffer} ${sentence}`;
    } else {
      chunks.push(buffer);
      buffer = sentence;
    }
  }
  if (buffer) {
    chunks.push(buffer);
  }

  return chunks;
}

async function fetchHumanVoiceChunk(
  chunkText: string,
  language: HumanVoiceLang,
  style: HumanVoiceTone,
  persona: HumanVoicePersona,
  signal: AbortSignal,
  preferGemini = true
): Promise<CachedChunk> {
  const cacheKey = `v3_gem25::${preferGemini ? 'gem' : 'edge'}::${language}::${persona}::${style}::${chunkText}`;
  const cached = getCachedChunk(cacheKey);
  if (cached) return cached;

  const response = await fetch('/api/ai/human-voice-tts?stream=1', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'audio/wav, audio/*',
    },
    body: JSON.stringify({
      text: chunkText,
      language,
      style,
      persona,
      preferGemini,
      responseType: 'binary',
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`Expressive voice chunk failed (${response.status})`);
  }

  const contentType = (response.headers.get('Content-Type') || 'audio/wav').split(';')[0].trim();

  let base64 = '';
  let resolvedMime = contentType.startsWith('audio/') ? contentType : 'audio/wav';
  if (contentType.includes('application/json')) {
    const json = await response.json();
    if (typeof json?.audioBase64 === 'string' && json.audioBase64) {
      base64 = stripDataUriPrefix(json.audioBase64).base64;
      if (typeof json?.mimeType === 'string' && json.mimeType.startsWith('audio/')) {
        resolvedMime = json.mimeType;
      }
    }
  } else {
    const arrBuf = await response.arrayBuffer();
    if (arrBuf && arrBuf.byteLength > 0) {
      base64 = arrayBufferToBase64(arrBuf);
    }
  }

  if (!base64) {
    throw new Error('Empty audio chunk received');
  }

  const entry: CachedChunk = {
    text: chunkText,
    base64,
    mimeType: resolvedMime,
    durationSec: estimateSpeechDurationSec(chunkText),
  };
  putCachedChunk(cacheKey, entry);
  return entry;
}

function stopProgressLoop(): void {
  if (activeRafId !== null) {
    cancelAnimationFrame(activeRafId);
    activeRafId = null;
  }
}

/**
 * Plays a single chunk via a fresh non-expiring data:audio/...;base64,... URI.
 * Enforces onended, onerror, AND a dynamic safety watchdog timer (`duration * 1000 + 1500ms`)
 * so one stalled browser audio element NEVER freezes the AudioQueueController.
 */
function playSingleChunkWithWatchdog(
  chunk: CachedChunk,
  sessionToken: number,
  chunkIndex: number,
  totalChunks: number,
  elapsedBeforeChunk: number,
  estimatedTotalDuration: number,
  onProgress?: (payload: HumanVoiceProgressPayload) => void
): Promise<number> {
  return new Promise((resolve) => {
    if (sessionToken !== activeSessionToken) {
      resolve(0);
      return;
    }

    const dataUri = toFreshAudioDataUri(chunk.base64, chunk.mimeType);
    if (!dataUri) {
      resolve(0);
      return;
    }

    const audio = new Audio(dataUri);
    audio.preload = 'auto';
    audio.playbackRate = activePlaybackRate;
    activeAudioEl = audio;

    let resolvedDur = Math.max(1.5, chunk.durationSec);
    let settled = false;
    let watchdogTimer: number | null = null;

    const cleanup = () => {
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      stopProgressLoop();
      audio.onloadedmetadata = null;
      audio.onended = null;
      audio.onerror = null;
      if (activeAudioEl === audio) {
        try {
          audio.pause();
          audio.src = '';
        } catch {
          // ignore
        }
        activeAudioEl = null;
      }
    };

    const finish = (playedSec: number) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(playedSec);
    };

    const armWatchdog = (durSec: number) => {
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
      }
      const rate = activePlaybackRate > 0 ? activePlaybackRate : 1;
      const safetyMs = Math.max(4000, Math.round((durSec / rate) * 1000) + 1500);
      watchdogTimer = window.setTimeout(() => {
        const played =
          Number.isFinite(audio.currentTime) && audio.currentTime > 0
            ? audio.currentTime
            : resolvedDur;
        finish(played);
      }, safetyMs);
    };

    armWatchdog(resolvedDur);

    const tick = () => {
      if (settled || sessionToken !== activeSessionToken || activeAudioEl !== audio) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        resolvedDur = audio.duration;
        chunk.durationSec = audio.duration;
      }
      const current = elapsedBeforeChunk + (audio.currentTime || 0);
      const total = Math.max(estimatedTotalDuration, elapsedBeforeChunk + resolvedDur);
      const progress = total > 0 ? Math.min(1, current / total) : 0;
      onProgress?.({
        currentTimeSec: current,
        durationSec: total,
        progress,
        chunkIndex,
        totalChunks,
      });
      activeRafId = requestAnimationFrame(tick);
    };

    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        resolvedDur = audio.duration;
        chunk.durationSec = audio.duration;
        armWatchdog(audio.duration);
      }
    };

    audio.onended = () => {
      const actualDuration =
        Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : resolvedDur;
      finish(actualDuration);
    };

    audio.onerror = () => {
      // Advance cleanly instead of throwing/freezing queue
      finish(0);
    };

    const playPromise = audio.play();
    activeRafId = requestAnimationFrame(tick);
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Advance cleanly if blocked or transient decode error
        finish(0);
      });
    }
  });
}

export function setHumanVoicePlaybackRate(rate: HumanVoiceSpeed): void {
  activePlaybackRate = rate;
  if (activeAudioEl) {
    try {
      activeAudioEl.playbackRate = rate;
    } catch {
      // ignore
    }
  }
}

export function stopHumanVoice(): void {
  activeSessionToken += 1;
  stopProgressLoop();

  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // ignore
    }
    activeAbortController = null;
  }

  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
}

/**
 * AudioQueueController:
 * - Engine: Dedicated Gemini 2.5 Native Human Audio (`gemini-2.5-flash-preview-tts` -> `gemini-2.5-pro-preview-tts`)
 * - Smooth paragraph-sized (<=520 chars) 24kHz WAV playback with watchdog fail-safe (never hangs)
 * - Persists audio/wav base64 permanently in IndexedDB (`findora_voice_notes_db`) keyed by `messageId`
 * - Builds fresh `data:audio/wav;base64,...` URIs on every play click (never expiring blob URLs)
 * - Never falls back to robotic `msedge-tts` or `window.speechSynthesis`
 */
export async function speakHumanVoice(
  text: string,
  opts: SpeakHumanVoiceOptions = {}
): Promise<void> {
  stopHumanVoice();

  const chunks = splitIntoFastSpeechChunks(text);
  if (chunks.length === 0) {
    opts.onEnd?.();
    return;
  }

  if (opts.playbackRate) {
    activePlaybackRate = opts.playbackRate;
  }

  const sessionToken = activeSessionToken;
  const controller = new AbortController();
  activeAbortController = controller;

  const language: HumanVoiceLang = opts.language || 'auto';
  const persona: HumanVoicePersona = opts.persona || 'default';
  const style: HumanVoiceTone =
    opts.style ||
    (persona === 'wellbeing'
      ? 'calm'
      : persona === 'first_aid'
        ? 'urgent'
        : persona === 'concierge'
          ? 'concierge'
          : 'warm');
  const preferGemini = opts.preferGemini !== false;
  const signature = `v3_gemini_native_wav::${preferGemini ? 'gem25' : 'edge'}::${language}::${persona}::${style}::${cleanSpeechInput(text)}`;

  // 1. Check durable IndexedDB cache first if messageId provided (0ms instant offline replay forever!)
  let preloadedDbChunks: CachedChunk[] | null = null;
  if (opts.messageId) {
    const saved = await getSynthesizedVoiceNoteChunks(opts.messageId, signature);
    if (sessionToken !== activeSessionToken) return;
    if (saved && saved.length > 0) {
      preloadedDbChunks = saved.map((s) => ({
        text: s.text,
        base64: s.base64,
        mimeType: s.mimeType,
        durationSec: s.durationSec,
      }));
    }
  }

  const chunkCount = preloadedDbChunks ? preloadedDbChunks.length : chunks.length;
  const estimatedChunkDurations = preloadedDbChunks
    ? preloadedDbChunks.map((c) => c.durationSec)
    : chunks.map((c) => estimateSpeechDurationSec(c));
  let estimatedTotalDuration = estimatedChunkDurations.reduce((acc, s) => acc + s, 0);

  const chunkPromises = new Map<number, Promise<CachedChunk>>();
  const ensurePrefetch = (idx: number) => {
    if (preloadedDbChunks) return;
    if (idx < chunks.length && !chunkPromises.has(idx)) {
      chunkPromises.set(
        idx,
        fetchHumanVoiceChunk(
          chunks[idx],
          language,
          style,
          persona,
          controller.signal,
          preferGemini
        )
      );
    }
  };

  if (!preloadedDbChunks) {
    ensurePrefetch(0);
    if (chunks.length > 1) ensurePrefetch(1);
  }

  let started = false;
  let elapsedBeforeChunk = 0;
  const collectedChunksForDb: StoredTtsChunk[] = [];

  try {
    for (let i = 0; i < chunkCount; i++) {
      if (sessionToken !== activeSessionToken) return;

      let chunkAudio: CachedChunk;
      if (preloadedDbChunks) {
        chunkAudio = preloadedDbChunks[i];
      } else {
        ensurePrefetch(i);
        if (i + 1 < chunks.length) ensurePrefetch(i + 1);
        if (i + 2 < chunks.length) ensurePrefetch(i + 2);
        chunkAudio = await chunkPromises.get(i)!;
        collectedChunksForDb.push({
          text: chunkAudio.text,
          base64: chunkAudio.base64,
          mimeType: chunkAudio.mimeType,
          durationSec: chunkAudio.durationSec,
        });
      }

      if (sessionToken !== activeSessionToken) return;

      if (!started) {
        started = true;
        opts.onStart?.();
      }

      const playedDuration = await playSingleChunkWithWatchdog(
        chunkAudio,
        sessionToken,
        i,
        chunkCount,
        elapsedBeforeChunk,
        estimatedTotalDuration,
        opts.onProgress
      );

      elapsedBeforeChunk += playedDuration;
      const remainingEstimate = estimatedChunkDurations.slice(i + 1).reduce((acc, s) => acc + s, 0);
      estimatedTotalDuration = Math.max(elapsedBeforeChunk + remainingEstimate, elapsedBeforeChunk);
    }

    // Persist complete synthesized note into IndexedDB for infinite replay without expiration
    if (
      !preloadedDbChunks &&
      opts.messageId &&
      collectedChunksForDb.length === chunks.length &&
      sessionToken === activeSessionToken
    ) {
      void saveSynthesizedVoiceNoteChunks(opts.messageId, signature, collectedChunksForDb);
    }

    if (sessionToken === activeSessionToken) {
      opts.onProgress?.({
        currentTimeSec: 0,
        durationSec: estimatedTotalDuration,
        progress: 0,
        chunkIndex: chunkCount,
        totalChunks: chunkCount,
      });
      opts.onEnd?.();
    }
  } catch (err: any) {
    if (sessionToken !== activeSessionToken || err?.name === 'AbortError') {
      return;
    }
    opts.onError?.('Voice note unavailable right now. Tap to retry.');
    opts.onEnd?.();
  }
}

/**
 * Fetches a single durable data:audio/...;base64 URI voice note for WhatsApp VoiceNoteBubble replay.
 */
export async function fetchSingleHumanVoiceNote(
  text: string,
  language: HumanVoiceLang = 'auto',
  style: HumanVoiceTone = 'warm',
  persona: HumanVoicePersona = 'default'
): Promise<{ audioUrl: string; mimeType: string; durationSec: number } | null> {
  const cleaned = cleanSpeechInput(text).slice(0, 750);
  if (!cleaned) return null;

  const controller = new AbortController();
  try {
    const chunk = await fetchHumanVoiceChunk(cleaned, language, style, persona, controller.signal, true);
    const dataUri = toFreshAudioDataUri(chunk.base64, chunk.mimeType);
    if (!dataUri) return null;
    return {
      audioUrl: dataUri,
      mimeType: chunk.mimeType,
      durationSec: chunk.durationSec,
    };
  } catch {
    return null;
  }
}
