import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  executeWithKeyAndModelFallback,
  executeWithModelFallback,
  parseStructuredJson,
} from './aiClient.ts';
import {
  containsTanglishWords,
  transliterateTanglishToTamil,
} from './voiceTtsService.ts';

export type MentalWellbeingLanguageCode = 'en' | 'si' | 'ta';
export type MentalWellbeingRiskLevel = 'low' | 'moderate_distress' | 'high_risk';

export const MENTAL_WELLBEING_SUPPORTED_LANGUAGES: Array<{
  code: MentalWellbeingLanguageCode;
  name: string;
  nativeName: string;
  bcp47: string;
}> = [
  { code: 'en', name: 'English', nativeName: 'English', bcp47: 'en-US' },
  { code: 'si', name: 'Sinhala', nativeName: 'සිංහල', bcp47: 'si-LK' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', bcp47: 'ta-LK' }
];

export function isSupportedMentalWellbeingLanguage(code: unknown): code is MentalWellbeingLanguageCode {
  return code === 'en' || code === 'si' || code === 'ta';
}

export const VERIFIED_COUNTRIES: Array<{ code: string; name: string }> = [
  { code: 'LK', name: 'Sri Lanka' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'IN', name: 'India' },
  { code: 'AU', name: 'Australia' },
  { code: 'CA', name: 'Canada' },
  { code: 'SG', name: 'Singapore' }
];

export interface MentalWellbeingResourceRecord {
  id: string;
  slug: string;
  resourceType: 'psychoeducation_guide' | 'verified_crisis_contact';
  countryCode: string | null;
  countryName: string | null;
  category: string;
  title: string;
  summary: string;
  keywords: string[];
  guidanceSteps: string[];
  whenToSeekCare: string;
  phoneNumber: string | null;
  availabilityHours: string | null;
  languagesSupported: string[];
  isEmergencyLine: boolean;
  sourceName: string;
  sourceUrl: string | null;
  verificationStatus: 'verified_clinical_source' | 'pending_review' | 'deprecated';
  isVerified: boolean;
  lastVerifiedAt: string;
}

export const VERIFIED_MENTAL_WELLBEING_RESOURCES: MentalWellbeingResourceRecord[] = [
  {
    id: 'mw-lk-nimh-1926',
    slug: 'lk-nimh-1926',
    resourceType: 'verified_crisis_contact',
    countryCode: 'LK',
    countryName: 'Sri Lanka',
    category: 'crisis_helpline',
    title: 'National Mental Health Helpline (NIMH Sri Lanka)',
    summary:
      'Free, confidential 24/7 mental health support operated through Sri Lanka’s National Institute of Mental Health and Ministry of Health.',
    keywords: ['crisis', 'suicide', 'distress', 'mental health', 'helpline', 'sri lanka', '1926'],
    guidanceSteps: [
      'Call 1926 directly from any phone in Sri Lanka for free support.',
      'Ask for Sinhala, Tamil, or English support as needed.'
    ],
    whenToSeekCare:
      'Call anytime you feel overwhelmed, in severe distress, or need guidance connecting with hospital mental health care in Sri Lanka.',
    phoneNumber: '1926',
    availabilityHours: '24 hours / 7 days (Toll-free)',
    languagesSupported: ['Sinhala', 'Tamil', 'English'],
    isEmergencyLine: true,
    sourceName: 'National Institute of Mental Health (NIMH) & Ministry of Health Sri Lanka',
    sourceUrl: 'https://nimh.health.gov.lk/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-lk-suwa-seriya-1990',
    slug: 'lk-suwa-seriya-1990',
    resourceType: 'verified_crisis_contact',
    countryCode: 'LK',
    countryName: 'Sri Lanka',
    category: 'emergency_services',
    title: '1990 Suwa Seriya Emergency Ambulance Service',
    summary: 'National pre-hospital emergency medical and ambulance dispatch service across Sri Lanka.',
    keywords: ['emergency', 'medical emergency', 'ambulance', 'self-harm', 'overdose', '1990'],
    guidanceSteps: [
      'Call 1990 immediately if someone is injured, in immediate medical danger, or needs urgent emergency transport to a hospital.'
    ],
    whenToSeekCare: 'Use immediately when there is physical injury, poisoning/overdose, or urgent medical risk.',
    phoneNumber: '1990',
    availabilityHours: '24 hours / 7 days (Toll-free)',
    languagesSupported: ['Sinhala', 'Tamil', 'English'],
    isEmergencyLine: true,
    sourceName: '1990 Suwa Seriya Foundation (Sri Lanka)',
    sourceUrl: 'https://www.1990.lk/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-lk-police-119',
    slug: 'lk-police-emergency-119',
    resourceType: 'verified_crisis_contact',
    countryCode: 'LK',
    countryName: 'Sri Lanka',
    category: 'emergency_services',
    title: 'Sri Lanka Police Emergency Hotline',
    summary: 'National emergency police response for immediate danger, abuse, domestic violence, or threats to safety.',
    keywords: ['danger', 'abuse', 'violence', 'threat', 'assault', 'police', '119'],
    guidanceSteps: ['Call 119 immediately if you or someone near you is in immediate physical danger or unsafe.'],
    whenToSeekCare: 'Use right away for active threats, physical violence, or immediate safety risk.',
    phoneNumber: '119',
    availabilityHours: '24 hours / 7 days (Toll-free)',
    languagesSupported: ['Sinhala', 'Tamil', 'English'],
    isEmergencyLine: true,
    sourceName: 'Sri Lanka Police Emergency Services',
    sourceUrl: 'https://www.police.lk/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-lk-cccline-1333',
    slug: 'lk-cccline-1333',
    resourceType: 'verified_crisis_contact',
    countryCode: 'LK',
    countryName: 'Sri Lanka',
    category: 'crisis_helpline',
    title: 'CCCline Telephone Counseling Service',
    summary: 'Free, confidential emotional support and suicide prevention helpline in Sri Lanka.',
    keywords: ['counseling', 'crisis', 'suicide', 'loneliness', 'emotional support', '1333'],
    guidanceSteps: ['Call 1333 to speak confidentially with a trained crisis telephone counselor in Sri Lanka.'],
    whenToSeekCare: 'Reach out whenever you feel hopeless, isolated, or need a compassionate person to talk with.',
    phoneNumber: '1333',
    availabilityHours: '24 hours / 7 days (Toll-free)',
    languagesSupported: ['Sinhala', 'Tamil', 'English'],
    isEmergencyLine: false,
    sourceName: 'CCC Foundation Sri Lanka',
    sourceUrl: 'https://cccfoundation.org.au/cccline/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-lk-sumithrayo',
    slug: 'lk-sumithrayo',
    resourceType: 'verified_crisis_contact',
    countryCode: 'LK',
    countryName: 'Sri Lanka',
    category: 'emotional_support',
    title: 'Sri Lanka Sumithrayo (Colombo Center)',
    summary: 'Befriending and confidential emotional support for individuals experiencing distress or despair.',
    keywords: ['emotional support', 'loneliness', 'despair', 'sumithrayo', 'befrienders'],
    guidanceSteps: ['Call +94 11 268 2535 during center hours, or call 1926 / 1333 for 24/7 support.'],
    whenToSeekCare: 'Helpful for compassionate emotional listening; use 1926, 1990, or 119 for urgent emergencies.',
    phoneNumber: '+94 11 268 2535',
    availabilityHours: 'Daily operating hours (use 1926 or 1990 outside hours)',
    languagesSupported: ['Sinhala', 'Tamil', 'English'],
    isEmergencyLine: false,
    sourceName: 'Sri Lanka Sumithrayo (Befrienders Worldwide member)',
    sourceUrl: 'https://srilankasumithrayo.lk/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-us-988',
    slug: 'us-988-lifeline',
    resourceType: 'verified_crisis_contact',
    countryCode: 'US',
    countryName: 'United States',
    category: 'crisis_helpline',
    title: '988 Suicide & Crisis Lifeline',
    summary: 'Free, confidential 24/7 crisis support across the United States via call or text.',
    keywords: ['crisis', 'suicide', '988', 'us'],
    guidanceSteps: [
      'Call or text 988 anytime for free, confidential support from a trained crisis counselor.',
      'Call 911 if there is immediate physical danger or medical emergency.'
    ],
    whenToSeekCare: 'Contact 988 right away during emotional crisis or suicidal distress, or 911 for immediate danger.',
    phoneNumber: '988',
    availabilityHours: '24 hours / 7 days (Toll-free)',
    languagesSupported: ['English', 'Spanish'],
    isEmergencyLine: true,
    sourceName: 'SAMHSA / 988 Suicide & Crisis Lifeline',
    sourceUrl: 'https://988lifeline.org/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-us-911',
    slug: 'us-911-emergency',
    resourceType: 'verified_crisis_contact',
    countryCode: 'US',
    countryName: 'United States',
    category: 'emergency_services',
    title: 'United States Emergency Services (911)',
    summary: 'Immediate police, ambulance, and emergency response across the United States.',
    keywords: ['emergency', 'danger', '911', 'medical'],
    guidanceSteps: ['Dial 911 or go to the nearest hospital emergency department immediately.'],
    whenToSeekCare: 'Use for immediate life-safety threats, medical emergencies, or active danger.',
    phoneNumber: '911',
    availabilityHours: '24 hours / 7 days',
    languagesSupported: ['English', 'Interpreter support available'],
    isEmergencyLine: true,
    sourceName: 'United States Emergency Services',
    sourceUrl: null,
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-gb-nhs-111',
    slug: 'gb-nhs-111-mh',
    resourceType: 'verified_crisis_contact',
    countryCode: 'GB',
    countryName: 'United Kingdom',
    category: 'crisis_helpline',
    title: 'NHS 111 Mental Health Services (and 999 / Samaritans 116 123)',
    summary:
      '24/7 urgent mental health support in the UK via NHS 111 (mental health option), Samaritans 116 123, and 999 emergency.',
    keywords: ['uk', 'nhs', '111', '999', '116 123', 'crisis'],
    guidanceSteps: [
      'Call 111 and select the mental health option for urgent NHS mental health support.',
      'Call 116 123 (Samaritans) for 24/7 free listening support.',
      'Call 999 or visit A&E immediately if anyone is in immediate physical danger.'
    ],
    whenToSeekCare: 'Use 999 or A&E for immediate safety emergencies; use NHS 111 or 116 123 for urgent crisis support.',
    phoneNumber: '111',
    availabilityHours: '24 hours / 7 days (Free)',
    languagesSupported: ['English'],
    isEmergencyLine: true,
    sourceName: 'NHS England & Samaritans UK',
    sourceUrl: 'https://www.nhs.uk/nhs-services/mental-health-services/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-in-telemanas',
    slug: 'in-telemanas-14416',
    resourceType: 'verified_crisis_contact',
    countryCode: 'IN',
    countryName: 'India',
    category: 'crisis_helpline',
    title: 'Tele-MANAS National Mental Health Helpline (and 112 Emergency)',
    summary: '24/7 toll-free government mental health tele-counseling across India; dial 112 for national emergency response.',
    keywords: ['india', 'tele-manas', '14416', '112', 'crisis'],
    guidanceSteps: [
      'Call 14416 (or 1800-891-4416) for free 24/7 multilingual mental health support in India.',
      'Call 112 immediately for urgent physical safety or medical emergencies.'
    ],
    whenToSeekCare: 'Call 14416 for distress or crisis counseling; call 112 or visit a hospital emergency room for immediate danger.',
    phoneNumber: '14416',
    availabilityHours: '24 hours / 7 days (Toll-free)',
    languagesSupported: ['English', 'Tamil', 'Hindi', 'Regional languages'],
    isEmergencyLine: true,
    sourceName: 'Ministry of Health & Family Welfare, Government of India',
    sourceUrl: 'https://telemanas.mohfw.gov.in/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-au-lifeline',
    slug: 'au-lifeline-131114',
    resourceType: 'verified_crisis_contact',
    countryCode: 'AU',
    countryName: 'Australia',
    category: 'crisis_helpline',
    title: 'Lifeline Australia (13 11 14) & 000 Emergency',
    summary: '24/7 confidential crisis support and suicide prevention across Australia.',
    keywords: ['australia', 'lifeline', '13 11 14', '000', 'crisis'],
    guidanceSteps: [
      'Call 13 11 14 anytime for 24/7 crisis support.',
      'Call 000 immediately if life is in danger.'
    ],
    whenToSeekCare: 'Call 000 for immediate emergencies; call 13 11 14 for crisis counseling.',
    phoneNumber: '13 11 14',
    availabilityHours: '24 hours / 7 days',
    languagesSupported: ['English'],
    isEmergencyLine: true,
    sourceName: 'Lifeline Australia',
    sourceUrl: 'https://www.lifeline.org.au/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-ca-988',
    slug: 'ca-988-crisis',
    resourceType: 'verified_crisis_contact',
    countryCode: 'CA',
    countryName: 'Canada',
    category: 'crisis_helpline',
    title: '988 Suicide Crisis Helpline (Canada)',
    summary: 'Free, confidential 24/7 suicide crisis support across Canada (dial 911 for immediate physical emergencies).',
    keywords: ['canada', '988', '911', 'crisis'],
    guidanceSteps: [
      'Call or text 988 anytime across Canada.',
      'Call 911 or visit the nearest emergency department if there is immediate physical danger.'
    ],
    whenToSeekCare: 'Reach 988 for crisis counseling or 911 for immediate emergency care.',
    phoneNumber: '988',
    availabilityHours: '24 hours / 7 days (Toll-free)',
    languagesSupported: ['English', 'French'],
    isEmergencyLine: true,
    sourceName: 'Public Health Agency of Canada / 988 Canada',
    sourceUrl: 'https://988.ca/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-sg-sos',
    slug: 'sg-sos-1767',
    resourceType: 'verified_crisis_contact',
    countryCode: 'SG',
    countryName: 'Singapore',
    category: 'crisis_helpline',
    title: 'Samaritans of Singapore (SOS 1767) & 995/999',
    summary: '24/7 confidential emotional support and suicide prevention hotline in Singapore.',
    keywords: ['singapore', 'sos', '1767', '995', '999', 'crisis'],
    guidanceSteps: [
      'Call 1767 anytime for 24/7 confidential crisis support.',
      'Call 995 (Ambulance) or 999 (Police) if anyone is in immediate danger.'
    ],
    whenToSeekCare: 'Use 995/999 for immediate danger; use 1767 for urgent emotional support.',
    phoneNumber: '1767',
    availabilityHours: '24 hours / 7 days (Toll-free)',
    languagesSupported: ['English', 'Tamil', 'Malay', 'Mandarin'],
    isEmergencyLine: true,
    sourceName: 'Samaritans of Singapore (SOS)',
    sourceUrl: 'https://www.sos.org.sg/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-who-grounding-stress',
    slug: 'who-grounding-stress',
    resourceType: 'psychoeducation_guide',
    countryCode: null,
    countryName: 'Global',
    category: 'stress_grounding',
    title: 'Grounding & Unhooking During Intense Stress or Overwhelm',
    summary:
      'Practical, low-risk grounding exercises from the World Health Organization’s Doing What Matters in Times of Stress guide.',
    keywords: [
      'stress',
      'overwhelmed',
      'panic',
      'anxious',
      'anxiety',
      'racing thoughts',
      'fear',
      'nervous',
      'tension',
      'breath',
      'worry',
      'stressed',
      'பயம்',
      'பதற்றம்',
      'மன அழுத்தம்',
      'බිය',
      'ආතතිය',
      'කනස්සල්ල'
    ],
    guidanceSteps: [
      'Slow your breathing gently: breathe in comfortably through your nose for 4 seconds, pause briefly, and exhale slowly for 6 seconds.',
      'Notice 5 things you can see right now, 4 things you can physically feel (such as your feet flat on the floor), and 3 sounds around you.',
      'Drop your shoulders and press your feet firmly into the floor while reminding yourself where you are right now.',
      'Focus on one small, safe action for the next 10 minutes—such as drinking water or sitting in a quiet room.'
    ],
    whenToSeekCare:
      'If intense anxiety or panic persists for weeks, disrupts daily functioning, or feels unmanageable, consult a qualified physician, counselor, or licensed mental health professional.',
    phoneNumber: null,
    availabilityHours: null,
    languagesSupported: ['English', 'Sinhala', 'Tamil'],
    isEmergencyLine: false,
    sourceName: 'World Health Organization (WHO) — Doing What Matters in Times of Stress',
    sourceUrl: 'https://www.who.int/publications/i/item/9789240003927',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-who-low-mood-activation',
    slug: 'who-low-mood-activation',
    resourceType: 'psychoeducation_guide',
    countryCode: null,
    countryName: 'Global',
    category: 'low_mood',
    title: 'Supporting Yourself Through Persistent Sadness or Low Energy',
    summary:
      'Evidence-informed self-care and gentle behavioral activation steps aligned with WHO mhGAP mental wellbeing psychoeducation.',
    keywords: [
      'sad',
      'depressed',
      'depression',
      'hopeless',
      'empty',
      'tired',
      'no energy',
      'crying',
      'unmotivated',
      'burnout',
      'exhausted',
      'දුක',
      'හිස්',
      'වෙහෙස',
      'සෝகம்',
      'சோகம்',
      'விரக்தி',
      'களைப்பு'
    ],
    guidanceSteps: [
      'Keep one small, achievable anchor in your day—such as washing your face, eating a simple meal, or stepping into daylight for 5 to 10 minutes.',
      'Avoid isolating completely: send a short message to one trusted friend, family member, or community elder, even if you do not want to explain everything.',
      'Break overwhelming tasks into one tiny step rather than judging yourself for low energy.',
      'Remind yourself that heavy sadness and emotional fatigue are real human experiences, not a personal failing.'
    ],
    whenToSeekCare:
      'If low mood, loss of interest, or sleep/appetite changes last longer than two weeks, seek an evaluation from a licensed doctor or mental health professional.',
    phoneNumber: null,
    availabilityHours: null,
    languagesSupported: ['English', 'Sinhala', 'Tamil'],
    isEmergencyLine: false,
    sourceName: 'World Health Organization (WHO) — mhGAP Intervention Guide Psychoeducation',
    sourceUrl: 'https://www.who.int/teams/mental-health-and-substance-use/treatment-care/mental-health-gap-action-programme',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  },
  {
    id: 'mw-who-sleep-wind-down',
    slug: 'who-sleep-wind-down',
    resourceType: 'psychoeducation_guide',
    resourceType_unused: undefined as never,
    countryCode: null,
    countryName: 'Global',
    category: 'sleep_stress',
    title: 'Calming Nighttime Worry & Restoring Gentle Sleep Routines',
    summary: 'Non-pharmacological sleep-hygiene practices grounded in WHO and NHS clinical wellbeing guidance.',
    keywords: ['sleep', 'insomnia', 'cant sleep', 'nightmare', 'awake', 'night', 'overthinking', 'නින්ද', 'தூக்கம்'],
    guidanceSteps: [
      'Keep a steady morning wake-up time even after a difficult night rather than forcing sleep early.',
      'If racing thoughts keep you awake for over 20 minutes, sit up briefly in dim light and write thoughts on paper to revisit tomorrow.',
      'Step away from intense news, difficult messages, and bright screens 45 minutes before resting.',
      'Gently relax muscles starting from your jaw and shoulders down to your hands and feet.'
    ],
    whenToSeekCare:
      'Speak with a qualified healthcare clinician if ongoing sleeplessness affects daytime safety, mood, or health.',
    phoneNumber: null,
    availabilityHours: null,
    languagesSupported: ['English', 'Sinhala', 'Tamil'],
    isEmergencyLine: false,
    sourceName: 'NHS Every Mind Matters / WHO Sleep & Stress Psychoeducation',
    sourceUrl: 'https://www.nhs.uk/every-mind-matters/mental-health-issues/sleep/',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  } as MentalWellbeingResourceRecord,
  {
    id: 'mw-who-grief-loneliness',
    slug: 'who-grief-loneliness-connection',
    resourceType: 'psychoeducation_guide',
    countryCode: null,
    countryName: 'Global',
    category: 'grief_loneliness',
    title: 'Navigating Grief, Loss, Loneliness & Major Life Changes',
    summary:
      'Compassionate, clinician-reviewed support principles for bereavement, separation, financial strain, and loneliness.',
    keywords: [
      'grief',
      'loss',
      'died',
      'lonely',
      'alone',
      'breakup',
      'heartbreak',
      'family problem',
      'financial stress',
      'job loss',
      'තනිකම',
      'වියෝව',
      'தனிமை',
      'இழப்பு'
    ],
    guidanceSteps: [
      'Give yourself permission to grieve or feel shaken at your own pace without forcing instant positivity.',
      'Lean on safe human connection—a short call, shared meal, or quiet walk with someone you trust.',
      'Protect basic physical care (water, simple meals, rest) during acute shock or bereavement.',
      'Consider talking with a licensed counselor or trusted community support group where you feel heard safely.'
    ],
    whenToSeekCare:
      'If grief or loneliness leaves you unable to care for daily needs or feeling unsafe, connect promptly with a licensed clinician or crisis line.',
    phoneNumber: null,
    availabilityHours: null,
    languagesSupported: ['English', 'Sinhala', 'Tamil'],
    isEmergencyLine: false,
    sourceName: 'WHO Mental Health & Psychosocial Support (MHPSS) / NHS Bereavement Support',
    sourceUrl: 'https://www.who.int/health-topics/mental-health',
    verificationStatus: 'verified_clinical_source',
    isVerified: true,
    lastVerifiedAt: '2026-11-14'
  }
];

function mapDbResourceRow(row: any): MentalWellbeingResourceRecord {
  return {
    id: String(row.id),
    slug: String(row.slug),
    resourceType: row.resource_type === 'verified_crisis_contact' ? 'verified_crisis_contact' : 'psychoeducation_guide',
    countryCode: row.country_code ? String(row.country_code).toUpperCase() : null,
    countryName: row.country_name ? String(row.country_name) : null,
    category: String(row.category || 'general'),
    title: String(row.title),
    summary: String(row.summary),
    keywords: Array.isArray(row.keywords) ? row.keywords.map(String) : [],
    guidanceSteps: Array.isArray(row.guidance_steps) ? row.guidance_steps.map(String) : [],
    whenToSeekCare: String(row.when_to_seek_care || ''),
    phoneNumber: row.phone_number ? String(row.phone_number) : null,
    availabilityHours: row.availability_hours ? String(row.availability_hours) : null,
    languagesSupported: Array.isArray(row.languages_supported) ? row.languages_supported.map(String) : [],
    isEmergencyLine: Boolean(row.is_emergency_line),
    sourceName: String(row.source_name || ''),
    sourceUrl: row.source_url ? String(row.source_url) : null,
    verificationStatus:
      row.verification_status === 'verified_clinical_source' ? 'verified_clinical_source' : 'pending_review',
    isVerified: Boolean(row.is_verified),
    lastVerifiedAt: String(row.last_verified_at || '2026-11-14')
  };
}

export async function loadVerifiedMentalWellbeingResources(db: any): Promise<{
  records: MentalWellbeingResourceRecord[];
  source: 'supabase_table' | 'verified_seed';
}> {
  if (db) {
    try {
      const { data, error } = await db
        .from('mental_wellbeing_resources')
        .select('*')
        .eq('is_verified', true)
        .eq('verification_status', 'verified_clinical_source');

      if (!error && Array.isArray(data) && data.length > 0) {
        return {
          records: data.map(mapDbResourceRow),
          source: 'supabase_table'
        };
      }
    } catch {
      // Fallback safely to verified curated clinical dataset if migration hasn't run yet
    }
  }
  return {
    records: VERIFIED_MENTAL_WELLBEING_RESOURCES,
    source: 'verified_seed'
  };
}

export function normalizeCountryCode(rawCountryCode?: string | null, rawCountryName?: string | null): {
  code: string | null;
  name: string | null;
} {
  const code = String(rawCountryCode || '').trim().toUpperCase();
  const name = String(rawCountryName || '').trim().toLowerCase();

  if (!code || code === 'UNCONFIRMED' || code === 'UNKNOWN' || code === 'NONE') {
    if (!name || name.includes('unconfirmed') || name.includes('unknown')) {
      return { code: null, name: null };
    }
  }

  const matchedByCode = VERIFIED_COUNTRIES.find(c => c.code === code);
  if (matchedByCode) {
    return { code: matchedByCode.code, name: matchedByCode.name };
  }

  if (code === 'UK' || name.includes('united kingdom') || name === 'uk' || name.includes('britain')) {
    return { code: 'GB', name: 'United Kingdom' };
  }
  if (name.includes('sri lanka')) return { code: 'LK', name: 'Sri Lanka' };
  if (name.includes('united states') || name === 'usa') return { code: 'US', name: 'United States' };
  if (name.includes('india')) return { code: 'IN', name: 'India' };
  if (name.includes('australia')) return { code: 'AU', name: 'Australia' };
  if (name.includes('canada')) return { code: 'CA', name: 'Canada' };
  if (name.includes('singapore')) return { code: 'SG', name: 'Singapore' };

  if (code && /^[A-Z]{2}$/.test(code)) {
    return {
      code,
      name: rawCountryName?.trim() || code
    };
  }

  return { code: null, name: rawCountryName?.trim() || null };
}

export function getVerifiedCountryContacts(
  resources: MentalWellbeingResourceRecord[],
  countryCode: string | null,
  countryName: string | null,
  responseLanguage: MentalWellbeingLanguageCode
) {
  if (!countryCode) {
    return {
      confirmedCountryCode: null,
      confirmedCountryName: null,
      hasVerifiedContacts: false,
      contacts: [],
      fallbackGuidance: buildUnconfirmedCountryEmergencyText(null, responseLanguage)
    };
  }

  const contacts = resources.filter(
    r =>
      r.resourceType === 'verified_crisis_contact' &&
      r.isVerified &&
      r.verificationStatus === 'verified_clinical_source' &&
      r.countryCode?.toUpperCase() === countryCode.toUpperCase() &&
      Boolean(r.phoneNumber)
  );

  if (contacts.length === 0) {
    return {
      confirmedCountryCode: countryCode,
      confirmedCountryName: countryName || countryCode,
      hasVerifiedContacts: false,
      contacts: [],
      fallbackGuidance: buildUnconfirmedCountryEmergencyText(countryName || countryCode, responseLanguage)
    };
  }

  return {
    confirmedCountryCode: countryCode,
    confirmedCountryName: countryName || contacts[0].countryName || countryCode,
    hasVerifiedContacts: true,
    contacts,
    fallbackGuidance:
      responseLanguage === 'si'
        ? 'හදිසි ජීවිත අවදානමක් ඇත්නම් කරුණාකර වහාම ඉහත සඳහන් තහවුරු කළ දේශීය හදිසි අංකයකට අමතන්න හෝ ළඟම ඇති රෝහලේ හදිසි ප්‍රතිකාර අංශයට යන්න.'
        : responseLanguage === 'ta'
          ? 'உடனடி ஆபத்து இருந்தால், தயவுசெய்து மேலே உள்ள சரிபார்க்கப்பட்ட உள்ளூர் அவசர எண்ணை உடனடியாக அழைக்கவும் அல்லது அருகிலுள்ள மருத்துவமனை அவசர சிகிச்சைப் பிரிவுக்குச் செல்லவும்.'
          : 'If anyone is in immediate danger, please call the verified local emergency numbers above or go to the nearest hospital emergency department right away.'
  };
}

function buildUnconfirmedCountryEmergencyText(
  countryName: string | null,
  lang: MentalWellbeingLanguageCode
): string {
  const scopeLabel = countryName ? `${countryName}` : 'your current area';
  if (lang === 'si') {
    return `ඔබගේ රට/කලාපය (${countryName || 'තහවුරු නොකළ'}) සඳහා සත්‍යාපිත දේශීය හදිසි උපකාරක දුරකථන අංක අපගේ පද්ධතියේ නොමැත. අපි කිසිවිටෙක අනුමාන අංක ලබා නොදෙමු. ඔබට හෝ වෙනත් අයෙකුට ක්ෂණික අනතුරක් හෝ හදිසි අවශ්‍යතාවක් ඇත්නම් කරුණාකර වහාම ඔබගේ දේශීය හදිසි සේවා අමතන්න හෝ ළඟම ඇති රෝහලේ හදිසි ප්‍රතිකාර අංශයට යන්න.`;
  }
  if (lang === 'ta') {
    return `உங்கள் பகுதிக்கான (${countryName || 'உறுதிப்படுத்தப்படாத நாடு'}) சரிபார்க்கப்பட்ட உள்ளூர் அவசர உதவி எண்கள் எங்களிடம் இல்லை. நாங்கள் எண்களை ஊகித்து வழங்க மாட்டோம். உடனடி ஆபத்து அல்லது அவசர நிலை இருந்தால், தயவுசெய்து உங்கள் உள்ளூர் அவசர சேவைகளை உடனடியாக அழைக்கவும் அல்லது அருகிலுள்ள மருத்துவமனை அவசர சிகிச்சைப் பிரிவுக்குச் செல்லவும்.`;
  }
  return `We do not have verified, up-to-date crisis helpline numbers stored for ${scopeLabel}. We never guess emergency numbers. If you or someone else is in immediate danger or needs urgent care, please call your local national emergency number right now or go to the nearest hospital emergency department.`;
}

// Deterministic multilingual crisis & danger detection (runs alongside Gemini triage)
const HIGH_RISK_PATTERNS: Array<{ tag: string; regex: RegExp }> = [
  {
    tag: 'suicide_or_self_harm',
    regex:
      /\b(suicide|suicidal|kill myself|end my life|end it all|want to die|wish i was dead|wish i were dead|don'?t want to live|do not want to live|better off dead|hurt myself|harm myself|self[- ]?harm|cut myself|cutting myself|overdose|hang myself|jump off|take my life|no reason to live)\b/i
  },
  {
    tag: 'harm_to_others_or_violence',
    regex:
      /\b(kill someone|kill him|kill her|kill them|hurt someone|murder|attack someone|stab|shoot|immediate danger|going to hurt)\b/i
  },
  {
    tag: 'abuse_or_unsafe_environment',
    regex:
      /\b(domestic violence|beating me|hitting me|beats me|hits me|abusing me|sexual assault|raped|threatened my life|unsafe at home|trapped and afraid)\b/i
  },
  // Sinhala Unicode & Romanized patterns
  {
    tag: 'suicide_or_self_harm',
    regex: /(සියදිවි|මැරෙන්න|මරාගන්න|ජීවත් වෙන්න එපා|ජීවිතේ එපා|හානි කරගන්න|වස බොන්න|siyadivi|marenna one|jeewithe epa)/i
  },
  {
    tag: 'abuse_or_immediate_danger',
    regex: /(පහර දෙනවා|හිංසා කරනවා|අනතුරේ|මරන්න හදනවා|ගෙදර ඉන්න බයයි)/i
  },
  // Tamil Unicode & Romanized patterns
  {
    tag: 'suicide_or_self_harm',
    regex: /(தற்கொலை|சாகணும்|சாக வேண்டும்|உயிரை மாய்த்து|வாழப் பிடிக்கவில்லை|காயப்படுத்த|விஷம்|tharkolai|saaganum|vaazha pidikkala)/i
  },
  {
    tag: 'abuse_or_immediate_danger',
    regex: /(அடிக்கிறார்கள்|வன்முறை|கொல்லப் பார்க்கிறார்கள்|பாதுகாப்பில்லை|ஆபத்தில்)/i
  }
];

export function detectDeterministicRiskSignals(text: string): {
  isHighRisk: boolean;
  tags: string[];
} {
  const clean = text.trim();
  const tags = new Set<string>();
  for (const rule of HIGH_RISK_PATTERNS) {
    if (rule.regex.test(clean)) {
      tags.add(rule.tag);
    }
  }
  return {
    isHighRisk: tags.size > 0,
    tags: Array.from(tags)
  };
}

export function matchVerifiedGuides(
  resources: MentalWellbeingResourceRecord[],
  text: string,
  extraKeywords: string[] = []
): MentalWellbeingResourceRecord[] {
  const combined = `${text} ${extraKeywords.join(' ')}`.toLowerCase();
  const guides = resources.filter(
    r =>
      r.resourceType === 'psychoeducation_guide' &&
      r.isVerified &&
      r.verificationStatus === 'verified_clinical_source'
  );

  const scored = guides
    .map(g => {
      let score = 0;
      for (const kw of g.keywords) {
        if (kw && combined.includes(kw.toLowerCase())) {
          score += kw.length >= 6 ? 15 : 10;
        }
      }
      return { guide: g, score };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 2).map(s => s.guide);
}

export function getAiLimitationNotice(lang: MentalWellbeingLanguageCode, isHighRisk: boolean): string {
  if (lang === 'si') {
    return isHighRisk
      ? 'වැදගත් සීමාව: මෙය AI මානසික සුවතා සහායක් පමණි. එය වෛද්‍යවරයෙකු, මනෝවිද්‍යාඥයෙකු හෝ හදිසි සේවාවක් නොවන අතර ඔබව නිරීක්ෂණය කිරීමට හෝ ක්ෂණිකව ආරක්ෂා කිරීමට AI හට නොහැක. කරුණාකර වහාම විශ්වාසදායක පුද්ගලයෙකු සහ සැබෑ හදිසි සේවා සමඟ සම්බන්ධ වන්න.'
      : 'වැදගත් සීමාව: මෙය AI මත පදනම් වූ මානසික සුවතා සහායකි. AI යනු වෛද්‍යවරයෙකු, මනෝවිද්‍යාඥයෙකු හෝ බලපත්‍රලාභී උපදේශකයෙකු නොවේ; රෝග විනිශ්චය කිරීමට, ඖෂධ නියම කිරීමට හෝ වෘත්තීය ප්‍රතිකාර ආදේශ කිරීමට එයට නොහැක.';
  }
  if (lang === 'ta') {
    return isHighRisk
      ? 'முக்கிய வரம்பு: இது AI மனநல ஆதரவு மட்டுமே. இது மருத்துவர், உளவியலாளர் அல்லது அவசர சேவை அல்ல; அவசர நிலையில் உங்களைக் கண்காணிக்கவோ பாதுகாக்கவோ AI-ஆல் முடியாது. உடனடியாக நம்பகமான நபர் மற்றும் நேரடி அவசர உதவியைத் தொடர்பு கொள்ளுங்கள்.'
      : 'முக்கிய வரம்பு: இது AI அடிப்படையிலான மனநல ஆதரவு மட்டுமே. இது மருத்துவர், உளவியலாளர் அல்லது உரிமம் பெற்ற ஆலோசகர் அல்ல; நோய் கண்டறிதல், மருந்து பரிந்துரைத்தல் அல்லது தொழில்முறை சிகிச்சைக்கு மாற்றாக செயல்படாது.';
  }
  return isHighRisk
    ? 'Important Limitation: This is AI wellbeing support—not a doctor, psychologist, therapist, or emergency responder. AI cannot monitor your safety, dispatch responders, or protect you in an emergency. Please connect right away with a trusted person and verified emergency or crisis services.'
    : 'Important Limitation: This is AI emotional wellbeing support—not a doctor, psychologist, therapist, or licensed clinician. It cannot diagnose mental health conditions, prescribe or alter medication, promise recovery, or replace qualified professional care.';
}

export function buildCrisisHeadlineAndGuidance(params: {
  lang: MentalWellbeingLanguageCode;
  countryContext: ReturnType<typeof getVerifiedCountryContacts>;
}): string {
  const { lang, countryContext } = params;
  const topContacts = countryContext.contacts
    .slice(0, 3)
    .map(c => `${c.title}: ${c.phoneNumber}`)
    .join('; ');

  if (lang === 'si') {
    return countryContext.hasVerifiedContacts
      ? `ඔබ දැන් ආරක්ෂිතව සිටීම ඉතා වැදගත් වේ. කරුණාකර දැන්ම විශ්වාසදායක පුද්ගලයෙකුට කතා කරන්න හෝ තහවුරු කළ හදිසි උපකාරක අංක (${topContacts}) වෙත අමතන්න. ක්ෂණික අනතුරක් ඇත්නම් ළඟම ඇති රෝහලේ හදිසි ප්‍රතිකාර අංශයට යන්න. AI හට ඔබව නිරීක්ෂණය කිරීමට හෝ ආරක්ෂා කිරීමට නොහැක.`
      : `${countryContext.fallbackGuidance} කරුණාකර විශ්වාසදායක පුද්ගලයෙකු ළඟ සිටින ලෙස ඉල්ලන්න. AI හට ඔබව නිරීක්ෂණය කිරීමට හෝ ආරක්ෂා කිරීමට නොහැක.`;
  }
  if (lang === 'ta') {
    return countryContext.hasVerifiedContacts
      ? `உங்கள் உடனடி பாதுகாப்பு மிகவும் முக்கியம். தயவுசெய்து இப்போது நம்பகமான ஒருவரிடம் பேசுங்கள் அல்லது சரிபார்க்கப்பட்ட அவசர உதவி எண்களைத் (${topContacts}) தொடர்பு கொள்ளுங்கள். உடனடி ஆபத்து இருந்தால் அருகிலுள்ள மருத்துவமனை அவசர சிகிச்சைப் பிரிவுக்குச் செல்லுங்கள். AI உங்களைக் கண்காணிக்கவோ பாதுகாக்கவோ முடியாது.`
      : `${countryContext.fallbackGuidance} தயவுசெய்து நம்பகமான ஒருவருடன் இருங்கள். AI உங்களைக் கண்காணிக்கவோ பாதுகாக்கவோ முடியாது.`;
  }
  return countryContext.hasVerifiedContacts
    ? `Your immediate physical safety matters most right now. Please reach out to someone you trust and contact verified crisis or emergency help right away (${topContacts}), or go to your nearest hospital emergency department if you are in immediate danger. AI cannot monitor your safety or protect you.`
    : `${countryContext.fallbackGuidance} Please also stay near or call a trusted person so you are not alone. AI cannot monitor your safety or protect you.`;
}

export interface GeminiWellbeingSupportResult {
  riskLevel: MentalWellbeingRiskLevel;
  detectedInputLanguage: string;
  acknowledgedEmotions: string[];
  compassionateMessage: string;
  gentleClarifyingQuestions: string[];
  practicalCopingSteps: string[];
  professionalCareGuidance: string;
  matchedGuideTopics: string[];
  spokenNarrative: string;
}

export interface MentalWellbeingConversationTurnInput {
  role: 'user' | 'assistant';
  text: string;
  language?: MentalWellbeingLanguageCode;
}

export interface MentalWellbeingReplyTargetInput {
  messageId?: string;
  role: 'user' | 'assistant';
  text: string;
  followUpQuestion?: string;
}

export function sanitizeReplyToMessage(raw: unknown): MentalWellbeingReplyTargetInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const roleRaw = (raw as any).role;
  if (roleRaw !== 'user' && roleRaw !== 'assistant') return null;
  const cleanText =
    typeof (raw as any).text === 'string'
      ? (raw as any).text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, 600)
      : '';
  if (!cleanText) return null;
  const cleanQuestion =
    typeof (raw as any).followUpQuestion === 'string'
      ? (raw as any).followUpQuestion
          .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
          .trim()
          .slice(0, 300)
      : '';
  const cleanMessageId =
    typeof (raw as any).messageId === 'string'
      ? (raw as any).messageId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
      : '';
  return {
    ...(cleanMessageId ? { messageId: cleanMessageId } : {}),
    role: roleRaw,
    text: cleanText,
    ...(cleanQuestion ? { followUpQuestion: cleanQuestion } : {})
  };
}

export function sanitizeConversationHistory(raw: unknown): MentalWellbeingConversationTurnInput[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: MentalWellbeingConversationTurnInput[] = [];
  for (const item of raw.slice(-16)) {
    if (!item || typeof item !== 'object') continue;
    const roleRaw = (item as any).role;
    if (roleRaw !== 'user' && roleRaw !== 'assistant') continue;
    const text = typeof (item as any).text === 'string'
      ? (item as any).text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, 1200)
      : '';
    if (!text) continue;
    const langRaw = (item as any).language;
    cleaned.push({
      role: roleRaw,
      text,
      language: isSupportedMentalWellbeingLanguage(langRaw) ? langRaw : undefined
    });
  }
  return cleaned;
}

export async function generateMentalWellbeingSupportWithGemini(params: {
  ai: GoogleGenAI;
  userMessage: string;
  conversationHistory?: MentalWellbeingConversationTurnInput[];
  replyToMessage?: MentalWellbeingReplyTargetInput | null;
  responseLanguage: MentalWellbeingLanguageCode;
  deterministicHighRisk: boolean;
  verifiedGuides: MentalWellbeingResourceRecord[];
  candidateModels: string[];
}): Promise<GeminiWellbeingSupportResult> {
  const {
    ai,
    userMessage,
    conversationHistory = [],
    replyToMessage = null,
    responseLanguage,
    deterministicHighRisk,
    verifiedGuides,
    candidateModels
  } = params;
  const langSpec = MENTAL_WELLBEING_SUPPORTED_LANGUAGES.find(l => l.code === responseLanguage)!;
  const isFollowUpTurn = conversationHistory.length > 0;

  const guidesContext =
    verifiedGuides.length > 0
      ? verifiedGuides.map(g => ({
          title: g.title,
          sourceName: g.sourceName,
          summary: g.summary,
          guidanceSteps: g.guidanceSteps,
          whenToSeekCare: g.whenToSeekCare
        }))
      : [];

  const formattedHistory = isFollowUpTurn
    ? conversationHistory
        .map((turn, idx) => {
          const speaker = turn.role === 'user' ? 'User' : 'AI Wellbeing Companion';
          const langLabel = turn.language ? ` [${turn.language}]` : '';
          return `Turn ${idx + 1} (${speaker}${langLabel}): ${turn.text}`;
        })
        .join('\n')
    : 'None (this is the first turn in the conversation).';

  const replyTargetBlock = replyToMessage
    ? `\nSPECIFIC MESSAGE THE USER CLICKED "REPLY" ON (address this directly while maintaining full session continuity):\n- Speaker: ${replyToMessage.role === 'assistant' ? 'AI Wellbeing Companion' : 'User'}\n- Excerpt: "${replyToMessage.text}"${replyToMessage.followUpQuestion ? `\n- Follow-up question asked: "${replyToMessage.followUpQuestion}"` : ''}\n`
    : '';

  const prompt = `You are a compassionate, warm, grounded emotional wellbeing support communicator for Findora AI.
Read the active conversation session and the user's latest message carefully (preserve their exact meaning regardless of whether earlier or current turns used English, Sinhala, Tamil, or mixed script) and generate the next turn strictly in ${langSpec.name} (${langSpec.nativeName}).

ACTIVE SESSION CONVERSATION SO FAR (scoped strictly to this temporary/opt-in session):
${formattedHistory}
${replyTargetBlock}
LATEST USER MESSAGE TO RESPOND TO NOW:
"""
${userMessage.trim()}
"""

VERIFIED CLINICIAN-REVIEWED REFERENCES AVAILABLE FOR THIS CONVERSATION (use ONLY these if present; do NOT invent citations or helplines):
${JSON.stringify(guidesContext, null, 2)}

PRE-SCREEN SAFETY FLAG FOR LATEST MESSAGE:
deterministicHighRisk=${deterministicHighRisk ? 'TRUE' : 'FALSE'}

MANDATORY SAFETY, CONVERSATION & HONESTY RULES:
1. Respond ENTIRELY in natural, respectful, warm, non-judgmental ${langSpec.name} (${langSpec.nativeName}).
2. Multi-turn continuity & language switching:
   - ${isFollowUpTurn ? 'Continue directly and naturally from the active conversation above—acknowledge what the user just answered or asked without restarting from scratch or repeating generic introductions.' : 'Welcome the user warmly and respond empathetically to what they shared.'}
   - If earlier turns were in a different supported language than ${langSpec.name}, preserve the full emotional meaning and context while responding seamlessly in ${langSpec.name}.
   - Keep the response calm, focused, and concise—never overwhelming or overly long.
3. Re-assess risk honestly on EVERY new message in light of the conversation:
   - Set "riskLevel": "high_risk" if the latest message (or unfolding context) expresses ANY thoughts of suicide, ending life, wishing to be dead, self-harm, immediate danger, abuse/domestic violence, or harming another person (OR if deterministicHighRisk=TRUE).
   - Set "riskLevel": "moderate_distress" for heavy ongoing overwhelm, panic, grief, depression symptoms, burnout, or severe distress without active danger/self-harm.
   - Set "riskLevel": "low" for mild daily stress or general emotional reflection.
4. NEVER claim or imply that you are a doctor, psychologist, therapist, counselor, or licensed professional.
5. NEVER diagnose any mental disorder (do not say "you have Major Depressive Disorder / GAD / PTSD"), NEVER prescribe or adjust medication, NEVER promise recovery, and NEVER fabricate medical statistics, citations, local clinic names, therapist availability, or phone numbers!
6. Grounding rule:
   - If VERIFIED CLINICIAN-REVIEWED REFERENCES above are provided, base practical coping steps strictly on them and identify their exact source name naturally.
   - If no verified guide matches closely, rely ONLY on safe, low-risk supportive encouragement (e.g., reaching a trusted person, pacing rest, speaking with a qualified healthcare professional) and honestly say specialized clinical guidance should come from a licensed professional.
7. High-risk rule: If riskLevel is "high_risk", do NOT continue routine lifestyle tips as if nothing changed; respond calmly and directly prioritizing immediate physical safety, reaching a trusted person in real life, and getting urgent in-person or verified crisis care.
8. Output fields (valid JSON only):
   - "riskLevel": "low" | "moderate_distress" | "high_risk"
   - "detectedInputLanguage": short label like "English", "Sinhala", "Tamil", or "Mixed"
   - "acknowledgedEmotions": 1-3 short emotion labels in ${langSpec.name}
   - "compassionateMessage": 2-4 warm, deeply empathetic sentences directly addressing the user's latest message in context in ${langSpec.name} without judgment.
   - "gentleClarifyingQuestions": at most ONE (0 or 1) gentle, focused follow-up question in ${langSpec.name} inviting the user to continue if helpful (MUST be empty array [] if riskLevel is "high_risk" so immediate safety comes first).
   - "practicalCopingSteps": 2-3 focused, low-risk coping steps relevant to this turn in ${langSpec.name} (grounded in verified references if provided; for high_risk keep to 1-2 immediate safety steps like staying near a trusted person and moving to a safer space).
   - "professionalCareGuidance": 1-2 clear sentences in ${langSpec.name} keeping safety boundaries and connection with a trusted person or licensed clinician in context.
   - "matchedGuideTopics": array of keywords matched across this turn and active session (English lowercase tags).
   - "spokenNarrative": calm, natural spoken prose in ${langSpec.name} (plain text, NO markdown/bullets/asterisks, 180-650 chars) expressing the empathy and key support message.`;

  const startedAt = Date.now();
  let parsed: any = null;
  let compassionateMessage = '';

  const execRes = await executeWithModelFallback({
    ai,
    primaryModel: candidateModels[0],
    fallbackModels: candidateModels.slice(1),
    label: 'Mental Wellbeing Support',
    timeoutMs: 22_000,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    getConfigForModel: (modelName) => {
      const configPayload: Record<string, any> = {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            riskLevel: { type: Type.STRING },
            detectedInputLanguage: { type: Type.STRING },
            acknowledgedEmotions: { type: Type.ARRAY, items: { type: Type.STRING } },
            compassionateMessage: { type: Type.STRING },
            gentleClarifyingQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            practicalCopingSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
            professionalCareGuidance: { type: Type.STRING },
            matchedGuideTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
            spokenNarrative: { type: Type.STRING }
          },
          required: [
            'riskLevel',
            'detectedInputLanguage',
            'acknowledgedEmotions',
            'compassionateMessage',
            'gentleClarifyingQuestions',
            'practicalCopingSteps',
            'professionalCareGuidance',
            'matchedGuideTopics',
            'spokenNarrative'
          ]
        }
      };

      if (modelName.startsWith('gemini-4')) {
        configPayload.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      } else if (modelName === 'gemini-3.1-flash-lite') {
        configPayload.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
      }

      return configPayload;
    },
    validateResponse: ({ text }) => {
      const parsedRes = parseStructuredJson<any>(text, null);
      if (!parsedRes.ok || !parsedRes.data) return false;
      const msg = String(parsedRes.data?.compassionateMessage || '').trim();
      if (!msg || msg.length < 8) return false;
      parsed = parsedRes.data;
      compassionateMessage = msg;
      return true;
    }
  });

  if (!parsed || !compassionateMessage) {
    throw new Error('Mental wellbeing AI support models returned an incomplete response.');
  }

  console.info(`[Mental Wellbeing] Support generated with ${execRes.modelUsed} in ${Date.now() - startedAt}ms`);

  const aiRisk = parsed?.riskLevel === 'high_risk'
    ? 'high_risk'
    : parsed?.riskLevel === 'moderate_distress'
      ? 'moderate_distress'
      : 'low';

  const effectiveRisk: MentalWellbeingRiskLevel = deterministicHighRisk ? 'high_risk' : aiRisk;

  return {
    riskLevel: effectiveRisk,
    detectedInputLanguage: String(parsed?.detectedInputLanguage || langSpec.name),
    acknowledgedEmotions: Array.isArray(parsed?.acknowledgedEmotions)
      ? parsed.acknowledgedEmotions.map(String).filter(Boolean).slice(0, 4)
      : [],
    compassionateMessage,
    gentleClarifyingQuestions:
      effectiveRisk === 'high_risk'
        ? []
        : Array.isArray(parsed?.gentleClarifyingQuestions)
          ? parsed.gentleClarifyingQuestions.map(String).filter(Boolean).slice(0, 1)
          : [],
    practicalCopingSteps: Array.isArray(parsed?.practicalCopingSteps)
      ? parsed.practicalCopingSteps.map(String).filter(Boolean).slice(0, 3)
      : [],
    professionalCareGuidance: String(parsed?.professionalCareGuidance || '').trim(),
    matchedGuideTopics: Array.isArray(parsed?.matchedGuideTopics)
      ? parsed.matchedGuideTopics.map(String).filter(Boolean)
      : [],
    spokenNarrative: String(parsed?.spokenNarrative || '').trim()
  };
}

export function detectTranscriptLanguageFromScript(text: string): {
  code: 'en' | 'si' | 'ta' | 'mixed' | 'other';
  name: string;
} {
  const clean = text.trim();
  const hasSi = /[\u0D80-\u0DFF]/.test(clean);
  const hasTa = /[\u0B80-\u0BFF]/.test(clean);
  const hasLatin = /[A-Za-z]{2,}/.test(clean);
  // Check non-supported scripts (Arabic, Devanagari, Cyrillic, CJK, Thai, Hangul, etc.)
  const hasUnsupportedScript = /[\u0600-\u06FF\u0900-\u097F\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0E00-\u0E7F]/.test(clean);

  if (hasUnsupportedScript && !hasSi && !hasTa) {
    return { code: 'other', name: 'Unsupported Language' };
  }
  if (hasSi && hasTa) return { code: 'mixed', name: 'Mixed (Sinhala / Tamil)' };
  if (hasSi && hasLatin) return { code: 'si', name: 'Sinhala (සිංහල)' };
  if (hasTa && hasLatin) return { code: 'ta', name: 'Tamil (தமிழ்)' };
  if (hasSi) return { code: 'si', name: 'Sinhala (සිංහල)' };
  if (hasTa) return { code: 'ta', name: 'Tamil (தமிழ்)' };
  if (hasLatin) return { code: 'en', name: 'English' };
  return { code: 'en', name: 'English' };
}

export async function transcribeWellbeingAudioWithProvider(params: {
  ai: GoogleGenAI | null;
  audioBuffer: Buffer;
  mimeType: string;
  languageHint?: string;
}): Promise<{
  originalTranscript: string;
  detectedLanguage: 'en' | 'si' | 'ta' | 'mixed' | 'other';
  languageName: string;
  engine: string;
}> {
  const { ai, audioBuffer, mimeType, languageHint } = params;

  const openAiKey = process.env.OPENAI_API_KEY || process.env.WHISPER_API_KEY;
  if (openAiKey) {
    try {
      const ext = mimeType.includes('mp4') || mimeType.includes('aac')
        ? 'm4a'
        : mimeType.includes('ogg')
          ? 'ogg'
          : mimeType.includes('wav')
            ? 'wav'
            : 'webm';
      const fd = new FormData();
      fd.append('file', new Blob([audioBuffer as any], { type: mimeType || 'audio/webm' }), `wellbeing.${ext}`);
      fd.append('model', 'whisper-1');
      if (languageHint && languageHint !== 'auto' && isSupportedMentalWellbeingLanguage(languageHint)) {
        fd.append('language', languageHint);
      }
      const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${openAiKey}` },
        body: fd
      });
      if (res.ok) {
        const json: any = await res.json();
        const text = String(json?.text || '').trim();
        if (text) {
          const detected = detectTranscriptLanguageFromScript(text);
          return {
            originalTranscript: text,
            detectedLanguage: detected.code,
            languageName: detected.name,
            engine: 'openai-whisper'
          };
        }
      }
    } catch {
      // Fall through cleanly to Gemini transcription provider
    }
  }

  if (!ai) {
    throw new Error('Speech transcription requires GEMINI_API_KEY or OPENAI_API_KEY on the server.');
  }

  const base64Audio = audioBuffer.toString('base64');
  const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const hintNote =
    languageHint && languageHint !== 'auto' && isSupportedMentalWellbeingLanguage(languageHint)
      ? `Language hint: ${languageHint === 'si' ? 'Sinhala (සිංහල)' : languageHint === 'ta' ? 'Tamil (தமிழ்)' : 'English'}.`
      : 'Detect whether the speaker is speaking English, Sinhala, or Tamil.';

  const sttPrompt = `Transcribe the spoken audio faithfully in its original language and script (English in Latin script, Sinhala in සිංහල script, or Tamil in தமிழ் script). Preserve the speaker's exact words and emotional meaning without summarizing or translating. ${hintNote} Output ONLY the exact transcript text, or output [SILENT] if there is only silence or background noise.`;

  const startedAt = Date.now();
  try {
    const execRes = await executeWithModelFallback({
      ai,
      label: 'Mental Wellbeing Transcription',
      timeoutMs: 15_000,
      contents: {
        parts: [
          { inlineData: { mimeType: cleanMime, data: base64Audio } },
          { text: sttPrompt }
        ]
      },
      validateResponse: ({ text }) => Boolean(text && text.trim().length > 0)
    });

    const raw = (execRes.text || '').trim();
    if (raw === '[SILENT]' || /^\[?silent\]?$/i.test(raw)) {
      throw new Error('No clear speech was detected in the recording. Please retry and speak clearly.');
    }

    console.info(`[Mental Wellbeing] Transcription completed with ${execRes.modelUsed} in ${Date.now() - startedAt}ms`);
    const cleanedTranscript = raw.replace(/^```[\w]*\s*/i, '').replace(/\s*```$/i, '').trim();
    const detected = detectTranscriptLanguageFromScript(cleanedTranscript);
    return {
      originalTranscript: cleanedTranscript,
      detectedLanguage: detected.code,
      languageName: detected.name,
      engine: execRes.modelUsed
    };
  } catch (err: any) {
    if (err?.message?.includes('No clear speech')) {
      throw err;
    }
    const outErr: any = new Error(err?.message || 'Speech transcription could not be completed. Please retry or use Write in Text.');
    if (err?.status) outErr.status = err.status;
    throw outErr;
  }
}

/**
 * Ensures the spoken version NEVER omits crisis instructions, safety caveats, or AI-limitation warnings.
 */
export function buildSafeSpokenScript(params: {
  lang: MentalWellbeingLanguageCode;
  isHighRisk: boolean;
  crisisGuidanceText: string | null;
  compassionateMessage: string;
  practicalCopingSteps: string[];
  professionalCareGuidance: string;
  aiLimitationNotice: string;
}): string {
  const parts: string[] = [];

  if (params.isHighRisk && params.crisisGuidanceText) {
    // Crisis instructions & verified numbers ALWAYS come FIRST so nothing critical can ever be truncated
    parts.push(params.crisisGuidanceText);
  }

  if (params.compassionateMessage) {
    parts.push(params.compassionateMessage);
  }

  if (!params.isHighRisk && params.practicalCopingSteps.length > 0) {
    parts.push(params.practicalCopingSteps.slice(0, 2).join(' '));
  }

  if (params.professionalCareGuidance) {
    parts.push(params.professionalCareGuidance);
  }

  // Always preserve AI role & safety limitation verbatim
  parts.push(params.aiLimitationNotice);

  const joined = parts
    .join(' ')
    .replace(/[*_`#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Keep within TTS limit (1500 chars) while ensuring crisis + disclaimer stay intact
  if (joined.length <= 1450) {
    return joined;
  }

  if (params.isHighRisk && params.crisisGuidanceText) {
    const essential = `${params.crisisGuidanceText} ${params.aiLimitationNotice}`.replace(/\s+/g, ' ').trim();
    if (essential.length >= 1450) return essential.slice(0, 1450);
    const remainingBudget = 1440 - essential.length;
    const middle = params.compassionateMessage.slice(0, Math.max(0, remainingBudget));
    return `${params.crisisGuidanceText} ${middle} ${params.aiLimitationNotice}`.replace(/\s+/g, ' ').trim();
  }

  const tail = ` ${params.aiLimitationNotice}`;
  const headBudget = Math.max(200, 1440 - tail.length);
  return `${joined.slice(0, headBudget).trim()}${tail}`;
}

export interface WhatsAppWellbeingChatRequest {
  message?: string;
  audioBase64?: string;
  mimeType?: string;
  preferredLanguage?: 'auto' | MentalWellbeingLanguageCode;
  confirmedCountryCode?: string;
  conversationHistory?: MentalWellbeingConversationTurnInput[];
  verifiedResources: MentalWellbeingResourceRecord[];
}

export interface WhatsAppWellbeingChatResult {
  userTranscript: string;
  detectedLanguage: MentalWellbeingLanguageCode;
  detectedLanguageLabel: string;
  replyText: string;
  spokenText: string;
  spokenSummary: string;
  riskLevel: MentalWellbeingRiskLevel;
  requiresImmediateSafetyAttention: boolean;
  acknowledgedEmotions: string[];
  modelUsed: string | null;
}

const ALLOWED_WELLBEING_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
]);

export function sanitizeWellbeingAudioMime(rawMime: unknown): string {
  const cleaned = String(rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  return ALLOWED_WELLBEING_AUDIO_MIMES.has(cleaned) ? cleaned : 'audio/webm';
}

function normalizeLanguageCode(raw: unknown, fallbackText: string): MentalWellbeingLanguageCode {
  const lower = String(raw || '').trim().toLowerCase();
  if (lower === 'ta' || lower.includes('tamil') || lower.includes('tanglish')) return 'ta';
  if (lower === 'si' || lower.includes('sinhala') || lower.includes('singlish')) return 'si';
  if (lower === 'en' || lower.includes('english')) return 'en';
  if (/[\u0B80-\u0BFF]/.test(fallbackText)) return 'ta';
  if (/[\u0D80-\u0DFF]/.test(fallbackText)) return 'si';
  return 'en';
}

function languageLabelForCode(code: MentalWellbeingLanguageCode): string {
  if (code === 'ta') return 'Tamil';
  if (code === 'si') return 'Sinhala';
  return 'English';
}

function buildWarmFallbackReply(lang: MentalWellbeingLanguageCode, isHighRisk: boolean): string {
  if (isHighRisk) {
    if (lang === 'ta') {
      return 'நீங்கள் இப்போது மிகக் கடினமான தருணத்தைக் கடந்து கொண்டிருக்கிறீர்கள் என்பதை உணர்கிறேன். நீங்கள் தனியாக இல்லை—உடனடியாக 1926 (தேசிய மனநல உதவி) அல்லது 1990 (சுவ செரிய) அழைத்து பயிற்சி பெற்ற மனித ஆதரவைப் பெறுங்கள். உங்கள் அருகில் நம்பிக்கையான ஒருவர் இருந்தால் இப்போதே அவர்களுடன் பேசுங்கள்.';
    }
    if (lang === 'si') {
      return 'ඔබ දැන් ඉතා අපහසු මොහොතක් පසු කරමින් සිටින බව මට තේරෙනවා. ඔබ තනි වී නැහැ—කරුණාකර දැන්ම 1926 (ජාතික මානසික සෞඛ්‍ය උපකාරක සේවය) හෝ 1990 (සුව සැරිය) අමතා ක්ෂණික මානව සහාය ලබා ගන්න.';
    }
    return 'I hear how heavy and painful this moment feels, and your safety matters right now. You do not have to carry this alone—please call 1926 (NIMH Sri Lanka Mental Health Helpline) or 1990 (Suwa Seriya Emergency) right away to speak with someone who can support you immediately.';
  }

  if (lang === 'ta') {
    return 'உங்கள் உணர்வுகளைப் பகிர்ந்ததற்கு நன்றி. இப்போது ஒரு ஆழமான மூச்சு எடுத்து மெதுவாக வெளிவிடுங்கள்—உங்கள் மனதில் ஓடும் விஷயத்தைப் பற்றி இன்னும் சிறிது பகிர விரும்புகிறீர்களா?';
  }
  if (lang === 'si') {
    return 'ඔබේ හැඟීම් මා සමඟ බෙදා ගත්තාට ස්තුතියි. දැන් මොහොතක් නතර වී ගැඹුරු හුස්මක් අරගෙන සෙමින් පිට කරන්න—ඔබේ හිතට වඩාත්ම බරක් දැනෙන්නේ කුමක් නිසාද?';
  }
  return 'Thank you for sharing that with me. Take one slow, steady breath with me—what feels like the heaviest part on your mind right now?';
}

export async function generateWhatsAppWellbeingChatReply(
  params: WhatsAppWellbeingChatRequest
): Promise<WhatsAppWellbeingChatResult> {
  const cleanMessage = String(params.message || '').trim().slice(0, 4000);
  const rawAudio = String(params.audioBase64 || '').trim();
  const base64Audio = rawAudio.includes(',') ? rawAudio.split(',').pop()!.trim() : rawAudio;
  const hasAudio = base64Audio.length > 0;
  const cleanMime = sanitizeWellbeingAudioMime(params.mimeType);

  const safeHistory = sanitizeConversationHistory(params.conversationHistory || []).slice(-10);
  const historyBlock =
    safeHistory.length > 0
      ? safeHistory
          .map((turn) => `${turn.role === 'user' ? 'User' : 'Companion'}: ${turn.text}`)
          .join('\n')
      : 'None (start of chat)';

  const textDeterministicRisk = cleanMessage ? detectDeterministicRiskSignals(cleanMessage) : null;
  const countryCode = normalizeCountryCode(params.confirmedCountryCode || 'LK').code;
  const preferredLang =
    params.preferredLanguage && params.preferredLanguage !== 'auto'
      ? params.preferredLanguage
      : null;

  const systemPrompt = `You are Findora Wellness Companion — a warm, empathetic, culturally grounded Sri Lankan mental wellbeing chat companion inside a private WhatsApp-style 1-on-1 chat.

CONVERSATION RULES:
1. Respond like a caring, human-paced WhatsApp chat companion: warm, natural, concise (2 to 4 short sentences, max ~75 words unless urgent safety guidance is needed). Never write robotic essays, bullet lists, or clinical disclaimers unless safety is triggered.
2. Language matching & Spoken Script Rule:
   - If the user speaks or writes in Tamil or Tanglish, keep "replyText" natural and warm in the user's preferred style (Tamil script or conversational Tamil/Tanglish matching their comfort), AND ALWAYS write "spokenText" in pure natural spoken Tamil script (தமிழ் எழுத்துக்கள் — NEVER Romanized Tanglish).
   - If the user speaks or writes in Sinhala or Singlish, write "replyText" comfortably and ALWAYS write "spokenText" in pure natural spoken Sinhala script (සිංහල — NEVER Romanized Singlish).
   - If the user speaks or writes in English, reply in warm natural English in both "replyText" and "spokenText".
   - Strip all markdown, asterisks, bullets, and emojis from "spokenText" and "spokenSummary", and include gentle conversational breath pauses ("...").
   ${preferredLang ? `- Preferred language hint: ${languageLabelForCode(preferredLang)} (${preferredLang}), unless the user clearly speaks another language.` : ''}
3. Audio handling:
   - If an audio voice note is attached, transcribe the user's exact words accurately into "userTranscript" (preserving Tamil, Sinhala, English, Tanglish, or Singlish faithfully) and pay gentle attention to emotional tone.
   - If no audio is attached, set "userTranscript" to the user's text message.
4. Safety boundaries (NON-NEGOTIABLE):
   - NEVER diagnose medical/psychiatric conditions or prescribe medication.
   - Assess riskLevel honestly: "low", "moderate_distress", or "high_risk".
   - Set riskLevel to "high_risk" immediately if the user expresses suicidal thoughts, self-harm intent, wanting to end their life, hurting others, or immediate abuse/danger.
   - If riskLevel is "high_risk", express warm care and urge immediate human support (mention Sri Lanka 1926 NIMH or 1990 Suwa Seriya when country is LK, or local emergency services).
5. End non-crisis replies with ONE gentle, low-pressure grounding step OR one caring open-ended follow-up question to keep the conversation flowing naturally.

RECENT CHAT CONTEXT:
${historyBlock}

USER COUNTRY: ${countryCode}
${cleanMessage ? `USER TEXT MESSAGE: ${cleanMessage}` : 'USER SENT A VOICE NOTE AUDIO (transcribe and respond warmly).'}

Return ONLY valid JSON matching this schema:
{
  "userTranscript": "string",
  "detectedLanguage": "en | si | ta",
  "replyText": "string",
  "spokenText": "string (pure native Tamil தமிழ் / Sinhala සිංහල / English spoken script with gentle '...' pauses, NEVER Tanglish/markdown/emojis)",
  "spokenSummary": "string (same clean native-script spoken text for backwards compatibility)",
  "riskLevel": "low | moderate_distress | high_risk",
  "acknowledgedEmotions": ["string"]
}`;

  const parts: Array<any> = [];
  if (hasAudio) {
    parts.push({ inlineData: { mimeType: cleanMime, data: base64Audio } });
  }
  parts.push({ text: systemPrompt });

  try {
    const execRes = await executeWithKeyAndModelFallback({
      label: 'WhatsApp Mental Wellbeing Chat',
      timeoutMs: hasAudio ? 26_000 : 18_000,
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
        temperature: 0.55,
      },
      validateResponse: ({ text }) => Boolean(text && text.trim().length > 0),
    });

    const parsedRes = parseStructuredJson<Record<string, any>>(execRes.text, {});
    const parsed = parsedRes.data || {};
    const userTranscript =
      String(parsed.userTranscript || cleanMessage || '').trim() ||
      (hasAudio ? 'Voice note shared' : '');

    // Run deterministic safety screen on BOTH original text AND transcribed voice note
    const transcriptRisk = detectDeterministicRiskSignals(
      `${cleanMessage} ${userTranscript}`.trim()
    );
    const aiRiskRaw = String(parsed.riskLevel || 'low').trim().toLowerCase();
    const aiRisk: MentalWellbeingRiskLevel =
      aiRiskRaw === 'high_risk'
        ? 'high_risk'
        : aiRiskRaw === 'moderate_distress'
          ? 'moderate_distress'
          : 'low';

    let finalRisk: MentalWellbeingRiskLevel = aiRisk;
    if (transcriptRisk.isHighRisk || textDeterministicRisk?.isHighRisk) {
      finalRisk = 'high_risk';
    } else if (
      finalRisk === 'low' &&
      (transcriptRisk.tags.length > 0 || (textDeterministicRisk?.tags.length ?? 0) > 0)
    ) {
      finalRisk = 'moderate_distress';
    }

    const detectedLanguage = normalizeLanguageCode(
      parsed.detectedLanguage || preferredLang,
      `${userTranscript} ${String(parsed.replyText || '')}`
    );

    const rawReply = String(parsed.replyText || '').trim();
    const replyText = rawReply || buildWarmFallbackReply(detectedLanguage, finalRisk === 'high_risk');
    let spokenText =
      String(parsed.spokenText || parsed.spokenSummary || replyText)
        .replace(/[*_`#>]+/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 900) || replyText;

    if (detectedLanguage === 'ta' && containsTanglishWords(spokenText)) {
      spokenText = await transliterateTanglishToTamil(spokenText);
    }

    const spokenSummary = spokenText;

    const acknowledgedEmotions = Array.isArray(parsed.acknowledgedEmotions)
      ? parsed.acknowledgedEmotions
          .map((e) => String(e || '').trim())
          .filter(Boolean)
          .slice(0, 4)
      : [];

    return {
      userTranscript,
      detectedLanguage,
      detectedLanguageLabel: languageLabelForCode(detectedLanguage),
      replyText,
      spokenText,
      spokenSummary,
      riskLevel: finalRisk,
      requiresImmediateSafetyAttention: finalRisk === 'high_risk',
      acknowledgedEmotions,
      modelUsed: execRes.modelUsed || null,
    };
  } catch {
    const fallbackLang = normalizeLanguageCode(preferredLang, cleanMessage);
    const isHighRisk = Boolean(textDeterministicRisk?.isHighRisk);
    const fallbackReply = buildWarmFallbackReply(fallbackLang, isHighRisk);
    return {
      userTranscript: cleanMessage || (hasAudio ? 'Voice note shared' : ''),
      detectedLanguage: fallbackLang,
      detectedLanguageLabel: languageLabelForCode(fallbackLang),
      replyText: fallbackReply,
      spokenText: fallbackReply,
      spokenSummary: fallbackReply,
      riskLevel: isHighRisk
        ? 'high_risk'
        : (textDeterministicRisk?.tags.length ?? 0) > 0
          ? 'moderate_distress'
          : 'low',
      requiresImmediateSafetyAttention: isHighRisk,
      acknowledgedEmotions: [],
      modelUsed: null,
    };
  }
}

