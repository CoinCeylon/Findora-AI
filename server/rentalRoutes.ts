import type { Express, Request, Response } from 'express';
import crypto from 'node:crypto';
import { Type } from '@google/genai';
import {
  getAiClient,
  generateStructuredJson,
  PRIMARY_GEMINI_MODEL,
} from './aiClient.ts';
import {
  getCardanoConfigStatus,
  isValidCardanoTxHash,
  verifyCardanoTestnetTransaction,
} from './cardanoTestnetAdapter.ts';
import { getMidnightConfigStatus } from './midnightTestnetAdapter.ts';

const GEMINI_RENTAL_MODEL = PRIMARY_GEMINI_MODEL;
const RENTAL_MIGRATION_FILE = 'supabase/migrations/20261206000000_smart_rental_hub.sql';

export const RENTAL_CATEGORIES = ['home', 'land', 'vehicle'] as const;
export type RentalCategory = (typeof RENTAL_CATEGORIES)[number];

export const RENTAL_BILLING_UNITS = ['hour', 'day', 'month', 'year'] as const;
export type RentalBillingUnit = (typeof RENTAL_BILLING_UNITS)[number];

export const RENTAL_LISTING_STATUSES = ['available', 'reserved', 'rented', 'maintenance'] as const;
export type RentalListingStatus = (typeof RENTAL_LISTING_STATUSES)[number];

const BOOKING_BLOCKING_STATUSES = ['pending', 'approved', 'active'];

const SRI_LANKA_DISTRICTS = [
  'Colombo', 'Gampaha', 'Kalutara', 'Kandy', 'Matale', 'Nuwara Eliya',
  'Galle', 'Matara', 'Hambantota', 'Jaffna', 'Kilinochchi', 'Mannar',
  'Vavuniya', 'Mullaitivu', 'Batticaloa', 'Ampara', 'Trincomalee',
  'Kurunegala', 'Puttalam', 'Anuradhapura', 'Polonnaruwa', 'Badulla',
  'Monaragala', 'Ratnapura', 'Kegalle',
];

const KNOWN_COMMUTE_HUBS: Array<{
  patterns: RegExp[];
  label: string;
  district: string;
  city: string;
  lat: number;
  lng: number;
}> = [
  {
    patterns: [/university\s+of\s+moratuwa/i, /\bmoratuwa\s+uni\b/i, /\buom\b/i, /\bmoratuwa\b/i],
    label: 'Moratuwa / University of Moratuwa',
    district: 'Colombo',
    city: 'Moratuwa',
    lat: 6.7951,
    lng: 79.9009,
  },
  {
    patterns: [/university\s+of\s+colombo/i, /\bcolombo\s+7\b/i, /\bcinnamon\s+gardens\b/i],
    label: 'Colombo 07 / University of Colombo',
    district: 'Colombo',
    city: 'Colombo 07',
    lat: 6.9000,
    lng: 79.8588,
  },
  {
    patterns: [/colombo\s+fort/i, /\bworld\s+trade\s+center\b/i, /\bpetah\b/i, /\bpettah\b/i],
    label: 'Colombo Fort Business District',
    district: 'Colombo',
    city: 'Colombo 01',
    lat: 6.9344,
    lng: 79.8428,
  },
  {
    patterns: [/katunayake/i, /\bbia\b/i, /\bairport\b/i, /\bnegombo\b/i],
    label: 'Katunayake / Negombo',
    district: 'Gampaha',
    city: 'Negombo',
    lat: 7.2008,
    lng: 79.8737,
  },
  {
    patterns: [/peradeniya/i, /\bkandy\b/i],
    label: 'Kandy / Peradeniya',
    district: 'Kandy',
    city: 'Kandy',
    lat: 7.2906,
    lng: 80.6337,
  },
  {
    patterns: [/galle\s+fort/i, /\bgalle\b/i],
    label: 'Galle',
    district: 'Galle',
    city: 'Galle',
    lat: 6.0535,
    lng: 80.2210,
  },
  {
    patterns: [/nugegoda/i, /\bmount\s+lavinia\b/i, /\bdehiwala\b/i],
    label: 'Nugegoda / Dehiwala',
    district: 'Colombo',
    city: 'Nugegoda',
    lat: 6.8649,
    lng: 79.8997,
  },
  {
    patterns: [/malabe/i, /\bsliit\b/i, /\bkaduwela\b/i],
    label: 'Malabe / Kaduwela',
    district: 'Colombo',
    city: 'Malabe',
    lat: 6.9147,
    lng: 79.9729,
  },
  {
    patterns: [/jaffna/i, /\bjaffna\s+town\b/i],
    label: 'Jaffna',
    district: 'Jaffna',
    city: 'Jaffna',
    lat: 9.6615,
    lng: 80.0255,
  },
  {
    patterns: [/matara/i, /\bruhuna\b/i],
    label: 'Matara',
    district: 'Matara',
    city: 'Matara',
    lat: 5.9549,
    lng: 80.5550,
  },
  {
    patterns: [/kurunegala/i],
    label: 'Kurunegala',
    district: 'Kurunegala',
    city: 'Kurunegala',
    lat: 7.4863,
    lng: 80.3647,
  },
  {
    patterns: [/ella\b/i, /\bbadulla\b/i],
    label: 'Badulla / Ella',
    district: 'Badulla',
    city: 'Ella',
    lat: 6.8667,
    lng: 81.0466,
  },
  {
    patterns: [/battaramulla/i, /\brajagiriya\b/i, /\bkotte\b/i],
    label: 'Battaramulla / Kotte',
    district: 'Colombo',
    city: 'Battaramulla',
    lat: 6.8984,
    lng: 79.9223,
  },
];

export interface RentalRouteDeps {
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

function isMissingRentalTableError(error: any): boolean {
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

export interface LatLngPoint {
  lat: number;
  lng: number;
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
    sqm: Number(sqm.toFixed(2)),
    perches: Number(perches.toFixed(2)),
    acres: Number(acres.toFixed(4)),
  };
}

function sanitizePolygon(raw: any): LatLngPoint[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: LatLngPoint[] = [];
  for (const pt of raw.slice(0, 60)) {
    const lat = Number(pt?.lat);
    const lng = Number(pt?.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      cleaned.push({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
    }
  }
  return cleaned;
}

function sanitizeSpecifications(category: RentalCategory, raw: any, polygon: LatLngPoint[]): Record<string, any> {
  const src = raw && typeof raw === 'object' ? raw : {};
  if (category === 'home') {
    return {
      bedrooms: Math.max(0, Math.min(30, Math.round(Number(src.bedrooms) || 0))),
      bathrooms: Math.max(0, Math.min(20, Math.round(Number(src.bathrooms) || 0))),
      sqft: Math.max(0, Math.min(100000, Math.round(Number(src.sqft) || 0))),
      furnished: Boolean(src.furnished),
      parking: Boolean(src.parking),
      ac: Boolean(src.ac),
      pet_friendly: Boolean(src.pet_friendly),
      water_electricity_included: Boolean(src.water_electricity_included),
    };
  }
  if (category === 'land') {
    const areaMetrics = polygon.length >= 3 ? calculatePolygonAreaMetrics(polygon) : null;
    const rawPerches = Number(src.size_perches);
    const sizePerches =
      areaMetrics && areaMetrics.perches > 0
        ? areaMetrics.perches
        : Number.isFinite(rawPerches) && rawPerches > 0
          ? Number(rawPerches.toFixed(2))
          : 0;
    const rawAcres = Number(src.size_acres);
    const sizeAcres =
      areaMetrics && areaMetrics.acres > 0
        ? areaMetrics.acres
        : Number.isFinite(rawAcres) && rawAcres > 0
          ? Number(rawAcres.toFixed(4))
          : sizePerches > 0
            ? Number((sizePerches / 160).toFixed(4))
            : 0;
    const rawZoning = String(src.zoning || 'residential').toLowerCase();
    const zoning = ['commercial', 'agricultural', 'residential', 'mixed'].includes(rawZoning)
      ? rawZoning
      : 'residential';
    return {
      size_perches: sizePerches,
      size_acres: sizeAcres,
      zoning,
      road_access_ft: Math.max(0, Math.min(200, Math.round(Number(src.road_access_ft) || 0))),
      water_power_available: Boolean(src.water_power_available),
    };
  }
  // Vehicle
  const rawType = String(src.vehicle_type || 'car').toLowerCase();
  const vehicleType = ['car', 'suv', 'van', 'tuk_tuk', 'motorbike', 'truck', 'bus'].includes(rawType)
    ? rawType
    : 'car';
  const rawTrans = String(src.transmission || 'automatic').toLowerCase();
  const transmission = rawTrans === 'manual' ? 'manual' : 'automatic';
  const rawFuel = String(src.fuel_type || 'petrol').toLowerCase();
  const fuelType = ['petrol', 'diesel', 'hybrid', 'electric'].includes(rawFuel) ? rawFuel : 'petrol';
  return {
    vehicle_type: vehicleType,
    transmission,
    fuel_type: fuelType,
    seats: Math.max(1, Math.min(60, Math.round(Number(src.seats) || 4))),
    with_driver_available: Boolean(src.with_driver_available),
    driver_daily_rate_lkr: Math.max(0, Math.min(100000, Number(src.driver_daily_rate_lkr) || 0)),
    mileage_limit_km_per_day: Math.max(0, Math.min(5000, Math.round(Number(src.mileage_limit_km_per_day) || 120))),
    extra_km_rate_lkr: Math.max(0, Math.min(5000, Number(src.extra_km_rate_lkr) || 0)),
  };
}

function serializeRentalListing(row: any, bookedRanges: Array<{ startDate: string; endDate: string; status: string }> = []) {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    rentalCategory: row.rental_category as RentalCategory,
    status: (row.status || 'available') as RentalListingStatus,
    title: String(row.title || ''),
    description: String(row.description || ''),
    images: Array.isArray(row.images) ? row.images : [],
    videoTourUrl: row.video_tour_url ? String(row.video_tour_url) : null,
    aiExtractedSpecs: row.ai_extracted_specs && typeof row.ai_extracted_specs === 'object' ? row.ai_extracted_specs : {},
    district: String(row.district || ''),
    city: String(row.city || ''),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    landBoundaryPolygon: sanitizePolygon(row.land_boundary_polygon),
    priceLkr: Number(row.price_lkr),
    billingUnit: (row.billing_unit || 'month') as RentalBillingUnit,
    securityDepositLkr: Number(row.security_deposit_lkr || 0),
    minDuration: Number(row.min_duration || 1),
    specifications: row.specifications && typeof row.specifications === 'object' ? row.specifications : {},
    isVerified: Boolean(row.is_verified),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    bookedRanges,
  };
}

function computeAuthoritativeRentalPrice(params: {
  listing: any;
  startDate: Date;
  endDate: Date;
  withDriver: boolean;
  estimatedKm: number;
}) {
  const { listing, startDate, endDate, withDriver, estimatedKm } = params;
  const category = listing.rental_category as RentalCategory;
  const billingUnit = (listing.billing_unit || 'month') as RentalBillingUnit;
  const basePrice = Number(listing.price_lkr || 0);
  const depositLkr = Number(listing.security_deposit_lkr || 0);
  const minDuration = Math.max(1, Number(listing.min_duration || 1));
  const specs = listing.specifications && typeof listing.specifications === 'object' ? listing.specifications : {};

  const diffMs = Math.max(0, endDate.getTime() - startDate.getTime());
  const rawHours = diffMs / (1000 * 60 * 60);
  const rawDays = diffMs / (1000 * 60 * 60 * 24);

  let rawUnits = 1;
  if (billingUnit === 'hour') rawUnits = Math.max(1, Math.ceil(rawHours));
  else if (billingUnit === 'day') rawUnits = Math.max(1, Math.ceil(rawDays));
  else if (billingUnit === 'month') rawUnits = Math.max(1, Math.ceil(rawDays / 30));
  else if (billingUnit === 'year') rawUnits = Math.max(1, Math.ceil(rawDays / 365));

  const billableUnits = Math.max(minDuration, rawUnits);
  const baseRentTotalLkr = Number((billableUnits * basePrice).toFixed(2));

  let driverFeeLkr = 0;
  let extraKmFeeLkr = 0;
  let extraKm = 0;
  let includedKmTotal = 0;

  if (category === 'vehicle') {
    const durationDays = Math.max(1, Math.ceil(rawDays));
    if (withDriver && specs.with_driver_available) {
      const driverDaily = Math.max(0, Number(specs.driver_daily_rate_lkr || 0));
      driverFeeLkr = Number((driverDaily * durationDays).toFixed(2));
    }
    const dailyKmLimit = Math.max(0, Number(specs.mileage_limit_km_per_day || 0));
    if (dailyKmLimit > 0) {
      includedKmTotal = dailyKmLimit * durationDays;
      extraKm = Math.max(0, Math.round(estimatedKm) - includedKmTotal);
      const extraRate = Math.max(0, Number(specs.extra_km_rate_lkr || 0));
      extraKmFeeLkr = Number((extraKm * extraRate).toFixed(2));
    }
  }

  const subtotalRentalLkr = Number((baseRentTotalLkr + driverFeeLkr + extraKmFeeLkr).toFixed(2));
  const totalWithDepositLkr = Number((subtotalRentalLkr + depositLkr).toFixed(2));

  return {
    billingUnit,
    billableUnits,
    baseRentTotalLkr,
    driverFeeLkr,
    extraKm,
    includedKmTotal,
    extraKmFeeLkr,
    subtotalRentalLkr,
    depositLkr,
    totalWithDepositLkr,
  };
}

function buildCanonicalAgreementCommitment(params: {
  listingId: string;
  renterId: string;
  ownerId: string;
  startDateIso: string;
  endDateIso: string;
  calculatedTotalLkr: number;
  depositLkr: number;
  selectedOptions: Record<string, any>;
}): string {
  const canonicalPayload = JSON.stringify({
    v: 'findora-rental-v1',
    listingId: params.listingId,
    renterId: params.renterId,
    ownerId: params.ownerId,
    startDate: new Date(params.startDateIso).toISOString(),
    endDate: new Date(params.endDateIso).toISOString(),
    calculatedTotalLkr: Number(params.calculatedTotalLkr).toFixed(2),
    depositLkr: Number(params.depositLkr).toFixed(2),
    withDriver: Boolean(params.selectedOptions?.withDriver),
    estimatedKm: Number(params.selectedOptions?.estimatedKm || 0),
    billableUnits: Number(params.selectedOptions?.billableUnits || 1),
  });
  return crypto.createHash('sha256').update(canonicalPayload, 'utf8').digest('hex');
}

function buildDigitalAgreementSummary(params: {
  booking: any;
  listing: any;
  integrityVerified: boolean;
}) {
  const { booking, listing, integrityVerified } = params;
  const categoryLabel =
    listing.rental_category === 'home'
      ? 'Residential / Home Lease'
      : listing.rental_category === 'land'
        ? 'Land / Commercial Plot Lease'
        : 'Vehicle Rental Agreement';

  return {
    agreementCode: `FND-RNT-${String(booking.id).slice(0, 8).toUpperCase()}`,
    categoryLabel,
    digitalAgreementHash: String(booking.digital_agreement_hash),
    blockchainTxHash: booking.blockchain_tx_hash ? String(booking.blockchain_tx_hash) : null,
    integrityVerified,
    startDate: String(booking.start_date),
    endDate: String(booking.end_date),
    calculatedTotalLkr: Number(booking.calculated_total_lkr),
    depositLkr: Number(booking.deposit_lkr),
    selectedOptions: booking.selected_options || {},
    clauses: [
      {
        en: '1. Rental Period & Access: Lessee holds lawful possession strictly during the verified dates above.',
        si: '1. කුලී කාලසීමාව: ඉහත සඳහන් දින අතරතුර පමණක් නීත්‍යානුකූලව භාවිතා කිරීමේ අයිතිය හිමිවේ.',
        ta: '1. வாடகை காலம்: மேலே குறிப்பிடப்பட்ட தேதிகளுக்குள் மட்டுமே சட்டபூர்வமாக பயன்படுத்த அனுமதி உண்டு.',
      },
      {
        en: '2. Security Deposit / Key Money: Refundable at handover inspection subject to agreed condition & extra mileage.',
        si: '2. ආරක්ෂක තැන්පතු මුදල: භාරදීමේ පරීක්ෂාවෙන් පසු කොන්දේසිවලට අනුව ආපසු ගෙවනු ලැබේ.',
        ta: '2. பாதுகாப்பு வைப்புத்தொகை: ஒப்படைப்பு பரிசோதனைக்கு பிறகு விதிமுறைகளின்படி திருப்பித் தரப்படும்.',
      },
      {
        en: '3. Cryptographic Commitment: Key terms hash is sealed via SHA-256 and verifiable without exposing personal PII on-chain.',
        si: '3. ඩිජිටල් සහතිකය: පුද්ගලික තොරතුරු හෙළි නොකර SHA-256 මගින් ගිවිසුම් අඛණ්ඩතාව සුරක්ෂිත කර ඇත.',
        ta: '3. டிஜிட்டல் சான்று: தனிப்பட்ட விவரங்களை வெளியிடாமல் SHA-256 மூலம் ஒப்பந்த உறுதித்தன்மை பாதுகாக்கப்பட்டுள்ளது.',
      },
    ],
  };
}

function deterministicParseRentalQuery(rawQuery: string) {
  const q = String(rawQuery || '').trim();
  const lower = q.toLowerCase();

  let category: RentalCategory | '' = '';
  if (/\b(house|home|apartment|annex|room|villa|gedara|geyak|kaamarayak|niwasa|veedu)\b/i.test(lower)) {
    category = 'home';
  } else if (/\b(land|plot|acre|acres|perch|perches|idama|idam|nilam|paddy|commercial plot)\b/i.test(lower)) {
    category = 'land';
  } else if (/\b(car|van|suv|bike|motorbike|scooter|tuk|tuk-tuk|tuktuk|vehicle|lorry|truck|bus|vahana|kaaru|hybrid|electric)\b/i.test(lower)) {
    category = 'vehicle';
  }

  let district = '';
  for (const d of SRI_LANKA_DISTRICTS) {
    if (new RegExp(`\\b${d.toLowerCase()}\\b`, 'i').test(lower)) {
      district = d;
      break;
    }
  }

  let city = '';
  let commuteTarget: { label: string; lat: number; lng: number; radiusKm: number } | null = null;
  for (const hub of KNOWN_COMMUTE_HUBS) {
    if (hub.patterns.some((re) => re.test(lower))) {
      if (!district) district = hub.district;
      city = hub.city;
      if (/\b(near|within|commute|close to|around|km)\b/i.test(lower)) {
        const radiusMatch = lower.match(/(\d+(?:\.\d+)?)\s*km/);
        const radiusKm = radiusMatch ? Math.max(1, Math.min(25, Math.round(Number(radiusMatch[1])))) : 8;
        commuteTarget = { label: hub.label, lat: hub.lat, lng: hub.lng, radiusKm };
      }
      break;
    }
  }

  let billingUnit: RentalBillingUnit | '' = '';
  if (/\b(per\s*day|daily|a\s*day|dawasa|naal)\b/i.test(lower)) billingUnit = 'day';
  else if (/\b(per\s*hour|hourly|an\s*hour|paya)\b/i.test(lower)) billingUnit = 'hour';
  else if (/\b(per\s*year|yearly|annual|annually|awurudu)\b/i.test(lower)) billingUnit = 'year';
  else if (/\b(per\s*month|monthly|masayata|maasam)\b/i.test(lower)) billingUnit = 'month';

  let maxPrice: number | null = null;
  let minPrice: number | null = null;

  const underMatch = lower.match(/(?:under|below|less\s+than|max|up\s*to|budget)\s*(?:rs\.?|lkr)?\s*([\d,.]+)\s*(k|thousand|lakh|laksha|m|million)?/i);
  const priceTagMatch = lower.match(/(?:rs\.?|lkr)\s*([\d,.]+)\s*(k|thousand|lakh|laksha|m|million)?/i) ||
    lower.match(/\b([\d,.]+)\s*(k|lakh|laksha)\b/i);

  const parseMultiplierNumber = (numStr: string, unitStr?: string) => {
    const num = Number(numStr.replace(/,/g, ''));
    if (!Number.isFinite(num) || num <= 0) return null;
    const u = (unitStr || '').toLowerCase();
    if (u === 'k' || u === 'thousand') return Math.round(num * 1000);
    if (u === 'lakh' || u === 'laksha') return Math.round(num * 100000);
    if (u === 'm' || u === 'million') return Math.round(num * 1000000);
    return Math.round(num);
  };

  if (underMatch) {
    maxPrice = parseMultiplierNumber(underMatch[1], underMatch[2]);
  } else if (priceTagMatch) {
    maxPrice = parseMultiplierNumber(priceTagMatch[1], priceTagMatch[2]);
  }

  const aboveMatch = lower.match(/(?:above|over|more\s+than|min)\s*(?:rs\.?|lkr)?\s*([\d,.]+)\s*(k|thousand|lakh|laksha|m|million)?/i);
  if (aboveMatch) {
    minPrice = parseMultiplierNumber(aboveMatch[1], aboveMatch[2]);
  }

  let bedrooms: number | null = null;
  const brMatch = lower.match(/(\d+)\s*(?:bed(?:room)?s?|br|bhk|rooms?|kaamara)/i);
  if (brMatch) {
    bedrooms = Math.max(1, Math.min(20, Number(brMatch[1])));
    if (!category) category = 'home';
  }

  let zoning = '';
  if (/\bcommercial\b/i.test(lower)) zoning = 'commercial';
  else if (/\bagricultur(?:al|e)|paddy|farm\b/i.test(lower)) zoning = 'agricultural';
  else if (/\bresidential\b/i.test(lower)) zoning = 'residential';

  let vehicleType = '';
  if (/\btuk[\s-]?tuk\b/i.test(lower)) vehicleType = 'tuk_tuk';
  else if (/\bsuv\b/i.test(lower)) vehicleType = 'suv';
  else if (/\bvan|kdh\b/i.test(lower)) vehicleType = 'van';
  else if (/\bmotorbike|bike|scooter\b/i.test(lower)) vehicleType = 'motorbike';
  else if (/\bcar|sedan|prius|wagon\b/i.test(lower)) vehicleType = 'car';
  else if (/\btruck|lorry\b/i.test(lower)) vehicleType = 'truck';

  const withDriver = /\bwith\s+driver\b/i.test(lower) ? true : /\bself[\s-]?drive\b/i.test(lower) ? false : null;
  const furnished = /\bunfurnished\b/i.test(lower) ? false : /\bfurnished\b/i.test(lower) ? true : null;

  return {
    category,
    district,
    city,
    minPrice,
    maxPrice,
    billingUnit,
    bedrooms,
    zoning,
    vehicleType,
    withDriver,
    furnished,
    commuteTarget,
    keywords: q
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
      .slice(0, 6),
    summary: q ? `Filtered rentals for "${q}"` : 'All available rentals',
  };
}

export function registerRentalRoutes(app: Express, deps: RentalRouteDeps) {
  const {
    getSupabaseAdmin,
    authenticateBearerToken,
    enqueuePushNotification,
    processPushQueue,
    classifySupabaseError,
  } = deps;

  // ---------------------------------------------------------------------------
  // 1. AI Conversational & Multilingual Query Parser (Hybrid Deterministic + Gemini)
  // ---------------------------------------------------------------------------
  app.post('/api/rentals/ai-parse-query', async (req: Request, res: Response) => {
    const queryText = String(req.body?.query || '').trim();
    if (!queryText) {
      return res.status(400).json({ success: false, error: 'Search query text is required.' });
    }

    const baseParsed = deterministicParseRentalQuery(queryText);
    const ai = createGeminiClient();
    if (!ai) {
      return res.json({
        success: true,
        provider: 'deterministic',
        filters: baseParsed,
      });
    }

    try {
      const parseRes = await generateStructuredJson<any>({
        ai,
        primaryModel: GEMINI_RENTAL_MODEL,
        label: 'Rentals AI Query Parser',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `You are Findora AI's Sri Lankan Smart Rental search interpreter.
Convert this English, Sinhala, Tamil, or Singlish/Tanglish rental query into structured search filters for Homes, Lands, or Vehicles in Sri Lanka.

User Query: "${queryText}"

Rules:
- category must be one of "home", "land", "vehicle", or "" if unspecified.
- district must be one of the 25 official Sri Lankan districts (e.g. Colombo, Kandy, Gampaha, Galle, Matara, Jaffna, Kurunegala, Badulla, etc.) or "".
- If the user mentions a landmark, university, or commute area (e.g. University of Moratuwa, Colombo Fort, SLIIT Malabe, Galle Fort, Katunayake Airport), set commuteLabel and approximate Sri Lanka coordinates (commuteLat, commuteLng) and commuteRadiusKm (1-20). Otherwise leave commuteLat/commuteLng as 0.
- Understand Sri Lankan shorthand like "50k" = 50000, "1.5 lakh" / "laksha 1.5" = 150000.
- billingUnit must be "hour", "day", "month", "year", or "".
- zoning must be "commercial", "agricultural", "residential", "mixed", or "".
- vehicleType must be "car", "suv", "van", "tuk_tuk", "motorbike", "truck", "bus", or "".
- Keep summary concise (1 sentence).`,
              },
            ],
          },
        ],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              district: { type: Type.STRING },
              city: { type: Type.STRING },
              minPrice: { type: Type.NUMBER },
              maxPrice: { type: Type.NUMBER },
              billingUnit: { type: Type.STRING },
              bedrooms: { type: Type.NUMBER },
              zoning: { type: Type.STRING },
              vehicleType: { type: Type.STRING },
              withDriver: { type: Type.STRING },
              furnished: { type: Type.STRING },
              commuteLabel: { type: Type.STRING },
              commuteLat: { type: Type.NUMBER },
              commuteLng: { type: Type.NUMBER },
              commuteRadiusKm: { type: Type.NUMBER },
              keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              summary: { type: Type.STRING },
            },
            required: ['category', 'district', 'city', 'summary'],
          },
        },
        fallback: {},
      });

      if (!parseRes.ok) {
        throw new Error(parseRes.error || 'AI query parsing unavailable.');
      }
      const parsedJson = parseRes.data || {};
      const aiCategory = RENTAL_CATEGORIES.includes(parsedJson.category) ? parsedJson.category : baseParsed.category;
      const aiBillingUnit = RENTAL_BILLING_UNITS.includes(parsedJson.billingUnit) ? parsedJson.billingUnit : baseParsed.billingUnit;
      const aiCommuteLat = Number(parsedJson.commuteLat);
      const aiCommuteLng = Number(parsedJson.commuteLng);
      const hasAiCommute =
        Number.isFinite(aiCommuteLat) &&
        Number.isFinite(aiCommuteLng) &&
        aiCommuteLat >= 5.5 &&
        aiCommuteLat <= 10.2 &&
        aiCommuteLng >= 79.3 &&
        aiCommuteLng <= 82.2;

      const commuteTarget =
        baseParsed.commuteTarget ||
        (hasAiCommute
          ? {
              label: String(parsedJson.commuteLabel || parsedJson.city || 'Selected Hub'),
              lat: aiCommuteLat,
              lng: aiCommuteLng,
              radiusKm: Math.max(1, Math.min(25, Math.round(Number(parsedJson.commuteRadiusKm) || 8))),
            }
          : null);

      const merged = {
        category: aiCategory || '',
        district: String(parsedJson.district || baseParsed.district || ''),
        city: String(parsedJson.city || baseParsed.city || ''),
        minPrice: Number(parsedJson.minPrice) > 0 ? Number(parsedJson.minPrice) : baseParsed.minPrice,
        maxPrice: Number(parsedJson.maxPrice) > 0 ? Number(parsedJson.maxPrice) : baseParsed.maxPrice,
        billingUnit: aiBillingUnit || '',
        bedrooms: Number(parsedJson.bedrooms) > 0 ? Math.round(Number(parsedJson.bedrooms)) : baseParsed.bedrooms,
        zoning: String(parsedJson.zoning || baseParsed.zoning || ''),
        vehicleType: String(parsedJson.vehicleType || baseParsed.vehicleType || ''),
        withDriver:
          parsedJson.withDriver === 'true'
            ? true
            : parsedJson.withDriver === 'false'
              ? false
              : baseParsed.withDriver,
        furnished:
          parsedJson.furnished === 'true'
            ? true
            : parsedJson.furnished === 'false'
              ? false
              : baseParsed.furnished,
        commuteTarget,
        keywords: Array.isArray(parsedJson.keywords) && parsedJson.keywords.length > 0
          ? parsedJson.keywords.map((k: any) => String(k).trim()).filter(Boolean).slice(0, 6)
          : baseParsed.keywords,
        summary: String(parsedJson.summary || baseParsed.summary),
      };

      return res.json({
        success: true,
        provider: 'gemini',
        modelUsed: parseRes.modelUsed,
        filters: merged,
      });
    } catch (err: any) {
      console.error('Gemini rental parse error:', err?.message || err);
      return res.json({
        success: true,
        provider: 'deterministic_fallback',
        filters: baseParsed,
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 2. AI Media Inspection for Owner Listing Wizard
  // ---------------------------------------------------------------------------
  app.post('/api/rentals/ai-inspect-media', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Database service unavailable.' });
    }
    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user) {
      return res.status(401).json({ success: false, error: auth.error || 'Authentication required.' });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        success: false,
        error: 'Gemini vision inspection is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
    }

    const rawCategoryHint = String(req.body?.categoryHint || '').toLowerCase();
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    let mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'image/jpeg';

    let base64Data = '';
    if (imageBase64) {
      const dataUrlMatch = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (dataUrlMatch) {
        mimeType = dataUrlMatch[1];
        base64Data = dataUrlMatch[2];
      } else {
        base64Data = imageBase64;
      }
    } else if (imageUrl) {
      if (!isSafeHttpsImageUrl(imageUrl)) {
        return res.status(400).json({ success: false, error: 'Only public HTTPS image URLs can be inspected.' });
      }
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        const imgResp = await fetch(imageUrl, { signal: controller.signal });
        clearTimeout(timer);
        if (!imgResp.ok) {
          return res.status(400).json({ success: false, error: `Could not fetch image URL (HTTP ${imgResp.status}).` });
        }
        const buf = Buffer.from(await imgResp.arrayBuffer());
        if (buf.length > 8 * 1024 * 1024) {
          return res.status(400).json({ success: false, error: 'Image exceeds 8MB inspection limit.' });
        }
        mimeType = imgResp.headers.get('content-type') || 'image/jpeg';
        base64Data = buf.toString('base64');
      } catch (fetchErr: any) {
        return res.status(400).json({ success: false, error: `Failed to fetch rental image: ${fetchErr?.message || 'Error'}` });
      }
    }

    if (!base64Data) {
      return res.status(400).json({ success: false, error: 'Upload or provide a rental image first to run AI inspection.' });
    }

    try {
      const inspectRes = await generateStructuredJson<any>({
        ai,
        primaryModel: GEMINI_RENTAL_MODEL,
        label: 'Rentals AI Vision Inspection',
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType, data: base64Data } },
              {
                text: `Inspect this rental asset photo for Findora AI's Smart Rental Hub in Sri Lanka.
Category hint (if user already chose one): "${rawCategoryHint || 'auto'}".
Identify whether this is a "home" (house, apartment, room, villa), "land" (bare land, plot, commercial lot, estate), or "vehicle" (car, SUV, van, tuk-tuk, motorbike, lorry).
Generate:
- rentalCategory ("home" | "land" | "vehicle")
- title (concise, appealing marketplace listing title, max 90 chars)
- description (clear 2-3 sentence factual description of visible condition, amenities, surroundings)
- highlights (3 to 6 concise observed feature tags like "Tiled Floor", "Paved Road Access", "Automatic Hybrid", "Air Conditioned")
- homeSpecs (if home: bedrooms, bathrooms, sqft, furnished, parking, ac)
- landSpecs (if land: zoning in commercial|agricultural|residential|mixed, roadAccessFt, waterPowerAvailable)
- vehicleSpecs (if vehicle: vehicleType in car|suv|van|tuk_tuk|motorbike|truck|bus, transmission in automatic|manual, fuelType in petrol|diesel|hybrid|electric, seats)`,
              },
            ],
          },
        ],
        config: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              rentalCategory: { type: Type.STRING },
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
              homeSpecs: {
                type: Type.OBJECT,
                properties: {
                  bedrooms: { type: Type.NUMBER },
                  bathrooms: { type: Type.NUMBER },
                  sqft: { type: Type.NUMBER },
                  furnished: { type: Type.BOOLEAN },
                  parking: { type: Type.BOOLEAN },
                  ac: { type: Type.BOOLEAN },
                },
              },
              landSpecs: {
                type: Type.OBJECT,
                properties: {
                  zoning: { type: Type.STRING },
                  roadAccessFt: { type: Type.NUMBER },
                  waterPowerAvailable: { type: Type.BOOLEAN },
                },
              },
              vehicleSpecs: {
                type: Type.OBJECT,
                properties: {
                  vehicleType: { type: Type.STRING },
                  transmission: { type: Type.STRING },
                  fuelType: { type: Type.STRING },
                  seats: { type: Type.NUMBER },
                },
              },
            },
            required: ['rentalCategory', 'title', 'description', 'highlights'],
          },
        },
        fallback: null,
      });

      if (!inspectRes.ok || !inspectRes.data) {
        throw new Error(inspectRes.error || 'AI vision inspection failed.');
      }

      const raw = inspectRes.data;
      const detectedCat: RentalCategory = RENTAL_CATEGORIES.includes(raw.rentalCategory)
        ? raw.rentalCategory
        : RENTAL_CATEGORIES.includes(rawCategoryHint as RentalCategory)
          ? (rawCategoryHint as RentalCategory)
          : 'home';

      const normalizedSpecs = sanitizeSpecifications(
        detectedCat,
        detectedCat === 'home'
          ? raw.homeSpecs
          : detectedCat === 'land'
            ? {
                zoning: raw.landSpecs?.zoning,
                road_access_ft: raw.landSpecs?.roadAccessFt,
                water_power_available: raw.landSpecs?.waterPowerAvailable,
              }
            : {
                vehicle_type: raw.vehicleSpecs?.vehicleType,
                transmission: raw.vehicleSpecs?.transmission,
                fuel_type: raw.vehicleSpecs?.fuelType,
                seats: raw.vehicleSpecs?.seats,
              },
        []
      );

      return res.json({
        success: true,
        modelUsed: inspectRes.modelUsed || GEMINI_RENTAL_MODEL,
        inspection: {
          rentalCategory: detectedCat,
          title: String(raw.title || '').slice(0, 140),
          description: String(raw.description || '').slice(0, 2000),
          aiExtractedSpecs: {
            highlights: Array.isArray(raw.highlights)
              ? raw.highlights.map((h: any) => String(h).trim()).filter(Boolean).slice(0, 8)
              : [],
            inspectedAt: new Date().toISOString(),
            model: inspectRes.modelUsed || GEMINI_RENTAL_MODEL,
          },
          specifications: normalizedSpecs,
        },
      });
    } catch (err: any) {
      console.error('Gemini rental media inspection failed:', err?.message || err);
      return res.status(502).json({
        success: false,
        error: `AI media inspection failed: ${err?.message || 'Upstream Gemini error'}`,
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 3. List & Filter Rentals (Public + Optional Auth for mine=true)
  // ---------------------------------------------------------------------------
  app.get('/api/rentals', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Database service unavailable.' });
    }

    const category = String(req.query.category || '').trim().toLowerCase();
    const district = String(req.query.district || '').trim();
    const city = String(req.query.city || '').trim();
    const billingUnit = String(req.query.billingUnit || '').trim().toLowerCase();
    const minPrice = Number(req.query.minPrice);
    const maxPrice = Number(req.query.maxPrice);
    const q = String(req.query.q || '').trim().toLowerCase();
    const bedrooms = Number(req.query.bedrooms);
    const zoning = String(req.query.zoning || '').trim().toLowerCase();
    const vehicleType = String(req.query.vehicleType || '').trim().toLowerCase();
    const withDriverParam = String(req.query.withDriver || '').trim().toLowerCase();
    const furnishedParam = String(req.query.furnished || '').trim().toLowerCase();
    const commuteLat = Number(req.query.commuteLat);
    const commuteLng = Number(req.query.commuteLng);
    const commuteRadiusKm = Number(req.query.commuteRadiusKm);
    const startDateRaw = String(req.query.startDate || '').trim();
    const endDateRaw = String(req.query.endDate || '').trim();
    const mine = String(req.query.mine || '').trim().toLowerCase() === 'true';

    let currentUserId: string | null = null;
    if (mine) {
      const auth = await authenticateBearerToken(supabase, req);
      if (!auth.ok || !auth.user) {
        return res.status(401).json({ success: false, error: 'Sign in required to view your rental listings.' });
      }
      currentUserId = auth.user.id;
    }

    let query = supabase
      .from('rental_listings')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (mine && currentUserId) {
      query = query.eq('owner_id', currentUserId);
    } else {
      query = query.in('status', ['available', 'reserved', 'rented']);
    }

    if (RENTAL_CATEGORIES.includes(category as RentalCategory)) {
      query = query.eq('rental_category', category);
    }
    if (district) {
      query = query.ilike('district', `%${district}%`);
    }
    if (city) {
      query = query.ilike('city', `%${city}%`);
    }
    if (RENTAL_BILLING_UNITS.includes(billingUnit as RentalBillingUnit)) {
      query = query.eq('billing_unit', billingUnit);
    }
    if (Number.isFinite(minPrice) && minPrice > 0) {
      query = query.gte('price_lkr', minPrice);
    }
    if (Number.isFinite(maxPrice) && maxPrice > 0) {
      query = query.lte('price_lkr', maxPrice);
    }

    const { data: rows, error } = await query;
    if (error) {
      if (isMissingRentalTableError(error)) {
        return res.json({
          success: true,
          tablesReady: false,
          migrationFile: RENTAL_MIGRATION_FILE,
          listings: [],
        });
      }
      const classified = classifySupabaseError(error, 'rental_listings');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }

    const listingIds = (rows || []).map((r: any) => String(r.id));
    const bookingsByListing = new Map<string, Array<{ startDate: string; endDate: string; status: string }>>();

    if (listingIds.length > 0) {
      const { data: bookingRows, error: bookingErr } = await supabase
        .from('rental_bookings_agreements')
        .select('listing_id, start_date, end_date, status')
        .in('listing_id', listingIds)
        .in('status', BOOKING_BLOCKING_STATUSES);

      if (!bookingErr && Array.isArray(bookingRows)) {
        for (const b of bookingRows) {
          const lid = String(b.listing_id);
          const list = bookingsByListing.get(lid) || [];
          list.push({
            startDate: String(b.start_date),
            endDate: String(b.end_date),
            status: String(b.status),
          });
          bookingsByListing.set(lid, list);
        }
      }
    }

    const reqStart = startDateRaw ? new Date(startDateRaw) : null;
    const reqEnd = endDateRaw ? new Date(endDateRaw) : null;
    const filterByDates =
      reqStart && reqEnd && !Number.isNaN(reqStart.getTime()) && !Number.isNaN(reqEnd.getTime()) && reqEnd > reqStart;

    const hasCommuteFilter =
      Number.isFinite(commuteLat) &&
      Number.isFinite(commuteLng) &&
      Number.isFinite(commuteRadiusKm) &&
      commuteRadiusKm > 0;

    let bounds: { south: number; west: number; north: number; east: number } | null = null;
    if (typeof req.query.bounds === 'string' && req.query.bounds.trim()) {
      const parts = req.query.bounds.split(',').map((p) => Number(p.trim()));
      if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
        bounds = { south: parts[0], west: parts[1], north: parts[2], east: parts[3] };
      }
    }

    const filtered = (rows || []).filter((row: any) => {
      const specs = row.specifications && typeof row.specifications === 'object' ? row.specifications : {};
      if (q) {
        const haystack = `${row.title || ''} ${row.description || ''} ${row.district || ''} ${row.city || ''} ${JSON.stringify(specs)} ${JSON.stringify(row.ai_extracted_specs || {})}`.toLowerCase();
        const terms = q.split(/\s+/).filter((t) => t.length >= 2);
        if (terms.length > 0 && !terms.some((term) => haystack.includes(term))) {
          return false;
        }
      }
      if (Number.isFinite(bedrooms) && bedrooms > 0) {
        if (Number(specs.bedrooms || 0) < bedrooms) return false;
      }
      if (zoning && String(specs.zoning || '').toLowerCase() !== zoning) {
        return false;
      }
      if (vehicleType && String(specs.vehicle_type || '').toLowerCase() !== vehicleType) {
        return false;
      }
      if (withDriverParam === 'true' && !specs.with_driver_available) {
        return false;
      }
      if (furnishedParam === 'true' && !specs.furnished) {
        return false;
      }
      if (hasCommuteFilter) {
        const dist = calculateHaversineKm(commuteLat, commuteLng, Number(row.latitude), Number(row.longitude));
        if (dist > commuteRadiusKm) return false;
      }
      if (bounds) {
        const lat = Number(row.latitude);
        const lng = Number(row.longitude);
        if (lat < bounds.south || lat > bounds.north || lng < bounds.west || lng > bounds.east) {
          return false;
        }
      }
      if (filterByDates && reqStart && reqEnd) {
        const existingRanges = bookingsByListing.get(String(row.id)) || [];
        const hasConflict = existingRanges.some((r) => {
          const bStart = new Date(r.startDate);
          const bEnd = new Date(r.endDate);
          return bEnd > reqStart && bStart < reqEnd;
        });
        if (hasConflict) return false;
      }
      return true;
    });

    const serialized = filtered.map((row: any) => {
      const item = serializeRentalListing(row, bookingsByListing.get(String(row.id)) || []);
      if (hasCommuteFilter) {
        return {
          ...item,
          commuteDistanceKm: Number(calculateHaversineKm(commuteLat, commuteLng, item.latitude, item.longitude).toFixed(2)),
        };
      }
      return item;
    });

    return res.json({
      success: true,
      tablesReady: true,
      listings: serialized,
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Create Rental Listing (Authenticated Owner)
  // ---------------------------------------------------------------------------
  app.post('/api/rentals', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Database service unavailable.' });
    }
    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user) {
      return res.status(401).json({ success: false, error: auth.error || 'Sign in required to publish a rental listing.' });
    }

    const rentalCategory = String(req.body?.rentalCategory || '').trim().toLowerCase() as RentalCategory;
    if (!RENTAL_CATEGORIES.includes(rentalCategory)) {
      return res.status(400).json({ success: false, error: 'Invalid rental category. Choose home, land, or vehicle.' });
    }

    const title = String(req.body?.title || '').trim();
    if (title.length < 3 || title.length > 180) {
      return res.status(400).json({ success: false, error: 'Title must be between 3 and 180 characters.' });
    }

    const description = String(req.body?.description || '').trim().slice(0, 4000);
    const district = String(req.body?.district || '').trim().slice(0, 100);
    const city = String(req.body?.city || '').trim().slice(0, 120);
    if (!district) {
      return res.status(400).json({ success: false, error: 'District is required.' });
    }

    const latitude = Number(req.body?.latitude);
    const longitude = Number(req.body?.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return res.status(400).json({ success: false, error: 'Valid map coordinates are required.' });
    }

    const billingUnit = String(req.body?.billingUnit || 'month').trim().toLowerCase() as RentalBillingUnit;
    if (!RENTAL_BILLING_UNITS.includes(billingUnit)) {
      return res.status(400).json({ success: false, error: 'Invalid billing unit.' });
    }

    const priceLkr = Number(req.body?.priceLkr);
    if (!Number.isFinite(priceLkr) || priceLkr <= 0 || priceLkr > 1000000000) {
      return res.status(400).json({ success: false, error: 'Price (LKR) must be greater than zero.' });
    }

    const securityDepositLkr = Math.max(0, Number(req.body?.securityDepositLkr) || 0);
    const minDuration = Math.max(1, Math.min(3650, Math.round(Number(req.body?.minDuration) || 1)));

    const images = Array.isArray(req.body?.images)
      ? req.body.images
          .map((u: any) => String(u || '').trim())
          .filter((u: string) => isSafeHttpsImageUrl(u))
          .slice(0, 8)
      : [];

    const videoTourUrl =
      typeof req.body?.videoTourUrl === 'string' && isSafeHttpsImageUrl(req.body.videoTourUrl.trim())
        ? req.body.videoTourUrl.trim()
        : null;

    const polygon = rentalCategory === 'land' ? sanitizePolygon(req.body?.landBoundaryPolygon) : [];
    const specifications = sanitizeSpecifications(rentalCategory, req.body?.specifications, polygon);
    const aiExtractedSpecs =
      req.body?.aiExtractedSpecs && typeof req.body.aiExtractedSpecs === 'object'
        ? req.body.aiExtractedSpecs
        : {};

    const insertPayload = {
      owner_id: auth.user.id,
      rental_category: rentalCategory,
      status: 'available',
      title,
      description,
      images,
      video_tour_url: videoTourUrl,
      ai_extracted_specs: aiExtractedSpecs,
      district,
      city,
      latitude,
      longitude,
      land_boundary_polygon: polygon,
      price_lkr: priceLkr,
      billing_unit: billingUnit,
      security_deposit_lkr: securityDepositLkr,
      min_duration: minDuration,
      specifications,
      is_verified: false,
    };

    const { data: created, error } = await supabase
      .from('rental_listings')
      .insert(insertPayload)
      .select('*')
      .single();

    if (error) {
      if (isMissingRentalTableError(error)) {
        return res.status(503).json({
          success: false,
          tablesReady: false,
          migrationFile: RENTAL_MIGRATION_FILE,
          error: `Smart Rental Hub tables are not yet applied. Run ${RENTAL_MIGRATION_FILE} in Supabase.`,
        });
      }
      const classified = classifySupabaseError(error, 'rental_listings');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }

    return res.status(201).json({
      success: true,
      listing: serializeRentalListing(created, []),
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Update / Delete Rental Listing (Owner Only)
  // ---------------------------------------------------------------------------
  app.patch('/api/rentals/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Database service unavailable.' });
    }
    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user) {
      return res.status(401).json({ success: false, error: auth.error || 'Authentication required.' });
    }

    const listingId = String(req.params.id || '').trim();
    const { data: existing, error: fetchErr } = await supabase
      .from('rental_listings')
      .select('*')
      .eq('id', listingId)
      .maybeSingle();

    if (fetchErr) {
      const classified = classifySupabaseError(fetchErr, 'rental_listings');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Rental listing not found.' });
    }
    if (String(existing.owner_id) !== String(auth.user.id)) {
      return res.status(403).json({ success: false, error: 'Only the listing owner can update this rental.' });
    }

    const patch: Record<string, any> = {};
    if (typeof req.body?.status === 'string' && RENTAL_LISTING_STATUSES.includes(req.body.status as RentalListingStatus)) {
      patch.status = req.body.status;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim().length >= 3) {
      patch.title = req.body.title.trim().slice(0, 180);
    }
    if (typeof req.body?.description === 'string') {
      patch.description = req.body.description.trim().slice(0, 4000);
    }
    if (Number.isFinite(Number(req.body?.priceLkr)) && Number(req.body.priceLkr) > 0) {
      patch.price_lkr = Number(req.body.priceLkr);
    }
    if (Number.isFinite(Number(req.body?.securityDepositLkr)) && Number(req.body.securityDepositLkr) >= 0) {
      patch.security_deposit_lkr = Number(req.body.securityDepositLkr);
    }

    const { data: updated, error: updateErr } = await supabase
      .from('rental_listings')
      .update(patch)
      .eq('id', listingId)
      .select('*')
      .single();

    if (updateErr) {
      const classified = classifySupabaseError(updateErr, 'rental_listings');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }

    return res.json({ success: true, listing: serializeRentalListing(updated, []) });
  });

  app.delete('/api/rentals/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Database service unavailable.' });
    }
    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user) {
      return res.status(401).json({ success: false, error: auth.error || 'Authentication required.' });
    }

    const listingId = String(req.params.id || '').trim();
    const { data: existing, error: fetchErr } = await supabase
      .from('rental_listings')
      .select('id, owner_id')
      .eq('id', listingId)
      .maybeSingle();

    if (fetchErr) {
      const classified = classifySupabaseError(fetchErr, 'rental_listings');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Rental listing not found.' });
    }
    if (String(existing.owner_id) !== String(auth.user.id)) {
      return res.status(403).json({ success: false, error: 'Only the listing owner can delete this rental.' });
    }

    const { error: delErr } = await supabase.from('rental_listings').delete().eq('id', listingId);
    if (delErr) {
      const classified = classifySupabaseError(delErr, 'rental_listings');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
    return res.json({ success: true });
  });

  // ---------------------------------------------------------------------------
  // 6. Get My Rental Bookings & Agreements (Renter or Owner)
  // ---------------------------------------------------------------------------
  app.get('/api/rentals/bookings', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Database service unavailable.' });
    }
    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user) {
      return res.status(401).json({ success: false, error: auth.error || 'Sign in required to view bookings.' });
    }

    const uid = auth.user.id;
    const { data: bookings, error } = await supabase
      .from('rental_bookings_agreements')
      .select('*')
      .or(`renter_id.eq.${uid},owner_id.eq.${uid}`)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      if (isMissingRentalTableError(error)) {
        return res.json({ success: true, tablesReady: false, migrationFile: RENTAL_MIGRATION_FILE, bookings: [] });
      }
      const classified = classifySupabaseError(error, 'rental_bookings_agreements');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }

    const listingIds = Array.from(new Set((bookings || []).map((b: any) => String(b.listing_id))));
    const listingMap = new Map<string, any>();
    if (listingIds.length > 0) {
      const { data: listings } = await supabase.from('rental_listings').select('*').in('id', listingIds);
      for (const l of listings || []) {
        listingMap.set(String(l.id), l);
      }
    }

    const enriched = (bookings || []).map((b: any) => {
      const listing = listingMap.get(String(b.listing_id)) || {
        id: b.listing_id,
        title: 'Rental Asset',
        rental_category: 'home',
        district: '',
        city: '',
        billing_unit: 'month',
        images: [],
      };
      const expectedHash = buildCanonicalAgreementCommitment({
        listingId: String(b.listing_id),
        renterId: String(b.renter_id),
        ownerId: String(b.owner_id),
        startDateIso: String(b.start_date),
        endDateIso: String(b.end_date),
        calculatedTotalLkr: Number(b.calculated_total_lkr),
        depositLkr: Number(b.deposit_lkr),
        selectedOptions: b.selected_options || {},
      });
      const integrityVerified = expectedHash === String(b.digital_agreement_hash);

      return {
        id: String(b.id),
        listingId: String(b.listing_id),
        renterId: String(b.renter_id),
        ownerId: String(b.owner_id),
        role: String(b.owner_id) === String(uid) ? 'owner' : 'renter',
        startDate: String(b.start_date),
        endDate: String(b.end_date),
        selectedOptions: b.selected_options || {},
        calculatedTotalLkr: Number(b.calculated_total_lkr),
        depositLkr: Number(b.deposit_lkr),
        status: String(b.status),
        digitalAgreementHash: String(b.digital_agreement_hash),
        blockchainTxHash: b.blockchain_tx_hash ? String(b.blockchain_tx_hash) : null,
        createdAt: String(b.created_at),
        listing: serializeRentalListing(listing, []),
        agreementSummary: buildDigitalAgreementSummary({ booking: b, listing, integrityVerified }),
      };
    });

    return res.json({
      success: true,
      tablesReady: true,
      bookings: enriched,
      cardanoStatus: getCardanoConfigStatus().status,
      midnightStatus: getMidnightConfigStatus(),
    });
  });

  // ---------------------------------------------------------------------------
  // 7. Book & Generate Cryptographic Digital Rental Agreement
  // ---------------------------------------------------------------------------
  app.post('/api/rentals/:id/book-and-seal', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Database service unavailable.' });
    }
    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user) {
      return res.status(401).json({ success: false, error: auth.error || 'Sign in required to reserve this rental.' });
    }

    const listingId = String(req.params.id || '').trim();
    const { data: listing, error: listErr } = await supabase
      .from('rental_listings')
      .select('*')
      .eq('id', listingId)
      .maybeSingle();

    if (listErr) {
      const classified = classifySupabaseError(listErr, 'rental_listings');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
    if (!listing) {
      return res.status(404).json({ success: false, error: 'Rental listing not found.' });
    }
    if (String(listing.owner_id) === String(auth.user.id)) {
      return res.status(400).json({ success: false, error: 'Owners cannot book their own rental listing.' });
    }
    if (listing.status === 'maintenance') {
      return res.status(400).json({ success: false, error: 'This rental listing is currently under maintenance.' });
    }

    const startDate = new Date(String(req.body?.startDate || ''));
    const endDate = new Date(String(req.body?.endDate || ''));
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      return res.status(400).json({ success: false, error: 'Valid start and end dates are required (end date must be after start date).' });
    }

    // Check overlapping active/pending bookings
    const { data: overlapping, error: overlapErr } = await supabase
      .from('rental_bookings_agreements')
      .select('id, start_date, end_date, status')
      .eq('listing_id', listingId)
      .in('status', BOOKING_BLOCKING_STATUSES)
      .lt('start_date', endDate.toISOString())
      .gt('end_date', startDate.toISOString());

    if (overlapErr) {
      const classified = classifySupabaseError(overlapErr, 'rental_bookings_agreements');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
    if (Array.isArray(overlapping) && overlapping.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'Selected dates overlap with an existing reservation. Choose a different date range.',
      });
    }

    const withDriver = Boolean(req.body?.withDriver);
    const estimatedKm = Math.max(0, Math.min(50000, Math.round(Number(req.body?.estimatedKm) || 0)));
    const pricing = computeAuthoritativeRentalPrice({
      listing,
      startDate,
      endDate,
      withDriver,
      estimatedKm,
    });

    const selectedOptions = {
      withDriver: Boolean(withDriver && listing.specifications?.with_driver_available),
      estimatedKm,
      billableUnits: pricing.billableUnits,
      billingUnit: pricing.billingUnit,
      baseRentTotalLkr: pricing.baseRentTotalLkr,
      driverFeeLkr: pricing.driverFeeLkr,
      extraKmFeeLkr: pricing.extraKmFeeLkr,
    };

    const startDateIso = startDate.toISOString();
    const endDateIso = endDate.toISOString();
    const digitalAgreementHash = buildCanonicalAgreementCommitment({
      listingId: String(listing.id),
      renterId: String(auth.user.id),
      ownerId: String(listing.owner_id),
      startDateIso,
      endDateIso,
      calculatedTotalLkr: pricing.subtotalRentalLkr,
      depositLkr: pricing.depositLkr,
      selectedOptions,
    });

    const submittedTxHash = typeof req.body?.txHash === 'string' ? req.body.txHash.trim().toLowerCase() : '';
    let verifiedTxHash: string | null = null;
    if (submittedTxHash) {
      if (!isValidCardanoTxHash(submittedTxHash)) {
        return res.status(400).json({ success: false, error: 'Submitted Cardano transaction hash must be a 64-character hex string.' });
      }
      const cardanoCfg = getCardanoConfigStatus().status;
      if (cardanoCfg.verifySupported) {
        try {
          const check = await verifyCardanoTestnetTransaction({ txHash: submittedTxHash });
          if (check.found) {
            verifiedTxHash = submittedTxHash;
          }
        } catch (verifyErr: any) {
          console.warn('Optional booking Cardano tx check warning:', verifyErr?.message || verifyErr);
        }
      }
    }

    const { data: booking, error: insertErr } = await supabase
      .from('rental_bookings_agreements')
      .insert({
        listing_id: listing.id,
        renter_id: auth.user.id,
        owner_id: listing.owner_id,
        start_date: startDateIso,
        end_date: endDateIso,
        selected_options: selectedOptions,
        calculated_total_lkr: pricing.subtotalRentalLkr,
        deposit_lkr: pricing.depositLkr,
        status: 'pending',
        digital_agreement_hash: digitalAgreementHash,
        blockchain_tx_hash: verifiedTxHash,
      })
      .select('*')
      .single();

    if (insertErr) {
      const classified = classifySupabaseError(insertErr, 'rental_bookings_agreements');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }

    // Fire Web Push Notification to Owner
    try {
      const eventKey = `rental-booking-${booking.id}`;
      await enqueuePushNotification(supabase, String(listing.owner_id), eventKey, 'rental_booking', {
        title: `New Rental Request: ${listing.title}`,
        body: `Reservation for ${pricing.billableUnits} ${pricing.billingUnit}(s) — LKR ${pricing.subtotalRentalLkr.toLocaleString()} sealed with agreement ${digitalAgreementHash.slice(0, 10)}...`,
        url: '/#rentals',
        tag: `rental-${listing.id}`,
      });
      await processPushQueue(supabase, 5, eventKey);
    } catch (pushErr: any) {
      console.warn('Rental booking web push warning:', pushErr?.message || pushErr);
    }

    return res.status(201).json({
      success: true,
      booking: {
        id: String(booking.id),
        listingId: String(booking.listing_id),
        renterId: String(booking.renter_id),
        ownerId: String(booking.owner_id),
        role: 'renter',
        startDate: String(booking.start_date),
        endDate: String(booking.end_date),
        selectedOptions: booking.selected_options || {},
        calculatedTotalLkr: Number(booking.calculated_total_lkr),
        depositLkr: Number(booking.deposit_lkr),
        status: String(booking.status),
        digitalAgreementHash: String(booking.digital_agreement_hash),
        blockchainTxHash: booking.blockchain_tx_hash ? String(booking.blockchain_tx_hash) : null,
        createdAt: String(booking.created_at),
        listing: serializeRentalListing(listing, []),
        agreementSummary: buildDigitalAgreementSummary({ booking, listing, integrityVerified: true }),
      },
      cardanoStatus: getCardanoConfigStatus().status,
      midnightStatus: getMidnightConfigStatus(),
    });
  });

  // ---------------------------------------------------------------------------
  // 8. Owner Booking Status Management (Approve / Activate / Complete / Cancel)
  // ---------------------------------------------------------------------------
  app.patch('/api/rentals/bookings/:bookingId/status', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Database service unavailable.' });
    }
    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user) {
      return res.status(401).json({ success: false, error: auth.error || 'Authentication required.' });
    }

    const bookingId = String(req.params.bookingId || '').trim();
    const nextStatus = String(req.body?.status || '').trim().toLowerCase();
    if (!['approved', 'active', 'completed', 'cancelled'].includes(nextStatus)) {
      return res.status(400).json({ success: false, error: 'Invalid booking status transition.' });
    }

    const { data: booking, error: fetchErr } = await supabase
      .from('rental_bookings_agreements')
      .select('*')
      .eq('id', bookingId)
      .maybeSingle();

    if (fetchErr || !booking) {
      return res.status(fetchErr ? 500 : 404).json({ success: false, error: 'Booking not found.' });
    }

    const isOwner = String(booking.owner_id) === String(auth.user.id);
    const isRenter = String(booking.renter_id) === String(auth.user.id);
    if (!isOwner && !isRenter) {
      return res.status(403).json({ success: false, error: 'Unauthorized to modify this booking.' });
    }
    if (!isOwner && nextStatus !== 'cancelled') {
      return res.status(403).json({ success: false, error: 'Only the property/vehicle owner can approve or complete a booking.' });
    }

    const { data: updated, error: updateErr } = await supabase
      .from('rental_bookings_agreements')
      .update({ status: nextStatus })
      .eq('id', bookingId)
      .select('*')
      .single();

    if (updateErr) {
      const classified = classifySupabaseError(updateErr, 'rental_bookings_agreements');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }

    return res.json({ success: true, booking: updated });
  });

  // ---------------------------------------------------------------------------
  // 9. Cryptographic Integrity Check & Optional Cardano Testnet Anchoring
  // ---------------------------------------------------------------------------
  app.post('/api/rentals/bookings/:bookingId/seal-blockchain', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Database service unavailable.' });
    }
    const auth = await authenticateBearerToken(supabase, req);
    if (!auth.ok || !auth.user) {
      return res.status(401).json({ success: false, error: auth.error || 'Authentication required.' });
    }

    const bookingId = String(req.params.bookingId || '').trim();
    const { data: booking, error: fetchErr } = await supabase
      .from('rental_bookings_agreements')
      .select('*')
      .eq('id', bookingId)
      .maybeSingle();

    if (fetchErr) {
      const classified = classifySupabaseError(fetchErr, 'rental_bookings_agreements');
      return res.status(classified.status).json({ success: false, error: classified.error });
    }
    if (!booking) {
      return res.status(404).json({ success: false, error: 'Rental booking not found.' });
    }
    if (String(booking.renter_id) !== String(auth.user.id) && String(booking.owner_id) !== String(auth.user.id)) {
      return res.status(403).json({ success: false, error: 'Only agreement participants can verify or anchor this booking.' });
    }

    const recomputedHash = buildCanonicalAgreementCommitment({
      listingId: String(booking.listing_id),
      renterId: String(booking.renter_id),
      ownerId: String(booking.owner_id),
      startDateIso: String(booking.start_date),
      endDateIso: String(booking.end_date),
      calculatedTotalLkr: Number(booking.calculated_total_lkr),
      depositLkr: Number(booking.deposit_lkr),
      selectedOptions: booking.selected_options || {},
    });

    const integrityVerified = recomputedHash === String(booking.digital_agreement_hash);
    const cardanoStatus = getCardanoConfigStatus().status;
    const midnightStatus = getMidnightConfigStatus();

    const submittedTxHash = String(req.body?.txHash || booking.blockchain_tx_hash || '').trim().toLowerCase();
    let chainVerification: any = null;
    let storedTxHash: string | null = booking.blockchain_tx_hash ? String(booking.blockchain_tx_hash) : null;

    if (submittedTxHash) {
      if (!isValidCardanoTxHash(submittedTxHash)) {
        return res.status(400).json({
          success: false,
          error: 'Transaction hash must be a valid 64-character hexadecimal Cardano Preprod/Preview tx hash.',
        });
      }
      if (!cardanoStatus.verifySupported) {
        return res.status(503).json({
          success: false,
          error: `Cardano testnet verification is not enabled on this server (${cardanoStatus.missingConfig.join(', ') || 'disabled'}).`,
          integrityVerified,
          recomputedHash,
          cardanoStatus,
          midnightStatus,
        });
      }

      try {
        chainVerification = await verifyCardanoTestnetTransaction({
          txHash: submittedTxHash,
          expectedCommitmentHash: req.body?.requireCip20Match ? String(booking.digital_agreement_hash) : undefined,
        });
        if (chainVerification.found && chainVerification.status !== 'failed') {
          storedTxHash = submittedTxHash;
          await supabase
            .from('rental_bookings_agreements')
            .update({ blockchain_tx_hash: storedTxHash })
            .eq('id', bookingId);
        }
      } catch (verifyErr: any) {
        return res.status(502).json({
          success: false,
          error: verifyErr?.message || 'Failed verifying Cardano testnet transaction.',
          integrityVerified,
          recomputedHash,
          cardanoStatus,
          midnightStatus,
        });
      }
    }

    return res.json({
      success: true,
      integrityVerified,
      digitalAgreementHash: String(booking.digital_agreement_hash),
      recomputedHash,
      blockchainTxHash: storedTxHash,
      chainVerification,
      cardanoStatus,
      midnightStatus,
      cip20Instruction: `To anchor this agreement externally on Cardano ${cardanoStatus.network === 'invalid' ? 'preprod' : cardanoStatus.network}, include CIP-20 metadata label 674 msg: ["${String(booking.digital_agreement_hash)}"] and submit the resulting 64-hex txHash above.`,
    });
  });
}
