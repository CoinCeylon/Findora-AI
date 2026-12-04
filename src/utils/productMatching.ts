/**
 * Findora AI: Location-Based Product Matching & Synonym Grounding
 * Matches AI-detected video items against real catalog products from approved partner stores.
 * Enforces consistent 3.0 km radius filtering, multilingual translations (English, Sinhala, Tamil),
 * verified synonyms (e.g. Avocado <=> Butter fruit), and exact unmatched diagnostics.
 */
import { Product, Store, UserLocation } from '../types';
import { 
  getStoreDistanceToCustomer, 
  getCustomerCoordinates, 
  getStoreCoordinates, 
  formatDistance 
} from './geoUtils';

export const MAX_DISCOVERY_RADIUS_KM = 3.0;

export interface NearbyStoreInfo {
  store: Store;
  distanceKm: number;
  distanceFormatted: string;
}

export interface CandidateProductWithLocation extends Product {
  storeName: string;
  distanceKm: number;
  distanceFormatted: string;
}

export type MatchType = 
  | 'exact_title' 
  | 'alternate_name' 
  | 'sinhala_tamil' 
  | 'synonym' 
  | 'brand' 
  | 'variant' 
  | 'none';

export interface MatchResult {
  score: number;
  matchType: MatchType;
  reason: string;
  matchReason?: string;
  matchConfidence?: 'high' | 'medium' | 'uncertain' | 'none';
}

export interface UnmatchedExplanation {
  reason: string;
  nextStep: string;
}

// Multilingual and regional agricultural synonym groups
export const SYNONYM_GROUPS: string[][] = [
  ['avocado', 'butter fruit', 'butterfruit', 'aligatopera', 'alligator pear', 'අලිගැටපේර', 'வெண்ணைப் பழம்', 'vennaipazham', 'vennai pazham'],
  ['milk', 'fresh milk', 'full cream milk', 'whole milk', 'cow milk', 'pasum paal', 'kiri', 'කිරි', 'නැවුම් කිරි', 'පස්ගෝරස', 'பால்', 'பசும்பால்', 'முழுக் கொழுப்பு பால்'],
  ['eggplant', 'brinjal', 'aubergine', 'wambatu', 'batu', 'වම්බටු', 'கத்தரிக்காய்', 'kathirikkai'],
  ['okra', 'ladys finger', "lady's finger", 'bhindi', 'bandakka', 'බණ්ඩක්කා', 'வெண்டைக்காய்', 'vendaikkai'],
  ['coriander', 'cilantro', 'koththamalli', 'kothamalli', 'dhaniya', 'කොත්තමල්ලි', 'கொத்தமல்லி'],
  ['bitter gourd', 'karawila', 'karela', 'කරවිල', 'පාවක්කායි', 'பாகற்காய்', 'pavakkai'],
  ['snake gourd', 'pathola', 'පතෝල', 'புடலங்காய்', 'pudalangai'],
  ['ash gourd', 'winter melon', 'alu puhul', 'puhuul', 'අළු පුහුල්', 'சாம்பல் பூசணி'],
  ['fenugreek', 'methi', 'uluhal', 'උළුහාල්', 'வெந்தயம்', 'venthayam'],
  ['turmeric', 'haldi', 'kaha', 'කහ', 'மஞ்சள்', 'manjal'],
  ['cardamom', 'elachi', 'enasal', 'එනසාල්', 'ஏலக்காய்', 'yelakkai'],
  ['cinnamon', 'ceylon cinnamon', 'kurundu', 'කුරුඳු', 'இலவங்கப்பட்டை', 'karuvapattai', 'lavangam'],
  ['clove', 'cloves', 'karabu nati', 'කරාබුනැටි', 'கிராம்பு', 'kirambu'],
  ['black pepper', 'pepper', 'peppercorn', 'gammiris', 'ගම්මිරිස්', 'මිළගු', 'மிளகு', 'milagu'],
  ['chili powder', 'chilli powder', 'miris kudu', 'මිරිස් කුඩු', 'මිළගායි තූල්', 'மிளகாய் தூள்'],
  ['garlic', 'lahsun', 'sudu lunu', 'සුදු ළූණු', 'பூண்டு', 'poondu'],
  ['red onion', 'shallots', 'shallot', 'rathu lunu', 'රතු ළූණු', 'சின்ன வெங்காயம்'],
  ['big onion', 'bombay onion', 'onion', 'loku lunu', 'ලොකු ළූණු', 'பெரிய வெங்காயம்'],
  ['potato', 'potatoes', 'aloo', 'ala', 'අල', 'உருளைக்கிழங்கு'],
  ['tomato', 'tomatoes', 'thakkali', 'තක්කාලි', 'தக்காளி'],
  ['coconut milk', 'pol kiri', 'පොල් කිරි', 'தேங்காய்ப்பால்'],
  ['coconut oil', 'pol thel', 'පොල් තෙල්', 'தேங்காய் எண்ணெய்'],
  ['curd', 'buffalo curd', 'me kiri', 'මී කිරි', 'தயிர்'],
  ['jaggery', 'hakuru', 'හකුරු', 'வெல்லம்'],
  ['treacle', 'kithul peni', 'කිතුල් පැණි', 'பாகு'],
  ['tea', 'ceylon tea', 'the kola', 'the kudu', 'තේ', 'තේ කොළ', 'தேயிலை'],
  ['wheat flour', 'flour', 'atta', 'maida', 'paan piti', 'පාන් පිටි', 'கோதுமை மா'],
  ['rice', 'samba', 'keeri samba', 'red rice', 'rathu kakulu', 'කැකුළු සහල්', 'සහල්', 'அரிசி'],
  ['dhal', 'dal', 'lentils', 'red lentils', 'masoor dhal', 'mysore dhal', 'parippu', 'පරිප්පු', 'பருப்பு'],
  ['chickpeas', 'garbanzo', 'chana', 'kadala', 'කඩල', 'கொண்டைக்கடலை'],
  ['green gram', 'mung bean', 'moong', 'mun eta', 'මුං ඇට', 'பாசிப்பயறு']
];

// Stopwords to exclude from loose keyword overlap to avoid false positive matches
export const STOPWORDS = new Set([
  'the', 'and', 'with', 'for', 'from', 'pack', 'fresh', 'organic', 'pure',
  'bottle', 'piece', 'unit', 'kg', '500g', '250g', '1l', 'tray', 'box', 'can',
  'leaf', 'whole', 'powder', 'cut', 'best', 'quality', 'natural', 'oil', 'apple'
]);

/**
 * Returns approved partner stores located strictly within 3.0 km of the customer's coordinates.
 */
export const getApprovedStoresWithin3km = (
  location: UserLocation,
  stores: Store[]
): NearbyStoreInfo[] => {
  const custCoords = getCustomerCoordinates(location);
  if (!custCoords) {
    return [];
  }

  return stores
    .filter(s => s.status === 'approved')
    .map(store => {
      const distanceKm = getStoreDistanceToCustomer(store, location);
      return {
        store,
        distanceKm: distanceKm ?? 9999,
        distanceFormatted: formatDistance(distanceKm)
      };
    })
    .filter(item => item.distanceKm !== null && item.distanceKm <= MAX_DISCOVERY_RADIUS_KM)
    .sort((a, b) => a.distanceKm - b.distanceKm);
};

/**
 * Returns all real, published, non-archived, in-stock products from stores within 3.0 km.
 */
export const getCandidateProductsWithin3km = (
  location: UserLocation,
  stores: Store[],
  products: Product[]
): CandidateProductWithLocation[] => {
  const nearbyStores = getApprovedStoresWithin3km(location, stores);
  if (nearbyStores.length === 0) {
    return [];
  }

  const nearbyMap = new Map<string, NearbyStoreInfo>(
    nearbyStores.map(ns => [ns.store.id, ns])
  );

  return products
    .filter(p => !p.isArchived && p.isPublished !== false)
    .filter(p => p.stockState !== 'out_of_stock' && (p.quantityAvailable === undefined || p.quantityAvailable > 0))
    .filter(p => nearbyMap.has(p.storeId))
    .map(p => {
      const storeInfo = nearbyMap.get(p.storeId)!;
      return {
        ...p,
        storeName: storeInfo.store.name,
        distanceKm: storeInfo.distanceKm,
        distanceFormatted: storeInfo.distanceFormatted
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
};

/**
 * Matches an AI detection against a catalog product using title, brand, aliases,
 * descriptions, categories, packaging, spelling variants, and Sinhala/Tamil transliterations.
 */
export const matchDetectionAgainstCandidate = (
  det: any,
  cand: Product
): MatchResult => {
  const rawTerms = [
    det.label ? String(det.label).toLowerCase().trim() : '',
    det.canonicalName ? String(det.canonicalName).toLowerCase().trim() : '',
    ...(Array.isArray(det.alternateNames) ? det.alternateNames.map((a: string) => String(a).toLowerCase().trim()) : []),
    det.nameSi ? String(det.nameSi).toLowerCase().trim() : '',
    det.nameTa ? String(det.nameTa).toLowerCase().trim() : ''
  ].filter(Boolean);

  const candTitle = cand.title.toLowerCase().trim();
  const candAliases = (cand.aliases || []).map((a: string) => a.toLowerCase().trim());
  const candBrand = (cand.brand || '').toLowerCase().trim();
  const candDesc = ((cand as any).description || cand.attributes?.description || '').toLowerCase().trim();
  const candCategory = (cand.categoryId || '').toLowerCase().trim();
  const candUnitSpec = (cand.unitSpec || '').toLowerCase().trim();

  const makeResult = (score: number, matchType: MatchType, reason: string): MatchResult => {
    let matchConfidence: 'high' | 'medium' | 'uncertain' | 'none' = 'none';
    if (score >= 85) matchConfidence = 'high';
    else if (score >= 60) matchConfidence = 'medium';
    else if (score > 0) matchConfidence = 'uncertain';
    return {
      score,
      matchType,
      reason,
      matchReason: reason,
      matchConfidence
    };
  };

  // 1. Direct title equality or alias match
  const isDirect = rawTerms.some(term => candTitle === term || candAliases.includes(term));
  if (isDirect) {
    return makeResult(100, 'exact_title', `Direct catalog match on "${cand.title}".`);
  }

  // 2. Verified regional / agricultural synonym match (e.g. Avocado <=> Butter fruit)
  for (const synGroup of SYNONYM_GROUPS) {
    const detHasSyn = rawTerms.some(term => synGroup.some(s => term.includes(s) || s.includes(term)));
    const candHasSyn = synGroup.some(s => 
      candTitle.includes(s) || 
      candAliases.some(a => a.includes(s)) ||
      candDesc.includes(s)
    );

    if (detHasSyn && candHasSyn) {
      const matchedSynName = synGroup.find(s => candTitle.includes(s) || candAliases.some(a => a.includes(s))) || synGroup[1];
      return makeResult(
        95,
        'alternate_name',
        `Matched via alternate name: "${matchedSynName}" is an established equivalent for "${det.canonicalName || det.label}".`
      );
    }
  }

  // 3. Multilingual Sinhala / Tamil Match
  if (det.nameSi && (candTitle.includes(det.nameSi) || candAliases.some(a => a.includes(det.nameSi)) || candDesc.includes(det.nameSi))) {
    return makeResult(90, 'sinhala_tamil', `Matched via Sinhala name ("${det.nameSi}") in catalog item "${cand.title}".`);
  }
  if (det.nameTa && (candTitle.includes(det.nameTa) || candAliases.some(a => a.includes(det.nameTa)) || candDesc.includes(det.nameTa))) {
    return makeResult(90, 'sinhala_tamil', `Matched via Tamil name ("${det.nameTa}") in catalog item "${cand.title}".`);
  }

  // 4. Substring / phrase match on title or aliases
  const phraseMatch = rawTerms.some(term => 
    term.length >= 4 && (candTitle.includes(term) || candAliases.some(a => a.includes(term)))
  );
  if (phraseMatch) {
    return makeResult(80, 'synonym', `Product title matches identified search term ("${cand.title}").`);
  }

  // 5. Brand match + Category check
  if (candBrand && rawTerms.some(term => term.includes(candBrand))) {
    if (!det.category || !candCategory || det.category === candCategory) {
      return makeResult(75, 'brand', `Brand and category match for "${cand.brand}" (${cand.title}).`);
    }
  }

  // 6. Meaningful non-stopword keyword overlap
  const meaningfulWords = (det.canonicalName || det.label || '')
    .toLowerCase()
    .split(/[\s,.-]+/)
    .filter((w: string) => w.length >= 4 && !STOPWORDS.has(w));

  const overlap = meaningfulWords.filter((w: string) => 
    candTitle.includes(w) || candAliases.some(a => a.includes(w))
  );

  if (overlap.length > 0) {
    if (!det.category || !candCategory || det.category === candCategory) {
      return makeResult(
        Math.min(70, overlap.length * 30),
        'variant',
        `Keyword match on "${overlap.join(', ')}" in "${cand.title}".`
      );
    }
  }

  return makeResult(0, 'none', 'No catalog match found.');
};

/**
 * Investigates why a detection did not return a match, reporting the real cause:
 * - Missing coordinates
 * - Outside 3.0 km search radius
 * - Unavailable stock
 * - Unpublished or archived product
 * - Name mismatch / catalog absence
 */
export const explainUnmatchedReason = (
  det: any,
  location: UserLocation,
  stores: Store[],
  products: Product[]
): UnmatchedExplanation => {
  const custCoords = getCustomerCoordinates(location);

  // 1. Missing coordinates check
  if (!custCoords) {
    return {
      reason: 'Your delivery location has not been pinned with GPS coordinates on Google Maps.',
      nextStep: 'Click the Location Selector in the header to drop a pin or select your exact address.'
    };
  }

  // 2. Check if a product with this name exists in ANY store, regardless of distance or stock
  const potentialProducts = products.filter(p => {
    const res = matchDetectionAgainstCandidate(det, p);
    return res.score >= 50;
  });

  if (potentialProducts.length === 0) {
    return {
      reason: `No products matching "${det.canonicalName || det.label}" were found in partner catalogs.`,
      nextStep: 'Try searching the catalog directly with an alternative keyword or brand.'
    };
  }

  // 3. Check if all matching products are archived or unpublished
  const activeProducts = potentialProducts.filter(p => !p.isArchived && p.isPublished !== false);
  if (activeProducts.length === 0) {
    return {
      reason: `Matching products for "${det.canonicalName || det.label}" are currently unpublished or archived by merchants.`,
      nextStep: 'Check back later as merchants update catalog availability.'
    };
  }

  // 4. Check if matching products exist in stores, but all stores are outside 3.0 km
  const storesWithDistance = activeProducts.map(p => {
    const store = stores.find(s => s.id === p.storeId);
    const dist = store ? getStoreDistanceToCustomer(store, location) : null;
    return {
      product: p,
      store,
      dist,
      distFormatted: formatDistance(dist)
    };
  });

  const within3km = storesWithDistance.filter(item => item.dist !== null && item.dist <= MAX_DISCOVERY_RADIUS_KM);
  if (within3km.length === 0) {
    const closest = storesWithDistance
      .filter(item => item.dist !== null)
      .sort((a, b) => (a.dist || 0) - (b.dist || 0))[0];

    const distNote = closest ? `Closest merchant "${closest.store?.name || 'Partner Store'}" is ${closest.distFormatted} away.` : '';
    return {
      reason: `Matching products are outside your 3 km delivery radius. ${distNote}`,
      nextStep: 'Select a location closer to partner stores or increase your discovery radius.'
    };
  }

  // 5. Check if in-radius stores are out of stock
  const inStockWithin3km = within3km.filter(
    item => item.product.stockState !== 'out_of_stock' && (item.product.quantityAvailable === undefined || item.product.quantityAvailable > 0)
  );

  if (inStockWithin3km.length === 0) {
    const storeName = within3km[0].store?.name;
    return {
      reason: storeName
        ? `Matching product was found at nearby store "${storeName}" (${within3km[0].distFormatted}), but is currently out of stock.`
        : `Matching product was found nearby (${within3km[0].distFormatted}), but is currently out of stock.`,
      nextStep: 'Check back soon for restock, or select another nearby store.'
    };
  }

  return {
    reason: `Product identified but did not meet confidence threshold for automatic matching.`,
    nextStep: 'Review suggested nearby equivalents or select manually.'
  };
};
