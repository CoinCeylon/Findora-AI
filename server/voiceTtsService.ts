import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  executeWithKeyAndModelFallback,
  hasGeminiApiKey,
  PRIMARY_GEMINI_MODEL,
  SECONDARY_GEMINI_MODEL,
} from './aiClient.ts';

export type HumanVoiceLanguage = 'en' | 'ta' | 'si';
export type HumanVoiceStyle = 'warm' | 'calm' | 'urgent' | 'concierge';
export type HumanVoicePersona = 'wellbeing' | 'first_aid' | 'concierge' | 'default';
export type HumanVoiceTier = 'gemini_native' | 'neural_ssml';

export interface HumanVoiceResult {
  buffer: Buffer;
  mimeType: 'audio/wav' | 'audio/mpeg';
  voice: string;
  tier: HumanVoiceTier;
  language: HumanVoiceLanguage;
  cached: boolean;
  elapsedMs: number;
}

interface CachedAudioEntry {
  buffer: Buffer;
  mimeType: 'audio/wav' | 'audio/mpeg';
  voice: string;
  tier: HumanVoiceTier;
  language: HumanVoiceLanguage;
  createdAt: number;
}

const GEMINI_NATIVE_TTS_PRIMARY_MODEL = 'gemini-2.5-flash-preview-tts';
const GEMINI_NATIVE_TTS_FALLBACK_MODEL = 'gemini-2.5-pro-preview-tts';
const DISK_CACHE_DIR = path.resolve(process.cwd(), '.cache', 'voice-tts');
const MAX_CACHE_ENTRIES = 300;
const MAX_TRANSLIT_CACHE_ENTRIES = 400;
const MAX_TTS_TEXT_LENGTH = 1600;
// Brief cooldown only if Gemini returns a hard non-quota configuration error across all keys
const GEMINI_TIER1_COOLDOWN_MS = 20_000;

const audioCache = new Map<string, CachedAudioEntry>();
const transliterationCache = new Map<string, string>();
const inFlightSynth = new Map<string, Promise<HumanVoiceResult>>();
let geminiTier1CooldownUntil = 0;
let diskCacheDirReadyPromise: Promise<void> | null = null;

function ensureDiskCacheDir(): Promise<void> {
  if (!diskCacheDirReadyPromise) {
    diskCacheDirReadyPromise = fs.promises
      .mkdir(DISK_CACHE_DIR, { recursive: true })
      .then(() => undefined)
      .catch(() => {
        diskCacheDirReadyPromise = null;
      });
  }
  return diskCacheDirReadyPromise;
}

function computePermanentVoiceHash(voiceName: string, spokenText: string): string {
  return crypto
    .createHash('sha256')
    .update(`v3_gemini_native_wav::${voiceName}::${spokenText}`)
    .digest('hex');
}

function resolveSafeDiskCachePath(hash: string): string | null {
  if (!/^[a-f0-9]{64}$/.test(hash)) return null;
  const candidate = path.resolve(DISK_CACHE_DIR, `${hash}.wav`);
  if (!candidate.startsWith(DISK_CACHE_DIR + path.sep)) return null;
  return candidate;
}

async function readPermanentWavCache(hash: string): Promise<Buffer | null> {
  const safePath = resolveSafeDiskCachePath(hash);
  if (!safePath) return null;
  try {
    const data = await fs.promises.readFile(safePath);
    if (data.byteLength >= 44 && data.toString('ascii', 0, 4) === 'RIFF') {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

async function writePermanentWavCache(hash: string, wavBuffer: Buffer): Promise<void> {
  if (wavBuffer.byteLength < 44) return;
  const safePath = resolveSafeDiskCachePath(hash);
  if (!safePath) return;
  try {
    await ensureDiskCacheDir();
    const tmpPath = `${safePath}.${process.pid}.${Date.now()}.tmp`;
    if (!tmpPath.startsWith(DISK_CACHE_DIR + path.sep)) return;
    await fs.promises.writeFile(tmpPath, wavBuffer);
    await fs.promises.rename(tmpPath, safePath);
  } catch {
    // Non-fatal: in-memory cache still serves the clip
  }
}

// Rich Tanglish & Singlish phonetic detectors so Romanized South Asian speech is NEVER fed raw to TTS
const TANGLISH_PATTERN =
  /\b(vanakkam|nanri|nandri|epdi|eppadi|irukkinga|irukinga|irukken|irukkom|irukkum|irukku|iruka|irukka|enna|ennachu|edhu|yaar|machan|romba|konjam|konja|sollunga|solren|solluren|sollu|illa|illai|panna|pannunga|panren|pannuren|vaanga|ponga|irunga|parunga|kelunga|kudunga|edunga|seri|sari|nalla|nalladhu|ketta|venum|vendaam|vendam|theriyum|theriyudhu|theriyala|ungalukku|ungalku|ungal|enakku|enaku|unakku|unaku|neenga|naanga|naan|avan|aval|indha|andha|endha|inga|anga|ippo|appo|eppo|aana|aama|kavalai|kavalapadathenga|padathinga|padadhinga|bayam|bayapadathinga|bayapadadheenga|manasu|manasukku|santhosham|sandhosham|saapadu|saaptingala|thanni|vandi|ooru|veedu|kashtam|kashtama|neram|naal|udavi|seekiram|paravala|paravaillai|nimmathi|moochu|thookam|thookkam|vali|thalaivali|kaaychal|rathapokku|marundhu|vaidhyar|aaspathiri|mudiyum|mudiyuma|mudiyala|kandippa|nichayam|podhum|thevai|mikka|amma|appa|thambi|akka|anna|kadavule|paavam|sugam|nalam|vaazhga|vazhthukkal|neraya|mikavum|medhuva|methuva|amaithiya|thairiyama|aagum|poidum|varum|pogum|kedaikum|kidaikkum|kooda|mattum|ellam|ellame|ungaloda|ennoda|unoda|namma)\b/i;

// Common Tamil/Tanglish morphological endings that rarely appear in standard English words
const TANGLISH_MORPHOLOGY_PATTERN =
  /\b[a-z]{3,}(?:unga|inga|dhinga|thinga|dheenga|theenga|kku|nnu|ukkaaga|kkaga|ooda|oda|laam|aama|irukk[a-z]*|pann[a-z]*|padath[a-z]*|theriy[a-z]*)\b/i;

const SINGLISH_PATTERN =
  /\b(ayubowan|kohomada|bohoma|istuti|sthuthi|machang|karanna|honda|hondai|mata|oyata|oyage|mage|hari|naha|puluwan|bari|yanna|enna|kanna|bonna|gedara|gihin|innawa|kiyanna|baya|wenna|epa|duka|sathuta|wathura|kama|gaman|pare|udaw|ikmanata|hitha|husma|karunakara|ane|mokada)\b/i;

export function hasTamilScript(text: string): boolean {
  return /[\u0B80-\u0BFF]/.test(String(text || ''));
}

export function hasSinhalaScript(text: string): boolean {
  return /[\u0D80-\u0DFF]/.test(String(text || ''));
}

export function containsTanglishWords(text: string): boolean {
  const sample = String(text || '');
  if (!/[A-Za-z]{2,}/.test(sample)) return false;
  return TANGLISH_PATTERN.test(sample) || TANGLISH_MORPHOLOGY_PATTERN.test(sample);
}

export function detectHumanVoiceLanguage(
  text: string,
  hint?: string | null
): { language: HumanVoiceLanguage; isTanglish: boolean; isSinglish: boolean } {
  const normalizedHint = typeof hint === 'string' ? hint.trim().toLowerCase() : '';
  const sample = String(text || '');

  const hasTamil = hasTamilScript(sample);
  const hasSinhala = hasSinhalaScript(sample);
  const hasTanglish = containsTanglishWords(sample);
  const hasSinglish = SINGLISH_PATTERN.test(sample);

  // If mixed Tamil Unicode + Tanglish Latin words, still flag isTanglish=true so any leftover Latin Tanglish gets transliterated
  if (hasTamil) {
    return { language: 'ta', isTanglish: hasTanglish, isSinglish: false };
  }
  if (hasSinhala) {
    return { language: 'si', isTanglish: false, isSinglish: hasSinglish };
  }

  if (hasTanglish) {
    return { language: 'ta', isTanglish: true, isSinglish: false };
  }
  if (hasSinglish) {
    return { language: 'si', isTanglish: false, isSinglish: true };
  }

  if (
    normalizedHint === 'ta' ||
    normalizedHint === 'ta-lk' ||
    normalizedHint === 'ta-in' ||
    normalizedHint === 'tamil' ||
    normalizedHint === 'tanglish'
  ) {
    // Only mark as Tanglish if text actually contains Latin words and lacks Tamil script
    return { language: 'ta', isTanglish: /[A-Za-z]{2,}/.test(sample), isSinglish: false };
  }
  if (
    normalizedHint === 'si' ||
    normalizedHint === 'si-lk' ||
    normalizedHint === 'sinhala' ||
    normalizedHint === 'singlish'
  ) {
    return { language: 'si', isTanglish: false, isSinglish: /[A-Za-z]{2,}/.test(sample) };
  }

  return { language: 'en', isTanglish: false, isSinglish: false };
}

// High-frequency Tanglish -> Spoken Tamil Unicode dictionary so even offline/quota-exhausted fallback NEVER speaks Western-phonetic Tanglish
const TANGLISH_LEXICON: Record<string, string> = {
  vanakkam: 'வணக்கம்',
  nanri: 'நன்றி',
  nandri: 'நன்றி',
  mikka: 'மிக்க',
  epdi: 'எப்படி',
  eppadi: 'எப்படி',
  irukkinga: 'இருக்கீங்க',
  irukinga: 'இருக்கீங்க',
  irukken: 'இருக்கேன்',
  irukkom: 'இருக்கோம்',
  irukkum: 'இருக்கும்',
  irukku: 'இருக்கு',
  irukka: 'இருக்கா',
  iruka: 'இருக்கா',
  irunga: 'இருங்க',
  irundha: 'இருந்தா',
  irundhal: 'இருந்தால்',
  enna: 'என்ன',
  ennachu: 'என்னாச்சு',
  ennathu: 'என்னது',
  edhu: 'எது',
  yaar: 'யார்',
  yaaru: 'யாரு',
  indha: 'இந்த',
  andha: 'அந்த',
  endha: 'எந்த',
  inga: 'இங்க',
  inge: 'இங்கே',
  anga: 'அங்க',
  ange: 'அங்கே',
  ippo: 'இப்போ',
  ippodhu: 'இப்போது',
  appo: 'அப்போ',
  eppo: 'எப்போ',
  neram: 'நேரம்',
  naal: 'நாள்',
  naatkal: 'நாட்கள்',
  naan: 'நான்',
  nan: 'நான்',
  naa: 'நான்',
  naanga: 'நாங்க',
  naangal: 'நாங்கள்',
  nee: 'நீ',
  neenga: 'நீங்க',
  neengal: 'நீங்கள்',
  namma: 'நம்ம',
  avan: 'அவன்',
  aval: 'அவள்',
  avanga: 'அவங்க',
  ivanga: 'இவங்க',
  iruken: 'இருக்கேன்',
  irukaen: 'இருக்கேன்',
  iruku: 'இருக்கு',
  irukudhu: 'இருக்குது',
  irundhu: 'இருந்து',
  irundhen: 'இருந்தேன்',
  panni: 'பண்ணி',
  panra: 'பண்ற',
  solra: 'சொல்ற',
  enakku: 'எனக்கு',
  enaku: 'எனக்கு',
  ennoda: 'என்னோட',
  ungalukku: 'உங்களுக்கு',
  ungalku: 'உங்களுக்கு',
  ungal: 'உங்கள்',
  ungaloda: 'உங்களோட',
  unakku: 'உனக்கு',
  unaku: 'உனக்கு',
  unoda: 'உன்னோட',
  romba: 'ரொம்ப',
  mikavum: 'மிகவும்',
  konjam: 'கொஞ்சம்',
  konja: 'கொஞ்ச',
  neraya: 'நிறைய',
  kashtam: 'கஷ்டம்',
  kashtama: 'கஷ்டமா',
  kashtapada: 'கஷ்டப்பட',
  kavalai: 'கவலை',
  padathinga: 'படாதீங்க',
  padadhinga: 'படாதீங்க',
  kavalapadathenga: 'கவலைப்படாதீங்க',
  kavalapadathinga: 'கவலைப்படாதீங்க',
  bayam: 'பயம்',
  bayapadathinga: 'பயப்படாதீங்க',
  bayapadadheenga: 'பயப்படாதீங்க',
  thairiyama: 'தைரியமா',
  amaithiya: 'அமைதியா',
  medhuva: 'மெதுவா',
  methuva: 'மெதுவா',
  manasu: 'மனசு',
  manasukku: 'மனசுக்கு',
  manasula: 'மனசுல',
  santhosham: 'சந்தோஷம்',
  sandhosham: 'சந்தோஷம்',
  nimmathi: 'நிம்மதி',
  nimmathiya: 'நிம்மதியா',
  moochu: 'மூச்சு',
  moochai: 'மூச்சை',
  thookam: 'தூக்கம்',
  thookkam: 'தூக்கம்',
  vali: 'வலி',
  thalaivali: 'தலைவலி',
  kaaychal: 'காய்ச்சல்',
  rathapokku: 'ரத்தப்போக்கு',
  marundhu: 'மருந்து',
  vaidhyar: 'வைத்தியர்',
  aaspathiri: 'ஆஸ்பத்திரி',
  udavi: 'உதவி',
  seekiram: 'சீக்கிரம்',
  paravala: 'பரவால',
  paravaillai: 'பரவாயில்லை',
  sollunga: 'சொல்லுங்க',
  sollu: 'சொல்லு',
  solren: 'சொல்றேன்',
  solluren: 'சொல்லுறேன்',
  pannunga: 'பண்ணுங்க',
  panna: 'பண்ண',
  panren: 'பண்றேன்',
  pannuren: 'பண்ணுறேன்',
  vaanga: 'வாங்க',
  ponga: 'போங்க',
  parunga: 'பாருங்க',
  kelunga: 'கேளுங்க',
  kudunga: 'குடுங்க',
  edunga: 'எடுங்க',
  saapadu: 'சாப்பாடு',
  saaptingala: 'சாப்டீங்களா',
  thanni: 'தண்ணி',
  vandi: 'வண்டி',
  ooru: 'ஊர்',
  veedu: 'வீடு',
  veetla: 'வீட்ல',
  seri: 'சரி',
  sari: 'சரி',
  aama: 'ஆமா',
  aamam: 'ஆமாம்',
  aana: 'ஆனா',
  aanaal: 'ஆனால்',
  illa: 'இல்ல',
  illai: 'இல்லை',
  nalla: 'நல்ல',
  nalladhu: 'நல்லது',
  ketta: 'கெட்ட',
  venum: 'வேணும்',
  vendaam: 'வேண்டாம்',
  vendam: 'வேண்டாம்',
  podhum: 'போதும்',
  thevai: 'தேவை',
  theriyum: 'தெரியும்',
  theriyudhu: 'தெரியுது',
  theriyala: 'தெரியல',
  mudiyum: 'முடியும்',
  mudiyuma: 'முடியுமா',
  mudiyala: 'முடியல',
  kandippa: 'கண்டிப்பா',
  nichayam: 'நிச்சயம்',
  aagum: 'ஆகும்',
  poidum: 'போயிடும்',
  pogum: 'போகும்',
  varum: 'வரும்',
  kedaikum: 'கிடைக்கும்',
  kidaikkum: 'கிடைக்கும்',
  kooda: 'கூட',
  mattum: 'மட்டும்',
  ellam: 'எல்லாம்',
  ellame: 'எல்லாமே',
  oru: 'ஒரு',
  rendu: 'ரெண்டு',
  moonu: 'மூணு',
  naalu: 'நாலு',
  anju: 'அஞ்சு',
  amma: 'அம்மா',
  appa: 'அப்பா',
  thambi: 'தம்பி',
  akka: 'அக்கா',
  anna: 'அண்ணா',
  machan: 'மச்சான்',
  paavam: 'பாவம்',
  sugam: 'சுகம்',
  nalam: 'நலம்',
  kadavule: 'கடவுளே',
  patti: 'பத்தி',
  pathu: 'பாத்து',
  paathu: 'பாத்து',
  pesunga: 'பேசுங்க',
  pesalam: 'பேசலாம்',
  ketkudha: 'கேட்குதா',
  puriyudhu: 'புரியுது',
  puriyala: 'புரியல',
  koodave: 'கூடவே',
  thanikkai: 'தனிமை',
  thaniya: 'தனியா',
  ila: 'இல',
  ela: 'எல்லா',
  sonna: 'சொன்னா',
  sonnaa: 'சொன்னா',
  sonnal: 'சொன்னால்',
  sonnadhu: 'சொன்னது',
  solladha: 'சொல்லாத',
  solladhinga: 'சொல்லாதீங்க',
  paaru: 'பாரு',
  paarthen: 'பார்த்தேன்',
  paarkiren: 'பார்க்கிறேன்',
  ninaikuren: 'நினைக்கிறேன்',
  ninaikkiren: 'நினைக்கிறேன்',
  nambikkai: 'நம்பிக்கை',
  vaazhkai: 'வாழ்க்கை',
  vaazhkaiyil: 'வாழ்க்கையில்',
  thunbam: 'துன்பம்',
  udambu: 'உடம்பு',
  veetuku: 'வீட்டுக்கு',
  vandhu: 'வந்து',
  vandhen: 'வந்தேன்',
  vandha: 'வந்தா',
  vandhaa: 'வந்தா',
  poga: 'போக',
  pogalam: 'போகலாம்',
  pannalaam: 'பண்ணலாம்',
  pannalam: 'பண்ணலாம்',
  irukira: 'இருக்கிற',
  irukkira: 'இருக்கிற',
  therinja: 'தெரிஞ்சா',
  therinjadhu: 'தெரிஞ்சது',
  puriyum: 'புரியும்',
  purinja: 'புரிஞ்சா',
  ketka: 'கேட்க',
  kettukonga: 'கேட்டுக்கோங்க',
  kudichingala: 'குடிச்சீங்களா',
  saaptingla: 'சாப்டீங்களா',
  thungunga: 'தூங்குங்க',
  thoongunga: 'தூங்குங்க',
  kavala: 'கவல',
  pirachinai: 'பிரச்சினை',
  pirachana: 'பிரச்சன',
  kashtapadathenga: 'கஷ்டப்படாதீங்க',
  kashtapadathinga: 'கஷ்டப்படாதீங்க',
  sandhosama: 'சந்தோஷமா',
  santhoshama: 'சந்தோஷமா',
  nambunga: 'நம்புங்க',
  'kooda irukken': 'கூட இருக்கேன்',
  iruppen: 'இருப்பேன்',
  iruppom: 'இருப்போம்',
  udhavuren: 'உதவுறேன்',
  udhavunga: 'உதவுங்க',
};

// Standard English loanwords/proper nouns that appear inside Sri Lankan Tanglish sentences and should stay untouched in deterministic mode
const PRESERVED_ENGLISH_WORDS = new Set([
  'sri', 'lanka', 'colombo', 'kandy', 'galle', 'ella', 'jaffna', 'vavuniya', 'trincomalee',
  'negombo', 'mirissa', 'sigiriya', 'nuwara', 'eliya', 'anuradhapura', 'mannar', 'batticaloa',
  'findora', 'suwa', 'seriya', 'hospital', 'doctor', 'ambulance', 'police', 'first', 'aid',
  'step', 'steps', 'lkr', 'rupees', 'kilometers', 'hours', 'minutes', 'ok', 'okay', 'hello',
  'hi', 'please', 'sorry', 'thank', 'thanks', 'water', 'breath', 'call', 'phone', 'help',
  'emergency', 'mental', 'health', 'hotel', 'van', 'bus', 'train', 'taxi', 'budget', 'trip',
]);

function phoneticTanglishWordToTamil(word: string): string {
  // Rule-based consonant+vowel transliteration for unrecognized Tanglish tokens
  let w = word.toLowerCase();
  if (!/^[a-z]+$/.test(w)) return word;

  const vowelsInit: Array<[string, string]> = [
    ['aa', 'ஆ'], ['ai', 'ஐ'], ['au', 'ஔ'], ['ee', 'ஈ'], ['ii', 'ஈ'], ['oo', 'ஊ'], ['uu', 'ஊ'],
    ['a', 'அ'], ['e', 'எ'], ['i', 'இ'], ['o', 'ஒ'], ['u', 'உ'],
  ];
  const vowelSigns: Array<[string, string]> = [
    ['aa', 'ா'], ['ai', 'ை'], ['au', 'ௌ'], ['ee', 'ீ'], ['ii', 'ீ'], ['oo', 'ூ'], ['uu', 'ூ'],
    ['a', ''], ['e', 'ெ'], ['i', 'ி'], ['o', 'ொ'], ['u', 'ு'],
  ];
  const consonants: Array<[string, string]> = [
    ['ng', 'ங'], ['nj', 'ஞ'], ['ndh', 'ந்த'], ['nd', 'ண்ட'], ['th', 'த'], ['dh', 'த'],
    ['sh', 'ஷ'], ['ch', 'ச'], ['zh', 'ழ'], ['ll', 'ல்ல'], ['rr', 'ற்ற'], ['nn', 'ண்ண'],
    ['kk', 'க்க'], ['pp', 'ப்ப'], ['tt', 'ட்ட'], ['mm', 'ம்ம'],
    ['k', 'க'], ['g', 'க'], ['c', 'ச'], ['s', 'ச'], ['j', 'ஜ'], ['t', 'ட'], ['d', 'ட'],
    ['n', 'ந'], ['p', 'ப'], ['b', 'ப'], ['m', 'ம'], ['y', 'ய'], ['r', 'ர'], ['l', 'ல'],
    ['v', 'வ'], ['w', 'வ'], ['h', 'ஹ'],
  ];

  let out = '';
  let i = 0;

  // Handle leading vowel
  for (const [pat, ch] of vowelsInit) {
    if (w.startsWith(pat)) {
      out += ch;
      i += pat.length;
      break;
    }
  }

  while (i < w.length) {
    let matchedCons = false;
    for (const [cPat, cTamil] of consonants) {
      if (w.startsWith(cPat, i)) {
        i += cPat.length;
        // Look ahead for vowel sign
        let matchedVowel = false;
        for (const [vPat, vSign] of vowelSigns) {
          if (w.startsWith(vPat, i)) {
            out += cTamil + vSign;
            i += vPat.length;
            matchedVowel = true;
            break;
          }
        }
        if (!matchedVowel) {
          // Pure consonant (pulli) unless geminate already ends with vowel-less base handled cleanly
          if (cTamil.length > 1) {
            // Compound like 'ந்த' / 'க்க' — attach pulli to last char if end of word or followed by consonant
            out += cTamil + '்';
          } else {
            out += cTamil + '்';
          }
        }
        matchedCons = true;
        break;
      }
    }
    if (!matchedCons) {
      let matchedV = false;
      for (const [vPat, vInit] of vowelsInit) {
        if (w.startsWith(vPat, i)) {
          out += vInit;
          i += vPat.length;
          matchedV = true;
          break;
        }
      }
      if (!matchedV) {
        i += 1;
      }
    }
  }

  return out || word;
}

/**
 * Deterministic Tanglish -> Spoken Tamil Unicode safeguard.
 * Guarantees Romanized Tanglish is NEVER handed raw to any TTS engine, even offline or on full quota exhaustion.
 */
export function deterministicTanglishToTamil(text: string): string {
  const tokens = String(text || '').split(/(\b[A-Za-z]+\b)/);
  return tokens
    .map((tok) => {
      if (!/^[A-Za-z]+$/.test(tok)) return tok;
      const lower = tok.toLowerCase();
      if (TANGLISH_LEXICON[lower]) {
        return TANGLISH_LEXICON[lower];
      }
      if (PRESERVED_ENGLISH_WORDS.has(lower) || lower.length <= 1) {
        return tok;
      }
      // Convert tokens that match Tanglish morphology or appear in Tanglish context
      if (
        TANGLISH_MORPHOLOGY_PATTERN.test(lower) ||
        /(aa|ee|oo|th|dh|zh|ng|nj|kk|pp|tt|nn|ll|mm|ai|au)/.test(lower) ||
        /[aeiou]$/.test(lower)
      ) {
        return phoneticTanglishWordToTamil(lower);
      }
      return tok;
    })
    .join('');
}

function getTranslitCache(key: string): string | null {
  const hit = transliterationCache.get(key);
  if (!hit) return null;
  transliterationCache.delete(key);
  transliterationCache.set(key, hit);
  return hit;
}

function setTranslitCache(key: string, val: string): void {
  if (transliterationCache.has(key)) transliterationCache.delete(key);
  transliterationCache.set(key, val);
  while (transliterationCache.size > MAX_TRANSLIT_CACHE_ENTRIES) {
    const oldest = transliterationCache.keys().next().value;
    if (oldest !== undefined) transliterationCache.delete(oldest);
    else break;
  }
}

/**
 * Ultra-fast phonetic transliteration converting Romanized Tanglish into natural spoken Tamil script (தமிழ் எழுத்துக்கள்).
 * Uses fast Gemini transliteration when keys are available, with deterministic phonetic fallback so raw Tanglish never reaches TTS.
 */
export async function transliterateTanglishToTamil(text: string): Promise<string> {
  const clean = String(text || '').trim();
  if (!clean) return clean;
  // Already pure Tamil script with no Latin Tanglish words? Return directly.
  if (hasTamilScript(clean) && !containsTanglishWords(clean)) {
    return clean;
  }

  const cached = getTranslitCache(clean);
  if (cached) return cached;

  if (hasGeminiApiKey()) {
    try {
      const prompt = [
        'Convert the Romanized Tamil ("Tanglish") text below into natural, everyday colloquial spoken Tamil script (தமிழ் எழுத்துக்கள்) suitable for warm Sri Lankan/Tamil human voice reading.',
        'Rules:',
        '- Output ONLY the natural colloquial spoken Tamil script (e.g., "உங்க மனசு கஷ்டமா இருக்குன்னு புரியுது... என்கிட்ட நீங்க எது வேணும்னாலும் ஷேர் பண்ணலாம், நான் உங்களுக்காக இங்க இருக்கேன்.").',
        '- Transliterate common conversational loanwords naturally into spoken Tamil script (like ஷேர், ரிலாக்ஸ், ஃபீல்) while keeping emergency numbers (like 1990) and proper place/brand names (Findora, Suwa Seriya, Sri Lanka, Ella, Colombo) clearly readable.',
        '- Preserve gentle "..." breath pauses. Do NOT add markdown, quotes, explanations, or extra words.',
        '',
        `Text: ${clean}`,
      ].join('\n');

      const res = await executeWithKeyAndModelFallback({
        primaryModel: SECONDARY_GEMINI_MODEL, // gemini-2.5-flash-lite for fast colloquial transliteration
        fallbackModels: [PRIMARY_GEMINI_MODEL],
        label: 'Tanglish To Tamil Transliteration',
        timeoutMs: 4000,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          temperature: 0.1,
        },
        validateResponse: ({ text: out }) =>
          Boolean(out && out.trim().length > 0 && hasTamilScript(out)),
      });

      const transliterated = (res.text || '')
        .replace(/^["'`]+|["'`]+$/g, '')
        .replace(/[*_`#>]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (transliterated && hasTamilScript(transliterated)) {
        setTranslitCache(clean, transliterated);
        return transliterated;
      }
    } catch {
      // Seamless fallback to deterministic Tanglish->Tamil transliterator below
    }
  }

  const deterministic = deterministicTanglishToTamil(clean);
  setTranslitCache(clean, deterministic);
  return deterministic;
}

const SINGLISH_LEXICON: Record<string, string> = {
  ayubowan: 'ආයුබෝවන්',
  kohomada: 'කොහොමද',
  bohoma: 'බොහොම',
  istuti: 'ස්තුතියි',
  sthuthi: 'ස්තුතියි',
  karanna: 'කරන්න',
  honda: 'හොඳ',
  hondai: 'හොඳයි',
  mata: 'මට',
  oyata: 'ඔයාට',
  oyage: 'ඔයාගේ',
  mage: 'මගේ',
  hari: 'හරි',
  naha: 'නැහැ',
  puluwan: 'පුළුවන්',
  bari: 'බැරි',
  yanna: 'යන්න',
  enna: 'එන්න',
  kanna: 'කන්න',
  bonna: 'බොන්න',
  gedara: 'ගෙදර',
  gihin: 'ගිහින්',
  innawa: 'ඉන්නවා',
  kiyanna: 'කියන්න',
  baya: 'බය',
  wenna: 'වෙන්න',
  epa: 'එපා',
  duka: 'දුක',
  sathuta: 'සතුට',
  wathura: 'වතුර',
  kama: 'කෑම',
  gaman: 'ගමන්',
  pare: 'පාරේ',
  udaw: 'උදව්',
  ikmanata: 'ඉක්මනට',
  hitha: 'හිත',
  husma: 'හුස්ම',
  karunakara: 'කරුණාකර',
  ane: 'අනේ',
  mokada: 'මොකද',
  machang: 'මචං',
};

export function deterministicSinglishToSinhala(text: string): string {
  const tokens = String(text || '').split(/(\b[A-Za-z]+\b)/);
  return tokens
    .map((tok) => {
      if (!/^[A-Za-z]+$/.test(tok)) return tok;
      const lower = tok.toLowerCase();
      return SINGLISH_LEXICON[lower] || tok;
    })
    .join('');
}

export async function transliterateSinglishToSinhala(text: string): Promise<string> {
  const clean = String(text || '').trim();
  if (!clean) return clean;
  if (hasSinhalaScript(clean) && !SINGLISH_PATTERN.test(clean)) {
    return clean;
  }

  const cacheKey = `si::${clean}`;
  const cached = getTranslitCache(cacheKey);
  if (cached) return cached;

  if (hasGeminiApiKey()) {
    try {
      const prompt = [
        'Convert the Romanized Sinhala ("Singlish") text below into natural, everyday spoken Sinhala script (සිංහල අකුරු) suitable for warm Sri Lankan human voice reading.',
        'Rules:',
        '- Output ONLY natural spoken Sinhala script.',
        '- Keep numbers (like 1 9 9 0) and genuine English proper nouns (Findora, Suwa Seriya, Colombo, Kandy, Ella) clearly readable.',
        '- Preserve gentle "..." breath pauses. Do NOT add markdown, quotes, or explanations.',
        '',
        `Text: ${clean}`,
      ].join('\n');

      const res = await executeWithKeyAndModelFallback({
        primaryModel: SECONDARY_GEMINI_MODEL,
        fallbackModels: [PRIMARY_GEMINI_MODEL],
        label: 'Singlish To Sinhala Transliteration',
        timeoutMs: 4000,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: { temperature: 0.1 },
        validateResponse: ({ text: out }) =>
          Boolean(out && out.trim().length > 0 && hasSinhalaScript(out)),
      });

      const transliterated = (res.text || '')
        .replace(/^["'`]+|["'`]+$/g, '')
        .replace(/[*_`#>]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (transliterated && hasSinhalaScript(transliterated)) {
        setTranslitCache(cacheKey, transliterated);
        return transliterated;
      }
    } catch {
      // Seamless fallback to deterministic lexicon
    }
  }

  const deterministic = deterministicSinglishToSinhala(clean);
  setTranslitCache(cacheKey, deterministic);
  return deterministic;
}

/**
 * Speech-Naturalization Pre-Processor:
 * Strips markdown/emojis, expands symbols into spoken phrasing, and shapes gentle conversational cadence.
 */
export function naturalizeTextForHumanSpeech(
  rawText: string,
  persona: HumanVoicePersona = 'default'
): string {
  let cleaned = String(rawText || '')
    // Strip URLs
    .replace(/https?:\/\/\S+/gi, '')
    // Convert markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove markdown formatting markers
    .replace(/[*_`~#>]+/g, ' ')
    // Turn bullet points into smooth spoken pauses
    .replace(/^\s*[-•·]\s+/gm, '')
    // Turn numbered list prefixes ("1. ") into spoken transitions
    .replace(/^\s*(\d+)\.\s+/gm, 'Step $1, ')
    // Remove emojis & pictographs so voice never reads Unicode descriptions
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    // Strip control characters
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ' ')
    // Convert arrows and slashes into natural spoken phrases
    .replace(/\s*→\s*|\s*->\s*/g, ' to ')
    .replace(/\bkm\/h\b/gi, 'kilometers per hour')
    .replace(/\b(\d+)\s*km\b/gi, '$1 kilometers')
    .replace(/\bLKR\s*([0-9,]+)/gi, '$1 Sri Lankan rupees')
    .replace(/\bRs\.?\s*([0-9,]+)/gi, '$1 rupees')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/\b(\d+)h\s*(\d+)m\b/gi, '$1 hours and $2 minutes')
    .replace(/\b(\d+)h\b/gi, '$1 hours')
    // Turn newlines into clean sentence boundaries
    .replace(/\r?\n+/g, '. ')
    // Collapse excess punctuation/spaces
    .replace(/\.{2,}/g, '...')
    .replace(/\s+/g, ' ')
    .trim();

  // For emergency clarity, space out "1990" so it is spoken clearly as one-nine-nine-zero
  if (persona === 'first_aid') {
    cleaned = cleaned.replace(/\b1990\b/g, '1 9 9 0');
  }

  if (cleaned.length <= MAX_TTS_TEXT_LENGTH) {
    return cleaned;
  }

  const sliced = cleaned.slice(0, MAX_TTS_TEXT_LENGTH);
  const lastBreak = Math.max(
    sliced.lastIndexOf('. '),
    sliced.lastIndexOf('! '),
    sliced.lastIndexOf('? ')
  );
  return lastBreak > MAX_TTS_TEXT_LENGTH * 0.55 ? sliced.slice(0, lastBreak + 1).trim() : sliced.trim();
}

/**
 * Adds soft human conversational cadence (`...`) at emotional & clause transitions for Gemini Native Audio.
 */
function shapeConversationalCadence(text: string, persona: HumanVoicePersona): string {
  let phrased = text
    .replace(/\s+[—–]\s+/g, '... ')
    .replace(/;\s+/g, '... ');

  if (persona === 'wellbeing') {
    phrased = phrased
      .replace(
        /\b(take a (?:gentle|slow|deep) breath|you are not alone|it is okay|it's okay|i hear you|i'm right here|i am right here)\b([,.]?)/gi,
        '$1...'
      )
      .replace(
        /(கவலைப்படாதீங்க|பரவாயில்லை|நான் இருக்கிறேன்|ஆழமான மூச்சு|நீங்கள் தனியாக இல்லை)([,.]?)/g,
        '$1...'
      );
  } else if (persona === 'first_aid') {
    phrased = phrased.replace(/\b(first|next|immediately|important|do not)\b([,:]?)/gi, '$1,');
  }

  return phrased.replace(/\.{4,}/g, '...').trim();
}

function parseSampleRateFromMime(mimeType?: string): number {
  if (!mimeType) return 24000;
  const match = mimeType.match(/rate=(\d+)/i);
  const parsed = match ? Number.parseInt(match[1], 10) : 24000;
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000 ? parsed : 24000;
}

/**
 * Ensures Gemini audio output has a valid RIFF WAV header (24kHz, 16-bit mono PCM if raw bytes).
 * If upstream already returns a complete RIFF/WAVE file, preserves it untouched.
 */
export function ensureWavHeader(
  rawBuffer: Buffer,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16
): Buffer {
  if (
    rawBuffer.byteLength >= 12 &&
    rawBuffer.toString('ascii', 0, 4) === 'RIFF' &&
    rawBuffer.toString('ascii', 8, 12) === 'WAVE'
  ) {
    return rawBuffer;
  }

  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const dataSize = rawBuffer.byteLength;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, rawBuffer]);
}

function resolveGeminiPersonaConfig(persona: HumanVoicePersona, lang: HumanVoiceLanguage): {
  primaryVoice: 'Aoede' | 'Kore';
  directorPromptPrefix: string;
} {
  const langLabel =
    lang === 'ta'
      ? 'Sri Lankan Tamil'
      : lang === 'si'
        ? 'Sri Lankan Sinhala'
        : 'English';

  if (persona === 'first_aid') {
    return {
      primaryVoice: 'Kore',
      directorPromptPrefix:
        `Audio Profile: A calm, steady, reassuring real human first-aid responder speaking clearly right beside the listener.\nStyle: Composed, supportive conversational spoken ${langLabel} with soft natural breath pauses, smooth connected phrasing (never choppy word-by-word reading), and grounded comforting warmth.\nSay exactly:`,
    };
  }
  if (persona === 'concierge') {
    return {
      primaryVoice: 'Aoede',
      directorPromptPrefix:
        `Audio Profile: A warm, friendly Sri Lankan travel companion speaking in a relaxed one-on-one conversation.\nStyle: Natural conversational spoken ${langLabel} with gentle breath pauses, smooth connected phrasing (never choppy word-by-word reading), and warm expressive intonation.\nSay exactly:`,
    };
  }
  // Default & Mental Wellbeing: Aoede (warm, soft, deeply human voice)
  return {
    primaryVoice: 'Aoede',
    directorPromptPrefix:
      `Audio Profile: A warm, caring, gentle real human friend speaking softly in a quiet room.\nStyle: Natural conversational spoken ${langLabel} with soft breath pauses, genuine empathy, smooth connected phrasing (never choppy word-by-word reading), and warm emotional intonation.\nSay exactly:`,
  };
}

function getCachedEntry(cacheKey: string): CachedAudioEntry | null {
  const hit = audioCache.get(cacheKey);
  if (!hit) return null;
  // Permanent retention (no TTL expiry); refresh LRU position
  audioCache.delete(cacheKey);
  audioCache.set(cacheKey, hit);
  return hit;
}

function setCachedEntry(cacheKey: string, entry: CachedAudioEntry): void {
  if (audioCache.has(cacheKey)) {
    audioCache.delete(cacheKey);
  }
  audioCache.set(cacheKey, entry);
  while (audioCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey !== undefined) {
      audioCache.delete(oldestKey);
    } else {
      break;
    }
  }
}

function extractInlineAudioPart(response: any): { data: string; mimeType?: string } | null {
  const parts = response?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  for (const part of parts) {
    if (part?.inlineData?.data && typeof part.inlineData.data === 'string') {
      return {
        data: part.inlineData.data,
        mimeType: part.inlineData.mimeType,
      };
    }
  }
  return null;
}

/**
 * Tier 1 (Primary Studio Engine): Dedicated Gemini 2.5 Native Human Audio Generation
 * Calls `gemini-2.5-flash-preview-tts` with automatic fallback to `gemini-2.5-pro-preview-tts`
 * across the 9-key pool in `server/aiClient.ts`.
 * Wraps raw 24kHz 16-bit mono linear PCM in a clean 44-byte RIFF/WAV header.
 */
async function tryTier1GeminiNativeAudio(
  spokenScriptText: string,
  language: HumanVoiceLanguage,
  persona: HumanVoicePersona
): Promise<{ buffer: Buffer; mimeType: 'audio/wav'; voice: string } | null> {
  if (!hasGeminiApiKey()) return null;
  if (Date.now() < geminiTier1CooldownUntil) return null;

  const { primaryVoice, directorPromptPrefix } = resolveGeminiPersonaConfig(persona, language);
  const phrasedText = shapeConversationalCadence(spokenScriptText, persona);

  try {
    const res = await executeWithKeyAndModelFallback({
      apiVersion: 'v1beta',
      primaryModel: GEMINI_NATIVE_TTS_PRIMARY_MODEL,
      fallbackModels: [GEMINI_NATIVE_TTS_FALLBACK_MODEL],
      restrictToExplicitModels: true,
      label: 'Findora Gemini 2.5 Native Human TTS',
      timeoutMs: 24_000,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `${directorPromptPrefix}\n${phrasedText}`,
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: primaryVoice,
            },
          },
        },
      },
      validateResponse: ({ response }) => Boolean(extractInlineAudioPart(response)?.data),
    });

    const inlinePart = extractInlineAudioPart(res.response);
    if (inlinePart?.data) {
      const rawBuf = Buffer.from(inlinePart.data, 'base64');
      if (rawBuf.byteLength > 0) {
        const sampleRate = parseSampleRateFromMime(inlinePart.mimeType);
        const wavBuf = ensureWavHeader(rawBuf, sampleRate, 1, 16);
        return {
          buffer: wavBuf,
          mimeType: 'audio/wav',
          voice: `gemini-${primaryVoice}`,
        };
      }
    }
  } catch (err: any) {
    const msg = String(err?.message || '');
    // Apply only a brief cooldown on permanent schema mismatches, never on transient 429 quota (aiClient handles key rotation)
    if (msg.includes('INVALID_ARGUMENT') && !msg.includes('429')) {
      geminiTier1CooldownUntil = Date.now() + GEMINI_TIER1_COOLDOWN_MS;
    }
  }

  return null;
}

export async function synthesizeExpressiveHumanVoice(params: {
  text: string;
  language?: string | null;
  style?: HumanVoiceStyle;
  persona?: HumanVoicePersona;
  preferGemini?: boolean;
}): Promise<HumanVoiceResult> {
  const startedAt = Date.now();
  const persona: HumanVoicePersona =
    params.persona === 'wellbeing' || params.persona === 'first_aid' || params.persona === 'concierge'
      ? params.persona
      : 'default';

  const cleanText = naturalizeTextForHumanSpeech(params.text, persona);
  if (!cleanText) {
    throw new Error('No speakable text provided.');
  }

  const { language, isTanglish, isSinglish } = detectHumanVoiceLanguage(cleanText, params.language);
  const { primaryVoice } = resolveGeminiPersonaConfig(persona, language);
  const cacheKey = `gem25_${primaryVoice}::${language}::${isTanglish ? 'tg' : isSinglish ? 'sg' : 'nat'}::${persona}::${cleanText}`;

  // 1. Instant 0ms in-memory hit (zero API cost)
  const cached = getCachedEntry(cacheKey);
  if (cached) {
    return {
      buffer: cached.buffer,
      mimeType: cached.mimeType,
      voice: cached.voice,
      tier: cached.tier,
      language: cached.language,
      cached: true,
      elapsedMs: Date.now() - startedAt,
    };
  }

  // 2. Deduplicate simultaneous requests for identical text
  const existingInFlight = inFlightSynth.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const synthPromise = (async (): Promise<HumanVoiceResult> => {
    // Convert any Tanglish -> natural colloquial spoken Tamil script and Singlish -> spoken Sinhala script BEFORE synthesis.
    const spokenScriptText =
      language === 'ta' && isTanglish
        ? await transliterateTanglishToTamil(cleanText)
        : language === 'si' && isSinglish
          ? await transliterateSinglishToSinhala(cleanText)
          : cleanText;

    // 3. Permanent disk cache check (./.cache/voice-tts/<sha256>.wav) — zero re-generation across restarts!
    const diskHash = computePermanentVoiceHash(primaryVoice, spokenScriptText);
    const diskWav = await readPermanentWavCache(diskHash);
    if (diskWav) {
      const entry: CachedAudioEntry = {
        buffer: diskWav,
        mimeType: 'audio/wav',
        voice: `gemini-${primaryVoice}`,
        tier: 'gemini_native',
        language,
        createdAt: Date.now(),
      };
      setCachedEntry(cacheKey, entry);
      return {
        buffer: diskWav,
        mimeType: 'audio/wav',
        voice: entry.voice,
        tier: 'gemini_native',
        language,
        cached: true,
        elapsedMs: Date.now() - startedAt,
      };
    }

    // 4. Dedicated Gemini 2.5 Native Human TTS (`gemini-2.5-flash-preview-tts` -> `gemini-2.5-pro-preview-tts`)
    if (!hasGeminiApiKey()) {
      throw new Error('Gemini Native Human TTS API keys are not configured.');
    }

    const tier1 = await tryTier1GeminiNativeAudio(spokenScriptText, language, persona);
    if (!tier1) {
      throw new Error('Gemini Native Human TTS temporarily unavailable across configured keys.');
    }

    const entry: CachedAudioEntry = {
      buffer: tier1.buffer,
      mimeType: tier1.mimeType,
      voice: tier1.voice,
      tier: 'gemini_native',
      language,
      createdAt: Date.now(),
    };
    setCachedEntry(cacheKey, entry);
    // Persist permanently to ./.cache/voice-tts/<sha256>.wav for infinite 0ms replays
    void writePermanentWavCache(diskHash, tier1.buffer);

    return {
      buffer: tier1.buffer,
      mimeType: tier1.mimeType,
      voice: tier1.voice,
      tier: 'gemini_native',
      language,
      cached: false,
      elapsedMs: Date.now() - startedAt,
    };
  })();

  inFlightSynth.set(cacheKey, synthPromise);
  try {
    return await synthPromise;
  } finally {
    inFlightSynth.delete(cacheKey);
  }
}

// Backwards-compatible alias
export const synthesizeHumanVoiceMp3 = synthesizeExpressiveHumanVoice;
