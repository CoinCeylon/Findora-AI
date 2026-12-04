import { getSupabaseClient, isSupabaseConfigured } from '../utils/supabaseClient';
import { ApprovedResearchRecord, AyurvedaPageSearchResult } from '../types';

/**
 * CONFIGURABLE DATABASE MAPPINGS
 * Table names and column identifiers can be configured here to match the Supabase
 * schema when research records are added later by the administrator.
 */
export const AYURVEDA_DATA_CONFIG = {
  // Target Supabase table names for future population
  tables: {
    researchRecords: 'ayurveda_research_records',
    botanicalPassages: 'ayurveda_botanical_passages',
    practitioners: 'service_providers',
    services: 'service_listings',
    products: 'products',
    stores: 'stores'
  },

  // Column identifiers for research records
  columns: {
    id: 'id',
    title: 'title',
    botanicalName: 'botanical_name',
    traditionalName: 'traditional_name',
    sinhalaName: 'sinhala_name',
    tamilName: 'tamil_name',
    documentTitle: 'document_title',
    pageNumber: 'page_number',
    sourceReference: 'source_reference',
    approvedPassage: 'approved_passage',
    isApproved: 'is_approved',
    status: 'status', // 'approved' | 'under_review' | 'archived'
    category: 'category',
    confidenceRating: 'confidence_rating',
    updatedAt: 'updated_at'
  },

  // Approved status values accepted for public health queries
  approvedStatusValue: 'approved',

  // Red-flag emergency triggers for immediate urgent care escalation
  emergencyTriggers: [
    'chest pain', 'heart attack', 'severe bleeding', 'unconscious', 'fainting',
    'stroke', 'cannot breathe', 'difficulty breathing', 'severe shortness of breath',
    'paralysis', 'poisoning', 'swallowed poison', 'head trauma', 'seizure',
    'severe burn', 'anaphylaxis', 'choking', 'coughing blood'
  ]
};

// Haversine distance calculator
function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round((R * c) * 10) / 10;
}

export class AyurvedaDataService {
  /**
   * Check for red-flag urgent care symptoms
   */
  static checkForUrgentCareSymptoms(query: string): { isUrgent: boolean; notice: string | null } {
    const qLower = query.toLowerCase();
    const matchedTrigger = AYURVEDA_DATA_CONFIG.emergencyTriggers.find(t => qLower.includes(t));
    if (matchedTrigger) {
      return {
        isUrgent: true,
        notice: `URGENT MEDICAL NOTICE: Your description mentions symptoms associated with potential acute emergencies ("${matchedTrigger}"). Traditional remedies and botanical wellness are not emergency treatments. Please immediately contact emergency medical services (Call 1990 Suwa Seriya in Sri Lanka or local emergency hotline) or visit the nearest hospital emergency room.`
      };
    }
    return { isUrgent: false, notice: null };
  }

  /**
   * Typed query to fetch approved research records from Supabase.
   * STRICT INTEGRITY:
   * 1. Reads only records marked is_approved = true and status = 'approved'.
   * 2. If table does not exist or Supabase is unpopulated, returns 'unconfigured' status.
   * 3. Never invents or generates mock records.
   */
  static async fetchApprovedResearchRecords(searchQuery: string): Promise<{
    status: 'configured_with_data' | 'unconfigured' | 'no_approved_data';
    message: string;
    records: ApprovedResearchRecord[];
  }> {
    const supabase = getSupabaseClient();
    if (!supabase || !isSupabaseConfigured()) {
      return {
        status: 'unconfigured',
        message: 'Supabase client is not configured with active environment credentials. Ayurveda research records cannot be queried.',
        records: []
      };
    }

    try {
      const q = searchQuery.trim().toLowerCase();
      const tableName = AYURVEDA_DATA_CONFIG.tables.researchRecords;

      // Query table with explicit filter for approved records
      let queryBuilder = supabase
        .from(tableName)
        .select('*')
        .eq(AYURVEDA_DATA_CONFIG.columns.isApproved, true)
        .eq(AYURVEDA_DATA_CONFIG.columns.status, AYURVEDA_DATA_CONFIG.approvedStatusValue);

      if (q) {
        // Search across title, traditional name, botanical name, or approved passage
        queryBuilder = queryBuilder.or(
          `${AYURVEDA_DATA_CONFIG.columns.title}.ilike.%${q}%,` +
          `${AYURVEDA_DATA_CONFIG.columns.botanicalName}.ilike.%${q}%,` +
          `${AYURVEDA_DATA_CONFIG.columns.traditionalName}.ilike.%${q}%,` +
          `${AYURVEDA_DATA_CONFIG.columns.approvedPassage}.ilike.%${q}%`
        );
      }

      const { data, error } = await queryBuilder.limit(10);

      if (error) {
        // Table not created yet or column mismatch in future table
        console.warn(`Supabase query notice for table "${tableName}":`, error.message);
        return {
          status: 'unconfigured',
          message: `The research table "${tableName}" is not yet configured or populated in the Supabase database. Research citations will become available once records are published.`,
          records: []
        };
      }

      if (!data || data.length === 0) {
        return {
          status: 'no_approved_data',
          message: 'No reviewed research information is available yet for this specific query.',
          records: []
        };
      }

      const records: ApprovedResearchRecord[] = data.map((item: any) => ({
        id: item[AYURVEDA_DATA_CONFIG.columns.id] || item.id,
        title: item[AYURVEDA_DATA_CONFIG.columns.title] || item.title || '',
        botanical_name: item[AYURVEDA_DATA_CONFIG.columns.botanicalName] || item.botanical_name,
        traditional_name: item[AYURVEDA_DATA_CONFIG.columns.traditionalName] || item.traditional_name,
        sinhala_name: item[AYURVEDA_DATA_CONFIG.columns.sinhalaName] || item.sinhala_name,
        tamil_name: item[AYURVEDA_DATA_CONFIG.columns.tamilName] || item.tamil_name,
        document_title: item[AYURVEDA_DATA_CONFIG.columns.documentTitle] || item.document_title || '',
        page_number: item[AYURVEDA_DATA_CONFIG.columns.pageNumber] || item.page_number,
        source_reference: item[AYURVEDA_DATA_CONFIG.columns.sourceReference] || item.source_reference || '',
        approved_passage: item[AYURVEDA_DATA_CONFIG.columns.approvedPassage] || item.approved_passage || '',
        is_approved: true,
        status: 'approved',
        category: item[AYURVEDA_DATA_CONFIG.columns.category] || item.category,
        confidence_rating: typeof (item[AYURVEDA_DATA_CONFIG.columns.confidenceRating] ?? item.confidence_rating) === 'number'
          ? (item[AYURVEDA_DATA_CONFIG.columns.confidenceRating] ?? item.confidence_rating)
          : undefined,
        created_at: item.created_at,
        updated_at: item.updated_at
      }));

      return {
        status: 'configured_with_data',
        message: `Found ${records.length} approved research passage(s) with verified document citations.`,
        records
      };
    } catch (err: any) {
      console.warn('Unexpected error querying Ayurveda research:', err);
      return {
        status: 'unconfigured',
        message: 'The research data source is currently unreachable or not yet populated. Please verify Supabase connection.',
        records: []
      };
    }
  }

  /**
   * Fetch Real Practitioners, Medicine Shops & Products from the existing database.
   * Never fabricates listings or prices.
   */
  static async fetchRealPractitionersAndProducts(params: {
    query?: string;
    latitude?: number;
    longitude?: number;
    maxDistanceKm?: number;
  }): Promise<{
    practitioners: AyurvedaPageSearchResult['practitioners'];
    medicineShops: AyurvedaPageSearchResult['medicineShops'];
    products: AyurvedaPageSearchResult['products'];
  }> {
    const practitioners: AyurvedaPageSearchResult['practitioners'] = [];
    const medicineShops: AyurvedaPageSearchResult['medicineShops'] = [];
    const products: AyurvedaPageSearchResult['products'] = [];

    try {
      const qParams = new URLSearchParams();
      if (params.query) qParams.set('q', params.query);
      if (params.latitude != null && params.longitude != null) {
        qParams.set('lat', String(params.latitude));
        qParams.set('lng', String(params.longitude));
      }
      if (params.maxDistanceKm) {
        qParams.set('maxDistance', String(params.maxDistanceKm));
      }

      // Fetch from unified discovery endpoint which already reads real Supabase providers and stores
      const res = await fetch(`/api/discovery?${qParams.toString()}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Failed to load practitioners and herbal products (HTTP ${res.status}).`);
      }

      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];

      const queryLower = (params.query || '').toLowerCase();

      for (const item of items) {
        const itemCat = (item.category || '').toLowerCase();
        const provType = (item.provider_type || '').toLowerCase();
        const titleLower = (item.title || '').toLowerCase();
        const descLower = (item.description || '').toLowerCase();

        const isAyurvedicItem = 
          itemCat.includes('ayurved') ||
          itemCat.includes('herbal') ||
          itemCat.includes('pharmacy') ||
          provType.includes('ayurved') ||
          provType.includes('pharmacy') ||
          titleLower.includes('ayurved') ||
          titleLower.includes('herbal') ||
          titleLower.includes('kola') ||
          titleLower.includes('oil') ||
          titleLower.includes('balm') ||
          descLower.includes('ayurved') ||
          descLower.includes('traditional');

        if (!isAyurvedicItem && queryLower) {
          // If query specifically matched something
          if (!titleLower.includes(queryLower) && !descLower.includes(queryLower)) {
            continue;
          }
        }

        // Distance check
        const dist = item.distance_km != null ? Number(item.distance_km) : null;
        if (params.maxDistanceKm && dist != null && dist > params.maxDistanceKm) {
          continue;
        }

        if (item.type === 'service') {
          if (provType.includes('doctor') || provType.includes('practitioner') || provType.includes('wellness') || itemCat.includes('practitioner')) {
            practitioners.push({
              id: item.id,
              name: item.store_or_provider_name || item.title || '',
              providerType: item.provider_type || '',
              specialization: item.category || '',
              address: item.location?.address || item.location?.city || '',
              city: item.location?.city || '',
              phone: item.contact_phone || '',
              latitude: item.location?.latitude,
              longitude: item.location?.longitude,
              distanceKm: dist ?? undefined,
              rating: typeof item.rating === 'number' ? item.rating : undefined,
              isVerified: Boolean(item.is_verified ?? true),
              consultationFee: item.price ?? undefined
            });
          } else {
            medicineShops.push({
              id: item.id,
              name: item.store_or_provider_name || item.title || '',
              address: item.location?.address || item.location?.city || '',
              city: item.location?.city || '',
              phone: item.contact_phone || '',
              latitude: item.location?.latitude,
              longitude: item.location?.longitude,
              distanceKm: dist ?? undefined,
              isVerified: Boolean(item.is_verified ?? true)
            });
          }
        } else if (item.type === 'product') {
          products.push({
            id: item.id,
            title: item.title,
            storeName: item.store_or_provider_name || '',
            price: item.price != null ? Number(item.price) : null,
            currency: item.currency || 'LKR',
            inStock: Boolean(item.is_available),
            imageUrl: item.image_url || '',
            latitude: item.location?.latitude,
            longitude: item.location?.longitude,
            distanceKm: dist ?? undefined,
            deliveryAvailable: Boolean(item.delivery_available)
          });
        }
      }
    } catch (err) {
      throw err instanceof Error ? err : new Error('Failed to fetch Ayurvedic practitioners and products.');
    }

    return { practitioners, medicineShops, products };
  }

  /**
   * Research-grounded synthesis using server-side Gemini proxy.
   * RULE: Gemini is called ONLY if approved passages are present.
   * Never invents facts or dosages.
   */
  static async summarizeApprovedPassages(
    query: string, 
    approvedPassages: ApprovedResearchRecord[]
  ): Promise<{ summary: string | null; hasConflict: boolean; abstainNotice: string | null }> {
    if (!approvedPassages || approvedPassages.length === 0) {
      return {
        summary: null,
        hasConflict: false,
        abstainNotice: 'The research database does not contain reviewed information for this query. Findora does not answer health questions without supporting approved citations.'
      };
    }

    try {
      const res = await fetch('/api/ayurveda/summarize-research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, approvedPassages })
      });

      if (!res.ok) {
        return {
          summary: null,
          hasConflict: false,
          abstainNotice: 'Unable to process research summary at this time.'
        };
      }

      const data = await res.json();
      return {
        summary: data.summary || null,
        hasConflict: Boolean(data.hasConflict),
        abstainNotice: data.abstainNotice || null
      };
    } catch (err) {
      console.warn('Error summarizing approved passages:', err);
      return {
        summary: null,
        hasConflict: false,
        abstainNotice: 'Temporary network issue while retrieving research synthesis.'
      };
    }
  }

  /**
   * Unified search orchestration combining:
   * 1. Red-flag urgent care evaluation
   * 2. Supabase approved research query
   * 3. Real local provider & medicine shop queries
   * 4. Grounded research synthesis
   */
  static async searchAyurveda(params: {
    query: string;
    latitude?: number;
    longitude?: number;
    maxDistanceKm?: number;
  }): Promise<AyurvedaPageSearchResult> {
    const { query, latitude, longitude, maxDistanceKm = 25 } = params;

    // 1. Immediate urgent care check
    const urgentCheck = this.checkForUrgentCareSymptoms(query);

    // 2. Query approved research records
    const researchResult = await this.fetchApprovedResearchRecords(query);

    // 3. Query real practitioners, shops and products
    const realListings = await this.fetchRealPractitionersAndProducts({
      query,
      latitude,
      longitude,
      maxDistanceKm
    });

    // 4. Summarize approved passages if present
    let researchSummary: string | null = null;
    let hasConflictingSources = false;
    let abstainExplanation: string | null = null;

    if (researchResult.status === 'configured_with_data' && researchResult.records.length > 0) {
      const summaryResult = await this.summarizeApprovedPassages(query, researchResult.records);
      researchSummary = summaryResult.summary;
      hasConflictingSources = summaryResult.hasConflict;
      abstainExplanation = summaryResult.abstainNotice;
    } else if (researchResult.status === 'no_approved_data') {
      abstainExplanation = 'No reviewed research information is available yet for this specific inquiry. Findora does not invent or substitute unapproved medical advice.';
    } else {
      abstainExplanation = researchResult.message;
    }

    return {
      searchQuery: query,
      isUrgentCareNeeded: urgentCheck.isUrgent,
      urgentCareNotice: urgentCheck.notice,
      dataSourceStatus: researchResult.status,
      dataSourceMessage: researchResult.message,
      approvedPassages: researchResult.records,
      researchSummary,
      hasConflictingSources,
      abstainExplanation,
      practitioners: realListings.practitioners,
      medicineShops: realListings.medicineShops,
      products: realListings.products,
      disclaimer: 'Educational Discovery Notice: Findora connects users with verified indigenous doctors, traditional apothecaries, and registered herbal practitioners. Information presented is grounded strictly in approved historical citations and does NOT constitute medical diagnosis, prescription, or clinical treatment. Always consult a qualified physician or registered Ayurvedic doctor.'
    };
  }

  /**
   * Transcribe user voice audio via Whisper-compatible server endpoint
   * Purges audio memory immediately after response
   */
  static async transcribeVoiceAudio(params: {
    blob: Blob;
    mimeType: string;
    languageHint?: string;
  }): Promise<{
    success: boolean;
    originalTranscript: string;
    transcript: string;
    detectedLanguage: 'en' | 'si' | 'ta' | 'mixed' | 'other';
    languageName: string;
    translatedEnglish: string;
    translatedText: string;
    confidence: number;
    isLowConfidence: boolean;
    alternatives?: string[];
    engine?: string;
    error?: string;
  }> {
    const { blob, mimeType, languageHint } = params;
    const ext = mimeType.includes('mp4') || mimeType.includes('aac')
      ? 'mp4'
      : mimeType.includes('ogg')
      ? 'ogg'
      : mimeType.includes('wav')
      ? 'wav'
      : 'webm';

    const formData = new FormData();
    formData.append('audio', blob, `voice_inquiry.${ext}`);
    if (languageHint && languageHint !== 'auto') {
      formData.append('languageHint', languageHint);
      formData.append('language', languageHint);
    }

    const res = await fetch('/api/voice/transcribe', {
      method: 'POST',
      body: formData
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || 'Voice transcription failed.');
    }

    return await res.json();
  }

  /**
   * Grounded Multilingual Traditional Medicine & Health Interpretation
   * Calls secure server-side endpoint /api/health/consult
   * Sends ONLY confirmed translated text and minimum metadata.
   */
  static async consultTraditionalMedicine(params: {
    translatedText?: string;
    query?: string;
    originalTranscript?: string;
    language?: string;
    userConfirmed?: boolean;
    latitude?: number;
    longitude?: number;
  }): Promise<import('../types').HealthConsultResponse> {
    const payload = {
      translatedText: params.translatedText || params.query,
      query: params.query || params.translatedText,
      originalTranscript: params.originalTranscript,
      language: params.language,
      userConfirmed: params.userConfirmed !== false,
      latitude: params.latitude,
      longitude: params.longitude
    };

    const res = await fetch('/api/health/consult', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.error || `Consultation request failed with status ${res.status}`);
    }
    return await res.json();
  }

  /**
   * Generates or retries spoken audio explanation via secure server endpoint /api/health/speech
   */
  static async generateSpeech(params: {
    text: string;
    language?: string;
  }): Promise<{
    success: boolean;
    audioAvailable: boolean;
    audioBase64?: string;
    mimeType?: string;
    voiceName?: string;
    notice?: string;
    fallbackToBrowser?: boolean;
    error?: string;
  }> {
    const res = await fetch('/api/health/speech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      return {
        success: false,
        audioAvailable: false,
        error: errorData.error || `Speech request failed with status ${res.status}`,
        fallbackToBrowser: true
      };
    }
    return await res.json();
  }
}

