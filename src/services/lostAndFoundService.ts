import { getSupabaseClient } from '../utils/supabaseClient';
import { sanitizeUserErrorMessage } from '../utils/safeErrorMessages';

export type LostFoundItemType = 'lost' | 'found';
export type LostFoundItemStatus = 'open' | 'matched' | 'verifying' | 'recovered' | 'closed';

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

export interface RouteLatLngPoint {
  lat: number;
  lng: number;
}

export interface LostFoundItem {
  id: string;
  reporterId: string;
  type: LostFoundItemType;
  status: LostFoundItemStatus;
  title: string;
  category: LostFoundCategory;
  description: string;
  images: string[];
  aiVisualTags: string[];
  aiEmbeddingSummary: string;
  district: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  routePolyline: RouteLatLngPoint[];
  incidentTime: string;
  rewardLkr: number;
  isUrgent: boolean;
  secretQuestion: string | null;
  hasSecretProof: boolean;
  blurSensitivePreview: boolean;
  createdAt: string;
  updatedAt: string;
  bestMatchScore: number;
  bestMatchItemId: string | null;
}

export interface LostFoundAiMatch {
  item: LostFoundItem;
  matchScore: number;
  distanceKm: number | null;
  sharedTags: string[];
  reason: string;
}

export interface LostFoundImageAnalysis {
  category: LostFoundCategory;
  title: string;
  description: string;
  aiVisualTags: string[];
  aiEmbeddingSummary: string;
  suggestedSecretQuestion: string;
}

export interface LostFoundClaimResult {
  unlocked: boolean;
  verificationScore: number;
  verificationNotes: string;
  claim: {
    id: string;
    itemId: string;
    claimantId: string;
    verificationScore: number;
    verificationNotes: string;
    status: 'pending' | 'verified' | 'rejected' | 'handed_over';
    handoverTxHash: string | null;
    heroXpAwarded: number;
    createdAt: string;
  };
  handoverCoordination: {
    finderName: string;
    contactNote: string;
    meetingArea: string;
    checklist: string[];
  } | null;
}

export interface LostFoundClaimRecord {
  id: string;
  itemId: string;
  claimantId: string;
  verificationScore: number;
  verificationNotes: string;
  status: 'pending' | 'verified' | 'rejected' | 'handed_over';
  handoverTxHash: string | null;
  heroXpAwarded: number;
  createdAt: string;
  role: 'claimant' | 'reporter';
}

export interface LostFoundQrTag {
  id: string;
  ownerId: string;
  tagCode: string;
  itemLabel: string;
  emergencyNote: string;
  isActive: boolean;
  lastScannedLat: number | null;
  lastScannedLng: number | null;
  lastScannedAt: string | null;
  lastScannerNote: string | null;
  scanCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicQrScanInfo {
  tagCode: string;
  itemLabel: string;
  emergencyNote: string;
  isActive: boolean;
}

export interface CreateLostFoundItemPayload {
  type: LostFoundItemType;
  title: string;
  category: LostFoundCategory;
  description: string;
  images: string[];
  aiVisualTags: string[];
  aiEmbeddingSummary: string;
  district: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  routePolyline: RouteLatLngPoint[];
  incidentTime?: string;
  rewardLkr?: number;
  isUrgent?: boolean;
  secretQuestion?: string;
  secretAnswer?: string;
  blurSensitivePreview?: boolean;
  contactHandle?: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const client = getSupabaseClient();
  const { data } = client ? await client.auth.getSession() : { data: { session: null } };
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function parseJsonSafe(res: Response): Promise<any> {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

export const LostAndFoundService = {
  async fetchItems(filters?: {
    type?: 'all' | LostFoundItemType;
    category?: string;
    district?: string;
    status?: string;
    hasReward?: boolean;
    q?: string;
    mine?: boolean;
  }): Promise<{ items: LostFoundItem[]; tablesReady: boolean; migrationFile?: string }> {
    const params = new URLSearchParams();
    if (filters?.type && filters.type !== 'all') params.set('type', filters.type);
    if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters?.district && filters.district !== 'all') params.set('district', filters.district);
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.hasReward) params.set('hasReward', 'true');
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    if (filters?.mine) params.set('mine', 'true');

    const headers = filters?.mine ? await getAuthHeaders() : {};
    const qs = params.toString();
    const res = await fetch(`/api/lost-found/items${qs ? `?${qs}` : ''}`, { headers });
    const data = await parseJsonSafe(res);
    if (!res.ok || data.success === false) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Unable to load Lost & Found radar items.'));
    }
    return {
      items: Array.isArray(data.items) ? data.items : [],
      tablesReady: data.tablesReady !== false,
      migrationFile: data.migrationFile,
    };
  },

  async fetchItemMatches(itemId: string): Promise<LostFoundAiMatch[]> {
    const res = await fetch(`/api/lost-found/items/${encodeURIComponent(itemId)}/matches`);
    const data = await parseJsonSafe(res);
    if (!res.ok || data.success === false) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Unable to load AI matches.'));
    }
    return Array.isArray(data.matches) ? data.matches : [];
  },

  async analyzeImage(input: {
    imageUrl?: string;
    imageBase64?: string;
    mimeType?: string;
    type: LostFoundItemType;
  }): Promise<LostFoundImageAnalysis> {
    const headers = {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    };
    const res = await fetch('/api/lost-found/analyze-image', {
      method: 'POST',
      headers,
      body: JSON.stringify(input),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success || !data.analysis) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'AI visual detection failed. Please enter details manually.'));
    }
    return data.analysis;
  },

  async createItem(payload: CreateLostFoundItemPayload): Promise<{
    item: LostFoundItem;
    aiMatches: LostFoundAiMatch[];
    notificationsQueued: number;
  }> {
    const headers = {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    };
    const res = await fetch('/api/lost-found/items', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success || !data.item) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Could not publish your Lost & Found report.'));
    }
    return {
      item: data.item,
      aiMatches: Array.isArray(data.aiMatches) ? data.aiMatches : [],
      notificationsQueued: Number(data.notificationsQueued || 0),
    };
  },

  async updateItemStatus(itemId: string, status: LostFoundItemStatus): Promise<LostFoundItem> {
    const headers = {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    };
    const res = await fetch(`/api/lost-found/items/${encodeURIComponent(itemId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success || !data.item) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Could not update listing status.'));
    }
    return data.item;
  },

  async submitClaim(itemId: string, submittedAnswer: string): Promise<LostFoundClaimResult> {
    const headers = {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    };
    const res = await fetch(`/api/lost-found/items/${encodeURIComponent(itemId)}/claim`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ submittedAnswer }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Could not verify your ownership answer.'));
    }
    return {
      unlocked: Boolean(data.unlocked),
      verificationScore: Number(data.verificationScore || 0),
      verificationNotes: String(data.verificationNotes || ''),
      claim: data.claim,
      handoverCoordination: data.handoverCoordination || null,
    };
  },

  async fetchClaims(): Promise<{ claims: LostFoundClaimRecord[]; tablesReady: boolean }> {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/lost-found/claims', { headers });
    const data = await parseJsonSafe(res);
    if (!res.ok || data.success === false) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Could not load ownership claims.'));
    }
    return {
      claims: Array.isArray(data.claims) ? data.claims : [],
      tablesReady: data.tablesReady !== false,
    };
  },

  async recordHandover(claimId: string, handoverTxHash?: string): Promise<{
    heroXpAwarded: number;
    handoverTxHash: string;
    network: string;
  }> {
    const headers = {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    };
    const res = await fetch(`/api/lost-found/claims/${encodeURIComponent(claimId)}/handover`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ handoverTxHash }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Could not record handover proof.'));
    }
    return {
      heroXpAwarded: Number(data.heroXpAwarded || 150),
      handoverTxHash: String(data.handoverTxHash || ''),
      network: String(data.network || 'cardano-preprod'),
    };
  },

  async fetchTags(): Promise<{ tags: LostFoundQrTag[]; tablesReady: boolean; migrationFile?: string }> {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/lost-found/tags', { headers });
    const data = await parseJsonSafe(res);
    if (!res.ok || data.success === false) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Unable to load your QR Protect Tags.'));
    }
    return {
      tags: Array.isArray(data.tags) ? data.tags : [],
      tablesReady: data.tablesReady !== false,
      migrationFile: data.migrationFile,
    };
  },

  async createTag(payload: { itemLabel: string; emergencyNote: string }): Promise<LostFoundQrTag> {
    const headers = {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    };
    const res = await fetch('/api/lost-found/tags', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success || !data.tag) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Could not create QR Protect Tag.'));
    }
    return data.tag;
  },

  async updateTag(tagId: string, updates: { itemLabel?: string; emergencyNote?: string; isActive?: boolean }): Promise<LostFoundQrTag> {
    const headers = {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    };
    const res = await fetch(`/api/lost-found/tags/${encodeURIComponent(tagId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(updates),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success || !data.tag) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Could not update QR Protect Tag.'));
    }
    return data.tag;
  },

  async deleteTag(tagId: string): Promise<void> {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/lost-found/tags/${encodeURIComponent(tagId)}`, {
      method: 'DELETE',
      headers,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Could not delete QR Protect Tag.'));
    }
  },

  async lookupPublicQrTag(tagCode: string): Promise<PublicQrScanInfo> {
    const res = await fetch(`/api/lost-found/qr-scan/${encodeURIComponent(tagCode)}`);
    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success || !data.tag) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'QR Protect Tag could not be found.'));
    }
    return data.tag;
  },

  async submitQrScanAlert(
    tagCode: string,
    payload: { latitude?: number | null; longitude?: number | null; finderNote?: string }
  ): Promise<{ alertSent: boolean; pushQueued: boolean; gpsRecorded: boolean; scannedAt: string }> {
    const res = await fetch(`/api/lost-found/qr-scan/${encodeURIComponent(tagCode)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Could not send alert to the tag owner.'));
    }
    return {
      alertSent: Boolean(data.alertSent),
      pushQueued: Boolean(data.pushQueued),
      gpsRecorded: Boolean(data.gpsRecorded),
      scannedAt: String(data.scannedAt || new Date().toISOString()),
    };
  },
};
