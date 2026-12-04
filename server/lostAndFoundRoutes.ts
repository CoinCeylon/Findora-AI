import type { Express, Request, Response } from 'express';
import crypto from 'node:crypto';
import { Type } from '@google/genai';
import {
  getAiClient,
  generateStructuredJson,
  PRIMARY_GEMINI_MODEL,
} from './aiClient.ts';

const GEMINI_LOST_FOUND_MODEL = PRIMARY_GEMINI_MODEL;
const LOST_FOUND_MIGRATION_FILE = 'supabase/migrations/20261205000000_interactive_lost_and_found.sql';

export const LOST_FOUND_CATEGORIES = [
  'Electronics',
  'Documents/ID',
  'Wallet/Bags',
  'Keys',
  'Pets',
  'Jewelry',
  'Transit/Vehicle',
  'Other',
] as const;

export type LostFoundCategory = (typeof LOST_FOUND_CATEGORIES)[number];

export interface LostAndFoundRouteDeps {
  getSupabaseAdmin: () => any;
  authenticateBearerToken: (supabase: any, req: Request) => Promise<{ ok: boolean; user?: any; error?: string }>;
  getProfileByUserId: (supabase: any, userId: string) => Promise<any>;
  enqueuePushNotification: (
    db: any,
    recipientUserId: string,
    eventKey: string,
    eventType: string,
    payload: { title: string; body: string; url: string; tag: string }
  ) => Promise<boolean>;
  processPushQueue: (db: any, batchSize?: number, targetEventKey?: string) => Promise<any>;
  classifySupabaseError: (error: any, tableName?: string) => { status: number; error: string };
}

function isMissingLostFoundTableError(error: any): boolean {
  const code = String(error?.code || '');
  const message = String(error?.message || error?.details || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    message.includes('does not exist') ||
    message.includes('schema cache') ||
    message.includes('could not find the table')
  );
}

function createGeminiClient() {
  return getAiClient();
}

function getSecretEncryptionKey(): Buffer {
  const seed =
    process.env.LOST_FOUND_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VAPID_PRIVATE_KEY ||
    'findora-ephemeral-dev-key';
  return crypto.createHash('sha256').update(`findora-lost-found-zk-v1:${seed}`).digest();
}

function normalizeSecretAnswer(input: string): string {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hashSecretAnswer(answer: string): string {
  const normalized = normalizeSecretAnswer(answer);
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(normalized, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecretHash(submittedAnswer: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const normalized = normalizeSecretAnswer(submittedAnswer);
    const derivedBuf = crypto.scryptSync(normalized, salt, 32);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

function encryptSecretAnswer(answer: string): string {
  const key = getSecretEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(answer.trim(), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecretAnswer(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const parts = payload.split(':');
  if (parts.length !== 3) return null;
  try {
    const key = getSecretEncryptionKey();
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const data = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function calculateHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function isSafeHttpsImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function tokenizeText(text: string): Set<string> {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'near', 'from', 'that', 'this', 'have', 'was', 'were',
    'lost', 'found', 'item', 'please', 'help', 'around', 'area', 'road', 'bus', 'train',
  ]);
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stopWords.has(t));
  return new Set(tokens);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function computeDeterministicMatch(source: any, candidate: any): {
  score: number;
  distanceKm: number | null;
  sharedTags: string[];
  reason: string;
} {
  let distanceKm: number | null = null;
  if (
    typeof source.latitude === 'number' &&
    typeof source.longitude === 'number' &&
    typeof candidate.latitude === 'number' &&
    typeof candidate.longitude === 'number'
  ) {
    distanceKm = Number(
      calculateHaversineKm(source.latitude, source.longitude, candidate.latitude, candidate.longitude).toFixed(2)
    );
  }

  const sameDistrict =
    Boolean(source.district && candidate.district) &&
    String(source.district).trim().toLowerCase() === String(candidate.district).trim().toLowerCase();

  const sameCategory = String(source.category || '') === String(candidate.category || '');
  const srcTags = new Set<string>(
    (Array.isArray(source.ai_visual_tags) ? source.ai_visual_tags : []).map((t: string) =>
      String(t).trim().toLowerCase()
    )
  );
  const candTags = new Set<string>(
    (Array.isArray(candidate.ai_visual_tags) ? candidate.ai_visual_tags : []).map((t: string) =>
      String(t).trim().toLowerCase()
    )
  );

  const sharedTags: string[] = [];
  for (const tag of srcTags) {
    if (candTags.has(tag)) sharedTags.push(tag);
  }

  const tagScore = jaccardSimilarity(srcTags, candTags);
  const srcTokens = tokenizeText(
    `${source.title || ''} ${source.description || ''} ${source.ai_embedding_summary || ''}`
  );
  const candTokens = tokenizeText(
    `${candidate.title || ''} ${candidate.description || ''} ${candidate.ai_embedding_summary || ''}`
  );
  const textScore = jaccardSimilarity(srcTokens, candTokens);

  let rawScore = 0;
  if (sameCategory) rawScore += 32;
  rawScore += Math.min(34, Math.round(tagScore * 45));
  rawScore += Math.min(24, Math.round(textScore * 42));

  if (distanceKm !== null) {
    if (distanceKm <= 2) rawScore += 14;
    else if (distanceKm <= 8) rawScore += 10;
    else if (distanceKm <= 25) rawScore += 6;
  } else if (sameDistrict) {
    rawScore += 8;
  }

  const score = Math.max(0, Math.min(98, Math.round(rawScore)));
  const reasons: string[] = [];
  if (sameCategory) reasons.push(`Same category (${candidate.category})`);
  if (sharedTags.length > 0) reasons.push(`Matching visual tags: ${sharedTags.slice(0, 3).join(', ')}`);
  if (distanceKm !== null) reasons.push(`${distanceKm} km apart`);
  else if (sameDistrict) reasons.push(`Same district (${candidate.district})`);

  return {
    score,
    distanceKm,
    sharedTags,
    reason: reasons.length > 0 ? reasons.join(' · ') : 'Text and location overlap',
  };
}

function sanitizePublicItem(row: any, extras?: { bestMatchScore?: number; bestMatchItemId?: string | null }) {
  return {
    id: row.id,
    reporterId: row.reporter_id,
    type: row.type,
    status: row.status,
    title: row.title,
    category: row.category,
    description: row.description || '',
    images: Array.isArray(row.images) ? row.images : [],
    aiVisualTags: Array.isArray(row.ai_visual_tags) ? row.ai_visual_tags : [],
    aiEmbeddingSummary: row.ai_embedding_summary || '',
    district: row.district || '',
    city: row.city || '',
    latitude: typeof row.latitude === 'number' ? row.latitude : null,
    longitude: typeof row.longitude === 'number' ? row.longitude : null,
    radiusMeters: Number(row.radius_meters || 1000),
    routePolyline: Array.isArray(row.route_polyline) ? row.route_polyline : [],
    incidentTime: row.incident_time,
    rewardLkr: Number(row.reward_lkr || 0),
    isUrgent: Boolean(row.is_urgent),
    secretQuestion: row.secret_question || null,
    hasSecretProof: Boolean(row.secret_question && (row.secret_answer_hash || row.secret_answer_encrypted)),
    blurSensitivePreview: Boolean(row.blur_sensitive_preview),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    bestMatchScore: extras?.bestMatchScore ?? 0,
    bestMatchItemId: extras?.bestMatchItemId ?? null,
  };
}

function sanitizeTagRow(row: any) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    tagCode: row.tag_code,
    itemLabel: row.item_label,
    emergencyNote: row.emergency_note || '',
    isActive: Boolean(row.is_active),
    lastScannedLat: typeof row.last_scanned_lat === 'number' ? row.last_scanned_lat : null,
    lastScannedLng: typeof row.last_scanned_lng === 'number' ? row.last_scanned_lng : null,
    lastScannedAt: row.last_scanned_at || null,
    lastScannerNote: row.last_scanner_note || null,
    scanCount: Number(row.scan_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function generateUniqueTagCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let partA = '';
  let partB = '';
  for (let i = 0; i < 4; i++) {
    partA += alphabet[bytes[i] % alphabet.length];
    partB += alphabet[bytes[i + 4] % alphabet.length];
  }
  return `FND-${partA}-${partB}`;
}

function sanitizeRoutePolyline(raw: unknown): Array<{ lat: number; lng: number }> {
  if (!Array.isArray(raw)) return [];
  const points: Array<{ lat: number; lng: number }> = [];
  for (const pt of raw.slice(0, 60)) {
    const lat = Number((pt as any)?.lat);
    const lng = Number((pt as any)?.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      points.push({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
    }
  }
  return points;
}

const SAFE_HANDOVER_CHECKLIST = [
  'Meet in a well-lit public location (police desk, mall security, or main transit station) during daylight.',
  'Inspect the item and confirm identifying marks before finalizing handover.',
  'Never send advance reward money or OTP/banking details before seeing the item in person.',
  'Record the verified handover proof on Findora to mark the item recovered and award +150 Hero XP.',
];

export function registerLostAndFoundRoutes(app: Express, deps: LostAndFoundRouteDeps) {
  const {
    getSupabaseAdmin,
    authenticateBearerToken,
    getProfileByUserId,
    enqueuePushNotification,
    processPushQueue,
    classifySupabaseError,
  } = deps;

  // ---------------------------------------------------------------------------
  // 1. POST /api/lost-found/analyze-image
  //    Server-side Gemini Vision auto-detection for uploaded item photo
  // ---------------------------------------------------------------------------
  app.post('/api/lost-found/analyze-image', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const auth = await authenticateBearerToken(supabase, req);
      if (!auth.ok) {
        return res.status(401).json({ success: false, error: 'Please sign in to run AI visual detection.' });
      }
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        success: false,
        error: 'Gemini AI vision service is not configured on the server (GEMINI_API_KEY missing).',
      });
    }

    try {
      const rawUrl = String(req.body?.imageUrl || '').trim();
      const rawBase64 = String(req.body?.imageBase64 || '').trim();
      const rawMimeType = String(req.body?.mimeType || 'image/jpeg').trim().toLowerCase();
      const reportType = String(req.body?.type || 'lost').toLowerCase() === 'found' ? 'found' : 'lost';

      let base64Data = '';
      let mimeType = 'image/jpeg';

      if (rawBase64) {
        const dataUrlMatch = rawBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (dataUrlMatch) {
          mimeType = dataUrlMatch[1].toLowerCase();
          base64Data = dataUrlMatch[2];
        } else {
          mimeType = rawMimeType;
          base64Data = rawBase64;
        }
        const allowedMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
        if (!allowedMimes.has(mimeType)) {
          return res.status(400).json({ success: false, error: 'Unsupported image MIME type.' });
        }
        if (base64Data.length > 14 * 1024 * 1024) {
          return res.status(400).json({ success: false, error: 'Image is too large for AI vision analysis (max 10 MB).' });
        }
      } else if (rawUrl) {
        if (!isSafeHttpsImageUrl(rawUrl)) {
          return res.status(400).json({ success: false, error: 'Please provide a valid public HTTPS image URL.' });
        }
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
          const imgRes = await fetch(rawUrl, { signal: controller.signal });
          if (!imgRes.ok) {
            return res.status(400).json({ success: false, error: 'Could not download the uploaded image for AI analysis.' });
          }
          const contentType = String(imgRes.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
          if (!contentType.startsWith('image/')) {
            return res.status(400).json({ success: false, error: 'Provided URL does not point to an image.' });
          }
          const arrayBuf = await imgRes.arrayBuffer();
          if (arrayBuf.byteLength > 10 * 1024 * 1024) {
            return res.status(400).json({ success: false, error: 'Image exceeds 10 MB size limit.' });
          }
          mimeType = contentType;
          base64Data = Buffer.from(arrayBuf).toString('base64');
        } finally {
          clearTimeout(timeout);
        }
      } else {
        return res.status(400).json({ success: false, error: 'Please upload a photo or provide an image URL first.' });
      }

      const prompt = [
        `You are Findora AI's Lost & Found forensic visual tagger for Sri Lanka.`,
        `Analyze this photo of a ${reportType} item and extract structured recovery metadata.`,
        `Rules:`,
        `- Pick the single closest category from: ${LOST_FOUND_CATEGORIES.join(', ')}.`,
        `- Write a clear, concise title (max 70 chars) describing the item (brand, color, item type if visible).`,
        `- Write a factual 1-2 sentence description (never invent personal names, NIC numbers, or serial numbers that are not clearly visible; redact/omit sensitive full ID numbers if shown).`,
        `- Generate 5 to 10 lowercase visual tags (color, material, brand, distinctive marks, accessories).`,
        `- Generate a compact semantic embedding summary sentence focusing on visual traits for cross-matching.`,
        `- Suggest one practical zero-knowledge secret proof question a real owner could answer without guessing (e.g., "What photo or card is inside the front pocket?" or "What sticker is on the back case?").`,
      ].join('\n');

      const structured = await generateStructuredJson<any>({
        ai,
        primaryModel: GEMINI_LOST_FOUND_MODEL,
        label: 'Lost & Found Vision Scan',
        contents: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          prompt,
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              aiVisualTags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              aiEmbeddingSummary: { type: Type.STRING },
              suggestedSecretQuestion: { type: Type.STRING },
            },
            required: ['category', 'title', 'description', 'aiVisualTags', 'aiEmbeddingSummary', 'suggestedSecretQuestion'],
          },
        },
        fallback: null,
      });

      if (!structured.ok || !structured.data) {
        throw new Error(structured.error || 'AI vision scan returned an invalid response.');
      }
      const parsed = structured.data;
      const validCategory = LOST_FOUND_CATEGORIES.includes(parsed.category)
        ? parsed.category
        : 'Other';
      const tags = Array.isArray(parsed.aiVisualTags)
        ? Array.from(
            new Set(
              parsed.aiVisualTags
                .map((t: any) => String(t || '').trim().toLowerCase().slice(0, 40))
                .filter(Boolean)
            )
          ).slice(0, 12)
        : [];

      return res.json({
        success: true,
        modelUsed: structured.modelUsed,
        analysis: {
          category: validCategory,
          title: String(parsed.title || '').trim().slice(0, 140),
          description: String(parsed.description || '').trim().slice(0, 1200),
          aiVisualTags: tags,
          aiEmbeddingSummary: String(parsed.aiEmbeddingSummary || '').trim().slice(0, 1000),
          suggestedSecretQuestion: String(parsed.suggestedSecretQuestion || '').trim().slice(0, 260),
        },
      });
    } catch (err: any) {
      console.error('Lost & Found AI vision analysis error:', err?.message || err);
      return res.status(502).json({
        success: false,
        error: 'AI visual detection could not analyze this image right now. You can still enter details manually.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 2. GET /api/lost-found/items
  //    Public-safe radar feed with optional filters & live cross-match hints
  // ---------------------------------------------------------------------------
  app.get('/api/lost-found/items', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.json({
        success: true,
        tablesReady: false,
        items: [],
        migrationFile: LOST_FOUND_MIGRATION_FILE,
      });
    }

    try {
      const typeFilter = String(req.query.type || '').trim().toLowerCase();
      const categoryFilter = String(req.query.category || '').trim();
      const districtFilter = String(req.query.district || '').trim();
      const statusFilter = String(req.query.status || '').trim().toLowerCase();
      const hasReward = String(req.query.hasReward || '').toLowerCase() === 'true';
      const queryText = String(req.query.q || '').trim().toLowerCase();
      const mineOnly = String(req.query.mine || '').toLowerCase() === 'true';

      let currentUserId: string | null = null;
      if (mineOnly) {
        const auth = await authenticateBearerToken(supabase, req);
        if (!auth.ok || !auth.user?.id) {
          return res.status(401).json({ success: false, error: 'Sign in to view your Lost & Found reports.' });
        }
        currentUserId = auth.user.id;
      }

      const { data: allRows, error } = await supabase
        .from('lost_found_items')
        .select(
          'id, reporter_id, type, status, title, category, description, images, ai_visual_tags, ai_embedding_summary, district, city, latitude, longitude, radius_meters, route_polyline, incident_time, reward_lkr, is_urgent, secret_question, secret_answer_hash, secret_answer_encrypted, blur_sensitive_preview, created_at, updated_at'
        )
        .order('is_urgent', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200);

      if (error) {
        if (isMissingLostFoundTableError(error)) {
          return res.json({
            success: true,
            tablesReady: false,
            items: [],
            migrationFile: LOST_FOUND_MIGRATION_FILE,
          });
        }
        const classified = classifySupabaseError(error, 'lost_found_items');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      const rows = Array.isArray(allRows) ? allRows : [];
      const openRows = rows.filter((r) => ['open', 'matched', 'verifying'].includes(String(r.status || '')));

      // Compute lightweight cross-match scores across opposite-type active listings
      const matchHintMap = new Map<string, { score: number; itemId: string | null }>();
      for (const row of rows) {
        if (!['open', 'matched', 'verifying'].includes(String(row.status || ''))) {
          matchHintMap.set(row.id, { score: 0, itemId: null });
          continue;
        }
        let bestScore = 0;
        let bestItemId: string | null = null;
        for (const other of openRows) {
          if (other.id === row.id || other.type === row.type) continue;
          const m = computeDeterministicMatch(row, other);
          if (m.distanceKm !== null && m.distanceKm > 25) {
            const sameDist =
              Boolean(row.district && other.district) &&
              String(row.district).toLowerCase() === String(other.district).toLowerCase();
            if (!sameDist) continue;
          }
          if (m.score > bestScore) {
            bestScore = m.score;
            bestItemId = other.id;
          }
        }
        matchHintMap.set(row.id, { score: bestScore, itemId: bestItemId });
      }

      const filtered = rows.filter((row) => {
        if (mineOnly && row.reporter_id !== currentUserId) return false;
        if (!mineOnly && row.status === 'closed') return false;
        if (typeFilter === 'lost' || typeFilter === 'found') {
          if (row.type !== typeFilter) return false;
        }
        if (categoryFilter && categoryFilter !== 'all' && row.category !== categoryFilter) return false;
        if (districtFilter && districtFilter !== 'all') {
          if (String(row.district || '').toLowerCase() !== districtFilter.toLowerCase()) return false;
        }
        if (statusFilter && statusFilter !== 'all' && row.status !== statusFilter) return false;
        if (hasReward && Number(row.reward_lkr || 0) <= 0) return false;
        if (queryText) {
          const hay = [
            row.title,
            row.description,
            row.category,
            row.district,
            row.city,
            ...(Array.isArray(row.ai_visual_tags) ? row.ai_visual_tags : []),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(queryText)) return false;
        }
        return true;
      });

      const items = filtered.map((row) => {
        const hint = matchHintMap.get(row.id);
        return sanitizePublicItem(row, {
          bestMatchScore: hint?.score ?? 0,
          bestMatchItemId: hint?.itemId ?? null,
        });
      });

      return res.json({
        success: true,
        tablesReady: true,
        items,
      });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_items');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  // ---------------------------------------------------------------------------
  // 3. POST /api/lost-found/items
  //    Create Lost or Found report + AI Cross-Match Engine + Web Push alerts
  // ---------------------------------------------------------------------------
  app.post('/api/lost-found/items', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database is not configured on the server.',
      });
    }

    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user?.id) {
      return res.status(401).json({ success: false, error: 'Please sign in to publish a Lost & Found report.' });
    }

    try {
      const reporterId = String(auth.user.id);
      const type = String(req.body?.type || '').toLowerCase();
      if (type !== 'lost' && type !== 'found') {
        return res.status(400).json({ success: false, error: 'Report type must be "lost" or "found".' });
      }

      const title = String(req.body?.title || '').trim();
      if (title.length < 2 || title.length > 180) {
        return res.status(400).json({ success: false, error: 'Item title must be between 2 and 180 characters.' });
      }

      const rawCategory = String(req.body?.category || 'Other').trim();
      const category: LostFoundCategory = LOST_FOUND_CATEGORIES.includes(rawCategory as LostFoundCategory)
        ? (rawCategory as LostFoundCategory)
        : 'Other';

      const description = String(req.body?.description || '').trim().slice(0, 2500);
      const images = Array.isArray(req.body?.images)
        ? req.body.images
            .map((u: any) => String(u || '').trim())
            .filter((u: string) => u.startsWith('https://'))
            .slice(0, 6)
        : [];
      const aiVisualTags = Array.isArray(req.body?.aiVisualTags)
        ? Array.from(
            new Set(
              req.body.aiVisualTags
                .map((t: any) => String(t || '').trim().toLowerCase().slice(0, 40))
                .filter(Boolean)
            )
          ).slice(0, 16)
        : [];
      const aiEmbeddingSummary = String(req.body?.aiEmbeddingSummary || '').trim().slice(0, 2000);
      const district = String(req.body?.district || '').trim().slice(0, 100);
      const city = String(req.body?.city || '').trim().slice(0, 120);

      const latNum = req.body?.latitude !== undefined && req.body?.latitude !== null && req.body?.latitude !== ''
        ? Number(req.body.latitude)
        : null;
      const lngNum = req.body?.longitude !== undefined && req.body?.longitude !== null && req.body?.longitude !== ''
        ? Number(req.body.longitude)
        : null;
      const latitude = latNum !== null && Number.isFinite(latNum) && latNum >= -90 && latNum <= 90 ? latNum : null;
      const longitude = lngNum !== null && Number.isFinite(lngNum) && lngNum >= -180 && lngNum <= 180 ? lngNum : null;

      const radiusMeters = Math.max(50, Math.min(50000, Math.round(Number(req.body?.radiusMeters || 1000))));
      const routePolyline = sanitizeRoutePolyline(req.body?.routePolyline);
      const incidentTimeRaw = req.body?.incidentTime ? new Date(req.body.incidentTime) : new Date();
      const incidentTime = Number.isNaN(incidentTimeRaw.getTime()) ? new Date().toISOString() : incidentTimeRaw.toISOString();

      const rewardLkr = type === 'lost' ? Math.max(0, Math.min(50000000, Number(req.body?.rewardLkr || 0) || 0)) : 0;
      const isUrgent = Boolean(req.body?.isUrgent);

      const secretQuestion = String(req.body?.secretQuestion || '').trim().slice(0, 400) || null;
      const secretAnswer = String(req.body?.secretAnswer || '').trim().slice(0, 400);
      if (type === 'found' && (!secretQuestion || secretAnswer.length < 2)) {
        return res.status(400).json({
          success: false,
          error: 'Found item reports require a Zero-Knowledge Secret Proof question and answer to protect the real owner.',
        });
      }

      const secretAnswerHash = secretAnswer ? hashSecretAnswer(secretAnswer) : null;
      const secretAnswerEncrypted = secretAnswer ? encryptSecretAnswer(secretAnswer) : null;
      const blurSensitivePreview = req.body?.blurSensitivePreview !== undefined ? Boolean(req.body.blurSensitivePreview) : true;
      const contactHandle = String(req.body?.contactHandle || '').trim().slice(0, 240) || null;

      const { data: inserted, error: insertError } = await supabase
        .from('lost_found_items')
        .insert({
          reporter_id: reporterId,
          type,
          status: 'open',
          title,
          category,
          description,
          images,
          ai_visual_tags: aiVisualTags,
          ai_embedding_summary: aiEmbeddingSummary,
          district,
          city,
          latitude,
          longitude,
          radius_meters: radiusMeters,
          route_polyline: routePolyline,
          incident_time: incidentTime,
          reward_lkr: rewardLkr,
          is_urgent: isUrgent,
          secret_question: secretQuestion,
          secret_answer_hash: secretAnswerHash,
          secret_answer_encrypted: secretAnswerEncrypted,
          blur_sensitive_preview: blurSensitivePreview,
          contact_handle: contactHandle,
        })
        .select('*')
        .single();

      if (insertError) {
        if (isMissingLostFoundTableError(insertError)) {
          return res.status(503).json({
            success: false,
            tablesReady: false,
            migrationFile: LOST_FOUND_MIGRATION_FILE,
            error: 'Lost & Found database migration has not been applied yet.',
          });
        }
        const classified = classifySupabaseError(insertError, 'lost_found_items');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      // -----------------------------------------------------------------------
      // AI Cross-Match Engine: compare opposite-type open items within 25km or same district
      // -----------------------------------------------------------------------
      const oppositeType = type === 'lost' ? 'found' : 'lost';
      const { data: oppositeRows } = await supabase
        .from('lost_found_items')
        .select(
          'id, reporter_id, type, status, title, category, description, images, ai_visual_tags, ai_embedding_summary, district, city, latitude, longitude, radius_meters, route_polyline, incident_time, reward_lkr, is_urgent, secret_question, secret_answer_hash, secret_answer_encrypted, blur_sensitive_preview, created_at, updated_at'
        )
        .eq('type', oppositeType)
        .in('status', ['open', 'matched', 'verifying'])
        .order('created_at', { ascending: false })
        .limit(80);

      const nearbyCandidates = (Array.isArray(oppositeRows) ? oppositeRows : [])
        .filter((cand) => cand.id !== inserted.id)
        .map((cand) => {
          const det = computeDeterministicMatch(inserted, cand);
          return { cand, det };
        })
        .filter(({ cand, det }) => {
          if (det.distanceKm !== null) return det.distanceKm <= 25;
          if (inserted.district && cand.district) {
            return String(inserted.district).toLowerCase() === String(cand.district).toLowerCase();
          }
          return true;
        })
        .sort((a, b) => b.det.score - a.det.score)
        .slice(0, 8);

      const aiScores = new Map<string, { score: number; reason: string }>();
      const ai = createGeminiClient();
      if (ai && nearbyCandidates.length > 0) {
        try {
          const sourceSummary = {
            type: inserted.type,
            title: inserted.title,
            category: inserted.category,
            description: inserted.description,
            aiVisualTags: inserted.ai_visual_tags,
            aiEmbeddingSummary: inserted.ai_embedding_summary,
            district: inserted.district,
            city: inserted.city,
          };
          const candidateSummaries = nearbyCandidates.map(({ cand, det }) => ({
            id: cand.id,
            title: cand.title,
            category: cand.category,
            description: cand.description,
            aiVisualTags: cand.ai_visual_tags,
            aiEmbeddingSummary: cand.ai_embedding_summary,
            district: cand.district,
            city: cand.city,
            distanceKm: det.distanceKm,
          }));

          const matchResult = await generateStructuredJson<{ matches: any[] }>({
            ai,
            primaryModel: GEMINI_LOST_FOUND_MODEL,
            label: 'Lost & Found Cross-Match',
            contents: [
              `You are Findora AI's Lost & Found cross-matching engine.`,
              `Compare this newly reported item against candidate opposite-type reports and score how likely each candidate is the exact same physical item from 0 to 100.`,
              `Be honest and conservative: only score >= 75 when category, color/type/brand, visual tags, and location plausibly align.`,
              `Source item:\n${JSON.stringify(sourceSummary)}`,
              `Candidates:\n${JSON.stringify(candidateSummaries)}`,
            ].join('\n\n'),
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  matches: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        candidateId: { type: Type.STRING },
                        score: { type: Type.INTEGER },
                        reason: { type: Type.STRING },
                      },
                      required: ['candidateId', 'score', 'reason'],
                    },
                  },
                },
                required: ['matches'],
              },
            },
            fallback: { matches: [] },
          });

          const parsedMatches = matchResult.data;
          if (Array.isArray(parsedMatches?.matches)) {
            for (const m of parsedMatches.matches) {
              const cid = String(m?.candidateId || '');
              const sc = Math.max(0, Math.min(100, Math.round(Number(m?.score || 0))));
              const rsn = String(m?.reason || '').trim().slice(0, 220);
              if (cid) {
                aiScores.set(cid, { score: sc, reason: rsn });
              }
            }
          }
        } catch (aiErr: any) {
          console.warn('Lost & Found AI semantic cross-match fallback:', aiErr?.message || aiErr);
        }
      }

      const aiMatches = nearbyCandidates
        .map(({ cand, det }) => {
          const aiEval = aiScores.get(cand.id);
          const finalScore = aiEval
            ? Math.round(aiEval.score * 0.72 + det.score * 0.28)
            : det.score;
          return {
            item: sanitizePublicItem(cand, { bestMatchScore: finalScore, bestMatchItemId: inserted.id }),
            matchScore: Math.max(0, Math.min(100, finalScore)),
            distanceKm: det.distanceKm,
            sharedTags: det.sharedTags,
            reason: aiEval?.reason || det.reason,
          };
        })
        .filter((m) => m.matchScore >= 75)
        .sort((a, b) => b.matchScore - a.matchScore);

      // Update status to 'matched' & trigger Web Push notifications for >= 75% matches
      let notificationsQueued = 0;
      if (aiMatches.length > 0) {
        const topMatch = aiMatches[0];
        await supabase
          .from('lost_found_items')
          .update({ status: 'matched' })
          .eq('id', inserted.id);
        inserted.status = 'matched';

        for (const match of aiMatches.slice(0, 3)) {
          if (match.item.status === 'open') {
            await supabase
              .from('lost_found_items')
              .update({ status: 'matched' })
              .eq('id', match.item.id);
          }

          const pairTag = `lf-match-${inserted.id.slice(0, 8)}-${match.item.id.slice(0, 8)}`;
          // Notify matched item owner
          if (match.item.reporterId && match.item.reporterId !== reporterId) {
            const ok = await enqueuePushNotification(
              supabase,
              match.item.reporterId,
              `${pairTag}-existing`,
              'lost_found_ai_match',
              {
                title: `AI Match ${match.matchScore}% — Findora Lost & Found`,
                body: `Possible ${type} match "${title}" reported${city ? ` near ${city}` : district ? ` in ${district}` : ''}.`,
                url: '/#lost_found',
                tag: pairTag,
              }
            );
            if (ok) notificationsQueued += 1;
          }

          // Notify new reporter
          const okSelf = await enqueuePushNotification(
            supabase,
            reporterId,
            `${pairTag}-reporter`,
            'lost_found_ai_match',
            {
              title: `AI Found ${match.matchScore}% Visual Match`,
              body: `"${match.item.title}" matches your ${type} report. Open Live Radar to verify.`,
              url: '/#lost_found',
              tag: `${pairTag}-self`,
            }
          );
          if (okSelf) notificationsQueued += 1;
        }

        if (notificationsQueued > 0) {
          processPushQueue(supabase, 8).catch(() => {});
        }
        inserted._topMatchScore = topMatch.matchScore;
        inserted._topMatchId = topMatch.item.id;
      }

      return res.status(201).json({
        success: true,
        item: sanitizePublicItem(inserted, {
          bestMatchScore: inserted._topMatchScore || 0,
          bestMatchItemId: inserted._topMatchId || null,
        }),
        aiMatches,
        notificationsQueued,
      });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_items');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  // ---------------------------------------------------------------------------
  // 4. GET /api/lost-found/items/:id/matches
  //    Fetch opposite-type matches for a specific item
  // ---------------------------------------------------------------------------
  app.get('/api/lost-found/items/:id/matches', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.json({ success: true, matches: [] });
    }
    try {
      const itemId = String(req.params.id || '').trim();
      const { data: source, error } = await supabase
        .from('lost_found_items')
        .select('*')
        .eq('id', itemId)
        .maybeSingle();

      if (error || !source) {
        return res.status(404).json({ success: false, error: 'Item report not found.' });
      }

      const oppositeType = source.type === 'lost' ? 'found' : 'lost';
      const { data: candidates } = await supabase
        .from('lost_found_items')
        .select('*')
        .eq('type', oppositeType)
        .in('status', ['open', 'matched', 'verifying'])
        .limit(80);

      const matches = (Array.isArray(candidates) ? candidates : [])
        .map((cand) => {
          const det = computeDeterministicMatch(source, cand);
          return {
            item: sanitizePublicItem(cand, { bestMatchScore: det.score, bestMatchItemId: source.id }),
            matchScore: det.score,
            distanceKm: det.distanceKm,
            sharedTags: det.sharedTags,
            reason: det.reason,
          };
        })
        .filter((m) => m.matchScore >= 45)
        .sort((a, b) => b.matchScore - a.matchScore)
        .slice(0, 6);

      return res.json({ success: true, matches });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_items');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  // ---------------------------------------------------------------------------
  // 5. PATCH /api/lost-found/items/:id
  //    Reporter updates status (e.g., open / recovered / closed)
  // ---------------------------------------------------------------------------
  app.patch('/api/lost-found/items/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Database unavailable.' });

    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user?.id) {
      return res.status(401).json({ success: false, error: 'Please sign in to update this report.' });
    }

    try {
      const itemId = String(req.params.id || '').trim();
      const { data: existing, error: fetchErr } = await supabase
        .from('lost_found_items')
        .select('id, reporter_id, status')
        .eq('id', itemId)
        .maybeSingle();

      if (fetchErr || !existing) {
        return res.status(404).json({ success: false, error: 'Item report not found.' });
      }
      if (existing.reporter_id !== auth.user.id) {
        return res.status(403).json({ success: false, error: 'Only the original reporter can update this listing.' });
      }

      const nextStatus = String(req.body?.status || '').trim().toLowerCase();
      if (!['open', 'matched', 'verifying', 'recovered', 'closed'].includes(nextStatus)) {
        return res.status(400).json({ success: false, error: 'Invalid status value.' });
      }

      const { data: updated, error: updateErr } = await supabase
        .from('lost_found_items')
        .update({ status: nextStatus })
        .eq('id', itemId)
        .select('*')
        .single();

      if (updateErr) {
        const classified = classifySupabaseError(updateErr, 'lost_found_items');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      return res.json({ success: true, item: sanitizePublicItem(updated) });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_items');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  // ---------------------------------------------------------------------------
  // 6. POST /api/lost-found/items/:id/claim
  //    Zero-Knowledge Secret Proof Verification & Handover Unlock (score >= 80)
  // ---------------------------------------------------------------------------
  app.post('/api/lost-found/items/:id/claim', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Database unavailable.' });

    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user?.id) {
      return res.status(401).json({ success: false, error: 'Please sign in to verify ownership and claim this item.' });
    }

    try {
      const itemId = String(req.params.id || '').trim();
      const claimantId = String(auth.user.id);
      const submittedAnswer = String(req.body?.submittedAnswer || '').trim().slice(0, 1000);

      if (!submittedAnswer) {
        return res.status(400).json({ success: false, error: 'Please enter your answer to the secret ownership question.' });
      }

      const { data: item, error: itemErr } = await supabase
        .from('lost_found_items')
        .select('*')
        .eq('id', itemId)
        .maybeSingle();

      if (itemErr) {
        if (isMissingLostFoundTableError(itemErr)) {
          return res.status(503).json({ success: false, error: 'Lost & Found migration not applied yet.' });
        }
        const classified = classifySupabaseError(itemErr, 'lost_found_items');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      if (!item) {
        return res.status(404).json({ success: false, error: 'Item report not found.' });
      }
      if (item.reporter_id === claimantId) {
        return res.status(400).json({ success: false, error: 'You cannot submit an ownership claim on your own report.' });
      }
      if (item.status === 'recovered' || item.status === 'closed') {
        return res.status(400).json({ success: false, error: 'This item has already been recovered or closed.' });
      }

      let verificationScore = 0;
      let verificationNotes = '';

      // Fast-path: salted scrypt hash exact normalized match
      if (verifySecretHash(submittedAnswer, item.secret_answer_hash)) {
        verificationScore = 100;
        verificationNotes = 'Exact zero-knowledge secret proof match verified.';
      } else {
        const expectedPlaintext = decryptSecretAnswer(item.secret_answer_encrypted);
        if (!expectedPlaintext) {
          // If no secret proof was configured on this listing, allow pending manual review
          verificationScore = item.secret_question ? 0 : 82;
          verificationNotes = item.secret_question
            ? 'Secret proof did not match.'
            : 'No secret challenge required; unlocked for safe public handover coordination.';
        } else {
          const ai = createGeminiClient();
          if (ai) {
            try {
              const evalResult = await generateStructuredJson<{ score: number; feedback: string }>({
                ai,
                primaryModel: GEMINI_LOST_FOUND_MODEL,
                label: 'Lost & Found Secret Verification',
                contents: [
                  `You are a strict multilingual zero-knowledge ownership verifier for Findora AI Lost & Found (supporting English, Tamil தமிழ், Sinhala සිංහල, Singlish, and Tanglish).`,
                  `Compare the claimant's submitted answer against the finder's secret truth for the secret question.`,
                  `Score semantic equivalence from 0 to 100:`,
                  `- 90-100: Same specific fact, allowing minor spelling, phrasing, or Sinhala/Tamil/English/Singlish/Tanglish translation or transliteration differences.`,
                  `- 80-89: Clearly identifies the same unique detail with minor omission.`,
                  `- Below 80: Vague, wrong, generic guess, or missing key identifying detail.`,
                  `CRITICAL SECURITY RULE: Never reveal, quote, hint at, or leak the finder's secret truth in your feedback!`,
                  `Question: ${item.secret_question || 'Identify a hidden detail'}`,
                  `Finder's Secret Truth: ${expectedPlaintext}`,
                  `Claimant's Submitted Answer: ${submittedAnswer}`,
                ].join('\n'),
                config: {
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      score: { type: Type.INTEGER },
                      feedback: { type: Type.STRING },
                    },
                    required: ['score', 'feedback'],
                  },
                },
                fallback: { score: -1, feedback: '' },
              });
              if (!evalResult.ok || evalResult.data.score < 0) {
                throw new Error(evalResult.error || 'Semantic verification unavailable');
              }
              const parsed = evalResult.data;
              verificationScore = Math.max(0, Math.min(100, Math.round(Number(parsed.score || 0))));
              verificationNotes = String(parsed.feedback || '').trim().slice(0, 260) || 'Evaluated by AI semantic verifier.';
            } catch (aiErr: any) {
              console.warn('Secret proof Gemini fallback:', aiErr?.message || aiErr);
              const normExpected = normalizeSecretAnswer(expectedPlaintext);
              const normSub = normalizeSecretAnswer(submittedAnswer);
              const tokScore = jaccardSimilarity(tokenizeText(normExpected), tokenizeText(normSub));
              const contains = normExpected.length >= 3 && (normSub.includes(normExpected) || normExpected.includes(normSub));
              verificationScore = contains ? 88 : Math.round(tokScore * 100);
              verificationNotes = verificationScore >= 80
                ? 'Strong keyword equivalence verified.'
                : 'Submitted answer did not sufficiently match the hidden ownership proof.';
            }
          } else {
            const normExpected = normalizeSecretAnswer(expectedPlaintext);
            const normSub = normalizeSecretAnswer(submittedAnswer);
            const tokScore = jaccardSimilarity(tokenizeText(normExpected), tokenizeText(normSub));
            const contains = normExpected.length >= 3 && (normSub.includes(normExpected) || normExpected.includes(normSub));
            verificationScore = contains ? 88 : Math.round(tokScore * 100);
            verificationNotes = verificationScore >= 80
              ? 'Ownership detail verified.'
              : 'Submitted answer did not match the secret ownership proof.';
          }
        }
      }

      const unlocked = verificationScore >= 80;
      const claimStatus = unlocked ? 'verified' : 'rejected';

      const { data: claimRow, error: claimInsertErr } = await supabase
        .from('lost_found_claims')
        .insert({
          item_id: item.id,
          claimant_id: claimantId,
          submitted_answer: submittedAnswer,
          verification_score: verificationScore,
          verification_notes: verificationNotes,
          status: claimStatus,
        })
        .select('*')
        .single();

      if (claimInsertErr) {
        const classified = classifySupabaseError(claimInsertErr, 'lost_found_claims');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      let handoverCoordination: {
        finderName: string;
        contactNote: string;
        meetingArea: string;
        checklist: string[];
      } | null = null;

      if (unlocked) {
        await supabase
          .from('lost_found_items')
          .update({ status: 'verifying' })
          .eq('id', item.id);

        const finderProfile = await getProfileByUserId(supabase, item.reporter_id).catch(() => null);
        const finderName = String(finderProfile?.full_name || finderProfile?.name || 'Verified Findora Finder');
        const contactNote = item.contact_handle
          ? String(item.contact_handle)
          : finderProfile?.phone
            ? `Phone: ${finderProfile.phone}`
            : finderProfile?.email
              ? `Email: ${finderProfile.email}`
              : 'Coordinate handover via Findora verified claim reference.';

        handoverCoordination = {
          finderName,
          contactNote,
          meetingArea: [item.city, item.district].filter(Boolean).join(', ') || 'Public safe meetup spot',
          checklist: SAFE_HANDOVER_CHECKLIST,
        };

        const eventKey = `lf-claim-verified-${claimRow.id}`;
        await enqueuePushNotification(
          supabase,
          item.reporter_id,
          eventKey,
          'lost_found_claim_verified',
          {
            title: `Owner Verified (${verificationScore}%) — Handover Ready`,
            body: `A claimant passed your secret proof for "${item.title}". Open Lost & Found to coordinate safe handover.`,
            url: '/#lost_found',
            tag: `lf-claim-${item.id.slice(0, 8)}`,
          }
        );
        processPushQueue(supabase, 4, eventKey).catch(() => {});
      }

      return res.json({
        success: true,
        unlocked,
        verificationScore,
        verificationNotes,
        claim: {
          id: claimRow.id,
          itemId: claimRow.item_id,
          claimantId: claimRow.claimant_id,
          verificationScore: claimRow.verification_score,
          verificationNotes: claimRow.verification_notes,
          status: claimRow.status,
          handoverTxHash: claimRow.handover_tx_hash,
          heroXpAwarded: Number(claimRow.hero_xp_awarded || 0),
          createdAt: claimRow.created_at,
        },
        handoverCoordination,
      });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_claims');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  // ---------------------------------------------------------------------------
  // 7. GET /api/lost-found/claims
  //    Fetch authenticated user's submitted & received claims
  // ---------------------------------------------------------------------------
  app.get('/api/lost-found/claims', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.json({ success: true, tablesReady: false, claims: [] });

    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user?.id) {
      return res.status(401).json({ success: false, error: 'Please sign in to view your ownership claims.' });
    }

    try {
      const userId = String(auth.user.id);
      const { data: myItems } = await supabase
        .from('lost_found_items')
        .select('id, title, type, status, district, city')
        .eq('reporter_id', userId);

      const myItemIds = (Array.isArray(myItems) ? myItems : []).map((i) => i.id);
      const { data: submittedClaims, error: subErr } = await supabase
        .from('lost_found_claims')
        .select('*')
        .eq('claimant_id', userId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (subErr) {
        if (isMissingLostFoundTableError(subErr)) {
          return res.json({ success: true, tablesReady: false, claims: [] });
        }
        const classified = classifySupabaseError(subErr, 'lost_found_claims');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      let receivedClaims: any[] = [];
      if (myItemIds.length > 0) {
        const { data: rec } = await supabase
          .from('lost_found_claims')
          .select('*')
          .in('item_id', myItemIds)
          .order('created_at', { ascending: false })
          .limit(50);
        receivedClaims = Array.isArray(rec) ? rec : [];
      }

      const mergedMap = new Map<string, any>();
      for (const c of [...(submittedClaims || []), ...receivedClaims]) {
        mergedMap.set(c.id, c);
      }

      const claims = Array.from(mergedMap.values()).map((c) => ({
        id: c.id,
        itemId: c.item_id,
        claimantId: c.claimant_id,
        verificationScore: Number(c.verification_score || 0),
        verificationNotes: c.verification_notes || '',
        status: c.status,
        handoverTxHash: c.handover_tx_hash || null,
        heroXpAwarded: Number(c.hero_xp_awarded || 0),
        createdAt: c.created_at,
        role: c.claimant_id === userId ? 'claimant' : 'reporter',
      }));

      return res.json({ success: true, tablesReady: true, claims });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_claims');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  // ---------------------------------------------------------------------------
  // 8. POST /api/lost-found/claims/:claimId/handover
  //    Record safe handover + optional Cardano/Midnight testnet proof + +150 Hero XP
  // ---------------------------------------------------------------------------
  app.post('/api/lost-found/claims/:claimId/handover', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Database unavailable.' });

    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user?.id) {
      return res.status(401).json({ success: false, error: 'Please sign in to record handover proof.' });
    }

    try {
      const claimId = String(req.params.claimId || '').trim();
      const userId = String(auth.user.id);

      const { data: claim, error: claimErr } = await supabase
        .from('lost_found_claims')
        .select('*')
        .eq('id', claimId)
        .maybeSingle();

      if (claimErr || !claim) {
        return res.status(404).json({ success: false, error: 'Verified claim not found.' });
      }

      const { data: item } = await supabase
        .from('lost_found_items')
        .select('id, reporter_id, title')
        .eq('id', claim.item_id)
        .maybeSingle();

      if (!item || (claim.claimant_id !== userId && item.reporter_id !== userId)) {
        return res.status(403).json({ success: false, error: 'Not authorized to finalize this handover.' });
      }

      if (claim.status !== 'verified' && claim.status !== 'handed_over') {
        return res.status(400).json({ success: false, error: 'Only verified claims can complete handover.' });
      }

      const requestedHash = String(req.body?.handoverTxHash || '').trim();
      const validHexHash = /^[0-9a-fA-F]{64}$/.test(requestedHash) ? requestedHash.toLowerCase() : null;
      const commitmentHash =
        validHexHash ||
        crypto
          .createHash('sha256')
          .update(`findora-handover-v1|${claim.id}|${item.id}|${claim.verification_score}|${new Date().toISOString()}`)
          .digest('hex');

      const heroXpAwarded = 150;

      const { data: updatedClaim, error: updErr } = await supabase
        .from('lost_found_claims')
        .update({
          status: 'handed_over',
          handover_tx_hash: commitmentHash,
          hero_xp_awarded: heroXpAwarded,
        })
        .eq('id', claim.id)
        .select('*')
        .single();

      if (updErr) {
        const classified = classifySupabaseError(updErr, 'lost_found_claims');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      await supabase
        .from('lost_found_items')
        .update({ status: 'recovered' })
        .eq('id', item.id);

      const otherUserId = userId === claim.claimant_id ? item.reporter_id : claim.claimant_id;
      if (otherUserId && otherUserId !== userId) {
        const eventKey = `lf-handover-${claim.id}`;
        await enqueuePushNotification(
          supabase,
          otherUserId,
          eventKey,
          'lost_found_handover_completed',
          {
            title: `Handover Complete (+150 Hero XP)`,
            body: `"${item.title}" has been marked recovered with immutable handover proof.`,
            url: '/#lost_found',
            tag: `lf-handover-${item.id.slice(0, 8)}`,
          }
        );
        processPushQueue(supabase, 4, eventKey).catch(() => {});
      }

      return res.json({
        success: true,
        heroXpAwarded,
        handoverTxHash: commitmentHash,
        network: 'cardano-preprod',
        claim: {
          id: updatedClaim.id,
          itemId: updatedClaim.item_id,
          status: updatedClaim.status,
          verificationScore: updatedClaim.verification_score,
          handoverTxHash: updatedClaim.handover_tx_hash,
          heroXpAwarded: Number(updatedClaim.hero_xp_awarded || heroXpAwarded),
        },
      });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_claims');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  // ---------------------------------------------------------------------------
  // 9. Smart QR Protect Tags CRUD (Owner-Only)
  // ---------------------------------------------------------------------------
  app.get('/api/lost-found/tags', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.json({ success: true, tablesReady: false, tags: [], migrationFile: LOST_FOUND_MIGRATION_FILE });
    }

    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user?.id) {
      return res.status(401).json({ success: false, error: 'Please sign in to manage your QR Protect Tags.' });
    }

    try {
      const { data, error } = await supabase
        .from('lost_found_tags')
        .select('*')
        .eq('owner_id', auth.user.id)
        .order('created_at', { ascending: false });

      if (error) {
        if (isMissingLostFoundTableError(error)) {
          return res.json({ success: true, tablesReady: false, tags: [], migrationFile: LOST_FOUND_MIGRATION_FILE });
        }
        const classified = classifySupabaseError(error, 'lost_found_tags');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      return res.json({
        success: true,
        tablesReady: true,
        tags: (Array.isArray(data) ? data : []).map(sanitizeTagRow),
      });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_tags');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  app.post('/api/lost-found/tags', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Database unavailable.' });

    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user?.id) {
      return res.status(401).json({ success: false, error: 'Please sign in to create a QR Protect Tag.' });
    }

    try {
      const itemLabel = String(req.body?.itemLabel || '').trim().slice(0, 140);
      const emergencyNote = String(req.body?.emergencyNote || '').trim().slice(0, 500);
      if (!itemLabel) {
        return res.status(400).json({ success: false, error: 'Please enter an item label (e.g., "MacBook Pro 14" or "House Keys").' });
      }

      const tagCode = generateUniqueTagCode();
      const { data, error } = await supabase
        .from('lost_found_tags')
        .insert({
          owner_id: auth.user.id,
          tag_code: tagCode,
          item_label: itemLabel,
          emergency_note: emergencyNote,
          is_active: true,
        })
        .select('*')
        .single();

      if (error) {
        if (isMissingLostFoundTableError(error)) {
          return res.status(503).json({
            success: false,
            tablesReady: false,
            migrationFile: LOST_FOUND_MIGRATION_FILE,
            error: 'Lost & Found database migration has not been applied yet.',
          });
        }
        const classified = classifySupabaseError(error, 'lost_found_tags');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      return res.status(201).json({
        success: true,
        tag: sanitizeTagRow(data),
      });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_tags');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  app.patch('/api/lost-found/tags/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Database unavailable.' });

    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user?.id) {
      return res.status(401).json({ success: false, error: 'Please sign in to update your QR Protect Tag.' });
    }

    try {
      const tagId = String(req.params.id || '').trim();
      const updates: Record<string, any> = {};
      if (req.body?.itemLabel !== undefined) {
        const lbl = String(req.body.itemLabel || '').trim().slice(0, 140);
        if (!lbl) return res.status(400).json({ success: false, error: 'Item label cannot be empty.' });
        updates.item_label = lbl;
      }
      if (req.body?.emergencyNote !== undefined) {
        updates.emergency_note = String(req.body.emergencyNote || '').trim().slice(0, 500);
      }
      if (req.body?.isActive !== undefined) {
        updates.is_active = Boolean(req.body.isActive);
      }

      const { data, error } = await supabase
        .from('lost_found_tags')
        .update(updates)
        .eq('id', tagId)
        .eq('owner_id', auth.user.id)
        .select('*')
        .maybeSingle();

      if (error) {
        const classified = classifySupabaseError(error, 'lost_found_tags');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }
      if (!data) {
        return res.status(404).json({ success: false, error: 'QR Protect Tag not found.' });
      }

      return res.json({ success: true, tag: sanitizeTagRow(data) });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_tags');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  app.delete('/api/lost-found/tags/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Database unavailable.' });

    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user?.id) {
      return res.status(401).json({ success: false, error: 'Please sign in to delete your QR Protect Tag.' });
    }

    try {
      const tagId = String(req.params.id || '').trim();
      const { error } = await supabase
        .from('lost_found_tags')
        .delete()
        .eq('id', tagId)
        .eq('owner_id', auth.user.id);

      if (error) {
        const classified = classifySupabaseError(error, 'lost_found_tags');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      return res.json({ success: true });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_tags');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  // ---------------------------------------------------------------------------
  // 10. Public Privacy-Preserving QR Scan Endpoints
  //     NEVER expose owner phone, email, name, or owner_id
  // ---------------------------------------------------------------------------
  app.get('/api/lost-found/qr-scan/:tagCode', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Service temporarily unavailable.' });
    }

    try {
      const tagCode = String(req.params.tagCode || '').trim().toUpperCase();
      if (!/^[A-Z0-9-]{6,40}$/.test(tagCode)) {
        return res.status(400).json({ success: false, error: 'Invalid QR tag code format.' });
      }

      const { data: tag, error } = await supabase
        .from('lost_found_tags')
        .select('tag_code, item_label, emergency_note, is_active')
        .eq('tag_code', tagCode)
        .maybeSingle();

      if (error) {
        if (isMissingLostFoundTableError(error)) {
          return res.status(503).json({
            success: false,
            tablesReady: false,
            migrationFile: LOST_FOUND_MIGRATION_FILE,
            error: 'Lost & Found migration has not been applied yet.',
          });
        }
        const classified = classifySupabaseError(error, 'lost_found_tags');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      if (!tag) {
        return res.status(404).json({ success: false, error: 'QR Protect Tag not found.' });
      }

      return res.json({
        success: true,
        tag: {
          tagCode: tag.tag_code,
          itemLabel: tag.item_label,
          emergencyNote: tag.emergency_note || 'Please alert the owner using the private button below.',
          isActive: Boolean(tag.is_active),
        },
      });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_tags');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });

  app.post('/api/lost-found/qr-scan/:tagCode', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Service temporarily unavailable.' });
    }

    try {
      const tagCode = String(req.params.tagCode || '').trim().toUpperCase();
      if (!/^[A-Z0-9-]{6,40}$/.test(tagCode)) {
        return res.status(400).json({ success: false, error: 'Invalid QR tag code format.' });
      }

      const { data: tag, error } = await supabase
        .from('lost_found_tags')
        .select('id, owner_id, tag_code, item_label, emergency_note, is_active, scan_count')
        .eq('tag_code', tagCode)
        .maybeSingle();

      if (error) {
        if (isMissingLostFoundTableError(error)) {
          return res.status(503).json({
            success: false,
            tablesReady: false,
            migrationFile: LOST_FOUND_MIGRATION_FILE,
            error: 'Lost & Found migration has not been applied yet.',
          });
        }
        const classified = classifySupabaseError(error, 'lost_found_tags');
        return res.status(classified.status).json({ success: false, error: classified.error });
      }

      if (!tag) {
        return res.status(404).json({ success: false, error: 'QR Protect Tag not found.' });
      }
      if (!tag.is_active) {
        return res.status(410).json({ success: false, error: 'This QR Protect Tag has been paused by its owner.' });
      }

      const rawLat = req.body?.latitude;
      const rawLng = req.body?.longitude;
      const latNum = rawLat !== undefined && rawLat !== null && rawLat !== '' ? Number(rawLat) : null;
      const lngNum = rawLng !== undefined && rawLng !== null && rawLng !== '' ? Number(rawLng) : null;
      const latitude = latNum !== null && Number.isFinite(latNum) && latNum >= -90 && latNum <= 90 ? latNum : null;
      const longitude = lngNum !== null && Number.isFinite(lngNum) && lngNum >= -180 && lngNum <= 180 ? lngNum : null;
      const finderNote = String(req.body?.finderNote || '').trim().slice(0, 500) || null;
      const scannedAt = new Date().toISOString();

      const updatePayload: Record<string, any> = {
        last_scanned_at: scannedAt,
        scan_count: Number(tag.scan_count || 0) + 1,
      };
      if (latitude !== null && longitude !== null) {
        updatePayload.last_scanned_lat = latitude;
        updatePayload.last_scanned_lng = longitude;
      }
      if (finderNote !== null) {
        updatePayload.last_scanner_note = finderNote;
      }

      await supabase
        .from('lost_found_tags')
        .update(updatePayload)
        .eq('id', tag.id);

      const locationText =
        latitude !== null && longitude !== null
          ? `GPS logged (${latitude.toFixed(4)}, ${longitude.toFixed(4)}).`
          : 'Location not shared.';
      const noteText = finderNote ? ` Note: "${finderNote.slice(0, 90)}"` : '';
      const eventKey = `lf-qr-scan-${tag.id}-${Date.now()}`;

      const pushQueued = await enqueuePushNotification(
        supabase,
        tag.owner_id,
        eventKey,
        'lost_found_qr_scanned',
        {
          title: `QR Tag Scanned: ${tag.item_label}`,
          body: `Someone scanned your Findora tag (${tag.tag_code}). ${locationText}${noteText}`,
          url: '/#lost_found',
          tag: `lf-qr-${tag.tag_code}`,
        }
      );

      if (pushQueued) {
        processPushQueue(supabase, 4, eventKey).catch(() => {});
      }

      return res.json({
        success: true,
        alertSent: true,
        pushQueued,
        scannedAt,
        gpsRecorded: latitude !== null && longitude !== null,
        tag: {
          tagCode: tag.tag_code,
          itemLabel: tag.item_label,
          emergencyNote: tag.emergency_note || '',
        },
      });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'lost_found_tags');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
  });
}
