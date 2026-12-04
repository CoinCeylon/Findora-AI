import { getSupabaseClient } from '../utils/supabaseClient';
import { sanitizeUserErrorMessage } from '../utils/safeErrorMessages';

export type RentalCategory = 'home' | 'land' | 'vehicle';
export type RentalBillingUnit = 'hour' | 'day' | 'month' | 'year';
export type RentalListingStatus = 'available' | 'reserved' | 'rented' | 'maintenance';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface HomeSpecifications {
  bedrooms: number;
  bathrooms: number;
  sqft: number;
  furnished: boolean;
  parking: boolean;
  ac: boolean;
  pet_friendly: boolean;
  water_electricity_included: boolean;
}

export interface LandSpecifications {
  size_perches: number;
  size_acres: number;
  zoning: 'commercial' | 'agricultural' | 'residential' | 'mixed';
  road_access_ft: number;
  water_power_available: boolean;
}

export interface VehicleSpecifications {
  vehicle_type: 'car' | 'suv' | 'van' | 'tuk_tuk' | 'motorbike' | 'truck' | 'bus';
  transmission: 'automatic' | 'manual';
  fuel_type: 'petrol' | 'diesel' | 'hybrid' | 'electric';
  seats: number;
  with_driver_available: boolean;
  driver_daily_rate_lkr: number;
  mileage_limit_km_per_day: number;
  extra_km_rate_lkr: number;
}

export interface RentalBookedRange {
  startDate: string;
  endDate: string;
  status: string;
}

export interface RentalListing {
  id: string;
  ownerId: string;
  rentalCategory: RentalCategory;
  status: RentalListingStatus;
  title: string;
  description: string;
  images: string[];
  videoTourUrl: string | null;
  aiExtractedSpecs: Record<string, any>;
  district: string;
  city: string;
  latitude: number;
  longitude: number;
  landBoundaryPolygon: LatLngPoint[];
  priceLkr: number;
  billingUnit: RentalBillingUnit;
  securityDepositLkr: number;
  minDuration: number;
  specifications: Record<string, any>;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
  bookedRanges: RentalBookedRange[];
  commuteDistanceKm?: number;
}

export interface ParsedRentalFilters {
  category: RentalCategory | '';
  district: string;
  city: string;
  minPrice: number | null;
  maxPrice: number | null;
  billingUnit: RentalBillingUnit | '';
  bedrooms: number | null;
  zoning: string;
  vehicleType: string;
  withDriver: boolean | null;
  furnished: boolean | null;
  commuteTarget: { label: string; lat: number; lng: number; radiusKm: number } | null;
  keywords: string[];
  summary: string;
}

export interface InspectedRentalMedia {
  rentalCategory: RentalCategory;
  title: string;
  description: string;
  aiExtractedSpecs: Record<string, any>;
  specifications: Record<string, any>;
}

export interface DigitalAgreementSummary {
  agreementCode: string;
  categoryLabel: string;
  digitalAgreementHash: string;
  blockchainTxHash: string | null;
  integrityVerified: boolean;
  startDate: string;
  endDate: string;
  calculatedTotalLkr: number;
  depositLkr: number;
  selectedOptions: Record<string, any>;
  clauses: Array<{ en: string; si: string; ta: string }>;
}

export interface RentalBookingAgreement {
  id: string;
  listingId: string;
  renterId: string;
  ownerId: string;
  role: 'owner' | 'renter';
  startDate: string;
  endDate: string;
  selectedOptions: Record<string, any>;
  calculatedTotalLkr: number;
  depositLkr: number;
  status: 'pending' | 'approved' | 'active' | 'completed' | 'cancelled';
  digitalAgreementHash: string;
  blockchainTxHash: string | null;
  createdAt: string;
  listing: RentalListing;
  agreementSummary: DigitalAgreementSummary;
}

export interface RentalSimulationBreakdown {
  billableUnits: number;
  billingUnit: RentalBillingUnit;
  durationDays: number;
  baseRentTotalLkr: number;
  driverFeeLkr: number;
  includedKmTotal: number;
  extraKm: number;
  extraKmFeeLkr: number;
  subtotalRentalLkr: number;
  depositLkr: number;
  totalUpfrontLkr: number;
  hasDateConflict: boolean;
}

export function calculatePolygonAreaMetrics(points: LatLngPoint[]): {
  sqm: number;
  perches: number;
  acres: number;
} {
  if (!Array.isArray(points) || points.length < 3) {
    return { sqm: 0, perches: 0, acres: 0 };
  }
  const earthRadiusMeters = 6378137;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  let areaRad = 0;
  for (let i = 0; i < points.length; i += 1) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    areaRad += toRad(p2.lng - p1.lng) * (2 + Math.sin(toRad(p1.lat)) + Math.sin(toRad(p2.lat)));
  }
  const sqm = Math.abs((areaRad * earthRadiusMeters * earthRadiusMeters) / 2);
  const perches = sqm / 25.29285264;
  const acres = sqm / 4046.8564224;
  return {
    sqm: Number(sqm.toFixed(1)),
    perches: Number(perches.toFixed(2)),
    acres: Number(acres.toFixed(3)),
  };
}

export function calculateHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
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
  return Number((R * c).toFixed(2));
}

export function calculateRentalSimulation(params: {
  listing: RentalListing;
  startDateStr: string;
  endDateStr: string;
  leaseDurationUnits?: number;
  withDriver?: boolean;
  estimatedKm?: number;
}): RentalSimulationBreakdown {
  const { listing, startDateStr, endDateStr, leaseDurationUnits, withDriver = false, estimatedKm = 0 } = params;
  const billingUnit = listing.billingUnit;
  const minDuration = Math.max(1, listing.minDuration || 1);
  const specs = listing.specifications || {};

  const startDate = startDateStr ? new Date(startDateStr) : new Date();
  const endDate = endDateStr ? new Date(endDateStr) : new Date(startDate.getTime() + 86400000);
  const validRange = !Number.isNaN(startDate.getTime()) && !Number.isNaN(endDate.getTime()) && endDate > startDate;

  const diffMs = validRange ? endDate.getTime() - startDate.getTime() : 86400000;
  const rawHours = diffMs / (1000 * 60 * 60);
  const rawDays = diffMs / (1000 * 60 * 60 * 24);
  const durationDays = Math.max(1, Math.ceil(rawDays));

  let computedUnits = 1;
  if (typeof leaseDurationUnits === 'number' && leaseDurationUnits > 0 && listing.rentalCategory !== 'vehicle') {
    computedUnits = Math.max(minDuration, Math.round(leaseDurationUnits));
  } else {
    if (billingUnit === 'hour') computedUnits = Math.max(1, Math.ceil(rawHours));
    else if (billingUnit === 'day') computedUnits = Math.max(1, Math.ceil(rawDays));
    else if (billingUnit === 'month') computedUnits = Math.max(1, Math.ceil(rawDays / 30));
    else computedUnits = Math.max(1, Math.ceil(rawDays / 365));
    computedUnits = Math.max(minDuration, computedUnits);
  }

  const baseRentTotalLkr = Number((computedUnits * listing.priceLkr).toFixed(2));

  let driverFeeLkr = 0;
  let includedKmTotal = 0;
  let extraKm = 0;
  let extraKmFeeLkr = 0;

  if (listing.rentalCategory === 'vehicle') {
    if (withDriver && specs.with_driver_available) {
      driverFeeLkr = Number((Number(specs.driver_daily_rate_lkr || 0) * durationDays).toFixed(2));
    }
    const dailyKmLimit = Math.max(0, Number(specs.mileage_limit_km_per_day || 0));
    if (dailyKmLimit > 0) {
      includedKmTotal = dailyKmLimit * durationDays;
      extraKm = Math.max(0, Math.round(estimatedKm) - includedKmTotal);
      extraKmFeeLkr = Number((extraKm * Number(specs.extra_km_rate_lkr || 0)).toFixed(2));
    }
  }

  const subtotalRentalLkr = Number((baseRentTotalLkr + driverFeeLkr + extraKmFeeLkr).toFixed(2));
  const depositLkr = Number(listing.securityDepositLkr || 0);
  const totalUpfrontLkr = Number((subtotalRentalLkr + depositLkr).toFixed(2));

  const hasDateConflict = validRange
    ? (listing.bookedRanges || []).some((r) => {
        const bStart = new Date(r.startDate);
        const bEnd = new Date(r.endDate);
        return bEnd > startDate && bStart < endDate;
      })
    : false;

  return {
    billableUnits: computedUnits,
    billingUnit,
    durationDays,
    baseRentTotalLkr,
    driverFeeLkr,
    includedKmTotal,
    extraKm,
    extraKmFeeLkr,
    subtotalRentalLkr,
    depositLkr,
    totalUpfrontLkr,
    hasDateConflict,
  };
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const client = getSupabaseClient();
  const { data } = client ? await client.auth.getSession() : { data: { session: null } };
  const token = data?.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function parseJsonResponse<T = any>(resp: Response): Promise<T> {
  let payload: any = {};
  try {
    payload = await resp.json();
  } catch {
    payload = {};
  }
  if (!resp.ok || payload?.success === false) {
    throw new Error(sanitizeUserErrorMessage(payload?.error || `Request failed (HTTP ${resp.status}).`));
  }
  return payload as T;
}

export const RentalService = {
  async fetchRentals(filters?: {
    category?: RentalCategory | '';
    district?: string;
    city?: string;
    minPrice?: number | null;
    maxPrice?: number | null;
    billingUnit?: RentalBillingUnit | '';
    q?: string;
    bedrooms?: number | null;
    zoning?: string;
    vehicleType?: string;
    withDriver?: boolean | null;
    furnished?: boolean | null;
    commuteLat?: number;
    commuteLng?: number;
    commuteRadiusKm?: number;
    startDate?: string;
    endDate?: string;
    mine?: boolean;
  }): Promise<{ tablesReady: boolean; migrationFile?: string; listings: RentalListing[] }> {
    const params = new URLSearchParams();
    if (filters?.category) params.set('category', filters.category);
    if (filters?.district) params.set('district', filters.district);
    if (filters?.city) params.set('city', filters.city);
    if (filters?.minPrice && filters.minPrice > 0) params.set('minPrice', String(filters.minPrice));
    if (filters?.maxPrice && filters.maxPrice > 0) params.set('maxPrice', String(filters.maxPrice));
    if (filters?.billingUnit) params.set('billingUnit', filters.billingUnit);
    if (filters?.q) params.set('q', filters.q);
    if (filters?.bedrooms && filters.bedrooms > 0) params.set('bedrooms', String(filters.bedrooms));
    if (filters?.zoning) params.set('zoning', filters.zoning);
    if (filters?.vehicleType) params.set('vehicleType', filters.vehicleType);
    if (filters?.withDriver === true) params.set('withDriver', 'true');
    if (filters?.furnished === true) params.set('furnished', 'true');
    if (filters?.commuteLat && filters?.commuteLng && filters?.commuteRadiusKm) {
      params.set('commuteLat', String(filters.commuteLat));
      params.set('commuteLng', String(filters.commuteLng));
      params.set('commuteRadiusKm', String(filters.commuteRadiusKm));
    }
    if (filters?.startDate) params.set('startDate', filters.startDate);
    if (filters?.endDate) params.set('endDate', filters.endDate);
    if (filters?.mine) params.set('mine', 'true');

    const headers = filters?.mine ? await getAuthHeaders() : {};
    const resp = await fetch(`/api/rentals?${params.toString()}`, { headers });
    return parseJsonResponse(resp);
  },

  async aiParseRentalQuery(query: string): Promise<{ provider: string; filters: ParsedRentalFilters }> {
    const resp = await fetch('/api/rentals/ai-parse-query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    return parseJsonResponse(resp);
  },

  async aiInspectRentalMedia(payload: {
    imageUrl?: string;
    imageBase64?: string;
    mimeType?: string;
    categoryHint?: RentalCategory;
  }): Promise<{ inspection: InspectedRentalMedia }> {
    const authHeaders = await getAuthHeaders();
    const resp = await fetch('/api/rentals/ai-inspect-media', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse(resp);
  },

  async createRentalListing(payload: {
    rentalCategory: RentalCategory;
    title: string;
    description: string;
    images: string[];
    videoTourUrl?: string | null;
    aiExtractedSpecs?: Record<string, any>;
    district: string;
    city: string;
    latitude: number;
    longitude: number;
    landBoundaryPolygon?: LatLngPoint[];
    priceLkr: number;
    billingUnit: RentalBillingUnit;
    securityDepositLkr: number;
    minDuration: number;
    specifications: Record<string, any>;
  }): Promise<{ listing: RentalListing }> {
    const authHeaders = await getAuthHeaders();
    const resp = await fetch('/api/rentals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse(resp);
  },

  async updateRentalListingStatus(id: string, status: RentalListingStatus): Promise<{ listing: RentalListing }> {
    const authHeaders = await getAuthHeaders();
    const resp = await fetch(`/api/rentals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ status }),
    });
    return parseJsonResponse(resp);
  },

  async deleteRentalListing(id: string): Promise<{ success: boolean }> {
    const authHeaders = await getAuthHeaders();
    const resp = await fetch(`/api/rentals/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    return parseJsonResponse(resp);
  },

  async fetchMyRentalBookings(): Promise<{
    tablesReady: boolean;
    bookings: RentalBookingAgreement[];
    cardanoStatus?: any;
    midnightStatus?: any;
  }> {
    const authHeaders = await getAuthHeaders();
    const resp = await fetch('/api/rentals/bookings', { headers: authHeaders });
    return parseJsonResponse(resp);
  },

  async bookAndSealRental(
    listingId: string,
    payload: {
      startDate: string;
      endDate: string;
      withDriver?: boolean;
      estimatedKm?: number;
      txHash?: string;
    }
  ): Promise<{ booking: RentalBookingAgreement; cardanoStatus?: any; midnightStatus?: any }> {
    const authHeaders = await getAuthHeaders();
    const resp = await fetch(`/api/rentals/${encodeURIComponent(listingId)}/book-and-seal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse(resp);
  },

  async updateBookingStatus(bookingId: string, status: 'approved' | 'active' | 'completed' | 'cancelled') {
    const authHeaders = await getAuthHeaders();
    const resp = await fetch(`/api/rentals/bookings/${encodeURIComponent(bookingId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ status }),
    });
    return parseJsonResponse(resp);
  },

  async sealBookingOnBlockchain(
    bookingId: string,
    payload?: { txHash?: string; requireCip20Match?: boolean }
  ): Promise<{
    integrityVerified: boolean;
    digitalAgreementHash: string;
    recomputedHash: string;
    blockchainTxHash: string | null;
    chainVerification: any;
    cardanoStatus: any;
    midnightStatus: any;
    cip20Instruction: string;
  }> {
    const authHeaders = await getAuthHeaders();
    const resp = await fetch(`/api/rentals/bookings/${encodeURIComponent(bookingId)}/seal-blockchain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(payload || {}),
    });
    return parseJsonResponse(resp);
  },
};
