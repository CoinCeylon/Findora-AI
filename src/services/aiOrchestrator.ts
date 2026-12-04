/**
 * Findora AI — Client-Side AI Orchestrator
 *
 * Centralizes all browser-to-backend AI calls (`/api/ai/...`, `/api/voice/...`,
 * `/api/video/...`, `/api/rentals/...`, `/api/lost-found/...`) so:
 * - Zero API keys are ever bundled or exposed in client code
 * - No browser requests hit external AI origins (eliminating CORS errors)
 * - Every request has deterministic AbortController timeout handling
 * - All responses are safely parsed and errors normalized through safeErrorMessages.ts
 */

import {
  FRIENDLY_LISTINGS_ERROR,
  FRIENDLY_SERVICE_UNAVAILABLE_ERROR,
  sanitizeUserErrorMessage,
} from '../utils/safeErrorMessages';

export interface OrchestratorRequestOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  fallbackError?: string;
}

export interface OrchestratorResponse<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
  timedOut?: boolean;
  aborted?: boolean;
}

function combineAbortSignals(timeoutMs: number, externalSignal?: AbortSignal): {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort('Request timed out');
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason || 'Request aborted');
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort(externalSignal.reason || 'Request aborted');
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

export async function requestAiEndpoint<T = any>(
  url: string,
  init: RequestInit,
  options: OrchestratorRequestOptions = {}
): Promise<OrchestratorResponse<T>> {
  const timeoutMs = options.timeoutMs ?? 60_000;
  const fallbackError = options.fallbackError || FRIENDLY_SERVICE_UNAVAILABLE_ERROR;
  const { signal, didTimeout, cleanup } = combineAbortSignals(timeoutMs, options.signal);

  try {
    const response = await fetch(url, {
      ...init,
      signal,
      headers: {
        ...(init.headers || {}),
        ...(options.headers || {}),
      },
    });

    const rawText = await response.text().catch(() => '');
    let parsed: any = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }

    if (!response.ok || (parsed && parsed.success === false)) {
      const statusFallback =
        response.status === 413
          ? 'The uploaded file is too large. Please try a smaller photo or clip.'
          : response.status === 429
            ? 'AI service is busy right now. Please wait a few seconds and retry.'
            : response.status === 504
              ? 'The request took too long to complete. Please try again.'
              : fallbackError;

      return {
        ok: false,
        status: response.status,
        data: parsed as T | null,
        error: sanitizeUserErrorMessage(parsed?.error || parsed?.message, statusFallback),
      };
    }

    return {
      ok: true,
      status: response.status,
      data: parsed as T,
    };
  } catch (err: any) {
    if (didTimeout()) {
      return {
        ok: false,
        status: 504,
        data: null,
        timedOut: true,
        error: 'AI processing took too long. Please retry with a smaller file or shorter query.',
      };
    }
    if (signal.aborted || err?.name === 'AbortError') {
      return {
        ok: false,
        status: 0,
        data: null,
        aborted: true,
        error: 'Request was cancelled.',
      };
    }
    return {
      ok: false,
      status: 0,
      data: null,
      error: sanitizeUserErrorMessage(err?.message, fallbackError),
    };
  } finally {
    cleanup();
  }
}

export interface VisualSearchPayload {
  imageBase64?: string;
  imageUrl?: string;
  mimeType?: string;
  customerLocation?: {
    hasPinLocation?: boolean;
    latitude?: number | null;
    longitude?: number | null;
    city?: string;
    formattedAddress?: string;
    postalCode?: string;
  };
  voiceContext?: string;
}

export interface VoiceSearchPayload {
  transcript?: string;
  audioBase64?: string;
  mimeType?: string;
  language?: string;
  lat?: number;
  lng?: number;
  radius_km?: number;
  selectedCategory?: string;
  categoryGroup?: string;
  categoryLabel?: string;
  serviceCategoryKey?: string;
}

export const AIOrchestrator = {
  /**
   * Visual Search proxy -> POST /api/ai/visual-search
   */
  async visualSearch<T = any>(
    payload: VisualSearchPayload,
    options: OrchestratorRequestOptions = {}
  ): Promise<OrchestratorResponse<T>> {
    return requestAiEndpoint<T>(
      '/api/ai/visual-search',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      {
        timeoutMs: options.timeoutMs ?? 65_000,
        fallbackError: 'Visual search could not complete right now. Please try again.',
        ...options,
      }
    );
  },

  /**
   * Voice Transcription proxy -> POST /api/voice/transcribe
   */
  async transcribeAudio<T = any>(
    audioBlob: Blob,
    languageHint?: string,
    options: OrchestratorRequestOptions = {}
  ): Promise<OrchestratorResponse<T>> {
    const formData = new FormData();
    const mime = audioBlob.type || 'audio/webm';
    const ext = mime.includes('mp4')
      ? 'mp4'
      : mime.includes('wav')
        ? 'wav'
        : mime.includes('ogg')
          ? 'ogg'
          : 'webm';
    formData.append('audio', audioBlob, `recording.${ext}`);
    if (languageHint) {
      formData.append('language', languageHint);
      formData.append('languageHint', languageHint);
    }

    return requestAiEndpoint<T>(
      '/api/ai/transcribe',
      {
        method: 'POST',
        body: formData,
      },
      {
        timeoutMs: options.timeoutMs ?? 30_000,
        fallbackError: 'Voice transcription failed. Please speak clearly and try again.',
        ...options,
      }
    );
  },

  /**
   * Unified Voice Search proxy -> POST /api/ai/voice-search
   */
  async voiceSearch<T = any>(
    payload: VoiceSearchPayload,
    options: OrchestratorRequestOptions = {}
  ): Promise<OrchestratorResponse<T>> {
    return requestAiEndpoint<T>(
      '/api/ai/voice-search',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      {
        timeoutMs: options.timeoutMs ?? 45_000,
        fallbackError: FRIENDLY_LISTINGS_ERROR,
        ...options,
      }
    );
  },

  /**
   * Video Analysis proxy -> POST /api/ai/analyze-video
   */
  async analyzeVideo<T = any>(
    body: FormData | { youtubeUrl?: string; videoUrl?: string; title?: string; sourceType?: string },
    options: OrchestratorRequestOptions = {}
  ): Promise<OrchestratorResponse<T>> {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    return requestAiEndpoint<T>(
      '/api/ai/analyze-video',
      {
        method: 'POST',
        ...(isForm
          ? { body }
          : {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            }),
      },
      {
        timeoutMs: options.timeoutMs ?? 75_000,
        fallbackError: 'Video analysis could not start right now. Please try again.',
        ...options,
      }
    );
  },

  /**
   * Generic backend AI JSON call helper
   */
  async postJson<T = any>(
    endpoint: string,
    body: Record<string, any>,
    options: OrchestratorRequestOptions = {}
  ): Promise<OrchestratorResponse<T>> {
    return requestAiEndpoint<T>(
      endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      options
    );
  },
};

export default AIOrchestrator;
