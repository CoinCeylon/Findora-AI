import { executeWithKeyAndModelFallback, parseStructuredJson } from './aiClient.ts';
import { containsTanglishWords, transliterateTanglishToTamil } from './voiceTtsService.ts';

export type TripServiceId =
  | 'stays'
  | 'rides'
  | 'dining'
  | 'tours'
  | 'mechanics'
  | 'ayurveda';

export interface TripCalculationCard {
  origin: string;
  destination: string;
  distanceKm: number;
  durationText: string;
  days: number;
  budgetMinLkr: number;
  budgetMaxLkr: number;
  fuelEstimateLkr: number;
  bestTravelWindow: string;
  routeSummary: string;
}

export interface TripCategorizedServiceSection {
  categoryId: TripServiceId;
  categoryTitle: string;
  estimatedCostLkr: string;
  highlights: string[];
  localTip: string;
}

export interface TripDayStop {
  day: number;
  title: string;
  stops: string[];
}

export interface TripMarketplaceMatch {
  id: string;
  kind: 'product' | 'service' | 'rental' | 'store';
  categoryId: TripServiceId;
  title: string;
  subtitle: string;
  city: string;
  priceLkr: number | null;
  priceUnit?: string | null;
  rating?: number | null;
  imageUrl?: string | null;
  phone?: string | null;
  storeName?: string | null;
}

export interface TripConciergeReply {
  userTranscript: string | null;
  detectedLanguage: 'en' | 'si' | 'ta';
  replyText: string;
  spokenText: string;
  spokenSummary: string;
  destinationFocus: string | null;
  tripCalculation: TripCalculationCard | null;
  askServiceExpectations: boolean;
  serviceQuestionText: string | null;
  recommendedServiceIds: TripServiceId[];
  categorizedPlan: TripCategorizedServiceSection[];
  dayByDay: TripDayStop[];
  suggestedFollowUps: string[];
  marketplaceMatches: TripMarketplaceMatch[];
}

export interface TripChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export const TRIP_SERVICE_IDS: TripServiceId[] = [
  'stays',
  'rides',
  'dining',
  'tours',
  'mechanics',
  'ayurveda',
];

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/m4a',
  'audio/x-m4a',
]);

export function sanitizeTripPlannerAudioMime(rawMime: unknown): string {
  const cleaned = typeof rawMime === 'string' ? rawMime.split(';')[0].trim().toLowerCase() : '';
  return ALLOWED_AUDIO_MIMES.has(cleaned) ? cleaned : 'audio/webm';
}

export function sanitizeTripPlannerHistory(raw: unknown): TripChatHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  const turns: TripChatHistoryTurn[] = [];
  for (const item of raw.slice(-12)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as any).role === 'assistant' ? 'assistant' : 'user';
    const text = typeof (item as any).text === 'string' ? (item as any).text.trim().slice(0, 900) : '';
    if (text) {
      turns.push({ role, text });
    }
  }
  return turns;
}

export function sanitizeSelectedServiceIds(raw: unknown): TripServiceId[] {
  if (!Array.isArray(raw)) return [];
  const out: TripServiceId[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && TRIP_SERVICE_IDS.includes(item as TripServiceId)) {
      if (!out.includes(item as TripServiceId)) {
        out.push(item as TripServiceId);
      }
    }
  }
  return out;
}

interface SriLankaCityCoord {
  name: string;
  aliases: string[];
  lat: number;
  lon: number;
  bestWindow: string;
  dailyBudgetMinLkr: number;
  dailyBudgetMaxLkr: number;
}

const SRI_LANKA_DESTINATIONS: SriLankaCityCoord[] = [
  { name: 'Colombo', aliases: ['colombo', 'cmb', 'dehiwala', 'mount lavinia', 'maharagama'], lat: 6.9271, lon: 79.8612, bestWindow: 'Year-round (best Dec–Apr)', dailyBudgetMinLkr: 14000, dailyBudgetMaxLkr: 32000 },
  { name: 'Ella', aliases: ['ella', 'nine arch', 'demodara', 'badulla'], lat: 6.8667, lon: 81.0466, bestWindow: 'Jan–May & Jul–Sep (clear hill mornings)', dailyBudgetMinLkr: 12000, dailyBudgetMaxLkr: 28000 },
  { name: 'Kandy', aliases: ['kandy', 'peradeniya', 'dalada', 'katugastota'], lat: 7.2906, lon: 80.6337, bestWindow: 'Dec–Apr & Jul–Aug (Esala season)', dailyBudgetMinLkr: 11000, dailyBudgetMaxLkr: 26000 },
  { name: 'Galle', aliases: ['galle', 'unawatuna', 'hikkaduwa', 'fort'], lat: 6.0535, lon: 80.221, bestWindow: 'Nov–Apr (calm southern coast)', dailyBudgetMinLkr: 13000, dailyBudgetMaxLkr: 30000 },
  { name: 'Mirissa', aliases: ['mirissa', 'weligama', 'matara', 'hiriketiya'], lat: 5.9483, lon: 80.4716, bestWindow: 'Nov–Apr (whale watching & surf)', dailyBudgetMinLkr: 12000, dailyBudgetMaxLkr: 28000 },
  { name: 'Nuwara Eliya', aliases: ['nuwara eliya', 'nuwaraeliya', 'hatton', 'horton plains', 'nanu oya'], lat: 6.9497, lon: 80.7891, bestWindow: 'Feb–May (cool crisp mornings)', dailyBudgetMinLkr: 12000, dailyBudgetMaxLkr: 29000 },
  { name: 'Sigiriya', aliases: ['sigiriya', 'dambulla', 'habarana', 'pidurangala'], lat: 7.957, lon: 80.7603, bestWindow: 'Jan–Apr & Jul–Sep (sunrise climb)', dailyBudgetMinLkr: 11000, dailyBudgetMaxLkr: 27000 },
  { name: 'Jaffna', aliases: ['jaffna', 'nallur', 'point pedro', 'nagadeepa', 'casuarina'], lat: 9.6615, lon: 80.0255, bestWindow: 'Jan–Sep (dry northern breezes)', dailyBudgetMinLkr: 9500, dailyBudgetMaxLkr: 22000 },
  { name: 'Vavuniya', aliases: ['vavuniya', 'chedikulam', 'omanthai'], lat: 8.7542, lon: 80.4982, bestWindow: 'Jan–Sep (pleasant mornings)', dailyBudgetMinLkr: 8500, dailyBudgetMaxLkr: 19000 },
  { name: 'Trincomalee', aliases: ['trincomalee', 'trinco', 'nilaveli', 'uppuveli', 'koneswaram'], lat: 8.5874, lon: 81.2152, bestWindow: 'Apr–Oct (calm turquoise east coast)', dailyBudgetMinLkr: 11000, dailyBudgetMaxLkr: 26000 },
  { name: 'Anuradhapura', aliases: ['anuradhapura', 'mihintale', 'ruwanwelisaya'], lat: 8.3114, lon: 80.4037, bestWindow: 'Jan–Sep (early morning sacred sites)', dailyBudgetMinLkr: 9000, dailyBudgetMaxLkr: 21000 },
  { name: 'Arugam Bay', aliases: ['arugam bay', 'arugambay', 'pottuvil', 'ampara'], lat: 6.8404, lon: 81.8368, bestWindow: 'May–Oct (prime surf & dry season)', dailyBudgetMinLkr: 11000, dailyBudgetMaxLkr: 25000 },
  { name: 'Yala', aliases: ['yala', 'tissamaharama', 'kataragama', 'hambantota'], lat: 6.3728, lon: 81.5169, bestWindow: 'Feb–Jul (peak leopard sightings)', dailyBudgetMinLkr: 14000, dailyBudgetMaxLkr: 34000 },
  { name: 'Bentota', aliases: ['bentota', 'beruwala', 'kalutara', 'kosgoda'], lat: 6.4212, lon: 79.9987, bestWindow: 'Nov–Apr (golden west coast)', dailyBudgetMinLkr: 13000, dailyBudgetMaxLkr: 32000 },
  { name: 'Negombo', aliases: ['negombo', 'katunayake', 'airport'], lat: 7.2008, lon: 79.8737, bestWindow: 'Nov–Apr (lagoon & coastal stay)', dailyBudgetMinLkr: 10000, dailyBudgetMaxLkr: 24000 },
  { name: 'Batticaloa', aliases: ['batticaloa', 'pasikudah', 'passikudah', 'kalkudah'], lat: 7.731, lon: 81.6747, bestWindow: 'May–Sep (shallow calm bay)', dailyBudgetMinLkr: 11000, dailyBudgetMaxLkr: 26000 },
  { name: 'Polonnaruwa', aliases: ['polonnaruwa', 'minneriya', 'kaudulla'], lat: 7.9403, lon: 81.0188, bestWindow: 'Jun–Sep (elephant gathering)', dailyBudgetMinLkr: 10000, dailyBudgetMaxLkr: 23000 },
  { name: 'Mannar', aliases: ['mannar', 'talaimannar'], lat: 8.981, lon: 79.9044, bestWindow: 'Jan–Sep (migratory birds & baobab)', dailyBudgetMinLkr: 9000, dailyBudgetMaxLkr: 20000 },
];

function haversineRoadKm(a: SriLankaCityCoord, b: SriLankaCityCoord): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  const straight = 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  // Sri Lankan highway/hill-country road winding factor
  return Math.max(18, Math.round(straight * 1.32));
}

function findCityByText(text: string): SriLankaCityCoord | null {
  const lower = text.toLowerCase();
  for (const city of SRI_LANKA_DESTINATIONS) {
    if (city.aliases.some((alias) => lower.includes(alias))) {
      return city;
    }
  }
  return null;
}

export function extractRouteFromText(
  message: string,
  defaultOrigin?: string | null
): {
  origin: SriLankaCityCoord;
  destination: SriLankaCityCoord | null;
  days: number;
} {
  const cleaned = String(message || '').trim();
  const lower = cleaned.toLowerCase();

  const daysMatch = lower.match(/(\d+)\s*(?:day|days|night|nights|நாள்|நாட்கள்|දින)/i);
  const days = daysMatch
    ? Math.max(1, Math.min(14, Number.parseInt(daysMatch[1], 10) || 2))
    : lower.includes('weekend')
      ? 2
      : lower.includes('week')
        ? 5
        : 3;

  // Detect explicit "X to Y" pattern
  const toMatch = lower.match(/([a-z\s]{3,28})\s+(?:to|->|→|-)\s+([a-z\s]{3,28})/i);
  let originCity = defaultOrigin ? findCityByText(defaultOrigin) : null;
  let destCity: SriLankaCityCoord | null = null;

  if (toMatch) {
    const maybeOrigin = findCityByText(toMatch[1]);
    const maybeDest = findCityByText(toMatch[2]);
    if (maybeOrigin && maybeDest && maybeOrigin.name !== maybeDest.name) {
      originCity = maybeOrigin;
      destCity = maybeDest;
    }
  }

  if (!destCity) {
    const matchedCities: Array<{ city: SriLankaCityCoord; idx: number }> = [];
    for (const city of SRI_LANKA_DESTINATIONS) {
      for (const alias of city.aliases) {
        const idx = lower.indexOf(alias);
        if (idx !== -1) {
          matchedCities.push({ city, idx });
          break;
        }
      }
    }
    matchedCities.sort((a, b) => a.idx - b.idx);
    if (matchedCities.length >= 2) {
      originCity = matchedCities[0].city;
      destCity = matchedCities[1].city;
    } else if (matchedCities.length === 1) {
      destCity = matchedCities[0].city;
    }
  }

  const resolvedOrigin = originCity || SRI_LANKA_DESTINATIONS[0]; // Colombo default
  return { origin: resolvedOrigin, destination: destCity, days };
}

function buildFallbackCalculation(
  origin: SriLankaCityCoord,
  destination: SriLankaCityCoord,
  days: number
): TripCalculationCard {
  const distanceKm = origin.name === destination.name ? 35 : haversineRoadKm(origin, destination);
  const avgSpeedKmh = distanceKm > 180 ? 48 : 42;
  const totalMinutes = Math.round((distanceKm / avgSpeedKmh) * 60);
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const durationText = hrs > 0 ? `${hrs}h ${mins > 0 ? `${mins}m` : ''}`.trim() : `${Math.max(25, mins)}m`;

  // Round-trip fuel estimate (~13 km/L * LKR 365/L + local roaming)
  const fuelEstimateLkr = Math.round(((distanceKm * 2.15) / 13) * 365 / 500) * 500;
  const budgetMinLkr = Math.round((destination.dailyBudgetMinLkr * days + fuelEstimateLkr) / 500) * 500;
  const budgetMaxLkr = Math.round((destination.dailyBudgetMaxLkr * days + fuelEstimateLkr * 1.4) / 500) * 500;

  return {
    origin: origin.name,
    destination: destination.name,
    distanceKm,
    durationText,
    days,
    budgetMinLkr,
    budgetMaxLkr,
    fuelEstimateLkr,
    bestTravelWindow: destination.bestWindow,
    routeSummary: `${origin.name} → ${destination.name} (${days}-day scenic Sri Lanka journey)`,
  };
}

const SERVICE_META_LABELS: Record<TripServiceId, { title: string; fallbackCost: string; tip: string }> = {
  stays: {
    title: 'Stays & Villas',
    fallbackCost: 'LKR 9,000 – 28,000 / night',
    tip: 'Book hillside or boutique stays with breakfast included for the best value.',
  },
  rides: {
    title: 'Rides & Rentals',
    fallbackCost: 'LKR 8,500 – 18,000 / day',
    tip: 'Reserve a verified driver or self-drive van early during weekends and holidays.',
  },
  dining: {
    title: 'Local Food & Dining',
    fallbackCost: 'LKR 3,500 – 8,000 / day',
    tip: 'Try authentic rice & curry lunch spots alongside fresh evening street specialties.',
  },
  tours: {
    title: 'Guided Tours & Experiences',
    fallbackCost: 'LKR 5,000 – 15,000 / activity',
    tip: 'Start major viewpoints and heritage walks before 8:00 AM for cooler weather.',
  },
  mechanics: {
    title: 'Mechanics & Roadside Support',
    fallbackCost: 'On-call verified partners',
    tip: 'Keep a Findora roadside mechanic pinned before hill-country or long highway drives.',
  },
  ayurveda: {
    title: 'Ayurveda & Wellness',
    fallbackCost: 'LKR 6,000 – 16,000 / session',
    tip: 'Schedule a herbal steam bath or evening massage after long travel days.',
  },
};

export async function generateTripConciergeReply(params: {
  message?: string;
  audioBase64?: string;
  audioMimeType?: string;
  selectedServices?: TripServiceId[];
  history?: TripChatHistoryTurn[];
  originCity?: string;
  activeDestination?: string | null;
  currency?: string;
  marketplaceMatches?: TripMarketplaceMatch[];
}): Promise<TripConciergeReply> {
  const message = (params.message || '').trim();
  const selectedServices = sanitizeSelectedServiceIds(params.selectedServices || []);
  const history = sanitizeTripPlannerHistory(params.history || []);
  const originCity = (params.originCity || 'Colombo').trim().slice(0, 80);
  const currency = (params.currency || 'LKR').trim().toUpperCase().slice(0, 6);
  const matches = Array.isArray(params.marketplaceMatches) ? params.marketplaceMatches : [];

  // Infer route from message or active destination context
  const combinedHintText = `${message} ${params.activeDestination || ''} ${history.slice(-4).map((h) => h.text).join(' ')}`;
  const routeHint = extractRouteFromText(message || params.activeDestination || '', originCity);
  const fallbackDest = routeHint.destination || extractRouteFromText(combinedHintText, originCity).destination;

  const fallbackCalc = fallbackDest
    ? buildFallbackCalculation(routeHint.origin, fallbackDest, routeHint.days)
    : null;

  const isServiceSelectionTurn = selectedServices.length > 0;

  const marketplaceBrief = matches.slice(0, 14).map((m) => ({
    categoryId: m.categoryId,
    title: m.title,
    city: m.city,
    priceLkr: m.priceLkr,
    kind: m.kind,
  }));

  const systemInstruction = [
    'You are "Findora Trip Concierge", a warm, ultra-helpful Sri Lankan WhatsApp travel concierge inside the Findora AI super-app.',
    'Language matching: Detect the user language (English, Tamil, Sinhala, Tanglish, or Singlish) from their text or voice note. Reply naturally in the same language (use Tamil script for Tamil, Sinhala script for Sinhala, crisp conversational English for English/mixed). Set detectedLanguage to "en", "ta", or "si".',
    'Conversational WhatsApp Flow:',
    '1. If the user provides a destination or route (e.g. "Vavuniya to Ella 3 days", "Kandy weekend trip") and has NOT yet selected specific services: ALWAYS return a realistic `tripCalculation` object (in Sri Lankan LKR numbers for budgetMinLkr, budgetMaxLkr, fuelEstimateLkr; realistic road distanceKm and durationText for Sri Lanka), set `askServiceExpectations: true`, write a friendly `serviceQuestionText` asking what services they would like arranged at the destination, and suggest `recommendedServiceIds` (subset of ["stays","rides","dining","tours","mechanics","ayurveda"]). Keep `replyText` concise (2-3 lively sentences).',
    '2. If the user HAS selected services (`selectedServices` non-empty) OR asks for specific stays/food/vans/guides/itinerary details: Return a rich `categorizedPlan` array covering each requested service category (`stays`, `rides`, `dining`, `tours`, `mechanics`, `ayurveda`) with practical Sri Lankan highlights, `estimatedCostLkr`, and a `localTip`, PLUS a concise `dayByDay` schedule (max 4 days, 2-3 stops each). Reference any matching real Findora marketplace listings provided in context naturally without inventing fake phone numbers.',
    '3. If the user sent a voice note (`audioBase64`), transcribe it faithfully into `userTranscript`.',
    '4. Always craft a short, natural `spokenText` (and matching `spokenSummary`) in PURE native script (தமிழ் for Tamil/Tanglish, සිංහල for Sinhala/Singlish, or natural English — NEVER Romanized Tanglish/Singlish), 1-2 warm conversational sentences with gentle "..." breath pauses, max 240 chars, NO markdown or emojis.',
    'Return STRICT JSON ONLY with this exact schema:',
    '{',
    '  "userTranscript": string | null,',
    '  "detectedLanguage": "en" | "si" | "ta",',
    '  "replyText": string,',
    '  "spokenText": string,',
    '  "spokenSummary": string,',
    '  "destinationFocus": string | null,',
    '  "tripCalculation": {',
    '    "origin": string,',
    '    "destination": string,',
    '    "distanceKm": number,',
    '    "durationText": string,',
    '    "days": number,',
    '    "budgetMinLkr": number,',
    '    "budgetMaxLkr": number,',
    '    "fuelEstimateLkr": number,',
    '    "bestTravelWindow": string,',
    '    "routeSummary": string',
    '  } | null,',
    '  "askServiceExpectations": boolean,',
    '  "serviceQuestionText": string | null,',
    '  "recommendedServiceIds": ("stays"|"rides"|"dining"|"tours"|"mechanics"|"ayurveda")[],',
    '  "categorizedPlan": [',
    '    { "categoryId": "stays"|"rides"|"dining"|"tours"|"mechanics"|"ayurveda", "categoryTitle": string, "estimatedCostLkr": string, "highlights": string[], "localTip": string }',
    '  ],',
    '  "dayByDay": [ { "day": number, "title": string, "stops": string[] } ],',
    '  "suggestedFollowUps": string[]',
    '}',
  ].join('\n');

  const contextBlock = [
    `User default origin city: ${originCity}`,
    `Preferred display currency: ${currency} (still output numeric LKR estimates in tripCalculation so the app converts cleanly)`,
    params.activeDestination ? `Active trip destination in thread: ${params.activeDestination}` : '',
    selectedServices.length > 0 ? `User selected service expectation pills: ${selectedServices.join(', ')}` : '',
    fallbackCalc
      ? `Baseline Sri Lanka route reference: ${fallbackCalc.origin} to ${fallbackCalc.destination}, ~${fallbackCalc.distanceKm} km, ~${fallbackCalc.durationText}, ${fallbackCalc.days} days, fuel ~LKR ${fallbackCalc.fuelEstimateLkr}.`
      : '',
    marketplaceBrief.length > 0
      ? `Real verified Findora marketplace listings near destination: ${JSON.stringify(marketplaceBrief)}`
      : 'No exact local marketplace listings pre-matched yet; recommend authentic local categories clearly.',
    history.length > 0
      ? `Recent conversation:\n${history.map((h) => `${h.role === 'user' ? 'Traveler' : 'Concierge'}: ${h.text}`).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const userParts: any[] = [];
  if (params.audioBase64) {
    userParts.push({
      inlineData: {
        data: params.audioBase64,
        mimeType: sanitizeTripPlannerAudioMime(params.audioMimeType),
      },
    });
  }

  const promptText = [
    contextBlock,
    message
      ? `Traveler message: ${message}`
      : selectedServices.length > 0
        ? `Traveler selected these services to arrange: ${selectedServices.join(', ')}`
        : 'Traveler sent a voice note. Transcribe it and respond as Findora Trip Concierge.',
  ].join('\n\n');

  userParts.push({ text: promptText });

  const buildSafeFallback = (): TripConciergeReply => {
    const destName = fallbackDest?.name || params.activeDestination || 'Ella';
    const calc = fallbackCalc || buildFallbackCalculation(SRI_LANKA_DESTINATIONS[0], SRI_LANKA_DESTINATIONS[1], 3);
    const activeServices: TripServiceId[] =
      selectedServices.length > 0 ? selectedServices : ['stays', 'rides', 'dining', 'tours'];

    const categorizedPlan: TripCategorizedServiceSection[] = isServiceSelectionTurn
      ? activeServices.map((svcId) => {
          const meta = SERVICE_META_LABELS[svcId];
          return {
            categoryId: svcId,
            categoryTitle: meta.title,
            estimatedCostLkr: meta.fallbackCost,
            highlights: [
              `Verified ${meta.title.toLowerCase()} options curated for ${destName}.`,
              `Flexible bookings tailored for your ${calc.days}-day itinerary.`,
            ],
            localTip: meta.tip,
          };
        })
      : [];

    const replyText = isServiceSelectionTurn
      ? `Here is your tailored ${destName} service breakdown covering ${activeServices.map((id) => SERVICE_META_LABELS[id].title).join(', ')}. Tap any verified Findora listing below to check availability or book directly.`
      : `Great choice! ${calc.origin} to ${calc.destination} is roughly ${calc.distanceKm} km (${calc.durationText} drive) — ideal for a ${calc.days}-day getaway. Pick the services you want arranged below or send me a quick voice note with your preferences.`;

    return {
      userTranscript: message || null,
      detectedLanguage: /[\u0B80-\u0BFF]/.test(message)
        ? 'ta'
        : /[\u0D80-\u0DFF]/.test(message)
          ? 'si'
          : 'en',
      replyText,
      spokenText: replyText.slice(0, 220),
      spokenSummary: replyText.slice(0, 220),
      destinationFocus: destName,
      tripCalculation: isServiceSelectionTurn ? null : calc,
      askServiceExpectations: !isServiceSelectionTurn,
      serviceQuestionText: !isServiceSelectionTurn
        ? `What services would you like arranged in ${destName}?`
        : null,
      recommendedServiceIds: ['stays', 'rides', 'dining', 'tours', 'mechanics', 'ayurveda'],
      categorizedPlan,
      dayByDay: isServiceSelectionTurn
        ? [
            { day: 1, title: `Arrival & Scenic Check-in in ${destName}`, stops: ['Scenic highway stop', 'Check-in & sunset viewpoint', 'Local dinner'] },
            { day: 2, title: `Signature ${destName} Exploration`, stops: ['Early morning landmark visit', 'Authentic Sri Lankan lunch', 'Evening leisure & wellness'] },
          ]
        : [],
      suggestedFollowUps: isServiceSelectionTurn
        ? ['Make it budget-friendly', 'Add vegetarian food spots', 'Include a family van with driver']
        : [`Best family stays in ${destName}`, `Budget breakdown for 4 people`, `Top scenic stops along the route`],
      marketplaceMatches: matches,
    };
  };

  try {
    const aiResult = await executeWithKeyAndModelFallback({
      label: 'Trip Planner Concierge Chat',
      primaryModel: 'gemini-2.5-flash',
      fallbackModels: ['gemini-2.5-flash-lite', 'gemini-4-hydrogen'],
      contents: [{ role: 'user', parts: userParts }],
      config: {
        systemInstruction,
        temperature: 0.35,
        responseMimeType: 'application/json',
      },
    });

    const fallback = buildSafeFallback();
    const parsed = parseStructuredJson<Partial<TripConciergeReply>>(aiResult.text, {});
    const raw = parsed.ok && parsed.data ? parsed.data : {};

    const detectedLanguage: 'en' | 'si' | 'ta' =
      raw.detectedLanguage === 'ta' || raw.detectedLanguage === 'si' ? raw.detectedLanguage : 'en';

    const rawCalc = raw.tripCalculation;
    let normalizedCalc: TripCalculationCard | null = null;
    if (rawCalc && typeof rawCalc === 'object' && rawCalc.destination) {
      normalizedCalc = {
        origin: String(rawCalc.origin || originCity).slice(0, 60),
        destination: String(rawCalc.destination).slice(0, 60),
        distanceKm: Math.max(5, Math.round(Number(rawCalc.distanceKm) || fallbackCalc?.distanceKm || 140)),
        durationText: String(rawCalc.durationText || fallbackCalc?.durationText || '3h 30m').slice(0, 40),
        days: Math.max(1, Math.min(14, Math.round(Number(rawCalc.days) || routeHint.days || 3))),
        budgetMinLkr: Math.max(3000, Math.round(Number(rawCalc.budgetMinLkr) || fallbackCalc?.budgetMinLkr || 35000)),
        budgetMaxLkr: Math.max(6000, Math.round(Number(rawCalc.budgetMaxLkr) || fallbackCalc?.budgetMaxLkr || 85000)),
        fuelEstimateLkr: Math.max(1000, Math.round(Number(rawCalc.fuelEstimateLkr) || fallbackCalc?.fuelEstimateLkr || 11000)),
        bestTravelWindow: String(rawCalc.bestTravelWindow || fallbackCalc?.bestTravelWindow || 'Dec–Apr & Jul–Sep').slice(0, 80),
        routeSummary: String(rawCalc.routeSummary || `${originCity} → ${rawCalc.destination}`).slice(0, 140),
      };
    } else if (!isServiceSelectionTurn && fallbackCalc) {
      normalizedCalc = fallbackCalc;
    }

    const normalizedPlan: TripCategorizedServiceSection[] = Array.isArray(raw.categorizedPlan)
      ? raw.categorizedPlan
          .filter((item): item is TripCategorizedServiceSection => Boolean(item && typeof item === 'object'))
          .slice(0, 6)
          .map((item) => {
            const catId: TripServiceId = TRIP_SERVICE_IDS.includes(item.categoryId as TripServiceId)
              ? (item.categoryId as TripServiceId)
              : 'tours';
            return {
              categoryId: catId,
              categoryTitle: String(item.categoryTitle || SERVICE_META_LABELS[catId].title).slice(0, 60),
              estimatedCostLkr: String(item.estimatedCostLkr || SERVICE_META_LABELS[catId].fallbackCost).slice(0, 60),
              highlights: Array.isArray(item.highlights)
                ? item.highlights.map((h) => String(h).trim()).filter(Boolean).slice(0, 4)
                : [],
              localTip: String(item.localTip || SERVICE_META_LABELS[catId].tip).slice(0, 180),
            };
          })
      : fallback.categorizedPlan;

    const normalizedDays: TripDayStop[] = Array.isArray(raw.dayByDay)
      ? raw.dayByDay
          .filter((d): d is TripDayStop => Boolean(d && typeof d === 'object'))
          .slice(0, 5)
          .map((d, idx) => ({
            day: Number(d.day) || idx + 1,
            title: String(d.title || `Day ${idx + 1}`).slice(0, 80),
            stops: Array.isArray(d.stops) ? d.stops.map((s) => String(s).trim()).filter(Boolean).slice(0, 4) : [],
          }))
      : fallback.dayByDay;

    const recommendedServiceIds = sanitizeSelectedServiceIds(raw.recommendedServiceIds);
    const askServices =
      typeof raw.askServiceExpectations === 'boolean'
        ? raw.askServiceExpectations
        : Boolean(normalizedCalc && !isServiceSelectionTurn);

    const replyText =
      typeof raw.replyText === 'string' && raw.replyText.trim()
        ? raw.replyText.trim()
        : fallback.replyText;

    let spokenText =
      typeof raw.spokenText === 'string' && raw.spokenText.trim()
        ? raw.spokenText.trim().slice(0, 280)
        : typeof raw.spokenSummary === 'string' && raw.spokenSummary.trim()
          ? raw.spokenSummary.trim().slice(0, 280)
          : replyText.slice(0, 240);

    spokenText = spokenText.replace(/[*_`#>]+/g, '').replace(/\s+/g, ' ').trim();
    if (detectedLanguage === 'ta' && containsTanglishWords(spokenText)) {
      spokenText = await transliterateTanglishToTamil(spokenText);
    }

    return {
      userTranscript:
        typeof raw.userTranscript === 'string' && raw.userTranscript.trim()
          ? raw.userTranscript.trim()
          : fallback.userTranscript,
      detectedLanguage,
      replyText,
      spokenText,
      spokenSummary: spokenText,
      destinationFocus:
        typeof raw.destinationFocus === 'string' && raw.destinationFocus.trim()
          ? raw.destinationFocus.trim()
          : normalizedCalc?.destination || fallback.destinationFocus,
      tripCalculation: normalizedCalc,
      askServiceExpectations: askServices,
      serviceQuestionText: askServices
        ? String(
            raw.serviceQuestionText ||
              `What services would you like arranged in ${normalizedCalc?.destination || fallback.destinationFocus || 'your destination'}?`
          ).slice(0, 140)
        : null,
      recommendedServiceIds:
        recommendedServiceIds.length > 0 ? recommendedServiceIds : TRIP_SERVICE_IDS,
      categorizedPlan: normalizedPlan,
      dayByDay: normalizedDays,
      suggestedFollowUps: Array.isArray(raw.suggestedFollowUps)
        ? raw.suggestedFollowUps.map((f) => String(f).trim()).filter(Boolean).slice(0, 3)
        : fallback.suggestedFollowUps,
      marketplaceMatches: matches,
    };
  } catch (err) {
    console.warn('[Trip Concierge] Falling back cleanly:', err instanceof Error ? err.message : 'unknown error');
    return buildSafeFallback();
  }
}
