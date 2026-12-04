import { GoogleGenAI } from '@google/genai';
import {
  executeWithKeyAndModelFallback,
  executeWithModelFallback,
  parseStructuredJson,
} from './aiClient.ts';

export interface LiveAgriWeatherSnapshot {
  available: boolean;
  source: 'open-meteo' | 'fallback';
  locationName: string;
  latitude: number;
  longitude: number;
  temperatureC: number | null;
  humidityPercent: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  windSpeedKmh: number | null;
  soilMoisture0To1cm: number | null;
  weatherCode: number | null;
  weatherCondition: string;
  sprayingStatus: 'optimal' | 'caution' | 'delay';
  sprayingHeadline: string;
  sprayingAdvisory: string;
  fungalRiskLevel: 'high' | 'moderate' | 'low';
  observedAt: string;
  cached?: boolean;
}

const AGRI_WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;
const AGRI_WEATHER_TIMEOUT_MS = 3_000;
const agriWeatherCache = new Map<string, { data: LiveAgriWeatherSnapshot; expiresAt: number }>();

const SRI_LANKA_DISTRICT_COORDS: Record<string, { name: string; lat: number; lon: number }> = {
  colombo: { name: 'Colombo', lat: 6.9271, lon: 79.8612 },
  vavuniya: { name: 'Vavuniya', lat: 8.7514, lon: 80.4971 },
  kandy: { name: 'Kandy', lat: 7.2906, lon: 80.6337 },
  jaffna: { name: 'Jaffna', lat: 9.6615, lon: 80.0255 },
  anuradhapura: { name: 'Anuradhapura', lat: 8.3114, lon: 80.4037 },
  polonnaruwa: { name: 'Polonnaruwa', lat: 7.9403, lon: 81.0188 },
  kurunegala: { name: 'Kurunegala', lat: 7.4863, lon: 80.3647 },
  galle: { name: 'Galle', lat: 6.0535, lon: 80.221 },
  matara: { name: 'Matara', lat: 5.9549, lon: 80.555 },
  badulla: { name: 'Badulla', lat: 6.9934, lon: 81.055 },
  'nuwara eliya': { name: 'Nuwara Eliya', lat: 6.9497, lon: 80.7891 },
  gampaha: { name: 'Gampaha', lat: 7.0873, lon: 80.0144 },
  kalutara: { name: 'Kalutara', lat: 6.5854, lon: 79.9607 },
  ratnapura: { name: 'Ratnapura', lat: 6.6828, lon: 80.3992 },
  trincomalee: { name: 'Trincomalee', lat: 8.5874, lon: 81.2152 },
  batticaloa: { name: 'Batticaloa', lat: 7.731, lon: 81.6747 },
  ampara: { name: 'Ampara', lat: 7.2975, lon: 81.682 },
  hambantota: { name: 'Hambantota', lat: 6.1429, lon: 81.1212 },
  mannar: { name: 'Mannar', lat: 8.981, lon: 79.9044 },
  kilinochchi: { name: 'Kilinochchi', lat: 9.3803, lon: 80.377 },
  mullaitivu: { name: 'Mullaitivu', lat: 9.2671, lon: 80.8142 },
  matale: { name: 'Matale', lat: 7.4675, lon: 80.6234 },
  moneragala: { name: 'Moneragala', lat: 6.8728, lon: 81.3507 },
  kegalle: { name: 'Kegalle', lat: 7.2513, lon: 80.3464 },
  puttalam: { name: 'Puttalam', lat: 8.0362, lon: 79.8283 },
  moratuwa: { name: 'Moratuwa', lat: 6.773, lon: 79.8816 },
  negombo: { name: 'Negombo', lat: 7.2008, lon: 79.8737 },
  dambulla: { name: 'Dambulla', lat: 7.8731, lon: 80.6517 },
};

function decodeWmoWeatherCode(code: number | null): string {
  if (code === null || !Number.isFinite(code)) return 'Conditions unavailable';
  if (code === 0) return 'Clear Sky';
  if (code === 1) return 'Mainly Clear';
  if (code === 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog / Mist';
  if (code >= 51 && code <= 55) return 'Light Drizzle';
  if (code === 56 || code === 57) return 'Freezing Drizzle';
  if (code === 61) return 'Light Rain';
  if (code === 63) return 'Moderate Rain';
  if (code === 65) return 'Heavy Rain';
  if (code === 66 || code === 67) return 'Rain Showers';
  if (code >= 80 && code <= 82) return 'Rain Showers';
  if (code >= 95 && code <= 99) return 'Thunderstorm';
  return 'Partly Cloudy';
}

export function resolveSriLankaWeatherLocation(params: {
  latitude?: number | string | null;
  longitude?: number | string | null;
  locationName?: string | null;
  city?: string | null;
}): { latitude: number; longitude: number; locationName: string } {
  const latNum = params.latitude !== undefined && params.latitude !== null ? Number(params.latitude) : NaN;
  const lonNum = params.longitude !== undefined && params.longitude !== null ? Number(params.longitude) : NaN;
  const rawName = String(params.locationName || params.city || '').trim();

  if (Number.isFinite(latNum) && Number.isFinite(lonNum) && latNum >= -90 && latNum <= 90 && lonNum >= -180 && lonNum <= 180 && (latNum !== 0 || lonNum !== 0)) {
    return {
      latitude: Number(latNum.toFixed(4)),
      longitude: Number(lonNum.toFixed(4)),
      locationName: rawName || 'Selected Field Location',
    };
  }

  if (rawName) {
    const lower = rawName.toLowerCase();
    for (const [key, entry] of Object.entries(SRI_LANKA_DISTRICT_COORDS)) {
      if (lower.includes(key)) {
        return {
          latitude: entry.lat,
          longitude: entry.lon,
          locationName: entry.name,
        };
      }
    }
  }

  // Default to Colombo, Sri Lanka when GPS/district is omitted
  return {
    latitude: SRI_LANKA_DISTRICT_COORDS.colombo.lat,
    longitude: SRI_LANKA_DISTRICT_COORDS.colombo.lon,
    locationName: rawName || SRI_LANKA_DISTRICT_COORDS.colombo.name,
  };
}

function buildAgronomicWeatherAdvisory(metrics: {
  temperatureC: number | null;
  humidityPercent: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
}): {
  sprayingStatus: 'optimal' | 'caution' | 'delay';
  sprayingHeadline: string;
  sprayingAdvisory: string;
  fungalRiskLevel: 'high' | 'moderate' | 'low';
} {
  const rain = Math.max(metrics.rainMm ?? 0, metrics.precipitationMm ?? 0);
  const humidity = metrics.humidityPercent ?? 0;
  const wind = metrics.windSpeedKmh ?? 0;
  const temp = metrics.temperatureC ?? 27;
  const code = metrics.weatherCode ?? 0;

  const fungalRiskLevel: 'high' | 'moderate' | 'low' =
    humidity >= 80 || rain >= 0.5 || code >= 51
      ? 'high'
      : humidity >= 65
        ? 'moderate'
        : 'low';

  if (rain >= 0.2 || code >= 51) {
    return {
      sprayingStatus: 'delay',
      sprayingHeadline: 'Active Rain Risk — Delay Foliar Spray',
      sprayingAdvisory:
        'Active precipitation or rain showers detected. Avoid foliar sprays until foliage dries and a rain-free 4–6 hour window opens to prevent wash-off and runoff.',
      fungalRiskLevel,
    };
  }

  if (wind >= 20) {
    return {
      sprayingStatus: 'delay',
      sprayingHeadline: 'High Wind Drift Risk — Delay Spraying',
      sprayingAdvisory:
        'Elevated surface wind speeds increase spray drift and uneven coverage. Wait for calmer early morning or late evening air (< 12 km/h) before spraying.',
      fungalRiskLevel,
    };
  }

  if (humidity >= 88) {
    return {
      sprayingStatus: 'delay',
      sprayingHeadline: 'High Humidity / Leaf Wetness — Delay Foliar Spray',
      sprayingAdvisory:
        'Very high relative humidity slows leaf drying and accelerates fungal/bacterial spore spread. Improve airflow and defer foliar applications until canopy dew dries.',
      fungalRiskLevel,
    };
  }

  if (humidity >= 78 || wind >= 13 || temp >= 33) {
    return {
      sprayingStatus: 'caution',
      sprayingHeadline:
        temp >= 33
          ? 'High Heat — Spray Early Morning or Late Afternoon'
          : humidity >= 78
            ? 'Elevated Humidity — Monitor Fungal Spread Closely'
            : 'Moderate Breeze — Spray Low & Close to Canopy',
      sprayingAdvisory:
        temp >= 33
          ? 'High midday heat increases droplet evaporation and leaf scorch risk. Schedule any verified treatment for cool early morning or late afternoon hours.'
          : 'Moderate weather stress present. Inspect lower leaves for moisture retention and verify calm conditions before applying approved inputs.',
      fungalRiskLevel,
    };
  }

  return {
    sprayingStatus: 'optimal',
    sprayingHeadline: 'Optimal Spraying Window',
    sprayingAdvisory:
      'Calm winds, dry foliage, and balanced temperature support effective foliar coverage if a verified agricultural treatment is needed.',
    fungalRiskLevel,
  };
}

/**
 * Fetches keyless real-time hyperlocal agricultural weather from Open-Meteo
 * with a 15-minute spatial cache (rounded to 2 decimal places) and 3000ms AbortController timeout.
 * Never throws — returns a graceful fallback object on network timeout or outage.
 */
export async function fetchLiveAgriWeather(
  lat: number,
  lon: number,
  locationName?: string
): Promise<LiveAgriWeatherSnapshot> {
  const safeLat = Number.isFinite(lat) ? lat : SRI_LANKA_DISTRICT_COORDS.colombo.lat;
  const safeLon = Number.isFinite(lon) ? lon : SRI_LANKA_DISTRICT_COORDS.colombo.lon;
  const resolvedLabel = String(locationName || '').trim() || 'Sri Lanka Field Zone';
  const cacheKey = `${safeLat.toFixed(2)},${safeLon.toFixed(2)}`;
  const now = Date.now();

  const cachedEntry = agriWeatherCache.get(cacheKey);
  if (cachedEntry && now < cachedEntry.expiresAt) {
    return {
      ...cachedEntry.data,
      locationName: resolvedLabel || cachedEntry.data.locationName,
      cached: true,
    };
  }

  const fallbackSnapshot: LiveAgriWeatherSnapshot = {
    available: false,
    source: 'fallback',
    locationName: resolvedLabel,
    latitude: Number(safeLat.toFixed(4)),
    longitude: Number(safeLon.toFixed(4)),
    temperatureC: null,
    humidityPercent: null,
    precipitationMm: null,
    rainMm: null,
    windSpeedKmh: null,
    soilMoisture0To1cm: null,
    weatherCode: null,
    weatherCondition: 'Live weather unavailable',
    sprayingStatus: 'caution',
    sprayingHeadline: 'Check Local Sky Before Spraying',
    sprayingAdvisory:
      'Live field weather could not be reached within 3 seconds. Visually check for rain clouds, leaf dew, and wind drift before applying any foliar treatment.',
    fungalRiskLevel: 'moderate',
    observedAt: new Date().toISOString(),
    cached: false,
  };

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), AGRI_WEATHER_TIMEOUT_MS);

  try {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', safeLat.toFixed(4));
    url.searchParams.set('longitude', safeLon.toFixed(4));
    url.searchParams.set(
      'current',
      'temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m,weather_code'
    );
    url.searchParams.set('hourly', 'soil_moisture_0_to_1cm');
    url.searchParams.set('timezone', 'auto');

    const response = await fetch(url.toString(), {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'FindoraAI-AgriWeather/1.0',
      },
    });

    if (!response.ok) {
      throw new Error(`Open-Meteo HTTP ${response.status}`);
    }

    const payload: any = await response.json();
    const current = payload?.current || {};

    const temperatureC =
      typeof current.temperature_2m === 'number' && Number.isFinite(current.temperature_2m)
        ? Number(current.temperature_2m.toFixed(1))
        : null;
    const humidityPercent =
      typeof current.relative_humidity_2m === 'number' && Number.isFinite(current.relative_humidity_2m)
        ? Math.round(current.relative_humidity_2m)
        : null;
    const precipitationMm =
      typeof current.precipitation === 'number' && Number.isFinite(current.precipitation)
        ? Number(current.precipitation.toFixed(1))
        : null;
    const rainMm =
      typeof current.rain === 'number' && Number.isFinite(current.rain)
        ? Number(current.rain.toFixed(1))
        : precipitationMm;
    const windSpeedKmh =
      typeof current.wind_speed_10m === 'number' && Number.isFinite(current.wind_speed_10m)
        ? Number(current.wind_speed_10m.toFixed(1))
        : null;
    const weatherCode =
      typeof current.weather_code === 'number' && Number.isFinite(current.weather_code)
        ? current.weather_code
        : null;

    // Extract current-hour surface soil moisture (m³/m³) when available
    let soilMoisture0To1cm: number | null = null;
    const hourlyTimes: string[] = Array.isArray(payload?.hourly?.time) ? payload.hourly.time : [];
    const hourlyMoisture: Array<number | null> = Array.isArray(payload?.hourly?.soil_moisture_0_to_1cm)
      ? payload.hourly.soil_moisture_0_to_1cm
      : [];
    if (hourlyTimes.length > 0 && hourlyMoisture.length > 0) {
      const currentHourPrefix = typeof current.time === 'string' ? current.time.slice(0, 13) : '';
      let matchedIdx = currentHourPrefix
        ? hourlyTimes.findIndex((t) => typeof t === 'string' && t.startsWith(currentHourPrefix))
        : 0;
      if (matchedIdx < 0) matchedIdx = 0;
      const rawMoisture = hourlyMoisture[matchedIdx];
      if (typeof rawMoisture === 'number' && Number.isFinite(rawMoisture)) {
        soilMoisture0To1cm = Number(rawMoisture.toFixed(3));
      }
    }

    const advisory = buildAgronomicWeatherAdvisory({
      temperatureC,
      humidityPercent,
      precipitationMm,
      rainMm,
      windSpeedKmh,
      weatherCode,
    });

    const snapshot: LiveAgriWeatherSnapshot = {
      available: true,
      source: 'open-meteo',
      locationName: resolvedLabel,
      latitude: Number(safeLat.toFixed(4)),
      longitude: Number(safeLon.toFixed(4)),
      temperatureC,
      humidityPercent,
      precipitationMm,
      rainMm,
      windSpeedKmh,
      soilMoisture0To1cm,
      weatherCode,
      weatherCondition: decodeWmoWeatherCode(weatherCode),
      sprayingStatus: advisory.sprayingStatus,
      sprayingHeadline: advisory.sprayingHeadline,
      sprayingAdvisory: advisory.sprayingAdvisory,
      fungalRiskLevel: advisory.fungalRiskLevel,
      observedAt: typeof current.time === 'string' ? current.time : new Date().toISOString(),
      cached: false,
    };

    agriWeatherCache.set(cacheKey, {
      data: snapshot,
      expiresAt: now + AGRI_WEATHER_CACHE_TTL_MS,
    });

    return snapshot;
  } catch (err: any) {
    console.warn(
      `[Crop Health Weather] Open-Meteo fetch fallback for (${cacheKey}): ${String(err?.message || err).slice(0, 120)}`
    );
    return fallbackSnapshot;
  } finally {
    clearTimeout(timeoutHandle);
  }
}

export type CropConditionType =
  | 'fungal'
  | 'bacterial'
  | 'viral'
  | 'pest'
  | 'nutrient_deficiency'
  | 'environmental_stress';

export interface CropDiseaseReferenceRecord {
  id: string;
  slug: string;
  cropName: string;
  cropAliases: string[];
  conditionName: string;
  scientificOrCausalAgent: string | null;
  conditionType: CropConditionType;
  affectedParts: string[];
  symptomKeywords: string[];
  diagnosticIndicators: string;
  culturalAndIpmPractices: string[];
  verifiedActiveIngredients: string[];
  verifiedSupplyCategories: string[];
  safetyAndPpeNotes: string;
  extensionReferralNote: string;
  sourceCitation: string;
  sourceUrl: string | null;
  verificationStatus: 'verified_extension' | 'pending_review' | 'deprecated';
  isVerifiedReference: boolean;
}

export const VERIFIED_CROP_DISEASE_REFERENCES: CropDiseaseReferenceRecord[] = [
  {
    id: '2f9c71e1-1a01-4a41-9001-000000000001',
    slug: 'rice-blast',
    cropName: 'Rice / Paddy',
    cropAliases: ['rice', 'paddy', 'oryza sativa', 'vee', 'nel'],
    conditionName: 'Rice Blast (Leaf & Neck Blast)',
    scientificOrCausalAgent: 'Magnaporthe oryzae (Pyricularia oryzae)',
    conditionType: 'fungal',
    affectedParts: ['leaf', 'collar', 'neck', 'panicle', 'node'],
    symptomKeywords: [
      'spindle',
      'diamond',
      'lesion',
      'gray center',
      'grey center',
      'brown margin',
      'blast',
      'neck rot',
      'leaf spot',
      'necrotic'
    ],
    diagnosticIndicators:
      'Diamond- or spindle-shaped lesions with whitish-to-gray centers and dark brown or reddish-brown borders on leaves; dark necrotic rotting at the panicle base (neck blast) causing empty chaffy grains.',
    culturalAndIpmPractices: [
      'Plant Department of Agriculture recommended blast-resistant rice varieties suited to your agro-ecological zone.',
      'Avoid excessive nitrogen fertilizer top-dressing, which increases succulent leaf susceptibility.',
      'Maintain uniform water management and avoid prolonged field drought stress.',
      'Remove infected crop stubble and weed hosts along bunds after harvest.'
    ],
    verifiedActiveIngredients: ['Tricyclazole', 'Isoprothiolane', 'Azoxystrobin', 'Carbendazim'],
    verifiedSupplyCategories: ['fungicide', 'rice fungicide', 'tricyclazole', 'azoxystrobin'],
    safetyAndPpeNotes:
      'If chemical control is confirmed necessary, use only products registered locally for paddy blast. Follow the exact label rate, pre-harvest interval, and wear chemical-resistant gloves, mask, goggles, and protective clothing.',
    extensionReferralNote:
      'Severe leaf or neck blast can cause major yield loss. Consult your local Department of Agriculture (DOA) Agricultural Instructor or call 1920 Krushi Advisory before spraying.',
    sourceCitation: 'Department of Agriculture Sri Lanka (RRDI Batalagoda) / IRRI Rice Knowledge Bank',
    sourceUrl: 'https://www.knowledgebank.irri.org/training/fact-sheets/pest-management/diseases/item/blast-leaf-collar',
    verificationStatus: 'verified_extension',
    isVerifiedReference: true
  },
  {
    id: '2f9c71e1-1a01-4a41-9001-000000000002',
    slug: 'rice-brown-spot',
    cropName: 'Rice / Paddy',
    cropAliases: ['rice', 'paddy', 'oryza sativa', 'vee', 'nel'],
    conditionName: 'Rice Brown Spot',
    scientificOrCausalAgent: 'Bipolaris oryzae (Cochliobolus miyabeanus)',
    conditionType: 'fungal',
    affectedParts: ['leaf', 'sheath', 'grain', 'coleoptile'],
    symptomKeywords: [
      'oval brown spot',
      'yellow halo',
      'sesame spot',
      'brown lesion',
      'nutrient stress',
      'discolored grain',
      'brown spot'
    ],
    diagnosticIndicators:
      'Circular to oval dark-brown lesions (sesame-seed appearance) often surrounded by a yellow halo on leaves, frequently associated with soil potassium/silicon deficiency or water stress.',
    culturalAndIpmPractices: [
      'Address underlying soil nutrient deficiencies (especially potassium, phosphorus, and silicon) and ensure balanced fertilization.',
      'Use healthy certified seed or recommended warm-water/fungicide seed treatment before sowing.',
      'Maintain consistent irrigation rather than alternating wet-dry drought stress.',
      'Incorporate rice straw or compost properly to improve soil fertility.'
    ],
    verifiedActiveIngredients: ['Mancozeb', 'Propiconazole', 'Azoxystrobin', 'Copper hydroxide'],
    verifiedSupplyCategories: ['fungicide', 'mancozeb', 'potassium fertilizer', 'muriate of potash'],
    safetyAndPpeNotes:
      'Chemical seed or foliar treatment should follow registered local labels, PPE guidelines (gloves, mask, eye protection), and water-source buffer precautions.',
    extensionReferralNote:
      'Because Brown Spot strongly signals soil nutrient or water stress, request soil nutrient advice from your local Agricultural Instructor (DOA) or 1920 helpline.',
    sourceCitation: 'IRRI Rice Knowledge Bank / Department of Agriculture Sri Lanka',
    sourceUrl: 'https://www.knowledgebank.irri.org/training/fact-sheets/pest-management/diseases/item/brown-spot',
    verificationStatus: 'verified_extension',
    isVerifiedReference: true
  },
  {
    id: '2f9c71e1-1a01-4a41-9001-000000000003',
    slug: 'tomato-early-blight',
    cropName: 'Tomato',
    cropAliases: ['tomato', 'thakkali', 'solanum lycopersicum'],
    conditionName: 'Tomato Early Blight',
    scientificOrCausalAgent: 'Alternaria solani',
    conditionType: 'fungal',
    affectedParts: ['older leaf', 'leaf', 'stem', 'fruit'],
    symptomKeywords: [
      'early blight',
      'alternaria',
      'concentric rings',
      'target board',
      'bullseye',
      'lower leaf',
      'yellowing',
      'brown spot',
      'defoliation',
      'leaf spot'
    ],
    diagnosticIndicators:
      'Dark brown spots with distinct concentric "target-board" rings starting on older lower leaves, accompanied by surrounding yellow tissue and gradual upward defoliation.',
    culturalAndIpmPractices: [
      'Prune heavily infected lower leaves cleanly and dispose of them away from the field (do not compost diseased foliage).',
      'Mulch soil surface to prevent soil-borne spore splash onto lower leaves during rain or overhead watering.',
      'Avoid overhead irrigation in the late afternoon; water at the root zone in the morning.',
      'Rotate away from solanaceous crops (tomato, potato, chili, brinjal) for at least 2-3 seasons.'
    ],
    verifiedActiveIngredients: ['Mancozeb', 'Chlorothalonil', 'Copper oxychloride', 'Copper hydroxide', 'Azoxystrobin'],
    verifiedSupplyCategories: ['fungicide', 'copper fungicide', 'mancozeb', 'chlorothalonil'],
    safetyAndPpeNotes:
      'Always read registered fungicide labels for crop eligibility, pre-harvest intervals on fruiting tomatoes, and wear protective gloves, mask, and eye protection.',
    extensionReferralNote:
      'Confirm disease progression with a local extension officer or agronomist if stem collar lesions or fruit rot appear.',
    sourceCitation: 'CABI Plantwise Knowledge Bank / FAO Integrated Pest Management',
    sourceUrl: 'https://www.plantwise.org/KnowledgeBank/',
    verificationStatus: 'verified_extension',
    isVerifiedReference: true
  },
  {
    id: '2f9c71e1-1a01-4a41-9001-000000000004',
    slug: 'tomato-potato-late-blight',
    cropName: 'Tomato & Potato',
    cropAliases: ['tomato', 'potato', 'thakkali', 'ala', 'solanum lycopersicum', 'solanum tuberosum'],
    conditionName: 'Late Blight',
    scientificOrCausalAgent: 'Phytophthora infestans',
    conditionType: 'fungal',
    affectedParts: ['leaf', 'stem', 'fruit', 'tuber'],
    symptomKeywords: [
      'late blight',
      'phytophthora',
      'water-soaked',
      'greasy lesion',
      'white mold underside',
      'rapid wilting',
      'dark brown blotch',
      'black stem'
    ],
    diagnosticIndicators:
      'Irregular pale-green to dark water-soaked blotches on leaves and stems that expand rapidly in cool, wet, humid weather, often showing a fine white cottony ring on the leaf underside.',
    culturalAndIpmPractices: [
      'Inspect fields daily during cool, misty, or rainy periods; rogue and destroy severely blighted plants immediately to slow spread.',
      'Improve airflow via proper plant spacing and staking; avoid excessive overhead irrigation.',
      'Use certified disease-free seed potatoes or resistant varieties where locally available.',
      'Destroy cull piles and volunteer tomato/potato plants after harvest.'
    ],
    verifiedActiveIngredients: ['Mancozeb', 'Metalaxyl-M + Mancozeb', 'Cymoxanil', 'Copper hydroxide'],
    verifiedSupplyCategories: ['fungicide', 'copper fungicide', 'mancozeb'],
    safetyAndPpeNotes:
      'Late blight spreads rapidly; rotate fungicide modes of action per local resistance-management guidelines and strictly observe pre-harvest intervals and PPE.',
    extensionReferralNote:
      'Contact your nearest Department of Agriculture extension center or 1920 Krushi Advisory immediately during outbreaks to avoid neighborhood-wide loss.',
    sourceCitation: 'Department of Agriculture Sri Lanka / CABI Plantwise / CIP',
    sourceUrl: 'https://www.plantwise.org/KnowledgeBank/',
    verificationStatus: 'verified_extension',
    isVerifiedReference: true
  },
  {
    id: '2f9c71e1-1a01-4a41-9001-000000000005',
    slug: 'chili-leaf-curl-complex',
    cropName: 'Chili / Pepper',
    cropAliases: ['chili', 'chilli', 'pepper', 'capsicum', 'miris', 'milagai'],
    conditionName: 'Chili Leaf Curl Complex (Thrips / Mites / Viral Complex)',
    scientificOrCausalAgent: 'Scirtothrips dorsalis / Polyphagotarsonemus latus / Begomovirus',
    conditionType: 'pest',
    affectedParts: ['young leaf', 'shoot', 'bud', 'leaf'],
    symptomKeywords: [
      'leaf curl',
      'upward curl',
      'downward curl',
      'boat shape',
      'crinkled',
      'stunted',
      'bronze underside',
      'thrips',
      'mites',
      'mosaic'
    ],
    diagnosticIndicators:
      'Upward boat-shaped curling of young leaves (typical of thrips) or downward curling with glossy/bronzed underside (broad mites), frequently combined with stunting and mosaic mottling from whitefly-transmitted virus.',
    culturalAndIpmPractices: [
      'Monitor leaf undersides with a hand lens to distinguish thrips (elongated) from broad mites (tiny translucent) and whiteflies before selecting control.',
      'Use blue or yellow sticky traps for monitoring and reducing adult thrips and whitefly populations.',
      'Remove and safely destroy severely virus-stunted plants early so they do not act as inoculum reservoirs.',
      'Maintain weed-free field borders and avoid continuous planting next to older infested chili fields.'
    ],
    verifiedActiveIngredients: ['Neem oil / Azadirachtin', 'Abamectin', 'Sulfur', 'Spinosad', 'Imidacloprid'],
    verifiedSupplyCategories: ['neem oil', 'sticky trap', 'miticide', 'insecticide', 'sulfur'],
    safetyAndPpeNotes:
      'Do not spray broad-spectrum insecticides unnecessarily, as this destroys beneficial predators and worsens mite outbreaks. Use targeted miticides/botanicals strictly per label with full PPE and pollinator precautions.',
    extensionReferralNote:
      'Because viral curl cannot be cured by sprays and thrips vs. mites need different treatments, consult a local DOA Agricultural Instructor for correct pest identification.',
    sourceCitation: 'Department of Agriculture Sri Lanka (HORDI Gannoruwa) / AVRDC World Vegetable Center',
    sourceUrl: 'https://doa.gov.lk/',
    verificationStatus: 'verified_extension',
    isVerifiedReference: true
  },
  {
    id: '2f9c71e1-1a01-4a41-9001-000000000006',
    slug: 'coconut-bud-rot',
    cropName: 'Coconut',
    cropAliases: ['coconut', 'pol', 'thennai', 'cocos nucifera', 'palm'],
    conditionName: 'Coconut Bud Rot',
    scientificOrCausalAgent: 'Phytophthora palmivora',
    conditionType: 'fungal',
    affectedParts: ['spindle leaf', 'crown', 'bud', 'frond'],
    symptomKeywords: [
      'bud rot',
      'withered central leaf',
      'spear leaf rot',
      'yellowing spindle',
      'foul smell crown',
      'drooping young frond'
    ],
    diagnosticIndicators:
      'Pale yellowing and wilting of the central unopened spear/spindle leaf, which easily pulls out with a foul-smelling soft rot at the base while older outer fronds remain green initially.',
    culturalAndIpmPractices: [
      'Improve drainage in waterlogged coconut basins and avoid deep collar planting.',
      'For early-stage infection where the growing bud is still alive, carefully remove decayed outer tissue and apply protective crown treatment per CRI protocol.',
      'If the central growing point is completely decayed, fell and burn or deeply bury the crown to protect neighboring palms.'
    ],
    verifiedActiveIngredients: ['Copper oxychloride', 'Bordeaux mixture', 'Metalaxyl'],
    verifiedSupplyCategories: ['copper fungicide', 'fungicide', 'bordeaux'],
    safetyAndPpeNotes:
      'Crown work involves height hazards and concentrated copper sprays; wear gloves, eye shield, mask, and follow Coconut Research Institute safety rules.',
    extensionReferralNote:
      'Report suspected Bud Rot immediately to your regional Coconut Development Officer (Coconut Cultivation Board / CRI Sri Lanka) for supervised palm sanitation.',
    sourceCitation: 'Coconut Research Institute (CRI) Sri Lanka / FAO',
    sourceUrl: 'https://cri.gov.lk/',
    verificationStatus: 'verified_extension',
    isVerifiedReference: true
  },
  {
    id: '2f9c71e1-1a01-4a41-9001-000000000007',
    slug: 'crop-potassium-magnesium-deficiency',
    cropName: 'General Crops & Coconut',
    cropAliases: ['coconut', 'banana', 'rice', 'tomato', 'chili', 'general crop', 'unknown', 'tea', 'vegetable'],
    conditionName: 'Potassium or Magnesium Nutrient Deficiency',
    scientificOrCausalAgent: 'Abiotic Nutritional Deficiency (K / Mg)',
    conditionType: 'nutrient_deficiency',
    affectedParts: ['older leaf', 'leaf margin', 'leaf tip', 'leaf'],
    symptomKeywords: [
      'potassium deficiency',
      'magnesium deficiency',
      'nutrient deficiency',
      'marginal scorch',
      'yellow leaf edge',
      'interveinal yellowing',
      'chlorosis',
      'older leaves yellow',
      'tip burn',
      'orange leaflet'
    ],
    diagnosticIndicators:
      'Uniform yellowing/browning along older leaf margins and tips (Potassium deficiency) or distinct yellow striping between green leaf veins on older leaves (Magnesium deficiency), without sunken fungal fruiting bodies or insect feeding.',
    culturalAndIpmPractices: [
      'Collect a representative soil or leaf sample for nutrient testing before heavy fertilizer application.',
      'Apply balanced split applications of potassium (MOP/SOP) or magnesium (Kieserite / Dolomite) according to crop stage and soil pH.',
      'Incorporate organic compost and maintain moisture so roots can absorb nutrients effectively.'
    ],
    verifiedActiveIngredients: ['Muriate of Potash (MOP)', 'Dolomite', 'Magnesium sulfate / Kieserite', 'NPK Balanced Fertilizer'],
    verifiedSupplyCategories: ['fertilizer', 'potash', 'dolomite', 'micronutrient', 'compost'],
    safetyAndPpeNotes:
      'Avoid over-application of soluble fertilizers near water bodies or dry root zones; store dry fertilizers safely away from children and moisture.',
    extensionReferralNote:
      'Rule out root-rot or wilt pathogens with a local Agricultural Instructor before attributing symptoms solely to nutrient deficiency.',
    sourceCitation: 'FAO Plant Nutrition Guidelines / Department of Agriculture Sri Lanka',
    sourceUrl: 'https://www.fao.org/',
    verificationStatus: 'verified_extension',
    isVerifiedReference: true
  },
  {
    id: '2f9c71e1-1a01-4a41-9001-000000000008',
    slug: 'banana-sigatoka-leaf-spot',
    cropName: 'Banana',
    cropAliases: ['banana', 'plantain', 'kesel', 'vazhai', 'musa'],
    conditionName: 'Banana Sigatoka Leaf Spot (Yellow / Black Sigatoka)',
    scientificOrCausalAgent: 'Pseudocercospora fijiensis / Pseudocercospora musicola',
    conditionType: 'fungal',
    affectedParts: ['leaf', 'foliage'],
    symptomKeywords: [
      'sigatoka',
      'rusty streaks',
      'reddish brown streak',
      'black leaf spot',
      'yellow margin',
      'leaf drying',
      'premature ripening',
      'streak'
    ],
    diagnosticIndicators:
      'Tiny pale yellow or reddish-brown streaks parallel to leaf veins that elongate into dark brown-to-black necrotic patches with yellow halos, coalescing to dry large sections of banana leaves.',
    culturalAndIpmPractices: [
      'De-leafing: Promptly trim heavily spotted leaves or necrotic leaf sections to reduce spore load inside the plantation.',
      'Ensure proper field drainage and weed control to lower canopy humidity.',
      'Maintain healthy potassium nutrition and optimal plant spacing.'
    ],
    verifiedActiveIngredients: ['Propiconazole', 'Mancozeb', 'Azoxystrobin', 'Horticultural mineral oil'],
    verifiedSupplyCategories: ['fungicide', 'mancozeb', 'potassium fertilizer'],
    safetyAndPpeNotes:
      'Rotate systemic and protectant fungicides as advised by local extension services and follow pre-harvest intervals and PPE requirements.',
    extensionReferralNote:
      'Consult your regional DOA officer to distinguish Black Sigatoka from Fusarium Wilt (Panama disease), as Fusarium causes internal pseudostem vascular browning and cannot be sprayed away.',
    sourceCitation: 'DOA Sri Lanka / Bioversity International / CABI Plantwise',
    sourceUrl: 'https://www.plantwise.org/KnowledgeBank/',
    verificationStatus: 'verified_extension',
    isVerifiedReference: true
  },
  {
    id: '2f9c71e1-1a01-4a41-9001-000000000009',
    slug: 'cucurbit-okra-powdery-mildew',
    cropName: 'Cucurbits, Okra & Beans',
    cropAliases: ['cucumber', 'pumpkin', 'gourd', 'melon', 'okra', 'bandakka', 'beans', 'chili', 'tomato', 'bitter gourd', 'snake gourd'],
    conditionName: 'Powdery Mildew',
    scientificOrCausalAgent: 'Podosphaera xanthii / Erysiphe spp.',
    conditionType: 'fungal',
    affectedParts: ['upper leaf', 'underside leaf', 'petiole', 'stem'],
    symptomKeywords: [
      'powdery mildew',
      'white powder',
      'flour dust',
      'talcum coating',
      'white patches',
      'curling dry leaf'
    ],
    diagnosticIndicators:
      'Superficial white powdery talc-like fungal patches starting on upper or lower leaf surfaces, gradually yellowing and shriveling infected leaves during warm days and cool humid nights.',
    culturalAndIpmPractices: [
      'Remove severely coated old leaves early and improve air circulation around trellised vines.',
      'Avoid excess nitrogen fertilization and crowding.',
      'Apply water sprays only early in the morning so foliage dries before nightfall.'
    ],
    verifiedActiveIngredients: ['Wettable Sulfur', 'Azoxystrobin', 'Potassium bicarbonate', 'Neem oil / Azadirachtin'],
    verifiedSupplyCategories: ['sulfur', 'fungicide', 'neem oil', 'horticultural oil'],
    safetyAndPpeNotes:
      'Do not apply sulfur sprays when ambient temperatures exceed 32°C or within 2 weeks of oil sprays, as leaf scorching can occur. Wear gloves, mask, and eye protection.',
    extensionReferralNote:
      'Check with your local agricultural advisor for crop-safe sulfur or biological control timing on sensitive cucurbit varieties.',
    sourceCitation: 'CABI Plantwise / FAO IPM Guidelines',
    sourceUrl: 'https://www.plantwise.org/KnowledgeBank/',
    verificationStatus: 'verified_extension',
    isVerifiedReference: true
  },
  {
    id: '2f9c71e1-1a01-4a41-9001-000000000010',
    slug: 'sap-sucking-aphids-whitefly',
    cropName: 'Vegetables & Field Crops',
    cropAliases: ['tomato', 'chili', 'brinjal', 'eggplant', 'okra', 'beans', 'cabbage', 'cucumber', 'general crop', 'unknown'],
    conditionName: 'Aphids & Whitefly Infestation (with Sooty Mold)',
    scientificOrCausalAgent: 'Aphis gossypii / Myzus persicae / Bemisia tabaci',
    conditionType: 'pest',
    affectedParts: ['leaf underside', 'young shoot', 'stem', 'flower'],
    symptomKeywords: [
      'aphids',
      'whitefly',
      'whiteflies',
      'sticky honeydew',
      'sooty mold',
      'black coating',
      'tiny white flies',
      'clusters of soft insects',
      'ant trails',
      'curling shoots'
    ],
    diagnosticIndicators:
      'Clusters of tiny soft-bodied insects (aphids) or tiny white winged insects flying when disturbed (whiteflies) on leaf undersides and tender shoots, often with sticky honeydew and black sooty mold.',
    culturalAndIpmPractices: [
      'Inspect leaf undersides before treating; preserve natural enemies such as ladybird beetles and lacewings.',
      'Install yellow sticky traps near plant canopy height to capture adult whiteflies and winged aphids.',
      'Prune heavily colonized shoot tips and spray water jets to dislodge small colonies.',
      'Control ant tending if honeydew is attracting ants that shield aphids from predators.'
    ],
    verifiedActiveIngredients: ['Neem oil / Azadirachtin', 'Insecticidal potassium soap', 'Imidacloprid', 'Thiamethoxam'],
    verifiedSupplyCategories: ['neem oil', 'sticky trap', 'insecticidal soap', 'insecticide'],
    safetyAndPpeNotes:
      'Neonicotinoid sprays harm bees and pollinators—never apply during flowering when bees are foraging. Always wear PPE and obey label waiting periods.',
    extensionReferralNote:
      'Consult a local agricultural extension officer if leaf yellowing/mosaic suggests viral transmission by whiteflies.',
    sourceCitation: 'FAO Integrated Pest Management / CABI Plantwise',
    sourceUrl: 'https://www.plantwise.org/KnowledgeBank/',
    verificationStatus: 'verified_extension',
    isVerifiedReference: true
  }
];

function mapDbRowToReference(row: any): CropDiseaseReferenceRecord {
  return {
    id: String(row.id),
    slug: String(row.slug || ''),
    cropName: String(row.crop_name || row.cropName || ''),
    cropAliases: Array.isArray(row.crop_aliases || row.cropAliases) ? (row.crop_aliases || row.cropAliases) : [],
    conditionName: String(row.condition_name || row.conditionName || ''),
    scientificOrCausalAgent: row.scientific_or_causal_agent ?? row.scientificOrCausalAgent ?? null,
    conditionType: (row.condition_type || row.conditionType || 'fungal') as CropConditionType,
    affectedParts: Array.isArray(row.affected_parts || row.affectedParts) ? (row.affected_parts || row.affectedParts) : [],
    symptomKeywords: Array.isArray(row.symptom_keywords || row.symptomKeywords) ? (row.symptom_keywords || row.symptomKeywords) : [],
    diagnosticIndicators: String(row.diagnostic_indicators || row.diagnosticIndicators || ''),
    culturalAndIpmPractices: Array.isArray(row.cultural_and_ipm_practices || row.culturalAndIpmPractices)
      ? (row.cultural_and_ipm_practices || row.culturalAndIpmPractices)
      : [],
    verifiedActiveIngredients: Array.isArray(row.verified_active_ingredients || row.verifiedActiveIngredients)
      ? (row.verified_active_ingredients || row.verifiedActiveIngredients)
      : [],
    verifiedSupplyCategories: Array.isArray(row.verified_supply_categories || row.verifiedSupplyCategories)
      ? (row.verified_supply_categories || row.verifiedSupplyCategories)
      : [],
    safetyAndPpeNotes: String(row.safety_and_ppe_notes || row.safetyAndPpeNotes || ''),
    extensionReferralNote: String(row.extension_referral_note || row.extensionReferralNote || ''),
    sourceCitation: String(row.source_citation || row.sourceCitation || ''),
    sourceUrl: row.source_url ?? row.sourceUrl ?? null,
    verificationStatus: (row.verification_status || row.verificationStatus || 'verified_extension') as any,
    isVerifiedReference: row.is_verified_reference !== undefined ? Boolean(row.is_verified_reference) : Boolean(row.isVerifiedReference ?? true)
  };
}

export async function loadVerifiedCropReferences(
  db: any,
  getSupabaseCollectionFn: (db: any, slug: string) => Promise<any[]>,
  saveSupabaseCollectionFn: (db: any, slug: string, title: string, items: any[]) => Promise<boolean>
): Promise<{ records: CropDiseaseReferenceRecord[]; source: 'supabase_table' | 'supabase_content_sections' | 'verified_seed' }> {
  if (db) {
    // 1. Prefer dedicated normalized table public.crop_disease_references
    try {
      const { data, error } = await db
        .from('crop_disease_references')
        .select('*')
        .eq('is_verified_reference', true)
        .eq('verification_status', 'verified_extension');

      if (!error && Array.isArray(data) && data.length > 0) {
        return {
          records: data.map(mapDbRowToReference),
          source: 'supabase_table'
        };
      }
    } catch {
      // Fallback to content_sections below if table is not yet migrated in live DB
    }

    // 2. Fallback to dedicated Supabase content_sections catalog ('crop-disease-references')
    // NEVER uses human_disease_master_records or traditional_medicine_knowledge_records
    try {
      const existing = await getSupabaseCollectionFn(db, 'crop-disease-references');
      if (Array.isArray(existing) && existing.length > 0) {
        return {
          records: existing
            .map(mapDbRowToReference)
            .filter(r => r.isVerifiedReference && r.verificationStatus === 'verified_extension'),
          source: 'supabase_content_sections'
        };
      }
      // Seed Supabase content_sections with verified extension dataset on first access
      await saveSupabaseCollectionFn(
        db,
        'crop-disease-references',
        'Verified Crop Health Extension References',
        VERIFIED_CROP_DISEASE_REFERENCES
      );
      return {
        records: VERIFIED_CROP_DISEASE_REFERENCES,
        source: 'supabase_content_sections'
      };
    } catch {
      // Fall through to verified static extension dataset if DB unavailable
    }
  }

  return {
    records: VERIFIED_CROP_DISEASE_REFERENCES,
    source: 'verified_seed'
  };
}

export interface CropVisualAssessmentOutput {
  isImageClear: boolean;
  imageQualitySummary: string;
  needsBetterPhoto: boolean;
  photoGuidance: string[];
  likelyCrop: string | null;
  cropConfidence: 'high' | 'medium' | 'low' | 'unknown';
  affectedPlantPart: string | null;
  observedSymptoms: string[];
  possibleConditions: Array<{
    name: string;
    category: 'disease' | 'pest' | 'nutrient_deficiency' | 'environmental_stress' | 'inconclusive';
    likelihood: 'high' | 'moderate' | 'low';
    visualReasoning: string;
    searchKeywords: string[];
  }>;
  additionalQuestions: string[];
  assessmentUncertaintyNote: string;
  weatherImpactNote?: string | null;
  modelUsed: string;
}

export async function assessCropImageWithGemini(params: {
  ai: GoogleGenAI;
  imageBase64: string;
  mimeType: string;
  cropInput?: string;
  symptomDescription?: string;
  symptomLanguage?: string;
  liveWeather?: LiveAgriWeatherSnapshot;
  candidateModels: string[];
}): Promise<CropVisualAssessmentOutput> {
  const { ai, imageBase64, mimeType, cropInput, symptomDescription, symptomLanguage, liveWeather, candidateModels } = params;

  const weatherContextBlock = liveWeather?.available
    ? [
        `LIVE HYPERLOCAL FIELD WEATHER (${liveWeather.locationName}, Open-Meteo):`,
        `- Condition: ${liveWeather.weatherCondition}`,
        `- Temperature: ${liveWeather.temperatureC !== null ? `${liveWeather.temperatureC}°C` : 'N/A'}`,
        `- Relative Humidity: ${liveWeather.humidityPercent !== null ? `${liveWeather.humidityPercent}%` : 'N/A'}`,
        `- Rainfall / Precipitation: ${liveWeather.rainMm !== null ? `${liveWeather.rainMm} mm` : '0 mm'}`,
        `- Wind Speed (10m): ${liveWeather.windSpeedKmh !== null ? `${liveWeather.windSpeedKmh} km/h` : 'N/A'}`,
        `- Surface Soil Moisture (0-1cm): ${liveWeather.soilMoisture0To1cm !== null ? `${liveWeather.soilMoisture0To1cm} m³/m³` : 'N/A'}`,
        `- Computed Fungal Spread Risk: ${liveWeather.fungalRiskLevel.toUpperCase()}`,
        `- Computed Spray Window: ${liveWeather.sprayingHeadline}`
      ].join('\n')
    : `LIVE FIELD WEATHER: Unavailable for ${liveWeather?.locationName || 'this zone'} (do not invent weather numbers).`;

  const prompt = `You are an agricultural plant pathology and crop-health visual triage assistant.
Carefully examine the uploaded image, the farmer/user context, and the live field weather telemetry.

USER CONTEXT:
- User-reported crop: ${cropInput?.trim() ? `"${cropInput.trim()}"` : 'Not specified / Unknown crop'}
- User symptom notes (${symptomLanguage || 'auto'}): ${symptomDescription?.trim() ? `"${symptomDescription.trim()}"` : 'None provided'}

${weatherContextBlock}

STRICT SCIENTIFIC & SAFETY RULES:
1. Inspect image quality honestly FIRST: If the photo is NOT a plant/crop, is too blurry, dark, overexposed, too far away, or lacks visible plant lesions/pests/discoloration to assess safely, set "isImageClear": false and "needsBetterPhoto": true, explain why in "imageQualitySummary", provide specific actionable instructions in "photoGuidance", and keep "possibleConditions" empty or marked category="inconclusive".
2. NEVER claim a definitive diagnosis or certainty. Present visual observations as possibilities only.
3. NEVER invent treatment dosages, chemical application rates, spray intervals, harvest intervals, or branded commercial product names.
4. Only report symptoms that are visually observable in the image (e.g., concentric dark spots on lower leaves, diamond-shaped gray-centered lesions, upward leaf curl, powdery white coating, chlorotic leaf margins, insects on leaf underside).
5. Factor the LIVE HYPERLOCAL FIELD WEATHER into your disease-risk reasoning when weather data is available (for example, high humidity >= 78% or rainfall accelerates fungal leaf blights, blast, and mildew; hot dry weather increases mites/thrips or heat stress) and provide practical, weather-aware spraying/treatment timing advice in "weatherImpactNote" (e.g., explicitly advise delaying foliar sprays if rain is active/imminent or wind/humidity is high).
6. If user symptom notes are in Sinhala or Tamil or another language, interpret them accurately and keep concise English technical terms in "searchKeywords" so they can be matched against verified agricultural reference records.

Return ONLY valid JSON matching this schema:
{
  "isImageClear": true or false,
  "imageQualitySummary": "1 concise sentence describing focus, lighting, and visibility of affected plant tissue",
  "needsBetterPhoto": true or false,
  "photoGuidance": ["specific guidance if clearer/closer/underside/whole-plant photo is needed, empty array if already clear"],
  "likelyCrop": "common English crop name (e.g., 'Tomato', 'Rice / Paddy', 'Chili / Pepper', 'Coconut', 'Banana') or null if cannot tell",
  "cropConfidence": "high" | "medium" | "low" | "unknown",
  "affectedPlantPart": "e.g., 'Lower leaves', 'Young shoot & leaves', 'Crown / spear leaf', 'Fruit / stem' or null",
  "observedSymptoms": ["list of 2-5 concise visual observations actually seen in the photo"],
  "possibleConditions": [
    {
      "name": "Possible condition name (e.g., 'Early Blight', 'Rice Blast', 'Powdery Mildew', 'Potassium Deficiency', 'Thrips / Mites Leaf Curl')",
      "category": "disease" | "pest" | "nutrient_deficiency" | "environmental_stress" | "inconclusive",
      "likelihood": "high" | "moderate" | "low",
      "visualReasoning": "1 sentence linking observable visual signs (and live weather context if relevant) to why this is a candidate",
      "searchKeywords": ["3-6 agricultural keywords like 'early blight', 'concentric rings', 'alternaria', 'leaf spot'"]
    }
  ],
  "additionalQuestions": ["1-3 helpful clarifying questions about crop stage, weather, spread speed, or underside inspection"],
  "weatherImpactNote": "1-2 concise sentences factoring live temperature, humidity, rain, and wind into disease progression risk and spraying/treatment timing advice (or null if weather telemetry was unavailable)",
  "assessmentUncertaintyNote": "Clear reminder that AI visual screening is not a laboratory diagnosis and requires local extension verification"
}`;

  let parsed: any = null;
  const execRes = await executeWithKeyAndModelFallback({
    ai,
    primaryModel: candidateModels[0],
    fallbackModels: candidateModels.slice(1),
    label: 'Crop Health AI',
    timeoutMs: 45_000,
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType,
              data: imageBase64
            }
          },
          { text: prompt }
        ]
      }
    ],
    config: {
      responseMimeType: 'application/json'
    },
    validateResponse: ({ text }) => {
      const parsedRes = parseStructuredJson<any>(text, null);
      if (parsedRes.ok && parsedRes.data) {
        parsed = parsedRes.data;
        return true;
      }
      return false;
    }
  });

  if (!parsed) {
    throw new Error('All configured vision models returned an invalid JSON assessment.');
  }

  return {
    isImageClear: Boolean(parsed.isImageClear),
    imageQualitySummary: String(parsed.imageQualitySummary || 'Image quality evaluated.'),
    needsBetterPhoto: Boolean(parsed.needsBetterPhoto),
    photoGuidance: Array.isArray(parsed.photoGuidance) ? parsed.photoGuidance.map(String).filter(Boolean) : [],
    likelyCrop: parsed.likelyCrop ? String(parsed.likelyCrop) : null,
    cropConfidence: ['high', 'medium', 'low', 'unknown'].includes(parsed.cropConfidence) ? parsed.cropConfidence : 'unknown',
    affectedPlantPart: parsed.affectedPlantPart ? String(parsed.affectedPlantPart) : null,
    observedSymptoms: Array.isArray(parsed.observedSymptoms) ? parsed.observedSymptoms.map(String).filter(Boolean) : [],
    possibleConditions: Array.isArray(parsed.possibleConditions)
      ? parsed.possibleConditions.slice(0, 4).map((c: any) => ({
          name: String(c?.name || 'Unspecified possibility'),
          category: ['disease', 'pest', 'nutrient_deficiency', 'environmental_stress', 'inconclusive'].includes(c?.category)
            ? c.category
            : 'inconclusive',
          likelihood: ['high', 'moderate', 'low'].includes(c?.likelihood) ? c.likelihood : 'low',
          visualReasoning: String(c?.visualReasoning || ''),
          searchKeywords: Array.isArray(c?.searchKeywords) ? c.searchKeywords.map(String).filter(Boolean) : []
        }))
      : [],
    additionalQuestions: Array.isArray(parsed.additionalQuestions) ? parsed.additionalQuestions.map(String).filter(Boolean) : [],
    weatherImpactNote:
      typeof parsed.weatherImpactNote === 'string' && parsed.weatherImpactNote.trim()
        ? parsed.weatherImpactNote.trim()
        : liveWeather?.available
          ? liveWeather.sprayingAdvisory
          : null,
    assessmentUncertaintyNote: String(
      parsed.assessmentUncertaintyNote ||
        'AI visual assessment highlights possibilities only and is not a confirmed agricultural or laboratory diagnosis.'
    ),
    modelUsed: execRes.modelUsed
  };
}

const GENERAL_CROP_GROUPS = new Set(['general crops & coconut', 'vegetables & field crops']);

export function matchVerifiedCropReferences(params: {
  references: CropDiseaseReferenceRecord[];
  visualAssessment: CropVisualAssessmentOutput;
  cropInput?: string;
  symptomDescription?: string;
}): {
  referenceStatus: 'matched' | 'crop_reference_only' | 'no_verified_match' | 'inconclusive_image';
  matchedReferences: Array<CropDiseaseReferenceRecord & { matchScore: number; matchedOn: string[] }>;
} {
  const { references, visualAssessment, cropInput, symptomDescription } = params;

  if (!visualAssessment.isImageClear && visualAssessment.possibleConditions.length === 0) {
    return { referenceStatus: 'inconclusive_image', matchedReferences: [] };
  }

  const cropContextText = [cropInput, visualAssessment.likelyCrop].filter(Boolean).join(' ').toLowerCase().trim();
  const isUnknownCrop =
    !cropContextText ||
    cropContextText.includes('unknown') ||
    cropContextText.includes('not specified') ||
    cropContextText.includes('let ai');

  const conditionTerms = [
    ...visualAssessment.possibleConditions.flatMap(c => [c.name, ...(c.searchKeywords || [])]),
    ...visualAssessment.observedSymptoms,
    ...(symptomDescription ? [symptomDescription] : [])
  ]
    .map(t => String(t || '').toLowerCase().trim())
    .filter(t => t.length >= 3);

  const conditionWordSet = new Set<string>();
  const STOPWORDS = new Set([
    'leaf',
    'leaves',
    'plant',
    'crop',
    'with',
    'from',
    'this',
    'that',
    'spot',
    'spots',
    'disease',
    'possible',
    'visible',
    'signs',
    'upper',
    'lower',
    'green'
  ]);
  for (const phrase of conditionTerms) {
    conditionWordSet.add(phrase);
    for (const token of phrase.split(/[^a-z0-9+]+/)) {
      if (token.length >= 4 && !STOPWORDS.has(token)) {
        conditionWordSet.add(token);
      }
    }
  }

  const scored: Array<CropDiseaseReferenceRecord & { matchScore: number; matchedOn: string[] }> = [];

  for (const ref of references) {
    if (!ref.isVerifiedReference || ref.verificationStatus !== 'verified_extension') continue;

    let score = 0;
    const matchedOn: string[] = [];

    const refCropTokens = [ref.cropName.toLowerCase(), ...ref.cropAliases.map(a => a.toLowerCase())];
    const specificCropMatch = !isUnknownCrop && refCropTokens.some(alias => alias.length >= 3 && cropContextText.includes(alias));
    const isGeneralMultiCrop = GENERAL_CROP_GROUPS.has(ref.cropName.toLowerCase());

    // Enforce crop compatibility when crop is known unless it is a genuine general multi-crop reference
    if (!isUnknownCrop && !specificCropMatch && !isGeneralMultiCrop) {
      continue;
    }

    if (specificCropMatch) {
      score += 35;
      matchedOn.push(`Crop: ${ref.cropName}`);
    } else if (isGeneralMultiCrop) {
      score += 10;
    }

    const condLower = ref.conditionName.toLowerCase();
    const agentLower = (ref.scientificOrCausalAgent || '').toLowerCase();

    // Check strong condition name overlap
    let conditionHitCount = 0;
    for (const cand of visualAssessment.possibleConditions) {
      const candLower = cand.name.toLowerCase();
      if (
        candLower.length >= 4 &&
        (condLower.includes(candLower) || candLower.includes(condLower.split('(')[0].trim()) || (agentLower && agentLower.includes(candLower)))
      ) {
        score += 45;
        conditionHitCount++;
        matchedOn.push(`Condition: ${cand.name}`);
        break;
      }
    }

    // Check symptom keyword overlap
    const matchedKeywords: string[] = [];
    for (const kw of ref.symptomKeywords) {
      const kwLow = kw.toLowerCase();
      if (
        conditionTerms.some(t => t.includes(kwLow) || kwLow.includes(t)) ||
        Array.from(conditionWordSet).some(tok => kwLow.includes(tok))
      ) {
        matchedKeywords.push(kw);
      }
    }

    if (matchedKeywords.length > 0) {
      score += Math.min(40, matchedKeywords.length * 14);
      matchedOn.push(`Symptoms: ${matchedKeywords.slice(0, 3).join(', ')}`);
    }

    // Require either strong condition hit OR strong symptom overlap alongside crop compatibility
    if (conditionHitCount > 0 || matchedKeywords.length >= 2 || (specificCropMatch && matchedKeywords.length >= 1)) {
      scored.push({
        ...ref,
        matchScore: score,
        matchedOn
      });
    } else if (specificCropMatch && visualAssessment.possibleConditions.length === 0) {
      scored.push({
        ...ref,
        matchScore: score,
        matchedOn
      });
    }
  }

  scored.sort((a, b) => b.matchScore - a.matchScore);
  const top = scored.slice(0, 3);

  if (top.length === 0) {
    return { referenceStatus: 'no_verified_match', matchedReferences: [] };
  }

  const hasStrongMatch = top.some(r => r.matchScore >= 50);
  return {
    referenceStatus: hasStrongMatch ? 'matched' : 'crop_reference_only',
    matchedReferences: top
  };
}

function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function searchNearbyVerifiedCropProducts(params: {
  db: any;
  verifiedReferences: CropDiseaseReferenceRecord[];
  referenceStatus: string;
  customerLocation?: {
    latitude?: number | null;
    longitude?: number | null;
    city?: string | null;
    hasPinLocation?: boolean;
  };
  getApprovedStoresFn: (db: any) => Promise<any[]>;
  getPublishedProductsFn: (db: any) => Promise<any[]>;
}) {
  const { db, verifiedReferences, referenceStatus, customerLocation, getApprovedStoresFn, getPublishedProductsFn } = params;

  const lat = Number(customerLocation?.latitude);
  const lng = Number(customerLocation?.longitude);
  const hasValidCoords = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

  if (!db) {
    return {
      locationSummary: {
        hasConfirmedLocation: hasValidCoords,
        latitude: hasValidCoords ? lat : null,
        longitude: hasValidCoords ? lng : null,
        city: customerLocation?.city || null,
        nearbyApprovedStoresCount: 0,
        totalApprovedStoresCount: 0,
        message: 'Product catalog database is currently unavailable.'
      },
      productMatches: []
    };
  }

  const [storeRows, productRows] = await Promise.all([
    getApprovedStoresFn(db),
    getPublishedProductsFn(db)
  ]);

  const approvedStores = (storeRows || []).filter((s: any) => s.status === 'approved');
  const storesWithCoords = approvedStores.filter((s: any) => {
    const sLat = Number(s.latitude ?? s.geo_lat);
    const sLng = Number(s.longitude ?? s.geo_lng);
    return Number.isFinite(sLat) && Number.isFinite(sLng);
  });

  if (!hasValidCoords) {
    return {
      locationSummary: {
        hasConfirmedLocation: false,
        latitude: null,
        longitude: null,
        city: customerLocation?.city || null,
        nearbyApprovedStoresCount: 0,
        totalApprovedStoresCount: approvedStores.length,
        message: 'Confirm your location on the map to calculate distance and check nearby store stock and delivery availability.'
      },
      productMatches: []
    };
  }

  // Filter approved stores that serve the confirmed coordinates based on real store coordinates and service_radius_km
  const nearbyStoreMap = new Map<string, { store: any; distanceKm: number }>();
  for (const store of storesWithCoords) {
    const sLat = Number(store.latitude ?? store.geo_lat);
    const sLng = Number(store.longitude ?? store.geo_lng);
    const distKm = haversineDistanceKm(lat, lng, sLat, sLng);
    const serviceRadius = Number(store.service_radius_km ?? 15);
    if (Number.isFinite(serviceRadius) && distKm <= serviceRadius) {
      nearbyStoreMap.set(store.id, { store, distanceKm: distKm });
    }
  }

  if (referenceStatus !== 'matched' || verifiedReferences.length === 0) {
    return {
      locationSummary: {
        hasConfirmedLocation: true,
        latitude: lat,
        longitude: lng,
        city: customerLocation?.city || null,
        nearbyApprovedStoresCount: nearbyStoreMap.size,
        totalApprovedStoresCount: approvedStores.length,
        message:
          nearbyStoreMap.size === 0
            ? 'No approved partner stores with confirmed coordinates serve your selected area yet.'
            : `${nearbyStoreMap.size} approved partner store(s) serve your selected location. No verified agricultural product recommendations are shown without a confirmed reference match.`
      },
      productMatches: []
    };
  }

  if (nearbyStoreMap.size === 0) {
    return {
      locationSummary: {
        hasConfirmedLocation: true,
        latitude: lat,
        longitude: lng,
        city: customerLocation?.city || null,
        nearbyApprovedStoresCount: 0,
        totalApprovedStoresCount: approvedStores.length,
        message:
          approvedStores.length === 0
            ? 'There are currently no approved local stores in the marketplace database.'
            : 'No approved partner stores are within delivery or service range of your confirmed map location.'
      },
      productMatches: []
    };
  }

  // Build verified search tokens strictly from verified references' active ingredients and verified supply categories
  const verifiedTokens: Array<{ term: string; tokenParts: string[]; referenceCondition: string; isIngredient: boolean }> = [];
  for (const ref of verifiedReferences) {
    for (const ing of ref.verifiedActiveIngredients) {
      const cleanIng = ing.toLowerCase().trim();
      if (!cleanIng) continue;
      const parts = cleanIng
        .split(/[\s/+(),]+/)
        .map(p => p.trim())
        .filter(p => p.length >= 4 && !['with', 'soap', 'fertilizer', 'balanced'].includes(p));
      verifiedTokens.push({
        term: ing,
        tokenParts: [cleanIng, ...parts],
        referenceCondition: ref.conditionName,
        isIngredient: true
      });
    }
    for (const cat of ref.verifiedSupplyCategories) {
      const cleanCat = cat.toLowerCase().trim();
      if (cleanCat.length >= 4) {
        verifiedTokens.push({
          term: cat,
          tokenParts: [cleanCat],
          referenceCondition: ref.conditionName,
          isIngredient: false
        });
      }
    }
  }

  const matches: any[] = [];
  for (const prod of productRows || []) {
    if (prod.is_published === false || prod.is_archived === true || prod.status === 'archived') continue;
    const storeId = prod.store_id || prod.storeId;
    if (!storeId || !nearbyStoreMap.has(storeId)) continue;

    const { store, distanceKm } = nearbyStoreMap.get(storeId)!;
    const attrText = prod.attributes && typeof prod.attributes === 'object' ? JSON.stringify(prod.attributes) : '';
    const searchable = [
      prod.title,
      prod.brand,
      prod.description,
      prod.short_description,
      prod.sku,
      ...(Array.isArray(prod.aliases) ? prod.aliases : []),
      attrText
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (!searchable) continue;

    let bestToken: { term: string; referenceCondition: string; isIngredient: boolean; matchQuality: number } | null = null;
    for (const vt of verifiedTokens) {
      let matchQuality = 0;
      const fullPhrase = vt.tokenParts[0];
      if (fullPhrase && searchable.includes(fullPhrase)) {
        matchQuality = vt.isIngredient ? 4 : 2;
      } else {
        const partialHit = vt.tokenParts.slice(1).some(part => {
          const escaped = part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return new RegExp(`\\b${escaped}\\b`, 'i').test(searchable) || (part.length >= 6 && searchable.includes(part));
        });
        if (partialHit) {
          matchQuality = vt.isIngredient ? 3 : 1;
        }
      }
      if (matchQuality > 0 && (!bestToken || matchQuality > bestToken.matchQuality)) {
        bestToken = { ...vt, matchQuality };
      }
    }

    if (!bestToken) continue;

    const qtyRaw = prod.quantity_available ?? prod.quantityAvailable;
    const qty = typeof qtyRaw === 'number' && Number.isFinite(qtyRaw) ? qtyRaw : null;
    const stockState = prod.stock_state || prod.stockState || (qty !== null && qty <= 0 ? 'out_of_stock' : qty !== null && qty <= 3 ? 'low_stock' : 'in_stock');
    const stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock' =
      stockState === 'out_of_stock' || (qty !== null && qty <= 0)
        ? 'out_of_stock'
        : stockState === 'low_stock' || (qty !== null && qty <= 3)
          ? 'low_stock'
          : 'in_stock';

    const deliveryAvailable =
      prod.delivery_available !== undefined
        ? Boolean(prod.delivery_available)
        : prod.deliveryAvailable !== undefined
          ? Boolean(prod.deliveryAvailable)
          : false;
    const pickupEnabled = store.pickup_enabled !== undefined ? Boolean(store.pickup_enabled) : true;

    let fulfilmentStatus: 'delivery_and_pickup' | 'delivery_only' | 'pickup_only' | 'unavailable' = 'unavailable';
    if (stockStatus !== 'out_of_stock') {
      if (deliveryAvailable && pickupEnabled) fulfilmentStatus = 'delivery_and_pickup';
      else if (deliveryAvailable) fulfilmentStatus = 'delivery_only';
      else if (pickupEnabled) fulfilmentStatus = 'pickup_only';
    }

    const rawPrice = prod.base_price ?? prod.basePrice ?? prod.price;
    const price = typeof rawPrice === 'number' && Number.isFinite(rawPrice) ? rawPrice : null;

    matches.push({
      productId: prod.id,
      storeId,
      storeName: store.name,
      storeCity: store.city || undefined,
      distanceKm: Number(distanceKm.toFixed(2)),
      distanceFormatted: `${distanceKm.toFixed(1)} km`,
      price,
      currency: String(prod.currency || store.native_currency || store.currency || 'LKR').toUpperCase(),
      stockStatus,
      quantityAvailable: qty,
      deliveryAvailable,
      pickupEnabled,
      fulfilmentStatus,
      matchedVerifiedIngredient: bestToken.term,
      matchedReferenceCondition: bestToken.referenceCondition,
      matchReason: bestToken.isIngredient
        ? `Listing matches verified active ingredient "${bestToken.term}" for ${bestToken.referenceCondition}.`
        : `Listing matches verified supply category "${bestToken.term}" for ${bestToken.referenceCondition}.`,
      product: {
        id: prod.id,
        storeId,
        categoryId: prod.category_id || prod.categoryId || 'hardware_tools',
        title: prod.title,
        brand: prod.brand || '',
        aliases: Array.isArray(prod.aliases) ? prod.aliases : [],
        attributes: prod.attributes || {},
        unitSpec: prod.unit_spec || prod.unitSpec || '',
        sku: prod.sku || '',
        basePrice: price ?? 0,
        currency: String(prod.currency || store.native_currency || store.currency || 'LKR').toUpperCase(),
        stockState: stockStatus,
        quantityAvailable: qty ?? 0,
        images: Array.isArray(prod.images) ? prod.images : [],
        image: prod.image_url || prod.image || '',
        isPrimaryImageIndex: 0,
        isPublished: prod.is_published !== false,
        lastUpdatedAt: prod.updated_at || prod.created_at || new Date().toISOString(),
        deliveryAvailable,
        deliveryEligible: deliveryAvailable
      }
    });
  }

  matches.sort((a, b) => {
    const stockRank = (s: string) => (s === 'in_stock' ? 0 : s === 'low_stock' ? 1 : 2);
    if (stockRank(a.stockStatus) !== stockRank(b.stockStatus)) {
      return stockRank(a.stockStatus) - stockRank(b.stockStatus);
    }
    return (a.distanceKm ?? 999) - (b.distanceKm ?? 999);
  });

  return {
    locationSummary: {
      hasConfirmedLocation: true,
      latitude: lat,
      longitude: lng,
      city: customerLocation?.city || null,
      nearbyApprovedStoresCount: nearbyStoreMap.size,
      totalApprovedStoresCount: approvedStores.length,
      message:
        matches.length > 0
          ? `Found ${matches.length} real product listing(s) matching verified agricultural guidance across ${nearbyStoreMap.size} nearby approved store(s).`
          : `Checked ${nearbyStoreMap.size} approved store(s) within range, but none currently list products matching the verified active ingredients or supply categories.`
    },
    productMatches: matches
  };
}

export type CropHealthLanguageCode = 'en' | 'si' | 'ta';

export interface CropHealthLanguageSpec {
  code: CropHealthLanguageCode;
  name: string;
  nativeName: string;
  bcp47: string;
}

export const CROP_HEALTH_SUPPORTED_LANGUAGES: CropHealthLanguageSpec[] = [
  { code: 'en', name: 'English', nativeName: 'English', bcp47: 'en-US' },
  { code: 'si', name: 'Sinhala', nativeName: 'සිංහල', bcp47: 'si-LK' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', bcp47: 'ta-LK' }
];

export function isSupportedCropHealthLanguage(lang: unknown): lang is CropHealthLanguageCode {
  return lang === 'en' || lang === 'si' || lang === 'ta';
}

export interface CropHealthTranslationAnalysisInput {
  isInconclusive?: boolean;
  visualAssessment: {
    isImageClear?: boolean;
    imageQualitySummary: string;
    needsBetterPhoto?: boolean;
    photoGuidance: string[];
    likelyCrop: string | null;
    cropConfidence: string;
    affectedPlantPart: string | null;
    observedSymptoms: string[];
    possibleConditions: Array<{
      name: string;
      category: string;
      likelihood: string;
      visualReasoning: string;
    }>;
    additionalQuestions: string[];
    assessmentUncertaintyNote: string;
  };
  verifiedReferences: Array<{
    id: string;
    cropName: string;
    conditionName: string;
    conditionType: string;
    scientificOrCausalAgent?: string | null;
    diagnosticIndicators: string;
    culturalAndIpmPractices: string[];
    verifiedActiveIngredients: string[];
    safetyAndPpeNotes: string;
    extensionReferralNote: string;
    sourceCitation: string;
  }>;
  locationSummary?: {
    hasConfirmedLocation?: boolean;
    city?: string | null;
    nearbyApprovedStoresCount?: number;
    message?: string;
  };
  productMatches?: Array<{
    productId: string;
    storeId: string;
    matchReason: string;
    stockStatus?: string;
  }>;
  disclaimers: {
    aiVsVerifiedNotice: string;
    privacyNotice: string;
    extensionAdviceNotice: string;
  };
}

export interface CropHealthTranslatedResult {
  language: CropHealthLanguageCode;
  languageName: string;
  nativeName: string;
  isTranslated: boolean;
  translatedAt: string;
  modelUsed?: string;
  visualAssessment: {
    imageQualitySummary: string;
    photoGuidance: string[];
    likelyCrop: string | null;
    cropConfidenceLabel: string;
    affectedPlantPart: string | null;
    observedSymptoms: string[];
    possibleConditions: Array<{
      name: string;
      categoryLabel: string;
      likelihoodLabel: string;
      visualReasoning: string;
    }>;
    additionalQuestions: string[];
    assessmentUncertaintyNote: string;
  };
  verifiedReferences: Array<{
    id: string;
    cropName: string;
    conditionName: string;
    conditionTypeLabel: string;
    diagnosticIndicators: string;
    culturalAndIpmPractices: string[];
    safetyAndPpeNotes: string;
    extensionReferralNote: string;
  }>;
  locationSummaryMessage: string;
  productMatchReasons: Record<string, string>;
  disclaimers: {
    aiVsVerifiedNotice: string;
    privacyNotice: string;
    extensionAdviceNotice: string;
  };
  inconclusiveHeadline: string;
  spokenScript: string;
}

export function sanitizeSpokenAdvisorText(rawText: string, maxChars = 1350): string {
  const cleaned = String(rawText || '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/[*_`#>~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxChars) return cleaned;
  const sliced = cleaned.slice(0, maxChars);
  const lastPeriod = Math.max(sliced.lastIndexOf('. '), sliced.lastIndexOf('? '), sliced.lastIndexOf('। '), sliced.lastIndexOf('\n'));
  if (lastPeriod > maxChars * 0.6) {
    return sliced.slice(0, lastPeriod + 1).trim();
  }
  return `${sliced.trim()}...`;
}

export function buildEnglishCropHealthPayload(
  analysis: CropHealthTranslationAnalysisInput
): CropHealthTranslatedResult {
  const va = analysis.visualAssessment;
  const refs = Array.isArray(analysis.verifiedReferences) ? analysis.verifiedReferences : [];
  const matches = Array.isArray(analysis.productMatches) ? analysis.productMatches : [];

  const productMatchReasons: Record<string, string> = {};
  for (const m of matches) {
    if (m?.storeId && m?.productId) {
      productMatchReasons[`${m.storeId}:${m.productId}`] = String(m.matchReason || '');
    }
  }

  const locationMessage = String(
    analysis.locationSummary?.message ||
      'No location summary provided.'
  );

  // Build calm, reassuring, grounded agricultural-advisor spoken script in English (no PII/coordinates)
  const scriptParts: string[] = [];
  if (analysis.isInconclusive) {
    scriptParts.push(
      'Here is a quick screening note on your crop photo. The current image was not clear enough for reliable visual screening, so please do not treat this as a diagnosis.'
    );
    if (va.imageQualitySummary) {
      scriptParts.push(va.imageQualitySummary);
    }
    if (va.photoGuidance?.length) {
      scriptParts.push(`To get a clearer look, try these tips: ${va.photoGuidance.slice(0, 2).join(' ')}`);
    }
  } else {
    const cropLabel = va.likelyCrop ? `${va.likelyCrop}` : 'an unidentified crop';
    const partLabel = va.affectedPlantPart ? ` affecting the ${va.affectedPlantPart}` : '';
    scriptParts.push(
      `Here is your preliminary crop screening summary. This visual check looks at ${cropLabel}${partLabel}, and is meant to guide your next check rather than serve as a laboratory diagnosis.`
    );
    if (va.observedSymptoms?.length) {
      scriptParts.push(`Visible signs noted in the photo include ${va.observedSymptoms.slice(0, 3).join('; ')}.`);
    }
    if (va.possibleConditions?.length) {
      const top = va.possibleConditions.slice(0, 2).map(c => `${c.name} (${c.likelihood} likelihood)`).join(' or ');
      scriptParts.push(`Possible causes worth checking are ${top}.`);
    }
  }

  if (refs.length > 0) {
    const firstRef = refs[0];
    scriptParts.push(
      `From verified agricultural extension guidance for ${firstRef.conditionName}, recommended first steps include: ${firstRef.culturalAndIpmPractices.slice(0, 2).join(' ')}`
    );
    scriptParts.push(
      `For safety, ${firstRef.safetyAndPpeNotes}`
    );
  } else if (!analysis.isInconclusive) {
    scriptParts.push(
      'No verified agricultural extension guide matched with high enough confidence to recommend specific treatments.'
    );
  }

  if (matches.length > 0) {
    scriptParts.push(
      `We also found ${matches.length} matching agricultural supply listing${matches.length === 1 ? '' : 's'} at nearby approved stores.`
    );
  }

  scriptParts.push(
    'Before applying any spray or chemical treatment, please verify the cause with a local Department of Agriculture Agricultural Instructor or call 1920 Krushi Advisory.'
  );

  return {
    language: 'en',
    languageName: 'English',
    nativeName: 'English',
    isTranslated: false,
    translatedAt: new Date().toISOString(),
    visualAssessment: {
      imageQualitySummary: String(va.imageQualitySummary || ''),
      photoGuidance: Array.isArray(va.photoGuidance) ? va.photoGuidance.map(String) : [],
      likelyCrop: va.likelyCrop ? String(va.likelyCrop) : null,
      cropConfidenceLabel: String(va.cropConfidence || 'unknown'),
      affectedPlantPart: va.affectedPlantPart ? String(va.affectedPlantPart) : null,
      observedSymptoms: Array.isArray(va.observedSymptoms) ? va.observedSymptoms.map(String) : [],
      possibleConditions: Array.isArray(va.possibleConditions)
        ? va.possibleConditions.map(c => ({
            name: String(c.name || ''),
            categoryLabel: String(c.category || 'inconclusive').replace(/_/g, ' '),
            likelihoodLabel: String(c.likelihood || 'low'),
            visualReasoning: String(c.visualReasoning || '')
          }))
        : [],
      additionalQuestions: Array.isArray(va.additionalQuestions) ? va.additionalQuestions.map(String) : [],
      assessmentUncertaintyNote: String(va.assessmentUncertaintyNote || '')
    },
    verifiedReferences: refs.map(ref => ({
      id: ref.id,
      cropName: ref.cropName,
      conditionName: ref.conditionName,
      conditionTypeLabel: String(ref.conditionType || '').replace(/_/g, ' '),
      diagnosticIndicators: ref.diagnosticIndicators,
      culturalAndIpmPractices: Array.isArray(ref.culturalAndIpmPractices) ? ref.culturalAndIpmPractices : [],
      safetyAndPpeNotes: ref.safetyAndPpeNotes,
      extensionReferralNote: ref.extensionReferralNote
    })),
    locationSummaryMessage: locationMessage,
    productMatchReasons,
    disclaimers: {
      aiVsVerifiedNotice: String(analysis.disclaimers?.aiVsVerifiedNotice || ''),
      privacyNotice: String(analysis.disclaimers?.privacyNotice || ''),
      extensionAdviceNotice: String(analysis.disclaimers?.extensionAdviceNotice || '')
    },
    inconclusiveHeadline: 'Inconclusive Image — Clearer Photo or Additional Details Needed',
    spokenScript: sanitizeSpokenAdvisorText(scriptParts.join(' '), 1350)
  };
}

export async function translateCropHealthAnalysisWithGemini(params: {
  ai: GoogleGenAI;
  analysis: CropHealthTranslationAnalysisInput;
  targetLanguage: CropHealthLanguageCode;
  candidateModels: string[];
}): Promise<CropHealthTranslatedResult> {
  const { ai, analysis, targetLanguage, candidateModels } = params;

  if (targetLanguage === 'en') {
    return buildEnglishCropHealthPayload(analysis);
  }

  const langSpec = CROP_HEALTH_SUPPORTED_LANGUAGES.find(l => l.code === targetLanguage);
  if (!langSpec) {
    throw new Error(`Unsupported crop health display language: ${targetLanguage}`);
  }

  const englishBaseline = buildEnglishCropHealthPayload(analysis);

  // Strip any GPS coordinates or personal data before sending to translation model
  const sourceForTranslation = {
    isInconclusive: Boolean(analysis.isInconclusive),
    inconclusiveHeadline: englishBaseline.inconclusiveHeadline,
    visualAssessment: {
      imageQualitySummary: englishBaseline.visualAssessment.imageQualitySummary,
      photoGuidance: englishBaseline.visualAssessment.photoGuidance,
      likelyCrop: englishBaseline.visualAssessment.likelyCrop,
      cropConfidenceLabel: englishBaseline.visualAssessment.cropConfidenceLabel,
      affectedPlantPart: englishBaseline.visualAssessment.affectedPlantPart,
      observedSymptoms: englishBaseline.visualAssessment.observedSymptoms,
      possibleConditions: englishBaseline.visualAssessment.possibleConditions,
      additionalQuestions: englishBaseline.visualAssessment.additionalQuestions,
      assessmentUncertaintyNote: englishBaseline.visualAssessment.assessmentUncertaintyNote
    },
    verifiedReferences: englishBaseline.verifiedReferences.map((ref, idx) => ({
      id: ref.id,
      cropName: ref.cropName,
      conditionName: ref.conditionName,
      conditionTypeLabel: ref.conditionTypeLabel,
      diagnosticIndicators: ref.diagnosticIndicators,
      culturalAndIpmPractices: ref.culturalAndIpmPractices,
      safetyAndPpeNotes: ref.safetyAndPpeNotes,
      extensionReferralNote: ref.extensionReferralNote,
      preservedScientificAgent: analysis.verifiedReferences[idx]?.scientificOrCausalAgent || null,
      preservedActiveIngredients: analysis.verifiedReferences[idx]?.verifiedActiveIngredients || [],
      preservedSourceCitation: analysis.verifiedReferences[idx]?.sourceCitation || ''
    })),
    locationSummaryMessage: englishBaseline.locationSummaryMessage,
    nearbyMatchingProductsCount: Array.isArray(analysis.productMatches) ? analysis.productMatches.length : 0,
    productMatchReasons: englishBaseline.productMatchReasons,
    disclaimers: englishBaseline.disclaimers
  };

  const prompt = `You are a careful, accurate agricultural translator and farmer advisory communicator translating a crop-health diagnostic report into ${langSpec.name} (${langSpec.nativeName}).

INPUT JSON TO TRANSLATE (ground truth — do NOT add or invent any new facts):
${JSON.stringify(sourceForTranslation, null, 2)}

STRICT TRANSLATION & SAFETY RULES:
1. Translate EVERY human-readable field cleanly into natural, respectful, easily understood ${langSpec.name} (${langSpec.nativeName}) suitable for farmers and home growers.
2. NEVER invent new diseases, pests, treatments, chemical dosages, spray schedules, pre-harvest intervals, product availability, or citations not present in the input JSON.
3. Preserve EXACT meaning, numbers, percentages, distances (km), phone number "1920", helpline name "Krushi Advisory" (you may include ${langSpec.name} alongside "1920"), citations ("DOA", "IRRI", "CRI", "CABI", "FAO"), and scientific or active ingredient names (keep exact English technical ingredient names in parentheses if you also write them in ${langSpec.name}).
4. Preserve every uncertainty warning ("possibilities only", "not a confirmed diagnosis") and safety/PPE warning faithfully.
5. In "productMatchReasons", keep the EXACT same object keys (e.g. "storeId:productId") and translate each reason string, preserving the quoted active ingredient / supply category name in English or alongside ${langSpec.name}.
6. Generate "spokenScript" in natural, calm, reassuring ${langSpec.name} (${langSpec.nativeName}) in the style of a helpful agricultural extension advisor speaking aloud to a farmer:
   - Do NOT claim to be a medical doctor or licensed/certified agronomist.
   - Summarize only what is in the input JSON: crop/part checked (or unclear photo guidance if inconclusive), key visible symptoms, candidate causes with uncertainty caveat, verified cultural/IPM steps + safety/PPE reminder if references exist, nearby matching supply count if > 0 (never mention GPS coordinates), and reminder to confirm with a local Department of Agriculture Agricultural Instructor or call 1920.
   - Keep "spokenScript" strictly between 250 and 1250 characters, written as smooth spoken sentences with NO markdown, NO bullet symbols, NO asterisks, NO URLs.

Return ONLY valid JSON matching this exact structure:
{
  "inconclusiveHeadline": "translated string",
  "visualAssessment": {
    "imageQualitySummary": "translated string",
    "photoGuidance": ["translated strings matching input array length"],
    "likelyCrop": "translated string or null if input was null",
    "cropConfidenceLabel": "translated confidence word",
    "affectedPlantPart": "translated string or null if input was null",
    "observedSymptoms": ["translated strings"],
    "possibleConditions": [
      {
        "name": "translated name (keep English technical name in parentheses if helpful)",
        "categoryLabel": "translated category",
        "likelihoodLabel": "translated likelihood",
        "visualReasoning": "translated 1 sentence"
      }
    ],
    "additionalQuestions": ["translated strings"],
    "assessmentUncertaintyNote": "translated string"
  },
  "verifiedReferences": [
    {
      "id": "exact input id",
      "cropName": "translated crop name",
      "conditionName": "translated condition name",
      "conditionTypeLabel": "translated condition type",
      "diagnosticIndicators": "translated diagnostic indicators",
      "culturalAndIpmPractices": ["translated steps matching input array"],
      "safetyAndPpeNotes": "translated safety & PPE notice",
      "extensionReferralNote": "translated extension referral note"
    }
  ],
  "locationSummaryMessage": "translated location summary message",
  "productMatchReasons": {
    "exactKey": "translated match reason"
  },
  "disclaimers": {
    "aiVsVerifiedNotice": "translated notice",
    "privacyNotice": "translated notice",
    "extensionAdviceNotice": "translated notice"
  },
  "spokenScript": "natural calm spoken guidance in ${langSpec.name}, 250-1250 chars, plain prose only"
}`;

  let parsed: any = null;
  const execRes = await executeWithModelFallback({
    ai,
    primaryModel: candidateModels[0],
    fallbackModels: candidateModels.slice(1),
    label: 'Crop Health Translation',
    timeoutMs: 45_000,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: {
      responseMimeType: 'application/json'
    },
    validateResponse: ({ text }) => {
      const parsedRes = parseStructuredJson<any>(text, null);
      if (parsedRes.ok && parsedRes.data && typeof parsedRes.data?.spokenScript === 'string' && parsedRes.data.spokenScript.trim()) {
        parsed = parsedRes.data;
        return true;
      }
      return false;
    }
  });

  if (!parsed) {
    throw new Error('Configured translation models returned an invalid payload.');
  }

  const pVa = parsed?.visualAssessment || {};
  const translatedRefs = Array.isArray(parsed?.verifiedReferences) ? parsed.verifiedReferences : [];
  const translatedReasons =
    parsed?.productMatchReasons && typeof parsed.productMatchReasons === 'object'
      ? parsed.productMatchReasons
      : {};

  const mergedReasons: Record<string, string> = {};
  for (const [key, fallbackVal] of Object.entries(englishBaseline.productMatchReasons)) {
    mergedReasons[key] =
      typeof translatedReasons[key] === 'string' && translatedReasons[key].trim()
        ? translatedReasons[key].trim()
        : fallbackVal;
  }

  const rawSpoken = typeof parsed?.spokenScript === 'string' ? parsed.spokenScript.trim() : '';

  return {
    language: targetLanguage,
    languageName: langSpec.name,
    nativeName: langSpec.nativeName,
    isTranslated: true,
    translatedAt: new Date().toISOString(),
    modelUsed: execRes.modelUsed,
    inconclusiveHeadline:
      typeof parsed?.inconclusiveHeadline === 'string' && parsed.inconclusiveHeadline.trim()
        ? parsed.inconclusiveHeadline.trim()
        : englishBaseline.inconclusiveHeadline,
        visualAssessment: {
          imageQualitySummary:
            typeof pVa.imageQualitySummary === 'string' && pVa.imageQualitySummary.trim()
              ? pVa.imageQualitySummary.trim()
              : englishBaseline.visualAssessment.imageQualitySummary,
          photoGuidance: Array.isArray(pVa.photoGuidance) && pVa.photoGuidance.length > 0
            ? pVa.photoGuidance.map(String).filter(Boolean)
            : englishBaseline.visualAssessment.photoGuidance,
          likelyCrop:
            englishBaseline.visualAssessment.likelyCrop === null
              ? null
              : typeof pVa.likelyCrop === 'string' && pVa.likelyCrop.trim()
                ? pVa.likelyCrop.trim()
                : englishBaseline.visualAssessment.likelyCrop,
          cropConfidenceLabel:
            typeof pVa.cropConfidenceLabel === 'string' && pVa.cropConfidenceLabel.trim()
              ? pVa.cropConfidenceLabel.trim()
              : englishBaseline.visualAssessment.cropConfidenceLabel,
          affectedPlantPart:
            englishBaseline.visualAssessment.affectedPlantPart === null
              ? null
              : typeof pVa.affectedPlantPart === 'string' && pVa.affectedPlantPart.trim()
                ? pVa.affectedPlantPart.trim()
                : englishBaseline.visualAssessment.affectedPlantPart,
          observedSymptoms: Array.isArray(pVa.observedSymptoms) && pVa.observedSymptoms.length > 0
            ? pVa.observedSymptoms.map(String).filter(Boolean)
            : englishBaseline.visualAssessment.observedSymptoms,
          possibleConditions: englishBaseline.visualAssessment.possibleConditions.map((orig, idx) => {
            const tCond = Array.isArray(pVa.possibleConditions) ? pVa.possibleConditions[idx] : null;
            return {
              name: typeof tCond?.name === 'string' && tCond.name.trim() ? tCond.name.trim() : orig.name,
              categoryLabel:
                typeof tCond?.categoryLabel === 'string' && tCond.categoryLabel.trim()
                  ? tCond.categoryLabel.trim()
                  : orig.categoryLabel,
              likelihoodLabel:
                typeof tCond?.likelihoodLabel === 'string' && tCond.likelihoodLabel.trim()
                  ? tCond.likelihoodLabel.trim()
                  : orig.likelihoodLabel,
              visualReasoning:
                typeof tCond?.visualReasoning === 'string' && tCond.visualReasoning.trim()
                  ? tCond.visualReasoning.trim()
                  : orig.visualReasoning
            };
          }),
          additionalQuestions: Array.isArray(pVa.additionalQuestions) && pVa.additionalQuestions.length > 0
            ? pVa.additionalQuestions.map(String).filter(Boolean)
            : englishBaseline.visualAssessment.additionalQuestions,
          assessmentUncertaintyNote:
            typeof pVa.assessmentUncertaintyNote === 'string' && pVa.assessmentUncertaintyNote.trim()
              ? pVa.assessmentUncertaintyNote.trim()
              : englishBaseline.visualAssessment.assessmentUncertaintyNote
        },
        verifiedReferences: englishBaseline.verifiedReferences.map((origRef, idx) => {
          const tRef =
            translatedRefs.find((r: any) => r?.id === origRef.id) ||
            translatedRefs[idx] ||
            null;
          return {
            id: origRef.id,
            cropName:
              typeof tRef?.cropName === 'string' && tRef.cropName.trim()
                ? tRef.cropName.trim()
                : origRef.cropName,
            conditionName:
              typeof tRef?.conditionName === 'string' && tRef.conditionName.trim()
                ? tRef.conditionName.trim()
                : origRef.conditionName,
            conditionTypeLabel:
              typeof tRef?.conditionTypeLabel === 'string' && tRef.conditionTypeLabel.trim()
                ? tRef.conditionTypeLabel.trim()
                : origRef.conditionTypeLabel,
            diagnosticIndicators:
              typeof tRef?.diagnosticIndicators === 'string' && tRef.diagnosticIndicators.trim()
                ? tRef.diagnosticIndicators.trim()
                : origRef.diagnosticIndicators,
            culturalAndIpmPractices:
              Array.isArray(tRef?.culturalAndIpmPractices) && tRef.culturalAndIpmPractices.length > 0
                ? tRef.culturalAndIpmPractices.map(String).filter(Boolean)
                : origRef.culturalAndIpmPractices,
            safetyAndPpeNotes:
              typeof tRef?.safetyAndPpeNotes === 'string' && tRef.safetyAndPpeNotes.trim()
                ? tRef.safetyAndPpeNotes.trim()
                : origRef.safetyAndPpeNotes,
            extensionReferralNote:
              typeof tRef?.extensionReferralNote === 'string' && tRef.extensionReferralNote.trim()
                ? tRef.extensionReferralNote.trim()
                : origRef.extensionReferralNote
          };
        }),
        locationSummaryMessage:
          typeof parsed?.locationSummaryMessage === 'string' && parsed.locationSummaryMessage.trim()
            ? parsed.locationSummaryMessage.trim()
            : englishBaseline.locationSummaryMessage,
        productMatchReasons: mergedReasons,
        disclaimers: {
          aiVsVerifiedNotice:
            typeof parsed?.disclaimers?.aiVsVerifiedNotice === 'string' && parsed.disclaimers.aiVsVerifiedNotice.trim()
              ? parsed.disclaimers.aiVsVerifiedNotice.trim()
              : englishBaseline.disclaimers.aiVsVerifiedNotice,
          privacyNotice:
            typeof parsed?.disclaimers?.privacyNotice === 'string' && parsed.disclaimers.privacyNotice.trim()
              ? parsed.disclaimers.privacyNotice.trim()
              : englishBaseline.disclaimers.privacyNotice,
          extensionAdviceNotice:
            typeof parsed?.disclaimers?.extensionAdviceNotice === 'string' && parsed.disclaimers.extensionAdviceNotice.trim()
              ? parsed.disclaimers.extensionAdviceNotice.trim()
              : englishBaseline.disclaimers.extensionAdviceNotice
        },
        spokenScript: sanitizeSpokenAdvisorText(rawSpoken, 1350)
      };
}

