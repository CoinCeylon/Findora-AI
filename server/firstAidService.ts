import { Type } from '@google/genai';
import {
  executeWithKeyAndModelFallback,
  parseStructuredJson,
} from './aiClient.ts';
import {
  containsTanglishWords,
  transliterateTanglishToTamil,
} from './voiceTtsService.ts';

export type FirstAidUrgencyLevel = 'critical' | 'urgent' | 'moderate' | 'self_care';

export interface FirstAidHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface FirstAidChatRequest {
  message?: string;
  audioBase64?: string;
  audioMimeType?: string;
  imageBase64?: string;
  imageMimeType?: string;
  history?: FirstAidHistoryTurn[];
  locationName?: string;
  preferredLanguage?: 'auto' | 'en' | 'si' | 'ta';
}

export interface FirstAidChatResult {
  userTranscript: string;
  detectedLanguage: 'en' | 'si' | 'ta';
  detectedLanguageLabel: string;
  urgencyLevel: FirstAidUrgencyLevel;
  urgencyLabel: string;
  replyText: string;
  steps: string[];
  doNotList: string[];
  recommendEmergencyCall: boolean;
  emergencyReason: string | null;
  suggestedFollowUps: string[];
  spokenText: string;
  spokenSummary: string;
  modelUsed: string | null;
}

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/aac',
  'audio/x-m4a',
]);

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export function sanitizeFirstAidAudioMime(raw: unknown): string {
  if (typeof raw !== 'string') return 'audio/webm';
  const base = raw.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIMES.has(base)) {
    return base === 'audio/x-m4a' ? 'audio/mp4' : base;
  }
  return 'audio/webm';
}

export function sanitizeFirstAidImageMime(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const base = raw.split(';')[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(base)) return null;
  if (base === 'image/jpg') return 'image/jpeg';
  return base;
}

export function sanitizeFirstAidHistory(raw: unknown): FirstAidHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: FirstAidHistoryTurn[] = [];
  for (const item of raw.slice(-12)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as Record<string, unknown>).role;
    const text = (item as Record<string, unknown>).text;
    if ((role !== 'user' && role !== 'assistant') || typeof text !== 'string') continue;
    const trimmed = text.trim().slice(0, 600);
    if (!trimmed) continue;
    cleaned.push({ role, text: trimmed });
  }
  return cleaned;
}

const CRITICAL_KEYWORDS = [
  'unconscious',
  'not breathing',
  'stopped breathing',
  'no pulse',
  'choking',
  'snake bite',
  'snakebite',
  'cobra',
  'viper',
  'krait',
  'chest pain',
  'heart attack',
  'stroke',
  'seizure',
  'severe bleeding',
  'heavy bleeding',
  'blood spurting',
  'poison',
  'poisoning',
  'overdose',
  'drowning',
  'electrocution',
  'electric shock',
  'anaphylaxis',
  'throat swelling',
  'severe burn',
  'head injury',
  'fractured neck',
  'spinal',
  'பாம்பு கடி',
  'மயக்கம்',
  'மூச்சுத்திணறல்',
  'நெஞ்சு வலி',
  'அதிக இரத்தப்போக்கு',
  'සර්ප දෂ්ට',
  'සිහිසුන්',
  'හුස්ම ගැනීමේ අපහසු',
  'පපුවේ වේදනා',
];

function detectDeterministicCriticalEmergency(text: string): boolean {
  const lower = text.toLowerCase();
  return CRITICAL_KEYWORDS.some((kw) => lower.includes(kw));
}

function getLanguageLabel(code: 'en' | 'si' | 'ta'): string {
  if (code === 'ta') return 'Tamil (தமிழ்)';
  if (code === 'si') return 'Sinhala (සිංහල)';
  return 'English';
}

function getDefaultUrgencyLabel(level: FirstAidUrgencyLevel): string {
  switch (level) {
    case 'critical':
      return 'Critical — Call 1990 Now';
    case 'urgent':
      return 'Urgent Medical Care';
    case 'moderate':
      return 'Prompt First Aid';
    default:
      return 'Home First Aid';
  }
}

function buildFallbackFirstAidResult(
  userText: string,
  lang: 'en' | 'si' | 'ta',
  hasImage: boolean
): FirstAidChatResult {
  const isCritical = detectDeterministicCriticalEmergency(userText);
  const urgencyLevel: FirstAidUrgencyLevel = isCritical ? 'critical' : 'urgent';

  if (lang === 'ta') {
    return {
      userTranscript: userText || (hasImage ? 'காயம் / அவசர நிலை புகைப்படம்' : 'அவசர முதலுதவி உதவி'),
      detectedLanguage: 'ta',
      detectedLanguageLabel: getLanguageLabel('ta'),
      urgencyLevel,
      urgencyLabel: isCritical ? 'அவசரம் — 1990 அழைக்கவும்' : 'உடனடி முதலுதவி',
      replyText: isCritical
        ? 'இது அவசர மருத்துவ நிலையாக இருக்கலாம். உடனடியாக 1990 Suwa Seriya ஆம்புலன்ஸை அழைத்து, கீழே உள்ள பாதுகாப்பு படிகளைப் பின்பற்றவும்.'
        : 'பாதுகாப்பான ஆரம்ப முதலுதவி படிகள் கீழே கொடுக்கப்பட்டுள்ளன. அறிகுறிகள் அதிகரித்தால் உடனே 1990 அழைக்கவும் அல்லது அருகிலுள்ள மருத்துவமனைக்குச் செல்லவும்.',
      steps: [
        'அமைதியாக இருங்கள்; பாதிக்கப்பட்டவரும் நீங்களும் பாதுகாப்பான இடத்தில் உள்ளதை உறுதிப்படுத்தவும்.',
        'அதிக இரத்தப்போக்கு இருந்தால் சுத்தமான துணி அல்லது காஸ் கொண்டு நேராக அழுத்தம் கொடுக்கவும்.',
        'தீக்காயம் எனில் குளிர்ந்த ஓடும் நீரில் 15–20 நிமிடங்கள் மெதுவாக கழுவவும்.',
        'சுயநினைவு குறைந்தாலோ மூச்சுத்திணறல் இருந்தாலோ உடனே 1990 Suwa Seriya அழைக்கவும்.',
      ],
      doNotList: [
        'தீக்காயத்தில் பற்பசை, ஐஸ், எண்ணெய் அல்லது வெண்ணெய் தடவ வேண்டாம்.',
        'பாம்பு கடித்த இடத்தை வெட்டவோ, வாயால் உறிஞ்சவோ அல்லது இறுக்கமாகக் கட்டவோ வேண்டாம்.',
        'மயக்கத்தில் உள்ளவருக்கு தண்ணீர் அல்லது உணவு கொடுக்க வேண்டாம்.',
      ],
      recommendEmergencyCall: isCritical,
      emergencyReason: isCritical ? 'உடனடி மருத்துவ அவசர உதவி தேவைப்படலாம்.' : null,
      suggestedFollowUps: ['அருகிலுள்ள மருத்துவமனை', 'தீக்காய முதலுதவி', 'இரத்தப்போக்கு நிறுத்துவது எப்படி?'],
      spokenText: isCritical
        ? 'உடனடியாக 1990 Suwa Seriya அவசர ஆம்புலன்ஸை அழைக்கவும்... பாதிக்கப்பட்டவரை பாதுகாப்பாக வைத்திருங்கள்.'
        : 'அமைதியாக இருங்கள்... காயத்தை சுத்தமாகப் பாதுகாத்து அறிகுறிகள் மோசமடைந்தால் 1990 அழைக்கவும்.',
      spokenSummary: isCritical
        ? 'உடனடியாக 1990 Suwa Seriya அவசர ஆம்புலன்ஸை அழைக்கவும்... பாதிக்கப்பட்டவரை பாதுகாப்பாக வைத்திருங்கள்.'
        : 'அமைதியாக இருங்கள்... காயத்தை சுத்தமாகப் பாதுகாத்து அறிகுறிகள் மோசமடைந்தால் 1990 அழைக்கவும்.',
      modelUsed: null,
    };
  }

  if (lang === 'si') {
    return {
      userTranscript: userText || (hasImage ? 'තුවාල / හදිසි ඡායාරූපය' : 'හදිසි ප්‍රථමාධාර උපකාර'),
      detectedLanguage: 'si',
      detectedLanguageLabel: getLanguageLabel('si'),
      urgencyLevel,
      urgencyLabel: isCritical ? 'හදිසි — දැන්ම 1990 අමතන්න' : 'ක්ෂණික ප්‍රථමාධාර',
      replyText: isCritical
        ? 'මෙය හදිසි වෛද්‍ය තත්ත්වයක් විය හැකිය. වහාම 1990 සුව සැරිය ගිලන් රථ සේවය අමතා පහත පියවර අනුගමනය කරන්න.'
        : 'පහත ආරක්ෂිත ප්‍රථමාධාර පියවර අනුගමනය කරන්න. රෝග ලක්ෂණ වැඩි වුවහොත් වහාම 1990 අමතන්න හෝ ළඟම රෝහලට යන්න.',
      steps: [
        'සන්සුන්ව සිටින්න; ඔබ සහ රෝගියා ආරක්ෂිත ස්ථානයක සිටින බව තහවුරු කරන්න.',
        'අධික රුධිර වහනයක් ඇත්නම් පිරිසිදු රෙද්දකින් තදින් අල්ලාගෙන සිටින්න.',
        'පිළිස්සුම් තුවාලයක් නම් මිනිත්තු 15–20ක් සිසිල් ගලා යන ජලයෙන් සෝදන්න.',
        'සිහිසුන් වීමක් හෝ හුස්ම ගැනීමේ අපහසුතාවක් ඇත්නම් වහාම 1990 අමතන්න.',
      ],
      doNotList: [
        'පිළිස්සුම් තුවාල මත අයිස්, දන්තාලේප, තෙල් හෝ බටර් ගාන්න එපා.',
        'සර්පයෙකු දෂ්ට කළ ස්ථානය කපන්න, උරන්න හෝ තදින් ගැටගහන්න එපා.',
        'සිහිසුන් පුද්ගලයෙකුට ජලය හෝ ආහාර ලබා දෙන්න එපා.',
      ],
      recommendEmergencyCall: isCritical,
      emergencyReason: isCritical ? 'ක්ෂණික වෛද්‍ය හදිසි ප්‍රතිකාර අවශ්‍ය විය හැකිය.' : null,
      suggestedFollowUps: ['ළඟම රෝහල', 'පිළිස්සුම් ප්‍රථමාධාර', 'රුධිර වහනය නතර කරන්නේ කෙසේද?'],
      spokenText: isCritical
        ? 'වහාම 1990 සුව සැරිය ගිලන් රථ සේවය අමතන්න... රෝගියා ආරක්ෂිතව තබන්න.'
        : 'සන්සුන්ව සිට ආරක්ෂිත ප්‍රථමාධාර පියවර අනුගමනය කරන්න... අවශ්‍ය නම් 1990 අමතන්න.',
      spokenSummary: isCritical
        ? 'වහාම 1990 සුව සැරිය ගිලන් රථ සේවය අමතන්න... රෝගියා ආරක්ෂිතව තබන්න.'
        : 'සන්සුන්ව සිට ආරක්ෂිත ප්‍රථමාධාර පියවර අනුගමනය කරන්න... අවශ්‍ය නම් 1990 අමතන්න.',
      modelUsed: null,
    };
  }

  return {
    userTranscript: userText || (hasImage ? 'Injury / emergency photo uploaded' : 'Emergency first aid guidance'),
    detectedLanguage: 'en',
    detectedLanguageLabel: getLanguageLabel('en'),
    urgencyLevel,
    urgencyLabel: getDefaultUrgencyLabel(urgencyLevel),
    replyText: isCritical
      ? 'This may be a life-threatening emergency. Call 1990 Suwa Seriya ambulance immediately and follow these stabilization steps while help is on the way.'
      : 'Follow these immediate first aid safety steps carefully. If symptoms worsen or you see heavy bleeding, fainting, or trouble breathing, call 1990 immediately.',
    steps: [
      'Stay calm and make sure the scene is safe for both you and the injured person.',
      'For active bleeding, apply firm, direct pressure using a clean cloth or sterile gauze.',
      'For burns, cool the area under cool (not ice-cold) running tap water for 15–20 minutes.',
      'Monitor breathing and consciousness closely; call 1990 Suwa Seriya if the person worsens.',
    ],
    doNotList: [
      'Do NOT apply toothpaste, butter, oil, or ice directly to a burn.',
      'Do NOT cut, suck, or tie a tight tourniquet over a snake bite.',
      'Do NOT give food, water, or oral medicines to anyone who is drowsy, choking, or unconscious.',
    ],
    recommendEmergencyCall: isCritical,
    emergencyReason: isCritical ? 'Potential high-risk emergency symptoms detected.' : null,
    suggestedFollowUps: ['What should I watch for next?', 'How to clean a minor wound?', 'When should I go to the hospital?'],
    spokenText: isCritical
      ? 'Call 1990 Suwa Seriya ambulance right now... Keep the person still, safe, and breathing until help arrives.'
      : 'Stay calm and follow the numbered first aid steps shown on screen... Call 1990 if symptoms worsen.',
    spokenSummary: isCritical
      ? 'Call 1990 Suwa Seriya ambulance right now... Keep the person still, safe, and breathing until help arrives.'
      : 'Stay calm and follow the numbered first aid steps shown on screen... Call 1990 if symptoms worsen.',
    modelUsed: null,
  };
}

const FIRST_AID_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    userTranscript: {
      type: Type.STRING,
      description: 'Clean transcript of what the user wrote or spoke in audio, or brief description of uploaded photo.',
    },
    detectedLanguage: {
      type: Type.STRING,
      description: 'Language code to reply in: "en", "si", or "ta". Match the user language.',
    },
    urgencyLevel: {
      type: Type.STRING,
      description: 'One of: "critical", "urgent", "moderate", "self_care".',
    },
    urgencyLabel: {
      type: Type.STRING,
      description: 'Short 2-5 word urgency badge label in the detected language (e.g., "Critical — Call 1990 Now").',
    },
    replyText: {
      type: Type.STRING,
      description: 'Calm, concise, high-clarity responder summary (2-3 short sentences max) in the user language.',
    },
    steps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 to 6 numbered, immediately actionable first aid steps ordered by priority.',
    },
    doNotList: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 4 critical Do NOT warnings (e.g., no toothpaste on burns, no cutting snakebites).',
    },
    recommendEmergencyCall: {
      type: Type.BOOLEAN,
      description: 'True if user should immediately call 1990 Suwa Seriya ambulance or go to an emergency unit.',
    },
    emergencyReason: {
      type: Type.STRING,
      description: 'Short 1-sentence reason why 1990 is recommended, or empty string if not critical.',
    },
    suggestedFollowUps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 concise follow-up question chips in the detected language.',
    },
    spokenText: {
      type: Type.STRING,
      description: 'Short 2-sentence calm voice-readout summary in PURE native script (தமிழ் / සිංහල / English — NEVER Romanized Tanglish/Singlish), zero markdown/emojis, with gentle "..." pauses.',
    },
    spokenSummary: {
      type: Type.STRING,
      description: 'Same short 2-sentence calm voice-readout summary in pure native script for backwards compatibility.',
    },
  },
  required: [
    'userTranscript',
    'detectedLanguage',
    'urgencyLevel',
    'urgencyLabel',
    'replyText',
    'steps',
    'doNotList',
    'recommendEmergencyCall',
    'suggestedFollowUps',
    'spokenText',
    'spokenSummary',
  ],
};

export async function generateFirstAidTriageReply(
  req: FirstAidChatRequest
): Promise<FirstAidChatResult> {
  const safeMessage = (req.message || '').trim().slice(0, 4000);
  const safeLocation = (req.locationName || 'Sri Lanka').trim().slice(0, 120);
  const safeHistory = sanitizeFirstAidHistory(req.history);
  const hasAudio = Boolean(req.audioBase64);
  const hasImage = Boolean(req.imageBase64);

  const fallbackLang: 'en' | 'si' | 'ta' =
    req.preferredLanguage === 'ta' || /[\u0B80-\u0BFF]/.test(safeMessage)
      ? 'ta'
      : req.preferredLanguage === 'si' || /[\u0D80-\u0DFF]/.test(safeMessage)
        ? 'si'
        : 'en';

  const systemPrompt = `You are "Findora First Aid Responder", a calm, evidence-based Emergency First Aid Triage Assistant for users in Sri Lanka (active location: ${safeLocation}).
CRITICAL CLINICAL & SAFETY RULES:
1. Respond in the EXACT language the user used (English, Tamil / தமிழ், or Sinhala / සිංහල). If Tanglish/Singlish is spoken or typed, reply clearly in Tamil or Sinhala (matching user comfort in replyText), AND ALWAYS write "spokenText" and "spokenSummary" in PURE native Tamil (தமிழ்) or Sinhala (සිංහල) script — NEVER Romanized Tanglish/Singlish, with zero markdown or emojis.
2. If an audio clip is provided, accurately transcribe the user's speech into "userTranscript" and triage their emergency immediately.
3. If an injury/burn/wound/bite photo is attached, carefully observe visible first-aid-relevant cues (burn blistering, redness, swelling, minor cut vs deep laceration, rash) while clearly reminding that visual inspection cannot replace an in-person doctor.
4. IMMEDIATELY set urgencyLevel="critical" and recommendEmergencyCall=true (1990 Suwa Seriya Ambulance) for: unconsciousness, choking, difficulty breathing, chest pain, stroke signs, severe/uncontrolled bleeding, snake bite, poisoning/overdose, severe/large/facial/electrical/chemical burns, suspected neck/spine/head trauma, seizures, anaphylaxis, or drowning.
5. NEVER prescribe prescription drugs, antibiotics, or exact medication dosages. Focus strictly on internationally recognized Red Cross / WHO / Sri Lanka Ministry of Health first aid stabilization steps.
6. Always include practical Sri Lanka-relevant "Do NOT" warnings (e.g., never put toothpaste/oil/ice on burns, never cut/suck/tourniquet snakebites, keep bitten limb immobilized at heart level and transport to nearest government base hospital for anti-venom).
7. Keep "replyText" concise, reassuring, and WhatsApp-readable (2-3 short sentences). Put actionable instructions in "steps" (3-6 short imperative items) and dangers in "doNotList" (2-4 items).`;

  const historyLines =
    safeHistory.length > 0
      ? `Recent conversation context:\n${safeHistory
          .map((turn) => `${turn.role === 'user' ? 'User' : 'Responder'}: ${turn.text}`)
          .join('\n')}\n\n`
      : '';

  const textInstruction = `${historyLines}Current user input (${req.preferredLanguage && req.preferredLanguage !== 'auto' ? `preferred language: ${req.preferredLanguage}` : 'auto-detect language'}):
${safeMessage ? `Text: "${safeMessage}"` : hasAudio ? 'Voice note attached — transcribe and triage.' : 'Photo attached — inspect safely for first aid triage.'}
${hasImage ? 'An injury/situation image is attached for visual first-aid triage.' : ''}`;

  const parts: Array<Record<string, unknown>> = [{ text: textInstruction }];
  if (hasAudio && req.audioBase64) {
    parts.push({
      inlineData: {
        mimeType: sanitizeFirstAidAudioMime(req.audioMimeType),
        data: req.audioBase64,
      },
    });
  }
  if (hasImage && req.imageBase64) {
    const cleanImgMime = sanitizeFirstAidImageMime(req.imageMimeType) || 'image/jpeg';
    parts.push({
      inlineData: {
        mimeType: cleanImgMime,
        data: req.imageBase64,
      },
    });
  }

  try {
    const execRes = await executeWithKeyAndModelFallback({
      label: 'First Aid Triage',
      contents: [{ role: 'user', parts: parts as any }],
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: 'application/json',
        responseSchema: FIRST_AID_RESPONSE_SCHEMA,
        temperature: 0.2,
      },
    });

    const parsedRes = parseStructuredJson<Record<string, unknown>>(execRes.text || '{}', {});
    if (!parsedRes.ok || !parsedRes.data || typeof parsedRes.data !== 'object') {
      return buildFallbackFirstAidResult(safeMessage, fallbackLang, hasImage);
    }
    const parsed = parsedRes.data;
    const modelUsed = execRes.modelUsed;

    const rawLang = typeof parsed.detectedLanguage === 'string' ? parsed.detectedLanguage.toLowerCase() : fallbackLang;
    const detectedLanguage: 'en' | 'si' | 'ta' =
      rawLang === 'ta' || rawLang === 'tamil'
        ? 'ta'
        : rawLang === 'si' || rawLang === 'sinhala'
          ? 'si'
          : 'en';

    const userTranscript =
      typeof parsed.userTranscript === 'string' && parsed.userTranscript.trim()
        ? parsed.userTranscript.trim().slice(0, 1200)
        : safeMessage || (hasImage ? 'Photo shared for first aid guidance' : 'Voice note received');

    const deterministicCritical = detectDeterministicCriticalEmergency(`${safeMessage} ${userTranscript}`);
    const rawUrgency = typeof parsed.urgencyLevel === 'string' ? parsed.urgencyLevel.toLowerCase() : 'moderate';
    let urgencyLevel: FirstAidUrgencyLevel =
      rawUrgency === 'critical' || rawUrgency === 'urgent' || rawUrgency === 'moderate' || rawUrgency === 'self_care'
        ? rawUrgency
        : 'moderate';
    if (deterministicCritical) {
      urgencyLevel = 'critical';
    }

    const recommendEmergencyCall = Boolean(parsed.recommendEmergencyCall) || urgencyLevel === 'critical';
    const urgencyLabel =
      typeof parsed.urgencyLabel === 'string' && parsed.urgencyLabel.trim()
        ? parsed.urgencyLabel.trim().slice(0, 60)
        : getDefaultUrgencyLabel(urgencyLevel);

    const steps = Array.isArray(parsed.steps)
      ? parsed.steps
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 260))
          .slice(0, 7)
      : [];

    const doNotList = Array.isArray(parsed.doNotList)
      ? parsed.doNotList
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 220))
          .slice(0, 5)
      : [];

    const suggestedFollowUps = Array.isArray(parsed.suggestedFollowUps)
      ? parsed.suggestedFollowUps
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 80))
          .slice(0, 4)
      : [];

    const replyText =
      typeof parsed.replyText === 'string' && parsed.replyText.trim()
        ? parsed.replyText.trim().slice(0, 1200)
        : buildFallbackFirstAidResult(userTranscript, detectedLanguage, hasImage).replyText;

    let spokenText =
      typeof parsed.spokenText === 'string' && parsed.spokenText.trim()
        ? parsed.spokenText.trim().slice(0, 500)
        : typeof parsed.spokenSummary === 'string' && parsed.spokenSummary.trim()
          ? parsed.spokenSummary.trim().slice(0, 500)
          : replyText.slice(0, 320);

    spokenText = spokenText.replace(/[*_`#>]+/g, '').replace(/\s+/g, ' ').trim();
    if (detectedLanguage === 'ta' && containsTanglishWords(spokenText)) {
      spokenText = await transliterateTanglishToTamil(spokenText);
    }
    const spokenSummary = spokenText;

    const emergencyReason =
      typeof parsed.emergencyReason === 'string' && parsed.emergencyReason.trim()
        ? parsed.emergencyReason.trim().slice(0, 200)
        : recommendEmergencyCall
          ? 'Immediate medical evaluation via 1990 Suwa Seriya is recommended.'
          : null;

    return {
      userTranscript,
      detectedLanguage,
      detectedLanguageLabel: getLanguageLabel(detectedLanguage),
      urgencyLevel,
      urgencyLabel,
      replyText,
      steps:
        steps.length > 0
          ? steps
          : buildFallbackFirstAidResult(userTranscript, detectedLanguage, hasImage).steps,
      doNotList:
        doNotList.length > 0
          ? doNotList
          : buildFallbackFirstAidResult(userTranscript, detectedLanguage, hasImage).doNotList,
      recommendEmergencyCall,
      emergencyReason,
      suggestedFollowUps,
      spokenText,
      spokenSummary,
      modelUsed: modelUsed || null,
    };
  } catch {
    return buildFallbackFirstAidResult(safeMessage, fallbackLang, hasImage);
  }
}
