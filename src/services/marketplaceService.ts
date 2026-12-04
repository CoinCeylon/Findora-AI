/**
 * Findora AI: Services & Unified Marketplace Service
 * Interacts with backend API and Supabase for provider registration,
 * service listings, unified discovery, voice search, and hybrid AI orchestration.
 */
import { 
  ServiceProvider, 
  ServiceListing, 
  UnifiedDiscoveryItem, 
  VoiceSearchResult, 
  VoiceTranscriptionResult,
  AyurvedicSearchResult, 
  TripPlanResult,
  AiJobRecord,
  TaxonomyCategory,
  CategorySuggestion,
  JobPosting,
  JobApplication,
  JobSeekerProfile,
  EducationClass,
  EducationEnrollment,
  DiscoveryFilterType,
  ListingReview,
  ReviewSummary,
  ReviewListingType,
  BeautyServicePackage,
  SalonServicePackage,
  SalonStaffMember
} from '../types';
import { getSupabaseClient } from '../utils/supabaseClient';
import { AIOrchestrator } from './aiOrchestrator';
import {
  sanitizeUserErrorMessage,
  sanitizeSectionErrors,
  PortalSectionErrors,
  FRIENDLY_LISTINGS_ERROR,
  FRIENDLY_SERVICE_UNAVAILABLE_ERROR
} from '../utils/safeErrorMessages';

const getAuthHeaders = async (headers: Record<string, string> = {}) => {
  const client = getSupabaseClient();
  const { data } = client ? await client.auth.getSession() : { data: { session: null } };
  return { 
    ...headers, 
    ...(data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {}) 
  };
};

export class MarketplaceService {
  /**
   * Fetch approved service providers, optionally filtered by type and location
   */
  static async fetchProviders(providerType?: string, city?: string): Promise<ServiceProvider[]> {
    const params = new URLSearchParams();
    if (providerType && providerType !== 'all') params.set('type', providerType);
    if (city) params.set('city', city);

    const res = await fetch(`/api/providers?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(sanitizeUserErrorMessage(err.error, FRIENDLY_LISTINGS_ERROR));
    }
    const data = await res.json();
    return Array.isArray(data.providers) ? data.providers : [];
  }

  /**
   * Fetch service listings with optional category, price, and distance filters
   */
  static async fetchServices(filters: {
    category?: string;
    query?: string;
    lat?: number;
    lng?: number;
    maxDistanceKm?: number;
    minPrice?: number;
    maxPrice?: number;
  } = {}): Promise<ServiceListing[]> {
    const params = new URLSearchParams();
    if (filters.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters.query) params.set('q', filters.query);
    if (filters.lat !== undefined && filters.lng !== undefined) {
      params.set('lat', String(filters.lat));
      params.set('lng', String(filters.lng));
    }
    if (filters.maxDistanceKm) params.set('maxDistance', String(filters.maxDistanceKm));
    if (filters.minPrice !== undefined) params.set('minPrice', String(filters.minPrice));
    if (filters.maxPrice !== undefined) params.set('maxPrice', String(filters.maxPrice));

    const res = await fetch(`/api/services?${params.toString()}`, { cache: 'no-store' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(sanitizeUserErrorMessage(err.error, FRIENDLY_LISTINGS_ERROR));
    }
    const data = await res.json();
    return Array.isArray(data.services) ? data.services : [];
  }

  /**
   * Fetch single service listing + provider details by ID
   */
  static async fetchServiceById(
    serviceId: string,
    coords?: { lat?: number; lng?: number }
  ): Promise<{
    service: ServiceListing;
    provider: ServiceProvider | null;
    portfolio: any[];
    tradeDetails: any | null;
    beautyPackages: BeautyServicePackage[];
    salonPackages: SalonServicePackage[];
    salonStaff: Array<Pick<SalonStaffMember, 'id' | 'name' | 'roleTitle' | 'specialties' | 'isActive'>>;
  }> {
    const params = new URLSearchParams();
    if (coords?.lat !== undefined && coords?.lng !== undefined) {
      params.set('lat', String(coords.lat));
      params.set('lng', String(coords.lng));
    }
    const qs = params.toString();
    const res = await fetch(`/api/services/${encodeURIComponent(serviceId)}${qs ? `?${qs}` : ''}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.service) {
      throw new Error(sanitizeUserErrorMessage(data.error, FRIENDLY_LISTINGS_ERROR));
    }
    return {
      service: data.service,
      provider: data.provider || data.service.provider || null,
      portfolio: Array.isArray(data.portfolio) ? data.portfolio : [],
      tradeDetails: data.tradeDetails || null,
      beautyPackages: Array.isArray(data.beautyPackages) ? data.beautyPackages : [],
      salonPackages: Array.isArray(data.salonPackages) ? data.salonPackages : [],
      salonStaff: Array.isArray(data.salonStaff) ? data.salonStaff : []
    };
  }

  /**
   * Fetch reviews & summary for a product or service
   */
  static async fetchReviews(
    listingType: ReviewListingType,
    listingId: string
  ): Promise<{ reviews: ListingReview[]; summary: ReviewSummary }> {
    const params = new URLSearchParams({
      listingType,
      listingId
    });
    const res = await fetch(`/api/reviews?${params.toString()}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || `Failed to load reviews (${res.status})`);
    }
    return {
      reviews: Array.isArray(data.reviews) ? data.reviews : [],
      summary: data.summary || {
        averageRating: null,
        reviewCount: 0,
        breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
      }
    };
  }

  /**
   * Submit a new review (authenticated user derived on server from Bearer JWT)
   */
  static async createReview(payload: {
    listingType: ReviewListingType;
    listingId: string;
    rating: number;
    title?: string;
    comment: string;
  }): Promise<{ review: ListingReview; summary: ReviewSummary }> {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/reviews', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.review) {
      throw new Error(data.error || `Failed to submit review (${res.status})`);
    }
    return {
      review: data.review,
      summary: data.summary
    };
  }

  /**
   * Update an existing review owned by the signed-in user
   */
  static async updateReview(
    reviewId: string,
    payload: { rating: number; title?: string; comment: string }
  ): Promise<{ review: ListingReview; summary: ReviewSummary }> {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/reviews/${encodeURIComponent(reviewId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.review) {
      throw new Error(data.error || `Failed to update review (${res.status})`);
    }
    return {
      review: data.review,
      summary: data.summary
    };
  }

  /**
   * Delete a review owned by the signed-in user
   */
  static async deleteReview(reviewId: string): Promise<{ deletedId: string; summary: ReviewSummary }> {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/reviews/${encodeURIComponent(reviewId)}`, {
      method: 'DELETE',
      headers
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || `Failed to delete review (${res.status})`);
    }
    return {
      deletedId: data.deletedId || reviewId,
      summary: data.summary
    };
  }

  /**
   * Unified discovery combining retail products and local services
   */
  static async fetchUnifiedDiscovery(params: {
    query?: string;
    category?: string;
    type?: DiscoveryFilterType;
    lat?: number;
    lng?: number;
    maxDistanceKm?: number;
  } = {}): Promise<UnifiedDiscoveryItem[]> {
    const qParams = new URLSearchParams();
    if (params.query) qParams.set('q', params.query);
    if (params.category && params.category !== 'all') qParams.set('category', params.category);
    if (params.type && params.type !== 'all') qParams.set('type', params.type);
    if (params.lat !== undefined && params.lng !== undefined) {
      qParams.set('lat', String(params.lat));
      qParams.set('lng', String(params.lng));
    }
    if (params.maxDistanceKm) qParams.set('maxDistance', String(params.maxDistanceKm));

    const res = await fetch(`/api/discovery?${qParams.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(sanitizeUserErrorMessage(err.error, FRIENDLY_LISTINGS_ERROR));
    }
    const data = await res.json();
    return Array.isArray(data.items) ? data.items : [];
  }

  /**
   * Register or update a service provider profile
   */
  static async saveProvider(provider: Partial<ServiceProvider>): Promise<{ success: boolean; provider?: ServiceProvider; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/providers', {
        method: 'POST',
        headers,
        body: JSON.stringify(provider)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(sanitizeUserErrorMessage(data.error, 'Failed to save provider profile. Please try again.'));
      }
      return { success: true, provider: data.provider };
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Save authenticated provider station profile & domain details via provider-portal
   */
  static async saveMyProviderProfile(provider: Record<string, any>): Promise<{ success: boolean; provider?: ServiceProvider; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/provider-portal/my-provider', {
        method: 'POST',
        headers,
        body: JSON.stringify(provider)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(sanitizeUserErrorMessage(data.error, 'Failed to save provider profile. Please try again.'));
      }
      return { success: true, provider: data.provider };
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Save specialized domain details (mechanic, guide, ayurvedic, pharmacy, hospitality, trades, salon, delivery)
   */
  static async saveProviderDomainDetails(
    providerId: string | undefined,
    domainDetails: Record<string, any>
  ): Promise<{ success: boolean; domainDetails?: Record<string, any>; provider?: ServiceProvider; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/provider-portal/domain-details', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ providerId, domainDetails })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(sanitizeUserErrorMessage(data.error, 'Failed to save settings. Please try again.'));
      }
      return { success: true, domainDetails: data.domainDetails, provider: data.provider };
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Toggle dispatch availability for Delivery & Courier Logistics providers
   */
  static async toggleDeliveryOnline(isOnline: boolean): Promise<{ success: boolean; isOnline?: boolean; provider?: ServiceProvider; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/provider-portal/toggle-online', {
        method: 'POST',
        headers,
        body: JSON.stringify({ isOnline })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(sanitizeUserErrorMessage(data.error, 'Failed to update availability. Please try again.'));
      }
      return { success: true, isOnline: Boolean(data.isOnline), provider: data.provider };
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Update an existing service listing owned by the signed-in provider
   */
  static async updateServiceListing(
    id: string,
    listing: Partial<ServiceListing>
  ): Promise<{ success: boolean; listing?: ServiceListing; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/provider-portal/listings/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(listing)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(sanitizeUserErrorMessage(data.error, 'Failed to update service listing. Please try again.'));
      }
      return { success: true, listing: data.service || data.listing };
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Create or update a service listing
   */
  static async saveServiceListing(listing: Partial<ServiceListing>): Promise<{ success: boolean; listing?: ServiceListing; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/services', {
        method: 'POST',
        headers,
        body: JSON.stringify(listing)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(sanitizeUserErrorMessage(data.error, 'Failed to save service listing. Please try again.'));
      }
      return { success: true, listing: data.service || data.listing };
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Delete a service listing
   */
  static async deleteServiceListing(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/services/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(sanitizeUserErrorMessage(data.error, 'Failed to delete service listing. Please try again.'));
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Transcribe recorded audio with server-side Gemini 2.5 Flash
   * Supports English, Sinhala (සිංහල), Tamil (தமிழ்), and mixed speech.
   */
  static async transcribeAudio(
    audioBlob: Blob,
    languageHint?: string
  ): Promise<VoiceTranscriptionResult> {
    const res = await AIOrchestrator.transcribeAudio<any>(audioBlob, languageHint, {
      timeoutMs: 45_000,
      fallbackError: 'Voice transcription failed. Please try again.'
    });

    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Voice transcription failed. Please try again.');
    }

    const data = res.data;
    return {
      success: Boolean(data.success),
      transcript: data.transcript || '',
      detectedLanguage: data.detectedLanguage || 'en',
      languageName: data.languageName || 'English',
      translatedEnglish: data.translatedEnglish,
      confidence: typeof data.confidence === 'number' ? data.confidence : 0,
      isLowConfidence: Boolean(data.isLowConfidence || (typeof data.confidence === 'number' && data.confidence < 0.75)),
      alternatives: Array.isArray(data.alternatives) ? data.alternatives : [],
      costTier: data.costTier || 'gemini-2.5-flash',
      error: data.error
    };
  }

  /**
   * Execute voice search with user-confirmed transcript text, category context, and consented location
   */
  static async executeVoiceSearchWithTranscript(
    transcript: string,
    options: {
      language?: string;
      location?: { latitude?: number; longitude?: number; city?: string };
      radiusKm?: number;
      categoryContext?: {
        selectedCategory?: string;
        categoryGroup?: string;
        categoryLabel?: string;
        serviceCategoryKey?: string;
      };
    } = {}
  ): Promise<VoiceSearchResult> {
    const res = await AIOrchestrator.voiceSearch<any>(
      {
        transcript,
        language: options.language || 'en',
        lat: options.location?.latitude,
        lng: options.location?.longitude,
        radius_km: options.radiusKm || 15,
        selectedCategory: options.categoryContext?.selectedCategory,
        categoryGroup: options.categoryContext?.categoryGroup,
        categoryLabel: options.categoryContext?.categoryLabel,
        serviceCategoryKey: options.categoryContext?.serviceCategoryKey
      },
      {
        timeoutMs: 45_000,
        fallbackError: FRIENDLY_LISTINGS_ERROR
      }
    );

    if (!res.ok || !res.data) {
      throw new Error(res.error || FRIENDLY_LISTINGS_ERROR);
    }
    const data = res.data;
    const matchedProducts = Array.isArray(data.matched_products) ? data.matched_products : [];
    const matchedServices = Array.isArray(data.matched_services) ? data.matched_services : [];
    const matchedEducation = Array.isArray(data.matched_education_classes) ? data.matched_education_classes : [];

    const isEducationIntent = data.intent?.primary_intent === 'education_search' || options.categoryContext?.categoryGroup === 'education';
    const isServiceIntent = data.intent?.primary_intent === 'service_search';

    const mappedEducation: UnifiedDiscoveryItem[] = matchedEducation.map((cls: any) => ({
      id: cls.id,
      type: 'education' as const,
      title: cls.title,
      category: cls.level ? `${cls.level} · ${cls.subject}` : 'Education & Classes',
      displayCategory: cls.level ? `${cls.level} Exam Preparation` : 'Education',
      description: cls.description || '',
      price: Number(cls.fee || 0),
      currency: cls.currency || 'LKR',
      priceFormatted: `LKR ${Number(cls.fee || 0).toLocaleString()} / ${cls.fee_period || 'monthly'}`,
      providerId: cls.provider_user_id || cls.provider_id || '',
      providerName: cls.teacher_name || cls.institution_name || '',
      providerPhone: cls.contact_phone || '',
      distanceFormatted: cls.city || '',
      matchConfidence: typeof cls.match_confidence === 'number' ? cls.match_confidence : 0,
      education: {
        id: cls.original_id || cls.id,
        category_id: cls.category_id || '',
        title: cls.title,
        subject: cls.subject,
        level: cls.level,
        teacher_name: cls.teacher_name,
        institution_name: cls.institution_name,
        fee: Number(cls.fee || 0),
        fee_period: cls.fee_period || 'monthly',
        currency: cls.currency || 'LKR',
        city: cls.city || '',
        district: cls.district || '',
        format: cls.format || 'hybrid',
        schedule: cls.schedule || '',
        syllabus: cls.syllabus || '',
        description: cls.description || '',
        contact_email: cls.contact_email || '',
        contact_phone: cls.contact_phone || '',
        is_active: true
      }
    }));

    const mappedProducts: UnifiedDiscoveryItem[] = matchedProducts.map((prod: any) => ({
      id: prod.id,
      type: 'product' as const,
      title: prod.title,
      category: prod.category || 'Retail',
      displayCategory: prod.category || 'Retail',
      description: prod.description || '',
      price: Number(prod.price || 0),
      currency: prod.currency || 'LKR',
      priceFormatted: `LKR ${Number(prod.price || 0).toLocaleString()}`,
      storeId: prod.store_id,
      storeName: prod.store_name,
      distanceKm: prod.distance_km,
      distanceFormatted: prod.distance_km != null ? `${prod.distance_km.toFixed(1)} km` : (prod.store_city || ''),
      imageUrl: prod.image_url,
      matchConfidence: typeof prod.match_confidence === 'number' ? prod.match_confidence : 0
    }));

    const mappedServices: UnifiedDiscoveryItem[] = matchedServices.map((srv: any) => {
      const numericPrice = Number(srv.price || 0);
      const currency = srv.currency || 'LKR';
      const pricingType = srv.pricing_type || 'fixed';
      const priceFormatted = numericPrice > 0
        ? `${currency} ${numericPrice.toLocaleString()} (${pricingType})`
        : 'Custom Quote';

      return {
        id: srv.id,
        type: 'service' as const,
        title: srv.title,
        category: srv.category || 'Service',
        displayCategory: srv.category || 'Service',
        description: srv.description || '',
        price: numericPrice,
        currency,
        priceFormatted,
        providerId: srv.provider_id,
        providerName: srv.provider_name,
        providerPhone: srv.provider_phone,
        distanceKm: srv.distance_km,
        distanceFormatted: srv.distance_km != null ? `${srv.distance_km.toFixed(1)} km` : (srv.provider_city || ''),
        imageUrl: srv.image_url,
        matchConfidence: typeof srv.match_confidence === 'number' ? srv.match_confidence : 0
      };
    });

    let matchedItems: UnifiedDiscoveryItem[] = [];
    if (isEducationIntent) {
      matchedItems = [...mappedEducation, ...mappedServices, ...mappedProducts];
    } else if (isServiceIntent) {
      matchedItems = [...mappedServices, ...mappedEducation, ...mappedProducts];
    } else {
      matchedItems = [...mappedProducts, ...mappedServices, ...mappedEducation];
    }

    const intentType = (data.intent?.primary_intent as any) || (isEducationIntent ? 'education_search' : (matchedServices.length > matchedProducts.length ? 'service_search' : 'product_search'));
    const confidence = typeof data.intent?.confidence === 'number' ? data.intent.confidence : 0;

    return {
      rawTranscript: data.transcript || transcript,
      detectedLanguage: data.language || options.language || 'en',
      translatedEnglish: data.translated_english,
      confidenceScore: confidence,
      confidenceTier: confidence >= 0.85 ? 'high' : (confidence >= 0.70 ? 'medium' : 'low'),
      extractedKeywords: Array.isArray(data.extracted_keywords) ? data.extracted_keywords : (data.intent?.search_keywords || []),
      detectedCategory: data.intent?.target_category || undefined,
      queryIntent: intentType,
      matchedItems,
      matchedEducationClasses: matchedEducation,
      categoryContext: options.categoryContext,
      costTier: data.cost_tier || 'gemini-2.5-flash'
    };
  }

  /**
   * Execute voice search with audio data (legacy single-step helper)
   */
  static async executeVoiceSearch(
    audioBlob: Blob, 
    customerLocation?: { latitude?: number; longitude?: number; city?: string }
  ): Promise<VoiceSearchResult> {
    // 1. First transcribe via Gemini speech-to-text
    const transcription = await this.transcribeAudio(audioBlob);
    if (!transcription.transcript) {
      throw new Error('No speech recognized in recording. Please speak clearly into your microphone.');
    }

    // 2. Search using the transcribed text
    const searchRes = await this.executeVoiceSearchWithTranscript(transcription.transcript, {
      language: transcription.detectedLanguage,
      location: customerLocation
    });

    searchRes.translatedEnglish = transcription.translatedEnglish;
    return searchRes;
  }


  /**
   * Execute Ayurvedic & Traditional Medicine search with clinical safeguards
   */
  static async executeAyurvedicSearch(
    query: string,
    customerLocation?: { latitude?: number; longitude?: number; city?: string },
    preferredLanguage?: string
  ): Promise<AyurvedicSearchResult> {
    const res = await fetch('/api/search/ayurvedic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query,
        lat: customerLocation?.latitude,
        lng: customerLocation?.longitude,
        location: customerLocation,
        language: preferredLanguage || 'en'
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(sanitizeUserErrorMessage(err.error, FRIENDLY_LISTINGS_ERROR));
    }

    const data = await res.json();
    return data.result || data;
  }

  /**
   * Generate Grounded Trip Plan using real providers & route distance
   */
  static async generateTripPlan(params: {
    destination: string;
    destinationCoords?: { lat: number; lng: number };
    startingLocation?: { address?: string; latitude?: number; longitude?: number; city?: string };
    durationDays: number;
    travelerType?: string;
    budget?: number | null;
    currency?: string;
    travelers?: number;
    interests?: string[];
    transportPreference?: string;
    customerLocation?: { latitude?: number; longitude?: number; city?: string };
  }): Promise<any> {
    const res = await fetch('/api/trips/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        destination: params.destination,
        destinationCoords: params.destinationCoords,
        startingLocation: params.startingLocation || params.customerLocation,
        durationDays: params.durationDays,
        days: params.durationDays,
        budget: params.budget,
        currency: params.currency || 'LKR',
        travelers: params.travelers || 2,
        interests: params.interests,
        transportPreference: params.transportPreference,
        lat: params.customerLocation?.latitude,
        lng: params.customerLocation?.longitude
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Trip planning failed (${res.status})`);
    }

    const data = await res.json();
    return data.itinerary || data.result || data;
  }

  /**
   * Hybrid Voice Transcription and Semantic Parsing for Trip Instructions
   * Supports audio blobs and text transcripts in English, Sinhala, Tamil, and Thanglish
   */
  static async parseTripVoicePrompt(input: {
    audioBlob?: Blob;
    transcript?: string;
    language?: string;
    translatedEnglish?: string;
  }): Promise<{
    success: boolean;
    rawTranscript: string;
    detectedLanguage: string;
    translatedEnglish?: string;
    parsed: {
      destination: string;
      startingLocation: string;
      durationDays: number;
      budget: number;
      currency: string;
      travelers: number;
      interests: string[];
      transportPreference: string;
    };
  }> {
    if (input.audioBlob) {
      const formData = new FormData();
      formData.append('audio', input.audioBlob, 'trip-voice-instruction.webm');
      if (input.language) formData.append('language', input.language);
      if (input.translatedEnglish) formData.append('translated_english', input.translatedEnglish);

      const res = await fetch('/api/trips/voice-prompt', {
        method: 'POST',
        body: formData
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to process voice instruction');
      }
      return await res.json();
    } else {
      const res = await fetch('/api/trips/voice-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: input.transcript || '',
          language: input.language || 'en',
          translated_english: input.translatedEnglish
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to process voice instruction');
      }
      return await res.json();
    }
  }

  /**
   * Poll asynchronous background AI processing job
   */
  static async getAiJobStatus(jobId: string): Promise<AiJobRecord> {
    const res = await fetch(`/api/ai/jobs/${encodeURIComponent(jobId)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to fetch job status (${res.status})`);
    }
    const data = await res.json();
    return data.job;
  }

  /**
   * Cancel an in-progress background job
   */
  static async cancelAiJob(jobId: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/ai/jobs/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' });
      const data = await res.json();
      return Boolean(data.success);
    } catch {
      return false;
    }
  }

  /**
   * Fetch current provider profile, listings, and bookings
   */
  static async fetchMyProvider(userId?: string, providerId?: string): Promise<{
    success: boolean;
    provider?: ServiceProvider;
    listings?: ServiceListing[];
    bookings?: any[];
    stats?: any;
    sectionErrors?: PortalSectionErrors;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const params = new URLSearchParams();
      if (userId) params.set('userId', userId);
      if (providerId) params.set('providerId', providerId);

      const res = await fetch(`/api/provider-portal/my-provider?${params.toString()}`, {
        headers,
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      const sectionErrors = sanitizeSectionErrors(data?.sectionErrors);
      if (!res.ok || data?.success === false) {
        return {
          ...(data || {}),
          success: false,
          sectionErrors,
          error: sanitizeUserErrorMessage(data?.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
        };
      }
      return {
        ...data,
        success: true,
        sectionErrors
      };
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Fetch provider tasks & bookings
   */
  static async fetchBookings(filter?: { providerId?: string; customerId?: string; status?: string }): Promise<any[]> {
    try {
      const headers = await getAuthHeaders();
      const params = new URLSearchParams();
      if (filter?.providerId) params.set('providerId', filter.providerId);
      if (filter?.customerId) params.set('customerId', filter.customerId);
      if (filter?.status) params.set('status', filter.status);

      const res = await fetch(`/api/provider-portal/bookings?${params.toString()}`, {
        headers,
        cache: 'no-store'
      });
      const data = await res.json();
      return Array.isArray(data.bookings) ? data.bookings : [];
    } catch (err) {
      console.warn('Error fetching bookings:', err);
      return [];
    }
  }

  /**
   * Book a service or delivery task
   */
  static async createBooking(payload: any): Promise<{ success: boolean; booking?: any; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/customer/book-service', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data && data.error) {
        return { ...data, error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Update booking status and proof of delivery
   */
  static async updateBookingStatus(
    id: string, 
    status: string, 
    details?: { proofOfDelivery?: string; notes?: string; vehicleDetails?: string }
  ): Promise<{ success: boolean; booking?: any; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/provider-portal/bookings/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ status, ...details })
      });
      const data = await res.json();
      if (data && data.error) {
        return { ...data, error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * List all platform applications (Stores and Multi-Service Providers) with optional status filter
   */
  static async listPlatformApplications(status?: string): Promise<{ success: boolean; applications: any[]; counts?: any; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const url = status && status !== 'all' ? `/api/platform/applications?status=${encodeURIComponent(status)}` : '/api/platform/applications';
      const res = await fetch(url, { headers, cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        const rawErr = data?.error === FRIENDLY_LISTINGS_ERROR ? '' : data?.error;
        return {
          success: false,
          applications: Array.isArray(data?.applications) ? data.applications : [],
          error: sanitizeUserErrorMessage(rawErr, 'Could not load partner applications right now. Please try again.')
        };
      }
      return data;
    } catch (err: any) {
      return { success: false, applications: [], error: sanitizeUserErrorMessage(err?.message, 'Could not load partner applications right now. Please try again.') };
    }
  }

  /**
   * Master Admin decision on store or provider application (approve / reject / suspend)
   */
  static async reviewPlatformApplication(
    applicantId: string, 
    decision: 'approved' | 'rejected' | 'suspended' | 'pending',
    rejectionReason?: string
  ): Promise<{
    success: boolean;
    confirmed?: boolean;
    error?: string;
    failingStage?: string;
    failingOperation?: string;
    pgCode?: string;
    storeId?: string;
    providerId?: string | null;
    store?: any;
    decision?: string;
    applicantName?: string;
    applicantEmail?: string;
    accountType?: string;
    providerType?: string;
    reviewedAt?: string;
  }> {
    const fallbackErr = 'Could not update this application. Its status remains unchanged.';
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/platform/review-application', {
        method: 'POST',
        headers,
        body: JSON.stringify({ applicantId, decision, rejectionReason })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success !== true || data?.confirmed === false) {
        const rawErr = data?.error === FRIENDLY_LISTINGS_ERROR ? '' : data?.error;
        const safeErr = sanitizeUserErrorMessage(rawErr, fallbackErr);
        const diagnosticParts = [
          typeof data?.failingStage === 'string' ? data.failingStage : '',
          typeof data?.failingOperation === 'string' ? data.failingOperation : '',
          typeof data?.pgCode === 'string' ? data.pgCode : ''
        ].filter(Boolean);
        return {
          success: false,
          failingStage: typeof data?.failingStage === 'string' ? data.failingStage : undefined,
          failingOperation: typeof data?.failingOperation === 'string' ? data.failingOperation : undefined,
          pgCode: typeof data?.pgCode === 'string' ? data.pgCode : undefined,
          error: diagnosticParts.length > 0
            ? `${safeErr} (Diagnostic: ${diagnosticParts.join(' / ')})`
            : safeErr
        };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, fallbackErr) };
    }
  }

  /**
   * Securely fetch authenticated applicant's current status from server
   */
  static async fetchApplicationStatus(): Promise<{
    success: boolean;
    approvalStatus?: string;
    role?: string;
    accountType?: string;
    rejectionReason?: string | null;
    reviewedBy?: string | null;
    reviewedAt?: string | null;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/auth/application-status', { headers });
      if (!res.ok) {
        return { success: false, error: `Status ${res.status}` };
      }
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to fetch application status' };
    }
  }

  // =========================================================================
  // TAXONOMY & CATEGORY SUGGESTIONS
  // =========================================================================

  /**
   * Fetch enabled taxonomy categories from database
   */
  static async fetchTaxonomyCategories(group?: string): Promise<TaxonomyCategory[]> {
    const params = new URLSearchParams();
    if (group && group !== 'all') params.set('group', group);
    const res = await fetch(`/api/taxonomy/categories?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to load taxonomy categories (${res.status})`);
    }
    const data = await res.json();
    return Array.isArray(data.categories) ? data.categories : [];
  }

  /**
   * Admin: Add or update taxonomy category
   */
  static async saveTaxonomyCategory(category: Partial<TaxonomyCategory>): Promise<{ success: boolean; category?: TaxonomyCategory; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/taxonomy/categories', {
        method: 'POST',
        headers,
        body: JSON.stringify(category)
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  /**
   * User: Suggest a missing profession or category
   */
  static async suggestCategory(payload: {
    suggestedName: string;
    parentGroup: string;
    description?: string;
    userEmail?: string;
  }): Promise<{ success: boolean; suggestion?: CategorySuggestion; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/taxonomy/suggest', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  /**
   * Admin: Fetch pending category suggestions
   */
  static async fetchCategorySuggestions(): Promise<CategorySuggestion[]> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/taxonomy/suggestions', { headers });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.suggestions) ? data.suggestions : [];
    } catch (err) {
      console.warn('Error fetching category suggestions:', err);
      return [];
    }
  }

  /**
   * Admin: Review and approve/reject category suggestion
   */
  static async reviewCategorySuggestion(
    id: string,
    decision: 'approved' | 'rejected',
    notes?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/taxonomy/suggestions/review', {
        method: 'POST',
        headers,
        body: JSON.stringify({ id, decision, notes })
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // =========================================================================
  // JOBS & EMPLOYER WORKFLOWS
  // =========================================================================

  /**
   * Discover published jobs
   */
  static async fetchJobs(filters: {
    category?: string;
    query?: string;
    employmentType?: string;
    remoteType?: string;
    city?: string;
  } = {}): Promise<JobPosting[]> {
    const params = new URLSearchParams();
    if (filters.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters.query) params.set('q', filters.query);
    if (filters.employmentType && filters.employmentType !== 'all') params.set('type', filters.employmentType);
    if (filters.remoteType && filters.remoteType !== 'all') params.set('remote', filters.remoteType);
    if (filters.city) params.set('city', filters.city);

    const res = await fetch(`/api/jobs?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(sanitizeUserErrorMessage(err.error, FRIENDLY_LISTINGS_ERROR));
    }
    const data = await res.json();
    return Array.isArray(data.jobs) ? data.jobs : [];
  }

  /**
   * Employer: Post or update a job
   */
  static async saveJobPosting(job: Partial<JobPosting>): Promise<{ success: boolean; job?: JobPosting; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers,
        body: JSON.stringify(job)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        return { success: false, error: sanitizeUserErrorMessage(data?.error, 'Failed to save job posting.') };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Employer: Update job posting status (published, draft, closed, archived)
   */
  static async updateJobStatus(jobId: string, status: string): Promise<{ success: boolean; job?: JobPosting; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/status`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ status })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        return { success: false, error: sanitizeUserErrorMessage(data?.error, 'Failed to update job status.') };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Employer: Delete a job posting
   */
  static async deleteJobPosting(jobId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        return { success: false, error: sanitizeUserErrorMessage(data?.error, 'Failed to delete job posting.') };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Job seeker: Apply to a job posting
   */
  static async applyToJob(payload: {
    jobId: string;
    applicantName: string;
    applicantEmail: string;
    applicantPhone?: string;
    coverNote?: string;
    experienceSummary?: string;
    portfolioUrl?: string;
    resumeUrl?: string;
  }): Promise<{ success: boolean; application?: JobApplication; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/jobs/${encodeURIComponent(payload.jobId)}/apply`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        return { success: false, error: sanitizeUserErrorMessage(data?.error, 'Failed to submit application.') };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Employer: Fetch own posted jobs, applications received, and organization profile
   */
  static async fetchEmployerPortal(employerId?: string): Promise<{
    success: boolean;
    jobs: JobPosting[];
    applications: JobApplication[];
    providerId?: string;
    profile?: Record<string, any> | null;
    sectionErrors?: PortalSectionErrors;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const params = new URLSearchParams();
      if (employerId) params.set('employerId', employerId);
      const res = await fetch(`/api/employer/portal?${params.toString()}`, { headers, cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        return {
          success: false,
          jobs: [],
          applications: [],
          error: sanitizeUserErrorMessage(data?.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
        };
      }
      return {
        success: true,
        jobs: Array.isArray(data.jobs) ? data.jobs : [],
        applications: Array.isArray(data.applications) ? data.applications : [],
        providerId: data.providerId || undefined,
        profile: data.profile || null,
        sectionErrors: sanitizeSectionErrors(data?.sectionErrors),
        error: data.error ? sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) : undefined
      };
    } catch (err: any) {
      return { success: false, jobs: [], applications: [], error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Employer: Save organization profile settings
   */
  static async saveEmployerProfile(profile: Record<string, any>): Promise<{ success: boolean; profile?: any; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/employer/profile', {
        method: 'POST',
        headers,
        body: JSON.stringify(profile)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        return { success: false, error: sanitizeUserErrorMessage(data?.error, 'Failed to save employer profile.') };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Employer: Update job application status, notes, and interview details
   */
  static async updateJobApplicationStatus(
    applicationId: string,
    status: string,
    employerNotes?: string,
    interviewDetails?: string
  ): Promise<{ success: boolean; application?: JobApplication; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/employer/applications/${encodeURIComponent(applicationId)}/status`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ status, employerNotes, interviewDetails })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        return { success: false, error: sanitizeUserErrorMessage(data?.error, 'Failed to update application status.') };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  // =========================================================================
  // EDUCATION & TUTORING WORKFLOWS
  // =========================================================================

  /**
   * Discover educational classes & courses
   */
  static async fetchEducationClasses(filters: {
    subject?: string;
    level?: string;
    format?: string;
    query?: string;
    city?: string;
  } = {}): Promise<EducationClass[]> {
    const params = new URLSearchParams();
    if (filters.subject && filters.subject !== 'all') params.set('subject', filters.subject);
    if (filters.level && filters.level !== 'all') params.set('level', filters.level);
    if (filters.format && filters.format !== 'all') params.set('format', filters.format);
    if (filters.query) params.set('q', filters.query);
    if (filters.city) params.set('city', filters.city);

    const res = await fetch(`/api/education/classes?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(sanitizeUserErrorMessage(err.error, FRIENDLY_LISTINGS_ERROR));
    }
    const data = await res.json();
    return Array.isArray(data.classes) ? data.classes : [];
  }

  /**
   * Education provider: Create or update class
   */
  static async saveEducationClass(classData: Partial<EducationClass>): Promise<{ success: boolean; classItem?: EducationClass; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/education/classes', {
        method: 'POST',
        headers,
        body: JSON.stringify(classData)
      });
      const data = await res.json();
      if (data?.error) {
        return { ...data, error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Education provider: Update class status (active, paused, archived)
   */
  static async updateEducationClassStatus(classId: string, status: string): Promise<{ success: boolean; classItem?: EducationClass; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/education/classes/${encodeURIComponent(classId)}/status`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (data?.error) {
        return { ...data, error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Education provider: Delete class
   */
  static async deleteEducationClass(classId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/education/classes/${encodeURIComponent(classId)}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json();
      if (data?.error) {
        return { ...data, error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Student/Parent: Enroll or request class placement
   */
  static async enrollInClass(payload: {
    classId: string;
    studentName: string;
    guardianName?: string;
    studentEmail?: string;
    studentPhone: string;
    notes?: string;
  }): Promise<{ success: boolean; enrollment?: EducationEnrollment; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/education/classes/${encodeURIComponent(payload.classId)}/enroll`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data?.error) {
        return { ...data, error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Education provider: Fetch own classes, student enrollments, and tutor/institute profile
   */
  static async fetchEducationPortal(providerId?: string): Promise<{
    success: boolean;
    classes: EducationClass[];
    enrollments: EducationEnrollment[];
    providerId?: string;
    providerType?: string;
    profile?: Record<string, any> | null;
    sectionErrors?: PortalSectionErrors;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const params = new URLSearchParams();
      if (providerId) params.set('providerId', providerId);
      const res = await fetch(`/api/education/portal?${params.toString()}`, { headers, cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        return {
          success: false,
          classes: [],
          enrollments: [],
          error: sanitizeUserErrorMessage(data?.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
        };
      }
      return {
        success: true,
        classes: Array.isArray(data.classes) ? data.classes : [],
        enrollments: Array.isArray(data.enrollments) ? data.enrollments : [],
        providerId: data.providerId || undefined,
        providerType: data.providerType,
        profile: data.profile || null,
        sectionErrors: sanitizeSectionErrors(data?.sectionErrors),
        error: data.error ? sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) : undefined
      };
    } catch (err: any) {
      return { success: false, classes: [], enrollments: [], error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Education provider: Save tutor or study institute profile details
   */
  static async saveEducationProfile(profile: Record<string, any>): Promise<{ success: boolean; profile?: any; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/education/profile', {
        method: 'POST',
        headers,
        body: JSON.stringify(profile)
      });
      const data = await res.json();
      if (data?.error) {
        return { ...data, error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }

  /**
   * Education provider: Update student enrollment status and response note
   */
  static async updateEnrollmentStatus(
    enrollmentId: string,
    status: string,
    providerResponse?: string
  ): Promise<{ success: boolean; enrollment?: EducationEnrollment; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/education/enrollments/${encodeURIComponent(enrollmentId)}/status`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ status, providerResponse })
      });
      const data = await res.json();
      if (data?.error) {
        return { ...data, error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
      }
      return data;
    } catch (err: any) {
      return { success: false, error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR) };
    }
  }
}
