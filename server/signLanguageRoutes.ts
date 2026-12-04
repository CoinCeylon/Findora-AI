import type { Express, Request, Response } from 'express';
import {
  generateStructuredJson,
  hasGeminiApiKey,
  TRANSCRIBE_GEMINI_MODEL,
} from './aiClient.ts';
import {
  buildKeyframeFromGloss,
  resolveCanonicalGloss,
  SIGN_DICTIONARY,
  translateLocallyToSignKeyframes,
  type ArmPose,
  type HeadFacePose,
  type SignDialect,
  type SignKeyframe,
  type SignMotionType,
} from '../src/services/signLanguageKinematics.ts';

interface AiSignToken {
  gloss: string;
  displayLabel?: string;
  nativeHint?: string;
  durationMs?: number;
  motionType?: SignMotionType;
  motionAmplitude?: number;
  facialCue?: string;
  pose?: {
    rightArm?: Partial<ArmPose>;
    leftArm?: Partial<ArmPose>;
    head?: Partial<HeadFacePose>;
  };
}

interface AiSignTranslationPayload {
  detectedLanguage?: string;
  normalizedEnglish?: string;
  notes?: string;
  tokens?: AiSignToken[];
}

interface AiVoiceTranscribePayload {
  transcript?: string;
  detectedLanguage?: string;
  normalizedEnglish?: string;
  confidence?: number;
}

const KNOWN_CANONICAL_GLOSSES = Object.keys(SIGN_DICTIONARY).join(', ');
const VALID_MOTION_TYPES = new Set<SignMotionType>([
  'static',
  'wave',
  'nod',
  'circle',
  'tap',
  'arc',
  'pulse',
  'shake',
  'sweep',
]);

function normalizeDialect(raw: any): SignDialect {
  const up = String(raw || 'SLSL').toUpperCase().trim();
  if (up === 'ASL' || up === 'ISL' || up === 'SLSL') return up;
  return 'SLSL';
}

export function registerSignLanguageRoutes(app: Express): void {
  /**
   * POST /api/ai/sign-translate
   * Translates English, Tamil, Sinhala, Tanglish, or Singlish sentences into
   * ordered Sign Language Gloss tokens + articulated 3D upper-body & hand keyframes
   * via Findora's 2D multi-key & multi-model failover Gemini client.
   */
  app.post('/api/ai/sign-translate', async (req: Request, res: Response) => {
    try {
      const rawText = String(req.body?.text || '').trim().slice(0, 600);
      const sourceLanguage = String(req.body?.sourceLanguage || 'auto').trim();
      const signDialect = normalizeDialect(req.body?.signDialect);

      if (!rawText) {
        return res.status(400).json({
          success: false,
          error: 'Please enter or speak a phrase to translate into 3D Sign Language.',
        });
      }

      const localBaseline = translateLocallyToSignKeyframes(rawText, signDialect);

      if (!hasGeminiApiKey()) {
        return res.json(localBaseline);
      }

      const systemInstruction = `You are an expert Deaf-community linguist and 3D sign-language kinematics choreographer for Findora AI (${signDialect} — ${
        signDialect === 'SLSL'
          ? 'Sri Lankan Sign Language'
          : signDialect === 'ASL'
            ? 'American Sign Language'
            : 'International Sign'
      }).
Your job:
1. Understand input in English, Tamil (தமிழ்), Sinhala (සිංහල), Tanglish, or Singlish.
2. Translate the sentence into natural Sign Language grammar (Topic-Comment order, WH-questions like WHERE/WHAT/HOW_MUCH placed at the end, dropping filler articles like "the/a/is").
3. Produce 1 to 10 ordered gloss tokens.
   - Prefer these canonical gloss IDs whenever they match the meaning: ${KNOWN_CANONICAL_GLOSSES}.
   - For proper nouns, Sri Lankan city/place names, or person names (e.g., Vavuniya, Colombo, Kandy, Jaffna, Nimal, Priya), emit "SPELL:<UPPERCASE_WORD>" (e.g., "SPELL:VAVUNIYA").
   - For any meaningful concept NOT in the canonical list, invent a clear UPPER_SNAKE_CASE gloss AND provide an anatomically natural 3D pose object using these radian ranges:
     * rightArm / leftArm:
       - shoulderPitch: 0 (relaxed at side) to 1.6 (raised forward to chest/face)
       - shoulderAbduct: 0.1 (close to ribs) to 1.1 (outward)
       - shoulderYaw: -0.5 (outward) to 0.9 (inward across chest)
       - elbowFlex: 0.3 (straight) to 2.1 (deeply bent near chin/chest)
       - forearmTwist: -1.3 (palm facing viewer) to +1.3 (palm facing up/self)
       - wristPitch: -0.6 to 0.6, wristYaw: -0.4 to 0.4, wristRoll: -0.6 to 0.6
       - fingers: [thumb, index, middle, ring, pinky] each 0.0 (straight) to 1.0 (curled)
       - spread: 0.0 to 0.8, thumbOppose: 0.0 to 1.0
     * head:
       - headPitch: -0.25..0.25, headYaw: -0.3..0.3, headRoll: -0.2..0.2
       - eyebrows: -0.9 (furrowed for WH-questions) to +0.8 (raised for greetings/yes-no questions)
       - smile: -0.5 to +0.9, mouthOpen: 0 to 0.3, torsoPitch: -0.1..0.1, torsoYaw: -0.15..0.15
   - motionType must be one of: static, wave, nod, circle, tap, arc, pulse, shake, sweep.

Return ONLY valid JSON matching:
{
  "detectedLanguage": "English | Tamil | Sinhala | Tanglish | Singlish",
  "normalizedEnglish": "Natural English meaning",
  "notes": "Brief 1-sentence grammar/non-manual marker tip (e.g. eyebrows furrow on WHERE)",
  "tokens": [
    {
      "gloss": "BUS_STATION",
      "displayLabel": "Bus Station",
      "nativeHint": "optional short native word cue",
      "durationMs": 1150,
      "motionType": "circle",
      "motionAmplitude": 0.22,
      "facialCue": "Clear neutral posture",
      "pose": { "rightArm": {...}, "leftArm": {...}, "head": {...} }
    }
  ]
}`;

      const prompt = `Translate this user message into ${signDialect} gloss tokens and 3D avatar poses:
Input language hint: ${sourceLanguage}
User text: """${rawText}"""`;

      const structured = await generateStructuredJson<AiSignTranslationPayload>({
        label: 'SignLanguage/Translate',
        contents: prompt,
        config: {
          systemInstruction,
          temperature: 0.25,
          responseMimeType: 'application/json',
        },
        timeoutMs: 25_000,
        fallback: {
          detectedLanguage: localBaseline.detectedLanguage,
          normalizedEnglish: localBaseline.normalizedEnglish,
          tokens: [],
        },
        validate: (d) => Boolean(d && Array.isArray(d.tokens) && d.tokens.length > 0),
      });

      if (!structured.ok || !Array.isArray(structured.data.tokens) || structured.data.tokens.length === 0) {
        return res.json({
          ...localBaseline,
          modelUsed: structured.modelUsed,
        });
      }

      const glossSequence: string[] = [];
      const keyframes: SignKeyframe[] = [];

      const safeTokens = structured.data.tokens.slice(0, 12);
      safeTokens.forEach((tok, idx) => {
        const rawGloss = String(tok?.gloss || '').trim();
        if (!rawGloss) return;

        const canonical = resolveCanonicalGloss(rawGloss);
        const normalizedGloss = /^SPELL:/i.test(rawGloss)
          ? `SPELL:${rawGloss.replace(/^SPELL:/i, '').toUpperCase().replace(/[^A-Z]/g, '')}`
          : canonical || rawGloss.toUpperCase().replace(/[^A-Z0-9_]/g, '_');

        if (!normalizedGloss || normalizedGloss === 'SPELL:') return;

        const motionType =
          tok?.motionType && VALID_MOTION_TYPES.has(tok.motionType)
            ? tok.motionType
            : undefined;

        const built = buildKeyframeFromGloss(normalizedGloss, idx, {
          displayLabel: tok?.displayLabel ? String(tok.displayLabel).slice(0, 60) : undefined,
          nativeHint: tok?.nativeHint ? String(tok.nativeHint).slice(0, 80) : undefined,
          durationMs: typeof tok?.durationMs === 'number' ? tok.durationMs : undefined,
          motionType,
          motionAmplitude: typeof tok?.motionAmplitude === 'number' ? tok.motionAmplitude : undefined,
          facialCue: tok?.facialCue ? String(tok.facialCue).slice(0, 90) : undefined,
          pose: tok?.pose,
        });

        if (built.length > 0) {
          glossSequence.push(normalizedGloss);
          keyframes.push(...built);
        }
      });

      if (keyframes.length === 0) {
        return res.json(localBaseline);
      }

      return res.json({
        success: true,
        originalText: rawText,
        detectedLanguage: String(structured.data.detectedLanguage || localBaseline.detectedLanguage),
        normalizedEnglish: String(structured.data.normalizedEnglish || localBaseline.normalizedEnglish),
        signDialect,
        glossSequence,
        keyframes,
        notes: structured.data.notes ? String(structured.data.notes).slice(0, 240) : undefined,
        source: 'gemini',
        modelUsed: structured.modelUsed,
      });
    } catch (err: any) {
      console.error('[SignLanguage] Translation error:', err?.message || err);
      const rawText = String(req.body?.text || '').trim().slice(0, 600);
      const signDialect = normalizeDialect(req.body?.signDialect);
      if (rawText) {
        return res.json(translateLocallyToSignKeyframes(rawText, signDialect));
      }
      return res.status(500).json({
        success: false,
        error: 'Unable to translate into sign language right now.',
      });
    }
  });

  /**
   * Shared Stage-2 Gemini Multimodal Precision Voice Transcription Handler
   * Handles Tamil (தமிழ்), Sinhala (සිංහල), English, Tanglish, and Singlish with
   * punctuation, Sri Lankan context awareness, and confidence scoring.
   */
  const handleVoicePrecisionTranscribe = async (req: Request, res: Response) => {
    try {
      const audioBase64 = String(req.body?.audioBase64 || '').trim();
      const rawMime = String(req.body?.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
      const mimeType = rawMime.startsWith('audio/') ? rawMime : 'audio/webm';
      const languageHint = String(req.body?.languageHint || 'auto').trim();
      const locale = String(req.body?.locale || '').trim();
      const liveDraft = String(req.body?.liveDraft || '').trim().slice(0, 300);

      if (!audioBase64) {
        return res.status(400).json({ success: false, error: 'Missing audio recording payload.' });
      }

      if (!hasGeminiApiKey()) {
        if (liveDraft) {
          return res.json({
            success: true,
            transcript: liveDraft,
            detectedLanguage: languageHint || 'English',
            normalizedEnglish: liveDraft,
            confidence: 0.72,
            source: 'live_preview_fallback',
            modelUsed: null,
          });
        }
        return res.status(503).json({
          success: false,
          error: 'Voice transcription service requires a configured Gemini API key.',
        });
      }

      const cleanedBase64 = audioBase64.replace(/^data:[^;]+;base64,/i, '');
      if (cleanedBase64.length < 120) {
        return res.status(400).json({
          success: false,
          error: 'Audio clip was too short. Please hold or speak clearly for at least a second.',
        });
      }

      const transcriptionPrompt = `You are a high-precision Sri Lankan & global multilingual speech-to-text transcriber for Findora AI's Sign Language Translator.
Listen carefully to the user's audio recording and transcribe EVERY spoken word accurately with clean natural punctuation.
- Supported languages: Tamil (தமிழ்), Sinhala (සිංහල), English, and natural code-switched Tanglish or Singlish.
- Preferred locale/language hint from UI: ${languageHint}${locale ? ` (${locale})` : ''}.
${liveDraft ? `- Browser Stage-1 interim draft (may have errors; TRUST THE RAW AUDIO over this draft): "${liveDraft}"` : ''}
- Recognize Sri Lankan locations and terms accurately (e.g., Vavuniya, Colombo, Kandy, Jaffna, Galle, Trincomalee, Batticaloa, Negombo, Matara, Findora, tuk-tuk, bus stand, hospital).
- If the speaker speaks Tamil, transcribe cleanly in Tamil script (or Tanglish if heavily code-switched with English). If Sinhala, transcribe cleanly in Sinhala script. If English, transcribe cleanly in English.
- If the audio contains only silence or unintelligible background noise, return an empty string "" for transcript and confidence 0.0.

Return ONLY valid JSON:
{
  "transcript": "Exact punctuated spoken text in its original language",
  "detectedLanguage": "Tamil | Sinhala | English | Tanglish | Singlish",
  "normalizedEnglish": "Clean natural English translation of what was spoken",
  "confidence": 0.96
}`;

      const structured = await generateStructuredJson<AiVoiceTranscribePayload>({
        label: 'SignLanguage/VoiceTranscribe',
        primaryModel: TRANSCRIBE_GEMINI_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: cleanedBase64,
                },
              },
              {
                text: transcriptionPrompt,
              },
            ],
          },
        ],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
        timeoutMs: 30_000,
        fallback: {
          transcript: liveDraft || '',
          detectedLanguage: languageHint || 'English',
          normalizedEnglish: liveDraft || '',
          confidence: liveDraft ? 0.68 : 0,
        },
        validate: (d) => Boolean(d && typeof d.transcript === 'string'),
      });

      const finalTranscript = String(structured.data.transcript || liveDraft || '')
        .trim()
        .replace(/^["']|["']$/g, '');

      const confidence = Math.max(
        0,
        Math.min(1, Number(structured.data.confidence ?? (finalTranscript ? 0.94 : 0)))
      );

      return res.json({
        success: Boolean(finalTranscript),
        transcript: finalTranscript,
        detectedLanguage: String(structured.data.detectedLanguage || languageHint || 'English'),
        normalizedEnglish: String(structured.data.normalizedEnglish || finalTranscript),
        confidence,
        source: structured.ok ? 'gemini_audio' : 'live_preview_fallback',
        modelUsed: structured.modelUsed,
        ...(finalTranscript
          ? {}
          : { error: 'No clear speech was detected. Please speak closer to your microphone and try again.' }),
      });
    } catch (err: any) {
      console.error('[SignLanguage] Voice precision transcription error:', err?.message || err);
      const liveDraft = String(req.body?.liveDraft || '').trim();
      if (liveDraft) {
        return res.json({
          success: true,
          transcript: liveDraft,
          detectedLanguage: String(req.body?.languageHint || 'English'),
          normalizedEnglish: liveDraft,
          confidence: 0.65,
          source: 'live_preview_fallback',
          modelUsed: null,
        });
      }
      return res.status(502).json({
        success: false,
        error: 'Could not transcribe voice recording. Please try speaking again or type your message.',
      });
    }
  };

  // Primary endpoint requested by the dual-stage hybrid voice pipeline + backwards-compatible alias
  app.post('/api/ai/sign-voice-transcribe', handleVoicePrecisionTranscribe);
  app.post('/api/ai/sign-transcribe', handleVoicePrecisionTranscribe);
}
