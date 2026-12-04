import { GoogleGenAI } from '@google/genai';

/**
 * Findora AI — Centralized 2D Multi-API-Key & Multi-Model Failover Gemini Client
 *
 * 2D Automatic Failover Cascade:
 *  - Axis 1 (API Key Pool): Parses comma-separated keys from GEMINI_API_KEYS and appends/deduplicates
 *    fallback single keys from GEMINI_API_KEY, GOOGLE_API_KEY, and VITE_GEMINI_API_KEY.
 *    When a key is invalid/throttled (401/403) or all models on that key exhaust quota (429),
 *    automatically rotates to the next healthy API key and resumes from the primary model.
 *  - Axis 2 (Model Waterfall): For each active API key, cascades through:
 *      1. gemini-2.5-flash        (Primary — fast multimodal speed & accuracy)
 *      2. gemini-2.5-flash-lite   (Secondary — high-throughput lightweight quota pool)
 *      3. gemini-2.5-pro          (Tertiary — deep reasoning fallback)
 *      4. gemini-4-hydrogen / gemini-3.1-flash-lite (Active safety-net backup models)
 *    Configurable via comma-separated GEMINI_MODEL_CHAIN.
 *  - Smart In-Memory Cooldowns:
 *      - Per-(key, model) 3-minute cooldown on HTTP 429 / quota / rate / token exhaustion
 *      - Per-(key, model) 404/unavailable cache
 *      - Per-key cooldown on 401/403 invalid/revoked key or full-key exhaustion
 */

export const PRIMARY_GEMINI_MODEL = 'gemini-2.5-flash';
export const SECONDARY_GEMINI_MODEL = 'gemini-2.5-flash-lite';
export const FALLBACK_GEMINI_MODEL = 'gemini-2.5-pro';
export const ACTIVE_RESILIENCE_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

export const DEFAULT_GEMINI_MODEL_CHAIN = [
  PRIMARY_GEMINI_MODEL,
  SECONDARY_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  ...ACTIVE_RESILIENCE_MODELS,
] as const;

export const TRANSCRIBE_GEMINI_MODEL = PRIMARY_GEMINI_MODEL;
export const TTS_PRIMARY_MODEL = 'gemini-3.8-flash-lite-tts';
export const TTS_FALLBACK_MODEL = 'gemini-3.8-flash-tts';

/** Default 3-minute cooldown applied to (key, model) pairs hitting 429 quota / rate / token limits. */
export const MODEL_COOLDOWN_MS = 3 * 60 * 1000;

/** Cooldown applied to an API key that returns 401/403 invalid/revoked/permission errors. */
export const INVALID_KEY_COOLDOWN_MS = 10 * 60 * 1000;

export interface ApiKeySlot {
  /** 1-based slot index in the configured key pool (safe for logs/diagnostics). */
  index: number;
  /** Safe masked label (e.g. "Key #1 (...ab12)") — never contains full secret. */
  label: string;
  /** Deterministic internal fingerprint for cooldown map lookups. */
  id: string;
  /** Raw API key string (internal server memory only; never log or serialize). */
  apiKey: string;
}

/** Per-(keyId::model) 429 cooldown tracker: key -> epoch ms when cooldown expires. */
const pairCooldownUntil = new Map<string, number>();

/** Per-(keyId::model) 404 / "no longer available" tracker. */
const pairUnavailableModels = new Set<string>();

/** Per-key cooldown tracker (401/403 invalid key or full-key exhaustion): keyId -> epoch ms. */
const keyCooldownUntil = new Map<string, number>();

/** Tracks GoogleGenAI clients created by our managed pool and their configured apiVersion so 2D rotation preserves apiVersion (e.g. 'v1beta'). */
const managedPoolClientVersions = new WeakMap<GoogleGenAI, string | undefined>();

/** Client cache keyed by `${apiVersion || 'default'}::${keyId}`. */
const clientCache = new Map<string, GoogleGenAI>();

const DEPRECATED_LEGACY_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-flash-latest',
  'gemini-1.5-flash-8b',
  'gemini-1.5-pro',
  'gemini-1.5-pro-latest',
  'gemini-pro',
  'gemini-pro-vision',
  'gemini-1.0-pro',
  'gemini-2.0-flash',
  'gemini-2.0-flash-exp',
  'gemini-2.0-pro',
  'gemini-2.0-pro-exp',
  'gemini-2.0-flash-thinking',
  'gemini-2.0-flash-thinking-exp',
  'gemini-3.8-flash',
]);

const PLACEHOLDER_KEY_PATTERNS = [
  /^your[_-]?.*key$/i,
  /^replace[_-]?me$/i,
  /^changeme$/i,
  /^test[_-]?key$/i,
  /^placeholder$/i,
  /^aizasykey(one|two|three|1|2|3)/i,
  /\.\.\.$/,
];

function cleanCandidateKey(raw?: string | null): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
  if (!cleaned) return '';
  if (PLACEHOLDER_KEY_PATTERNS.some((rx) => rx.test(cleaned))) return '';
  return cleaned;
}

function fingerprintKey(apiKey: string): string {
  // Lightweight non-reversible short hash for internal map keys (never stores full key as map key)
  let hash = 2166136261;
  for (let i = 0; i < apiKey.length; i++) {
    hash ^= apiKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `k_${(hash >>> 0).toString(36)}_${apiKey.length}`;
}

function makePairKey(keyId: string, model: string): string {
  return `${keyId}::${model}`;
}

function buildKeySlots(rawKeys: string[]): ApiKeySlot[] {
  const deduped: string[] = [];
  const seen = new Set<string>();

  for (const raw of rawKeys) {
    const cleaned = cleanCandidateKey(raw);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    deduped.push(cleaned);
  }

  return deduped.map((apiKey, idx) => ({
    index: idx + 1,
    label: `Key #${idx + 1}`,
    id: fingerprintKey(apiKey),
    apiKey,
  }));
}

/**
 * Resolves the deduplicated ordered list of all configured Gemini API keys:
 *  1. Comma/newline/semicolon-separated keys from `process.env.GEMINI_API_KEYS`
 *  2. Single fallback keys from `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `VITE_GEMINI_API_KEY`
 */
export function resolveGeminiApiKeys(explicitKeys?: string[]): string[] {
  if (Array.isArray(explicitKeys) && explicitKeys.length > 0) {
    return buildKeySlots(explicitKeys).map((s) => s.apiKey);
  }

  const rawPool: string[] = [];
  const multiRaw = String(process.env.GEMINI_API_KEYS || '').trim();
  if (multiRaw) {
    rawPool.push(...multiRaw.split(/[\s,;]+/));
  }

  rawPool.push(
    String(process.env.GEMINI_API_KEY || ''),
    String(process.env.GOOGLE_API_KEY || ''),
    String(process.env.VITE_GEMINI_API_KEY || '')
  );

  return buildKeySlots(rawPool).map((s) => s.apiKey);
}

export function resolveGeminiApiKeySlots(explicitKeys?: string[]): ApiKeySlot[] {
  return buildKeySlots(resolveGeminiApiKeys(explicitKeys));
}

export function isKeyInCooldown(keyId: string, now: number = Date.now()): boolean {
  const expiresAt = keyCooldownUntil.get(keyId);
  if (!expiresAt) return false;
  if (now >= expiresAt) {
    keyCooldownUntil.delete(keyId);
    return false;
  }
  return true;
}

export function markKeyCooldown(keyId: string, durationMs: number = MODEL_COOLDOWN_MS): number {
  const expiresAt = Date.now() + Math.max(1_000, durationMs);
  keyCooldownUntil.set(keyId, expiresAt);
  return expiresAt;
}

/**
 * Returns configured API key slots ordered with healthy keys first, skipping keys currently
 * in invalid/exhausted cooldown (or sorting by earliest cooldown expiry if all are cooled down).
 */
export function getOrderedApiKeySlots(explicitKeys?: string[]): ApiKeySlot[] {
  const slots = resolveGeminiApiKeySlots(explicitKeys);
  if (slots.length <= 1) return slots;

  const now = Date.now();
  const healthy = slots.filter((slot) => !isKeyInCooldown(slot.id, now));
  const cooled = slots
    .filter((slot) => isKeyInCooldown(slot.id, now))
    .sort((a, b) => (keyCooldownUntil.get(a.id) || 0) - (keyCooldownUntil.get(b.id) || 0));

  return healthy.length > 0 ? [...healthy, ...cooled] : cooled;
}

export function resolveGeminiApiKey(): string {
  const ordered = getOrderedApiKeySlots();
  return ordered[0]?.apiKey || '';
}

export function hasGeminiApiKey(): boolean {
  return resolveGeminiApiKeys().length > 0;
}

export function sanitizeModelId(
  rawModel?: string | null,
  defaultModel: string = PRIMARY_GEMINI_MODEL
): string {
  const cleaned = String(rawModel || '')
    .replace(/^models\//i, '')
    .trim();

  if (!cleaned) return defaultModel;
  if (DEPRECATED_LEGACY_MODELS.has(cleaned.toLowerCase())) {
    return defaultModel;
  }
  return cleaned;
}

/**
 * Parses optional GEMINI_MODEL_CHAIN comma-separated env override into a deduplicated model list.
 */
export function parseConfiguredModelChain(): string[] {
  const rawEnv = String(process.env.GEMINI_MODEL_CHAIN || '').trim();
  if (!rawEnv) return [];

  const parsed = rawEnv
    .split(',')
    .map((entry) => entry.replace(/^models\//i, '').trim())
    .filter((entry) => entry.length > 0 && !DEPRECATED_LEGACY_MODELS.has(entry.toLowerCase()));

  return Array.from(new Set(parsed));
}

export function getPrimaryGeminiModel(): string {
  const envChain = parseConfiguredModelChain();
  if (envChain.length > 0) {
    return envChain[0];
  }
  return sanitizeModelId(process.env.GEMINI_MODEL, PRIMARY_GEMINI_MODEL);
}

export function getFallbackGeminiModel(): string {
  const envChain = parseConfiguredModelChain();
  if (envChain.length > 1) {
    return envChain[1];
  }
  const primary = getPrimaryGeminiModel();
  const configured = sanitizeModelId(process.env.GEMINI_FALLBACK_MODEL, SECONDARY_GEMINI_MODEL);
  if (configured === primary) {
    return primary === SECONDARY_GEMINI_MODEL ? FALLBACK_GEMINI_MODEL : SECONDARY_GEMINI_MODEL;
  }
  return configured;
}

function getDefaultKeyId(): string {
  const first = getOrderedApiKeySlots()[0];
  return first ? first.id : 'default';
}

export function isModelInCooldown(
  model: string,
  now: number = Date.now(),
  keyId: string = getDefaultKeyId()
): boolean {
  const pairKey = makePairKey(keyId, model);
  const expiresAt = pairCooldownUntil.get(pairKey);
  if (!expiresAt) return false;
  if (now >= expiresAt) {
    pairCooldownUntil.delete(pairKey);
    return false;
  }
  return true;
}

export function markModelCooldown(
  model: string,
  durationMs: number = MODEL_COOLDOWN_MS,
  keyId: string = getDefaultKeyId()
): number {
  const expiresAt = Date.now() + Math.max(1_000, durationMs);
  pairCooldownUntil.set(makePairKey(keyId, model), expiresAt);
  return expiresAt;
}

export function markModelUnavailable(
  model: string,
  err: any,
  keyId: string = getDefaultKeyId()
): void {
  const status = extractAiErrorStatus(err);
  const msg = String(err?.message || err || '').toLowerCase();
  if (
    status === 404 ||
    status === 403 ||
    msg.includes('no longer available') ||
    msg.includes('not found') ||
    msg.includes('permission_denied') ||
    msg.includes('billing')
  ) {
    pairUnavailableModels.add(makePairKey(keyId, model));
  }
}

export function clearModelHealthCaches(): void {
  pairCooldownUntil.clear();
  pairUnavailableModels.clear();
  keyCooldownUntil.clear();
}

function buildBaseModelOrder(preferredPrimary?: string, extraFallbacks: string[] = []): string[] {
  const envChain = parseConfiguredModelChain();
  const rawList: string[] = [];

  if (preferredPrimary) {
    rawList.push(sanitizeModelId(preferredPrimary, PRIMARY_GEMINI_MODEL));
  }

  if (envChain.length > 0) {
    rawList.push(...envChain);
  } else {
    rawList.push(
      getPrimaryGeminiModel(),
      PRIMARY_GEMINI_MODEL,
      SECONDARY_GEMINI_MODEL,
      getFallbackGeminiModel(),
      FALLBACK_GEMINI_MODEL
    );
  }

  if (extraFallbacks.length > 0) {
    rawList.push(...extraFallbacks.map((m) => sanitizeModelId(m, FALLBACK_GEMINI_MODEL)));
  }

  rawList.push(...ACTIVE_RESILIENCE_MODELS);

  return Array.from(new Set(rawList.filter(Boolean)));
}

/**
 * Returns the ordered list of healthy candidate models for a specific API key slot,
 * skipping models currently in 3-minute 429 cooldown or 404-unavailable for that key.
 */
export function getGeminiModelChainForKey(
  keyId: string,
  preferredPrimary?: string,
  extraFallbacks: string[] = [],
  options?: { restrictToExplicitModels?: boolean; includeCooledDownFallback?: boolean }
): string[] {
  const now = Date.now();
  const deduped = options?.restrictToExplicitModels
    ? Array.from(
        new Set(
          [preferredPrimary, ...extraFallbacks]
            .map((m) => String(m || '').replace(/^models\//i, '').trim())
            .filter(Boolean)
        )
      )
    : buildBaseModelOrder(preferredPrimary, extraFallbacks);

  const reachable = deduped.filter((m) => !pairUnavailableModels.has(makePairKey(keyId, m)));
  const pool = reachable.length > 0 ? reachable : deduped;

  const healthy = pool.filter((m) => !isModelInCooldown(m, now, keyId));
  if (healthy.length > 0) {
    return healthy;
  }

  if (options?.includeCooledDownFallback === false) {
    return [];
  }

  return [...pool].sort(
    (a, b) =>
      (pairCooldownUntil.get(makePairKey(keyId, a)) || 0) -
      (pairCooldownUntil.get(makePairKey(keyId, b)) || 0)
  );
}

/**
 * Returns the ordered list of healthy candidate models for the currently active primary API key.
 */
export function getGeminiModelChain(
  preferredPrimary?: string,
  extraFallbacks: string[] = [],
  options?: { restrictToExplicitModels?: boolean }
): string[] {
  return getGeminiModelChainForKey(getDefaultKeyId(), preferredPrimary, extraFallbacks, options);
}

export function getModelFallbackDiagnostics(): {
  configuredKeyCount: number;
  healthyKeyCount: number;
  keysInCooldown: Record<string, { expiresAt: string; remainingSeconds: number }>;
  configuredChain: string[];
  activeOrder: string[];
  cooldowns: Record<string, { expiresAt: string; remainingSeconds: number }>;
  unavailableModels: string[];
} {
  const now = Date.now();
  const slots = resolveGeminiApiKeySlots();
  const slotLabelById = new Map<string, string>(slots.map((s) => [s.id, s.label]));

  const keysInCooldown: Record<string, { expiresAt: string; remainingSeconds: number }> = {};
  let healthyKeyCount = 0;

  for (const slot of slots) {
    if (isKeyInCooldown(slot.id, now)) {
      const exp = keyCooldownUntil.get(slot.id)!;
      keysInCooldown[slot.label] = {
        expiresAt: new Date(exp).toISOString(),
        remainingSeconds: Math.max(1, Math.ceil((exp - now) / 1000)),
      };
    } else {
      healthyKeyCount++;
    }
  }

  const cooldowns: Record<string, { expiresAt: string; remainingSeconds: number }> = {};
  for (const [pairKey, expiresAt] of pairCooldownUntil.entries()) {
    if (now >= expiresAt) {
      pairCooldownUntil.delete(pairKey);
      continue;
    }
    const [keyId, model] = pairKey.split('::');
    const displayKey = slots.length > 1 ? `${slotLabelById.get(keyId) || 'Key'}/${model}` : model;
    cooldowns[displayKey] = {
      expiresAt: new Date(expiresAt).toISOString(),
      remainingSeconds: Math.max(1, Math.ceil((expiresAt - now) / 1000)),
    };
  }

  const unavailableModels = Array.from(pairUnavailableModels).map((pairKey) => {
    const [keyId, model] = pairKey.split('::');
    return slots.length > 1 ? `${slotLabelById.get(keyId) || 'Key'}/${model}` : model;
  });

  return {
    configuredKeyCount: slots.length,
    healthyKeyCount,
    keysInCooldown,
    configuredChain: buildBaseModelOrder(),
    activeOrder: getGeminiModelChain(),
    cooldowns,
    unavailableModels: Array.from(new Set(unavailableModels)),
  };
}

function getOrCreateClientForSlot(slot: ApiKeySlot, apiVersion?: string): GoogleGenAI {
  const cacheKey = `${apiVersion || 'default'}::${slot.id}`;
  const cached = clientCache.get(cacheKey);
  if (cached) return cached;

  const client = new GoogleGenAI({
    apiKey: slot.apiKey,
    httpOptions: {
      ...(apiVersion ? { apiVersion } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  managedPoolClientVersions.set(client, apiVersion);
  clientCache.set(cacheKey, client);
  return client;
}

export function getAiClient(apiVersion: string = 'v1beta'): GoogleGenAI | null {
  const ordered = getOrderedApiKeySlots();
  if (ordered.length === 0) return null;
  return getOrCreateClientForSlot(ordered[0], apiVersion);
}

/**
 * Strips model-incompatible config parameters to prevent HTTP 400 errors across
 * Gemini 2.5 and Gemini 3/4 model families while preserving temperature,
 * systemInstruction, responseMimeType, and responseSchema wherever supported.
 */
export function sanitizeModelConfig(
  model: string,
  config?: Record<string, any>
): Record<string, any> | undefined {
  if (!config) return undefined;
  const next: Record<string, any> = { ...config };
  const lower = model.toLowerCase();

  // thinkingLevel is strictly Gemini 3 / Gemini 4 only; strip on Gemini 2.5 models
  if (lower.startsWith('gemini-2.5') && next.thinkingConfig?.thinkingLevel) {
    const restThinking = { ...next.thinkingConfig };
    delete restThinking.thinkingLevel;
    if (Object.keys(restThinking).length > 0) {
      next.thinkingConfig = restThinking;
    } else {
      delete next.thinkingConfig;
    }
  }

  // Gemini 4 models reject legacy sampling params & thinkingBudget
  if (lower.startsWith('gemini-4')) {
    delete next.temperature;
    delete next.topP;
    delete next.topK;
    delete next.candidateCount;
    if (next.thinkingConfig?.thinkingBudget !== undefined) {
      const restThinking = { ...next.thinkingConfig };
      delete restThinking.thinkingBudget;
      if (Object.keys(restThinking).length > 0) {
        next.thinkingConfig = restThinking;
      } else {
        delete next.thinkingConfig;
      }
    }
  }

  return next;
}

export function extractAiErrorStatus(err: any): number {
  const numeric = Number(err?.status || err?.statusCode || err?.code || 0);
  if (Number.isFinite(numeric) && numeric >= 400 && numeric < 600) {
    return numeric;
  }
  const msg = String(err?.message || err || '');
  if (/\b401\b|api[_\s-]?key[_\s-]?(invalid|expired|not[_\s-]?valid)|unauthenticated/i.test(msg)) {
    return 401;
  }
  if (/\b403\b|permission[_\s-]?denied/i.test(msg)) {
    return 403;
  }
  if (/\b404\b|not[_\s-]?found|model.*not found|no longer available|is not supported/i.test(msg)) {
    return 404;
  }
  if (
    /\b429\b|resource[_\s-]?exhausted|rate[_\s-]?limit|quota|too many requests|tokens?[_\s-]?per[_\s-]?minute|token[_\s-]?limit|exceeded.*token/i.test(
      msg
    )
  ) {
    return 429;
  }
  if (/\b503\b|unavailable|overloaded|high demand|capacity/i.test(msg)) {
    return 503;
  }
  if (/\b500\b|\b502\b|\b504\b|internal/i.test(msg)) {
    return 503;
  }
  return 0;
}

/**
 * True only when the API key itself is invalid/expired/unauthenticated (401 / API_KEY_INVALID).
 * Model-specific 403 permission/billing errors still allow falling back to other models on the same key first.
 */
export function isInvalidApiKeyError(err: any): boolean {
  const status = extractAiErrorStatus(err);
  if (status === 401) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('api key expired') ||
    msg.includes('invalid api key') ||
    msg.includes('unauthenticated')
  );
}

export function isQuotaOrTokenError(err: any): boolean {
  const status = extractAiErrorStatus(err);
  if (status === 429) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('rate_limit') ||
    msg.includes('too many requests') ||
    msg.includes('token limit') ||
    msg.includes('tokens per minute') ||
    msg.includes('max_tokens') ||
    (msg.includes('exceeded') && msg.includes('token'))
  );
}

export function isFallbackEligibleError(err: any): boolean {
  const status = extractAiErrorStatus(err);
  if (
    status === 403 ||
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return true;
  }
  if (isQuotaOrTokenError(err)) return true;

  const name = String(err?.name || '');
  if (name === 'TimeoutError' || name === 'AbortError') return true;

  const msg = String(err?.message || '').toLowerCase();
  return (
    msg.includes('not found') ||
    msg.includes('no longer available') ||
    msg.includes('permission_denied') ||
    msg.includes('billing') ||
    msg.includes('rate limit') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    (msg.includes('token') &&
      (msg.includes('limit') || msg.includes('exhausted') || msg.includes('exceeded'))) ||
    msg.includes('429') ||
    msg.includes('404') ||
    msg.includes('403') ||
    msg.includes('503') ||
    msg.includes('overloaded') ||
    msg.includes('unavailable') ||
    msg.includes('timed out')
  );
}

function classifyFallbackReason(err: any): string {
  const status = extractAiErrorStatus(err);
  if (isInvalidApiKeyError(err)) return `${status || 401} invalid/unauthorized key — 10m key cooldown`;
  if (status === 403) return '403 model access/billing restricted';
  if (isQuotaOrTokenError(err) || status === 429) return '429 quota/token limit — 3m cooldown';
  if (status === 404) return '404 not found';
  if (status === 503) return '503 unavailable/overloaded';
  if (
    err?.name === 'TimeoutError' ||
    err?.name === 'AbortError' ||
    /timed out/i.test(String(err?.message || ''))
  ) {
    return 'timeout';
  }
  return status ? `HTTP ${status}` : 'transient error';
}

/**
 * Safely strips markdown code fences and extracts the outermost JSON object or array.
 */
export function parseStructuredJson<T>(
  rawText: string | null | undefined,
  fallback: T
): {
  ok: boolean;
  data: T;
  error?: string;
} {
  if (!rawText || typeof rawText !== 'string') {
    return { ok: false, data: fallback, error: 'Empty model response.' };
  }

  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json|JSON)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }

  try {
    const parsed = JSON.parse(cleaned) as T;
    if (parsed !== null && parsed !== undefined) {
      return { ok: true, data: parsed };
    }
  } catch {
    // Fall through to balanced extraction
  }

  const expectArray = Array.isArray(fallback);
  const firstObj = cleaned.indexOf('{');
  const firstArr = cleaned.indexOf('[');
  let candidate = '';

  if (expectArray && firstArr !== -1) {
    const lastArr = cleaned.lastIndexOf(']');
    if (lastArr > firstArr) {
      candidate = cleaned.slice(firstArr, lastArr + 1);
    }
  } else if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
    const lastObj = cleaned.lastIndexOf('}');
    if (lastObj > firstObj) {
      candidate = cleaned.slice(firstObj, lastObj + 1);
    }
  } else if (firstArr !== -1) {
    const lastArr = cleaned.lastIndexOf(']');
    if (lastArr > firstArr) {
      candidate = cleaned.slice(firstArr, lastArr + 1);
    }
  }

  if (candidate) {
    try {
      const parsed = JSON.parse(candidate) as T;
      if (parsed !== null && parsed !== undefined) {
        return { ok: true, data: parsed };
      }
    } catch (parseErr: any) {
      return { ok: false, data: fallback, error: parseErr?.message || 'Malformed JSON payload.' };
    }
  }

  return { ok: false, data: fallback, error: 'Could not extract valid JSON from model response.' };
}

export interface ExecuteWithModelFallbackParams {
  contents: any;
  config?: Record<string, any>;
  /** Optional per-model config builder (e.g. to attach model-specific thinkingConfig). */
  getConfigForModel?: (model: string) => Record<string, any> | undefined;
  primaryModel?: string;
  fallbackModels?: string[];
  /** Restrict cascade strictly to primaryModel + fallbackModels (e.g. specialized TTS models). */
  restrictToExplicitModels?: boolean;
  timeoutMs?: number;
  apiVersion?: string;
  label?: string;
  /** Optional explicit GoogleGenAI instance. Pool-managed clients automatically participate in 2D multi-key rotation. */
  ai?: GoogleGenAI | null;
  /** Optional explicit API key list override (useful for multi-key routing or testing). */
  apiKeys?: string[];
  /** Optional custom client factory per API key (useful for deterministic unit tests). */
  clientFactory?: (apiKey: string, slot: ApiKeySlot) => GoogleGenAI;
  /** Optional custom validator; return false (or throw) to swap to the next model. */
  validateResponse?: (candidate: { response: any; text: string; modelUsed: string }) => boolean;
}

export interface ExecuteWithModelFallbackResult {
  response: any;
  text: string;
  modelUsed: string;
  keyIndex: number;
  keyLabel: string;
  fallbackCount: number;
  keyRotations: number;
  attemptedModels: string[];
  attemptedRoutes: string[];
}

export type GenerateWithFallbackParams = ExecuteWithModelFallbackParams;
export type GenerateWithFallbackResult = ExecuteWithModelFallbackResult;

/**
 * Core 2D resilient execution wrapper around `@google/genai` (`ai.models.generateContent`).
 *
 * Outer Axis (API Key Rotation):
 *  - Iterates healthy API keys from `GEMINI_API_KEYS` + single-key fallbacks.
 *  - If a key returns 401/403 (invalid/unauthorized/billing) OR exhausts all models on that key,
 *    rotates immediately to the next configured API key and resumes from the primary model.
 *
 * Inner Axis (Model Waterfall):
 *  - Cascades through `gemini-2.5-flash` -> `gemini-2.5-flash-lite` -> `gemini-2.5-pro` -> active safety-net models.
 *  - Tracks `(key, model)` pairs hitting 429 quota/rate/token limits in a 3-minute cooldown (`Map<string, number>`)
 *    so subsequent requests skip straight to healthy `(key, model)` pairs with zero latency penalty.
 *  - Preserves full multimodal payloads (`contents`, `systemInstruction`, `inlineData`, `fileData`,
 *    `responseMimeType`, `responseSchema`, `temperature`) across both model swaps and key rotations.
 */
export async function executeWithModelFallback(
  params: ExecuteWithModelFallbackParams
): Promise<ExecuteWithModelFallbackResult> {
  const tag = params.label || 'AI Client';
  const timeoutMs = params.timeoutMs ?? 45_000;

  // Determine whether to run 2D multi-key pool rotation or a single custom/injected client
  const useCustomInjectedClient = Boolean(
    params.ai && !managedPoolClientVersions.has(params.ai) && !params.apiKeys?.length && !params.clientFactory
  );

  // Default to v1beta across all Gemini Developer API calls (required for JSON mode, responseSchema, systemInstruction, and speechConfig)
  const resolvedApiVersion =
    params.apiVersion ||
    (params.ai ? managedPoolClientVersions.get(params.ai) : undefined) ||
    'v1beta';

  const keySlots: Array<{ slot: ApiKeySlot; client: GoogleGenAI }> = [];

  if (useCustomInjectedClient && params.ai) {
    keySlots.push({
      slot: { index: 1, label: 'Key #1', id: 'custom_injected', apiKey: '' },
      client: params.ai,
    });
  } else {
    const orderedSlots = getOrderedApiKeySlots(params.apiKeys);
    if (orderedSlots.length === 0) {
      const err: any = new Error(
        'Gemini AI service is not configured on the server. Please set GEMINI_API_KEYS or GEMINI_API_KEY in Settings > Secrets.'
      );
      err.status = 503;
      throw err;
    }

    for (const slot of orderedSlots) {
      const client = params.clientFactory
        ? params.clientFactory(slot.apiKey, slot)
        : getOrCreateClientForSlot(slot, resolvedApiVersion);
      keySlots.push({ slot, client });
    }
  }

  const attemptedModels: string[] = [];
  const attemptedRoutes: string[] = [];
  let totalAttempts = 0;
  let lastError: any = null;

  for (let keyPos = 0; keyPos < keySlots.length; keyPos++) {
    const { slot, client } = keySlots[keyPos];
    const isLastKey = keyPos === keySlots.length - 1;
    const nextKeySlot = !isLastKey ? keySlots[keyPos + 1].slot : null;

    // If another key is available, skip models already cooled down on this key so we rotate faster;
    // on the final key, allow soonest-expiring cooled-down models as a last resort.
    const models = getGeminiModelChainForKey(
      slot.id,
      params.primaryModel,
      params.fallbackModels || [],
      {
        restrictToExplicitModels: params.restrictToExplicitModels,
        includeCooledDownFallback: isLastKey,
      }
    );

    if (models.length === 0 && nextKeySlot) {
      console.warn(
        `[AI Failover] All models on ${slot.label} are in cooldown -> rotating immediately to ${nextKeySlot.label} [${tag}]`
      );
      continue;
    }

    let keyQuotaExhaustedCount = 0;

    for (let modelIdx = 0; modelIdx < models.length; modelIdx++) {
      const model = models[modelIdx];
      const isLastModelOnKey = modelIdx === models.length - 1;
      totalAttempts++;
      attemptedModels.push(model);
      attemptedRoutes.push(`${slot.label}/${model}`);

      try {
        const baseConfig = params.getConfigForModel
          ? params.getConfigForModel(model)
          : params.config;
        const sanitizedConfig =
          sanitizeModelConfig(model, baseConfig ? { ...baseConfig } : undefined) || {};

        if (!sanitizedConfig.abortSignal && timeoutMs > 0) {
          sanitizedConfig.abortSignal = AbortSignal.timeout(timeoutMs);
        }

        const response = await client.models.generateContent({
          model,
          contents: params.contents,
          ...(Object.keys(sanitizedConfig).length > 0 ? { config: sanitizedConfig } : {}),
        });

        const text = typeof response?.text === 'string' ? response.text : '';

        if (params.validateResponse && !params.validateResponse({ response, text, modelUsed: model })) {
          const validationErr: any = new Error(
            `Model ${model} returned an incomplete or invalid response.`
          );
          validationErr.status = 503;
          throw validationErr;
        }

        return {
          response,
          text,
          modelUsed: model,
          keyIndex: slot.index,
          keyLabel: slot.label,
          fallbackCount: Math.max(0, totalAttempts - 1),
          keyRotations: keyPos,
          attemptedModels,
          attemptedRoutes,
        };
      } catch (err: any) {
        lastError = err;
        const status = extractAiErrorStatus(err);

        // 1. Invalid / unauthorized / revoked API key (401/403) -> cool down THIS key and immediately rotate to next key
        if (isInvalidApiKeyError(err)) {
          markKeyCooldown(slot.id, INVALID_KEY_COOLDOWN_MS);
          if (nextKeySlot) {
            console.warn(
              `[AI Failover] ${slot.label} invalid/unauthorized (${classifyFallbackReason(err)}) -> rotating to ${nextKeySlot.label} at primary model [${tag}]`
            );
            break; // Immediately advance outer key loop
          }
          console.warn(
            `[AI Failover] [${tag}] ${slot.label} auth failure with no remaining keys (status=${status || 'err'}): ${String(err?.message || err).slice(0, 160)}`
          );
          throw err;
        }

        // 2. Record per-(key, model) health state on 429 or 404
        if (isQuotaOrTokenError(err) || status === 429) {
          keyQuotaExhaustedCount++;
          markModelCooldown(model, MODEL_COOLDOWN_MS, slot.id);
        } else {
          markModelUnavailable(model, err, slot.id);
        }

        // 3. Swap to next model on the SAME key first
        if (!isLastModelOnKey && isFallbackEligibleError(err)) {
          const nextModel = models[modelIdx + 1];
          const reason = classifyFallbackReason(err);
          console.warn(
            `[AI Fallback] ${slot.label} model ${model} exhausted/unavailable (${reason}) -> swapping to ${nextModel} [${tag}]`
          );
          continue;
        }

        // 4. All models on THIS key exhausted/unavailable -> rotate to NEXT API key starting fresh at primary model
        if (nextKeySlot && isFallbackEligibleError(err)) {
          if (keyQuotaExhaustedCount > 0) {
            markKeyCooldown(slot.id, MODEL_COOLDOWN_MS);
          }
          const reason = classifyFallbackReason(err);
          console.warn(
            `[AI Failover] ${slot.label} exhausted all models (${reason}) -> rotating to ${nextKeySlot.label} at primary model [${tag}]`
          );
          break; // Advance outer loop to next key
        }

        // 5. Non-retryable error (e.g., 400 malformed payload) or no remaining keys/models
        console.warn(
          `[AI Fallback] [${tag}] ${slot.label} model ${model} failed with no remaining failover (status=${status || 'err'}): ${String(err?.message || err).slice(0, 180)}`
        );
        throw err;
      }
    }
  }

  throw lastError || new Error(`${tag}: AI generation failed across all configured API keys and models.`);
}

/**
 * Named alias emphasizing 2D multi-key + multi-model automatic failover.
 */
export async function executeWithKeyAndModelFallback(
  params: ExecuteWithModelFallbackParams
): Promise<ExecuteWithModelFallbackResult> {
  return executeWithModelFallback(params);
}

/**
 * Backwards-compatible alias for `executeWithModelFallback`.
 */
export async function generateContentWithFallback(
  params: GenerateWithFallbackParams
): Promise<GenerateWithFallbackResult> {
  return executeWithModelFallback(params);
}

export interface GenerateStructuredJsonParams<T> extends ExecuteWithModelFallbackParams {
  fallback: T;
  validate?: (parsed: T) => boolean;
}

export interface GenerateStructuredJsonResult<T> {
  ok: boolean;
  data: T;
  modelUsed: string | null;
  keyIndex: number | null;
  keyLabel: string | null;
  fallbackCount: number;
  keyRotations: number;
  attemptedModels: string[];
  attemptedRoutes: string[];
  rawText: string;
  error?: string;
}

/**
 * Generates and strictly parses structured JSON via 2D `executeWithModelFallback`.
 * Automatically swaps across models and API keys on 429/503/404/401/403 or malformed JSON.
 * Never throws on malformed JSON — returns a deterministic typed fallback object instead.
 */
export async function generateStructuredJson<T>(
  params: GenerateStructuredJsonParams<T>
): Promise<GenerateStructuredJsonResult<T>> {
  const hasExplicitClient = Boolean(params.ai || params.clientFactory || params.apiKeys?.length);
  if (!hasExplicitClient && !hasGeminiApiKey()) {
    return {
      ok: false,
      data: params.fallback,
      modelUsed: null,
      keyIndex: null,
      keyLabel: null,
      fallbackCount: 0,
      keyRotations: 0,
      attemptedModels: [],
      attemptedRoutes: [],
      rawText: '',
      error: 'GEMINI_API_KEYS / GEMINI_API_KEY is not configured on the server.',
    };
  }

  let parsedOutput: T | null = null;
  let lastRawText = '';
  let lastValidationError: string | undefined;

  try {
    const execRes = await executeWithModelFallback({
      ...params,
      apiVersion: params.apiVersion || 'v1beta',
      getConfigForModel: (model) => {
        const base = params.getConfigForModel ? params.getConfigForModel(model) : params.config;
        return {
          responseMimeType: 'application/json',
          ...(base || {}),
        };
      },
      validateResponse: ({ text, modelUsed }) => {
        lastRawText = text;
        const parsed = parseStructuredJson<T>(text, params.fallback);
        if (parsed.ok && (!params.validate || params.validate(parsed.data))) {
          parsedOutput = parsed.data;
          return true;
        }
        lastValidationError = parsed.error || `Model ${modelUsed} returned invalid JSON structure.`;
        return false;
      },
    });

    if (parsedOutput !== null) {
      return {
        ok: true,
        data: parsedOutput,
        modelUsed: execRes.modelUsed,
        keyIndex: execRes.keyIndex,
        keyLabel: execRes.keyLabel,
        fallbackCount: execRes.fallbackCount,
        keyRotations: execRes.keyRotations,
        attemptedModels: execRes.attemptedModels,
        attemptedRoutes: execRes.attemptedRoutes,
        rawText: execRes.text,
      };
    }

    return {
      ok: false,
      data: params.fallback,
      modelUsed: execRes.modelUsed,
      keyIndex: execRes.keyIndex,
      keyLabel: execRes.keyLabel,
      fallbackCount: execRes.fallbackCount,
      keyRotations: execRes.keyRotations,
      attemptedModels: execRes.attemptedModels,
      attemptedRoutes: execRes.attemptedRoutes,
      rawText: execRes.text,
      error: lastValidationError || 'Structured JSON validation failed.',
    };
  } catch (err: any) {
    return {
      ok: false,
      data: params.fallback,
      modelUsed: null,
      keyIndex: null,
      keyLabel: null,
      fallbackCount: 0,
      keyRotations: 0,
      attemptedModels: [],
      attemptedRoutes: [],
      rawText: lastRawText,
      error: lastValidationError || String(err?.message || err || 'Structured AI generation failed.'),
    };
  }
}
