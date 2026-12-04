import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  Play,
  Pause,
  RotateCcw,
  Repeat,
  Hand,
  Type,
  Volume2,
  Loader2,
  Compass,
  HeartPulse,
  ShoppingBag,
  MessageCircle,
  CheckCircle2,
  Settings,
  Gauge,
  Focus,
  Video,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RadialOrbitMenu, type RadialOrbitSatellite } from './RadialOrbitMenu';
import {
  WhatsAppVoiceRecorder,
  type WhatsAppVoiceRecordingPayload,
} from './WhatsAppVoiceRecorder';
import {
  SignLanguageAvatar3D,
  type AvatarPresetId,
  type CameraPresetId,
} from './SignLanguageAvatar3D';
import {
  expandFingerspellWord,
  translateLocallyToSignKeyframes,
  type SignDialect,
  type SignKeyframe,
  type SignTranslationResponse,
} from '../services/signLanguageKinematics';

type PhraseCategory = 'everyday' | 'travel' | 'commerce' | 'urgent';

interface QuickPhrase {
  id: string;
  category: PhraseCategory;
  label: string;
  text: string;
  langTag: string;
}

interface VoiceFeedbackMeta {
  detectedLanguage: string;
  confidence: number;
  source: 'gemini_audio' | 'live_preview_fallback';
}

const QUICK_PHRASES: QuickPhrase[] = [
  {
    id: 'p1',
    category: 'everyday',
    label: 'Hello, thank you very much',
    text: 'Hello, thank you very much',
    langTag: 'English',
  },
  {
    id: 'p2',
    category: 'everyday',
    label: 'வணக்கம், எனக்கு உதவி வேண்டும்',
    text: 'வணக்கம், எனக்கு உதவி வேண்டும்',
    langTag: 'Tamil',
  },
  {
    id: 'p3',
    category: 'everyday',
    label: 'ආයුබෝවන්, කරුණාකර මට උදව් කරන්න',
    text: 'ආයුබෝවන්, කරුණාකර මට උදව් කරන්න',
    langTag: 'Sinhala',
  },
  {
    id: 'p4',
    category: 'everyday',
    label: 'Good morning friend, nice to meet you',
    text: 'Good morning friend, I understand, thank you',
    langTag: 'English',
  },
  {
    id: 'p5',
    category: 'travel',
    label: 'Where is the Vavuniya bus station?',
    text: 'Where is the Vavuniya bus station?',
    langTag: 'English + Spell',
  },
  {
    id: 'p6',
    category: 'travel',
    label: 'Colombo train station enga irukku?',
    text: 'Colombo train station enga irukku?',
    langTag: 'Tanglish',
  },
  {
    id: 'p7',
    category: 'travel',
    label: 'Kandy bus halt eka koheda?',
    text: 'Kandy bus halt eka koheda?',
    langTag: 'Singlish',
  },
  {
    id: 'p8',
    category: 'travel',
    label: 'Please stop here, I want to go home',
    text: 'Please stop, I want to go home',
    langTag: 'English',
  },
  {
    id: 'p9',
    category: 'commerce',
    label: 'How much is this? I want to buy it',
    text: 'How much money is this? I want to buy it',
    langTag: 'English',
  },
  {
    id: 'p10',
    category: 'commerce',
    label: 'Where is the shop for tea and food?',
    text: 'Where is the shop for tea and food?',
    langTag: 'English',
  },
  {
    id: 'p11',
    category: 'commerce',
    label: 'Welcome to Findora AI',
    text: 'Hello, welcome to Findora, good shop',
    langTag: 'Findora',
  },
  {
    id: 'p12',
    category: 'urgent',
    label: 'Emergency! Please help, I need a doctor',
    text: 'Emergency, please help, I need a doctor',
    langTag: 'English',
  },
  {
    id: 'p13',
    category: 'urgent',
    label: 'Where is the hospital? I need water',
    text: 'Where is the hospital? I want water please',
    langTag: 'English',
  },
];

const SPEECH_LANGUAGES = [
  { code: 'en-US', fallbackCode: 'en-GB', label: 'English', shortLabel: 'English', apiHint: 'English' },
  { code: 'ta-LK', fallbackCode: 'ta-IN', label: 'Tamil (தமிழ்)', shortLabel: 'Tamil', apiHint: 'Tamil or Tanglish' },
  { code: 'si-LK', fallbackCode: 'si-LK', label: 'Sinhala (සිංහල)', shortLabel: 'Sinhala', apiHint: 'Sinhala or Singlish' },
] as const;

const PLAYBACK_SPEEDS = [0.5, 1, 1.5] as const;
const CAMERA_PRESETS: readonly CameraPresetId[] = ['auto', 'front', 'hands', 'quarter'] as const;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const SignLanguageView: React.FC = () => {
  const { setActiveView } = useApp();

  // Studio & Avatar configuration
  const [signDialect, setSignDialect] = useState<SignDialect>('SLSL');
  const [avatarPreset, setAvatarPreset] = useState<AvatarPresetId>('aria');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('auto');
  const [cameraResetNonce, setCameraResetNonce] = useState(0);
  const [showHandTrail] = useState(true);

  // Composer & Voice Pipeline state
  const [inputText, setInputText] = useState('Hello, where is the Vavuniya bus station?');
  const [voiceLangIdx, setVoiceLangIdx] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [isRefiningVoice, setIsRefiningVoice] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<VoiceFeedbackMeta | null>(null);

  const [isTranslating, setIsTranslating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activePhraseCat, setActivePhraseCat] = useState<PhraseCategory>('everyday');
  const [activeStudioTab, setActiveStudioTab] = useState<'phrases' | 'alphabet'>('phrases');
  const [fingerspellInput, setFingerspellInput] = useState('COLOMBO');

  // Translation result & 3D timeline playback
  const initialTranslation = useMemo(
    () => translateLocallyToSignKeyframes('Hello, where is the Vavuniya bus station?', 'SLSL'),
    []
  );
  const [translation, setTranslation] = useState<SignTranslationResponse>(initialTranslation);
  const [history, setHistory] = useState<SignTranslationResponse[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [seekNonce, setSeekNonce] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [loop, setLoop] = useState(true);

  const keyframes = translation.keyframes;
  const activeKeyframe: SignKeyframe | undefined = keyframes[activeIndex] || keyframes[0];

  // Keyboard shortcut: Space toggles Play/Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const triggerTranslate = useCallback(
    async (textToTranslate: string, overrideDialect?: SignDialect, overrideLangHint?: string) => {
      const cleaned = textToTranslate.trim();
      if (!cleaned) {
        setErrorMsg('Type or speak a sentence to translate into 3D Sign Language.');
        return;
      }
      setErrorMsg(null);
      setIsTranslating(true);
      const dialect = overrideDialect || signDialect;

      try {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 24000);
        const res = await fetch('/api/ai/sign-translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            text: cleaned,
            sourceLanguage: overrideLangHint || SPEECH_LANGUAGES[voiceLangIdx]?.apiHint || 'auto',
            signDialect: dialect,
          }),
        });
        window.clearTimeout(timeout);

        const data = (await res.json()) as SignTranslationResponse & { error?: string };
        if (res.ok && data.success && Array.isArray(data.keyframes) && data.keyframes.length > 0) {
          setTranslation(data);
          setActiveIndex(0);
          setSeekNonce((n) => n + 1);
          setIsPlaying(true);
          setHistory((prev) => {
            const filtered = prev.filter((item) => item.originalText !== data.originalText);
            return [data, ...filtered].slice(0, 6);
          });
          return;
        }
        throw new Error(data.error || 'Fallback to local lexicon');
      } catch {
        const local = translateLocallyToSignKeyframes(cleaned, dialect);
        setTranslation(local);
        setActiveIndex(0);
        setSeekNonce((n) => n + 1);
        setIsPlaying(true);
      } finally {
        setIsTranslating(false);
      }
    },
    [signDialect, voiceLangIdx]
  );

  const handleSeekTo = useCallback((idx: number) => {
    setActiveIndex(idx);
    setSeekNonce((n) => n + 1);
    setIsPlaying(true);
  }, []);

  const handleReplay = useCallback(() => {
    setActiveIndex(0);
    setSeekNonce((n) => n + 1);
    setIsPlaying(true);
  }, []);

  const handleFingerspellWord = useCallback(
    (word: string) => {
      const cleaned = word.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 14);
      if (!cleaned) return;
      const kfs = expandFingerspellWord(cleaned, `manual_${Date.now()}`);
      if (kfs.length === 0) return;
      setTranslation({
        success: true,
        originalText: cleaned,
        detectedLanguage: 'Fingerspelling',
        normalizedEnglish: `Fingerspelling "${cleaned}"`,
        signDialect,
        glossSequence: [`SPELL:${cleaned}`],
        keyframes: kfs,
        notes: 'Use the Hands camera preset for a close-up view of every finger articulation.',
        source: 'local_dictionary',
        modelUsed: null,
      });
      setActiveIndex(0);
      setSeekNonce((n) => n + 1);
      setIsPlaying(true);
      setCameraPreset('auto');
      setCameraResetNonce((n) => n + 1);
    },
    [signDialect]
  );

  const handleWhatsAppVoiceSend = useCallback(
    async (payload: WhatsAppVoiceRecordingPayload) => {
      const selectedLang = SPEECH_LANGUAGES[voiceLangIdx];
      const liveDraft = payload.liveTranscript.trim();
      setErrorMsg(null);
      setVoiceFeedback(null);
      setIsRefiningVoice(true);

      try {
        const resp = await fetch('/api/ai/sign-voice-transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: payload.audioBase64,
            mimeType: payload.mimeType || 'audio/webm',
            languageHint: selectedLang.apiHint,
            locale: selectedLang.code,
            liveDraft,
          }),
        });
        const json = await resp.json();

        if (resp.ok && json.success && json.transcript) {
          const precisionTranscript = String(json.transcript).trim();
          setInputText(precisionTranscript);
          setVoiceFeedback({
            detectedLanguage: String(json.detectedLanguage || selectedLang.shortLabel),
            confidence: Number(json.confidence ?? 0.94),
            source: json.source === 'gemini_audio' ? 'gemini_audio' : 'live_preview_fallback',
          });
          await triggerTranslate(
            precisionTranscript,
            undefined,
            String(json.detectedLanguage || selectedLang.apiHint)
          );
        } else if (liveDraft) {
          setInputText(liveDraft);
          setVoiceFeedback({
            detectedLanguage: selectedLang.shortLabel,
            confidence: 0.75,
            source: 'live_preview_fallback',
          });
          await triggerTranslate(liveDraft, undefined, selectedLang.apiHint);
        } else {
          setErrorMsg(json.error || 'No speech detected. Hold the mic and speak clearly.');
        }
      } catch {
        if (liveDraft) {
          setInputText(liveDraft);
          await triggerTranslate(liveDraft, undefined, selectedLang.apiHint);
        } else {
          setErrorMsg('Voice transcription failed. Please try speaking again or type your message.');
        }
      } finally {
        setIsRefiningVoice(false);
        try {
          URL.revokeObjectURL(payload.audioUrl);
        } catch {
          // ignore
        }
      }
    },
    [triggerTranslate, voiceLangIdx]
  );

  const handleSpeakOriginal = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(translation.normalizedEnglish || translation.originalText);
    utter.lang = 'en-US';
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  }, [translation]);

  const filteredPhrases = useMemo(
    () => QUICK_PHRASES.filter((p) => p.category === activePhraseCat),
    [activePhraseCat]
  );

  const speedIdx = Math.max(0, PLAYBACK_SPEEDS.indexOf(playbackSpeed as (typeof PLAYBACK_SPEEDS)[number]));
  const cameraIdx = Math.max(0, CAMERA_PRESETS.indexOf(cameraPreset));

  const stageSatellites: RadialOrbitSatellite[] = useMemo(
    () => [
      {
        id: 'play-pause',
        icon: isPlaying ? <Pause className="w-[18px] h-[18px]" /> : <Play className="w-[18px] h-[18px] translate-x-[1px]" />,
        ariaLabel: isPlaying ? 'Pause signing' : 'Play signing',
        active: isPlaying,
        onSelect: () => {
          if (!isPlaying && activeIndex >= keyframes.length - 1) {
            handleReplay();
          } else {
            setIsPlaying((p) => !p);
          }
        },
      },
      {
        id: 'replay',
        icon: <RotateCcw className="w-[18px] h-[18px]" />,
        ariaLabel: 'Replay sequence',
        onSelect: handleReplay,
      },
      {
        id: 'speed',
        icon: <Gauge className="w-[18px] h-[18px]" />,
        ariaLabel: `Cycle speed (${playbackSpeed}x)`,
        dotsTotal: PLAYBACK_SPEEDS.length,
        dotsActive: speedIdx + 1,
        onSelect: () => {
          const next = PLAYBACK_SPEEDS[(speedIdx + 1) % PLAYBACK_SPEEDS.length];
          setPlaybackSpeed(next);
        },
      },
      {
        id: 'camera',
        icon: cameraPreset === 'auto' ? <Focus className="w-[18px] h-[18px]" /> : <Video className="w-[18px] h-[18px]" />,
        ariaLabel:
          cameraPreset === 'auto'
            ? 'Auto-Zoom Camera active (tap to cycle angles)'
            : `Camera angle: ${cameraPreset} (tap to cycle)`,
        active: cameraPreset === 'auto',
        dotsTotal: CAMERA_PRESETS.length,
        dotsActive: cameraIdx + 1,
        onSelect: () => {
          const next = CAMERA_PRESETS[(cameraIdx + 1) % CAMERA_PRESETS.length];
          setCameraPreset(next);
          setCameraResetNonce((n) => n + 1);
        },
      },
      {
        id: 'speak',
        icon: <Volume2 className="w-[18px] h-[18px]" />,
        ariaLabel: 'Speak phrase aloud',
        onSelect: handleSpeakOriginal,
      },
      {
        id: 'loop',
        icon: <Repeat className="w-[18px] h-[18px]" />,
        ariaLabel: loop ? 'Disable loop' : 'Enable loop',
        active: loop,
        onSelect: () => setLoop((l) => !l),
      },
    ],
    [
      activeIndex,
      cameraIdx,
      cameraPreset,
      handleReplay,
      handleSpeakOriginal,
      isPlaying,
      keyframes.length,
      loop,
      playbackSpeed,
      speedIdx,
    ]
  );

  return (
    <div className="fixed inset-0 z-40 flex flex-col w-screen h-[100dvh] bg-[#FAF7EE] overflow-hidden">
      {/* Top Minimal Editorial Studio Bar */}
      <header className="relative z-20 shrink-0 bg-[#FAF7EE]/55 backdrop-blur-2xl px-3 sm:px-6 pt-[max(0.625rem,env(safe-area-inset-top,0px))] pb-2.5 shadow-[0_8px_28px_-14px_rgba(49,55,43,0.12)]">
        <div className="max-w-7xl mx-auto w-full flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveView('catalog')}
              className="w-10 h-10 rounded-2xl bg-[#FAF7EE]/55 backdrop-blur-xl hover:bg-[#FAF7EE]/85 text-[#31372B] shadow-[0_6px_18px_-8px_rgba(49,55,43,0.14),inset_0_1px_0_rgba(255,255,255,0.65)] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
              aria-label="Back to Findora"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="font-editorial text-lg sm:text-xl font-bold text-[#31372B] tracking-tight truncate">
              Sign Language Studio
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Dialect Segmented Control */}
            <div
              className="flex items-center p-1 rounded-2xl bg-[#FAF7EE]/45 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]"
              role="group"
              aria-label="Sign Language Dialect"
            >
              {(['SLSL', 'ASL', 'ISL'] as SignDialect[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setSignDialect(d);
                    if (inputText.trim()) triggerTranslate(inputText, d);
                  }}
                  className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    signDialect === d
                      ? 'bg-[#31372B] text-[#FAF7EE]'
                      : 'text-[#5C6355] hover:text-[#31372B]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>

            {/* Avatar Studio Preset Selector */}
            <div
              className="flex items-center p-1 rounded-2xl bg-[#FAF7EE]/45 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]"
              role="group"
              aria-label="Avatar Style"
            >
              {(
                [
                  { id: 'aria', label: 'Aria' },
                  { id: 'kavin', label: 'Kavin' },
                  { id: 'sculpted', label: 'Studio' },
                ] as Array<{ id: AvatarPresetId; label: string }>
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setAvatarPreset(preset.id)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    avatarPreset === preset.id
                      ? 'bg-[#F95C4B] text-[#FAF7EE]'
                      : 'text-[#5C6355] hover:text-[#31372B]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Scrollable Studio Stage & Phrase Library */}
      <main className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 lg:px-8 py-4 pb-[max(2rem,env(safe-area-inset-bottom,0px))]">
        <div className="max-w-7xl mx-auto w-full space-y-4">
        {/* HERO 3D AVATAR STAGE — 100% Unobstructed Viewport + Bottom-Right Circular Settings Radial Fan */}
        <section
          aria-label="Interactive 3D Sign Language Avatar Viewport"
          className="relative w-full h-[380px] sm:h-[520px] lg:h-[580px] rounded-3xl overflow-hidden shadow-[0_24px_60px_-18px_rgba(49,55,43,0.16)] bg-[#EFE8DA]"
        >
          <SignLanguageAvatar3D
            keyframes={keyframes}
            isPlaying={isPlaying}
            playbackSpeed={playbackSpeed}
            loop={loop}
            activeIndex={activeIndex}
            seekNonce={seekNonce}
            avatarPreset={avatarPreset}
            cameraPreset={cameraPreset}
            autoZoomEnabled={cameraPreset === 'auto'}
            cameraResetNonce={cameraResetNonce}
            showHandTrail={showHandTrail}
            onActiveIndexChange={(idx) => setActiveIndex(idx)}
            onPlaybackComplete={() => setIsPlaying(false)}
          />

          {/* Ultra-Minimal Floating Active Sign Chip */}
          {activeKeyframe && (
            <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-2.5 rounded-full bg-[#FAF7EE]/68 backdrop-blur-2xl px-3.5 py-1.5 shadow-[0_10px_24px_-10px_rgba(49,55,43,0.18),inset_0_1px_0_rgba(255,255,255,0.75)]">
              <span className="font-mono text-xs sm:text-sm font-bold tracking-tight text-[#31372B]">
                {activeKeyframe.isFingerspell && activeKeyframe.letter
                  ? activeKeyframe.letter
                  : activeKeyframe.gloss.replace(/_/g, ' ')}
              </span>
              <span className="font-mono text-[11px] text-[#F95C4B] font-semibold tabular-nums">
                {Math.min(activeIndex + 1, Math.max(1, keyframes.length))}/{Math.max(1, keyframes.length)}
              </span>
            </div>
          )}

          {/* Minimal Busy Indicator */}
          {(isTranslating || isRefiningVoice) && (
            <div
              aria-label="Processing translation"
              className="pointer-events-none absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-[#31372B]/85 backdrop-blur-xl text-[#F95C4B] flex items-center justify-center shadow-sm"
            >
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
          )}

          {/* Unified Bottom-Right Circular Settings Orb (Upward-Left Quarter-Circle Fan Across All Devices) */}
          <div className="absolute bottom-4 right-4 z-30">
            <RadialOrbitMenu
              satellites={stageSatellites}
              triggerIcon={<Settings className="w-5 h-5" strokeWidth={2} />}
              triggerAriaLabel="Sign language animation controls"
              startDeg={182}
              endDeg={266}
              radius={108}
              triggerSize={52}
              satelliteSize={42}
              overWebGL={false}
              rotateIconOnOpen={true}
              showActiveDot={true}
              keepOpenOnSelect={true}
            />
          </div>
        </section>

        {/* COMPACT TAP-TO-JUMP GLOSS CHIP STRIP */}
        <div
          aria-label="Sign sequence"
          className="flex items-center gap-1.5 overflow-x-auto py-0.5"
        >
          {keyframes.map((kf, idx) => {
            const isCurrent = idx === activeIndex;
            return (
              <button
                key={kf.id}
                type="button"
                onClick={() => handleSeekTo(idx)}
                className={`shrink-0 px-3 py-1.5 rounded-2xl font-mono text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  isCurrent
                    ? 'bg-[#31372B] text-[#FAF7EE] shadow-[0_8px_20px_-8px_rgba(49,55,43,0.28)]'
                    : 'bg-[#FAF7EE]/48 backdrop-blur-xl hover:bg-[#FAF7EE]/78 text-[#31372B] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]'
                }`}
              >
                <span className={isCurrent ? 'text-[#F95C4B] mr-1.5' : 'text-[#5C6355] mr-1.5'}>
                  {idx + 1}
                </span>
                {kf.isFingerspell && kf.letter ? kf.letter : kf.gloss.replace(/_/g, ' ')}
              </button>
            );
          })}
        </div>

        {/* COMPOSER & QUICK STUDIO LIBRARY — Balanced 2-Column Editorial Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Column: High-Precision Dual-Stage Voice & Multilingual Composer */}
          <section className="lg:col-span-6 findora-glass-elevated rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-base sm:text-lg font-bold text-[#31372B]">
                  Voice &amp; Text
                </h2>

                {/* Explicit Locale Selector */}
                <div className="flex items-center p-1 rounded-2xl bg-[#FAF7EE]/45 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
                  {SPEECH_LANGUAGES.map((lang, idx) => (
                    <button
                      key={lang.code}
                      type="button"
                      disabled={isRecording}
                      onClick={() => setVoiceLangIdx(idx)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                        voiceLangIdx === idx
                          ? 'bg-[#31372B] text-[#FAF7EE]'
                          : 'text-[#5C6355] hover:text-[#31372B]'
                      }`}
                    >
                      {lang.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              {/* Precision Audio Transcription Status Banner */}
              {isRefiningVoice && (
                <div className="rounded-2xl bg-[#31372B]/88 backdrop-blur-xl text-[#FAF7EE] px-4 py-3 flex items-center gap-3 text-xs font-semibold">
                  <Loader2 className="w-4 h-4 animate-spin text-[#F95C4B] shrink-0" />
                  <span>Transcribing &amp; translating into 3D Sign Language...</span>
                </div>
              )}

              {/* WhatsApp-Style Interactive Composer (Type & Send OR Hold-to-Record / Slide-to-Cancel / Slide-to-Lock) */}
              <WhatsAppVoiceRecorder
                mode="chatbar"
                value={inputText}
                onChange={(val) => {
                  setInputText(val);
                  setVoiceFeedback(null);
                }}
                onSendText={(txt) => triggerTranslate(txt)}
                onVoiceSend={handleWhatsAppVoiceSend}
                onRecordingStateChange={({ isRecording: rec }) => setIsRecording(rec)}
                busy={isTranslating || isRefiningVoice}
                speechLangCode={SPEECH_LANGUAGES[voiceLangIdx].code}
                placeholder={`Type or hold mic to sign (${SPEECH_LANGUAGES[voiceLangIdx].shortLabel})...`}
              />

              {/* Compact Voice Match Readout */}
              {voiceFeedback && !isRecording && !isRefiningVoice && (
                <div className="flex items-center gap-2 text-xs text-[#5C6355]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#F95C4B] shrink-0" />
                  <span className="font-medium text-[#31372B]">{voiceFeedback.detectedLanguage}</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(voiceFeedback.confidence * 100)}%
                  </span>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-2xl bg-[#F95C4B]/12 backdrop-blur-xl px-3.5 py-2.5 text-xs text-[#31372B] font-medium">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Recent Session History */}
            {history.length > 0 && (
              <div className="pt-2 space-y-2">
                <p className="text-xs font-semibold text-[#5C6355]">Recent Translations</p>
                <div className="flex flex-wrap gap-2">
                  {history.map((item, idx) => (
                    <button
                      key={`${item.originalText}_${idx}`}
                      type="button"
                      onClick={() => {
                        setInputText(item.originalText);
                        setTranslation(item);
                        setActiveIndex(0);
                        setSeekNonce((n) => n + 1);
                        setIsPlaying(true);
                      }}
                      className="px-3 py-1.5 rounded-2xl bg-[#FAF7EE]/50 backdrop-blur-xl hover:bg-[#FAF7EE]/82 text-xs text-[#31372B] max-w-[230px] truncate transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]"
                    >
                      {item.originalText}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Right Column: Quick Phrase Library & Interactive A–Z Fingerspelling Pad */}
          <section className="lg:col-span-6 findora-glass-elevated rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center p-1 rounded-2xl bg-[#FAF7EE]/45 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
                <button
                  type="button"
                  onClick={() => setActiveStudioTab('phrases')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    activeStudioTab === 'phrases'
                      ? 'bg-[#31372B] text-[#FAF7EE]'
                      : 'text-[#5C6355] hover:text-[#31372B]'
                  }`}
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Phrases</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStudioTab('alphabet')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    activeStudioTab === 'alphabet'
                      ? 'bg-[#31372B] text-[#FAF7EE]'
                      : 'text-[#5C6355] hover:text-[#31372B]'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span>A–Z</span>
                </button>
              </div>
            </div>

            {activeStudioTab === 'phrases' ? (
              <div className="space-y-3 flex-1">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(
                    [
                      { id: 'everyday', label: 'Everyday', icon: MessageCircle },
                      { id: 'travel', label: 'Travel', icon: Compass },
                      { id: 'commerce', label: 'Shopping', icon: ShoppingBag },
                      { id: 'urgent', label: 'Urgent', icon: HeartPulse },
                    ] as Array<{ id: PhraseCategory; label: string; icon: React.ElementType }>
                  ).map((cat) => {
                    const Icon = cat.icon;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setActivePhraseCat(cat.id)}
                        className={`px-3 py-1.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          activePhraseCat === cat.id
                            ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-[0_8px_18px_-6px_rgba(249,92,75,0.4)]'
                            : 'bg-[#FAF7EE]/45 backdrop-blur-xl text-[#31372B] hover:bg-[#FAF7EE]/78 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredPhrases.map((phrase) => (
                    <button
                      key={phrase.id}
                      type="button"
                      onClick={() => {
                        setInputText(phrase.text);
                        setVoiceFeedback(null);
                        triggerTranslate(phrase.text);
                      }}
                      className="text-left p-3.5 rounded-2xl bg-[#FAF7EE]/48 backdrop-blur-xl hover:bg-[#FAF7EE]/82 shadow-[0_8px_20px_-10px_rgba(49,55,43,0.10),inset_0_1px_0_rgba(255,255,255,0.65)] transition-all cursor-pointer flex flex-col justify-between gap-1"
                    >
                      <span className="text-xs font-semibold text-[#31372B] leading-snug">
                        {phrase.label}
                      </span>
                      <span className="text-[11px] text-[#5C6355]">
                        {phrase.langTag}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3.5 flex-1">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleFingerspellWord(fingerspellInput);
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1">
                    <Type className="w-4 h-4 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={fingerspellInput}
                      onChange={(e) =>
                        setFingerspellInput(
                          e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 14)
                        )
                      }
                      placeholder="Type word..."
                      className="w-full h-10 pl-9 pr-3 glass-input text-xs font-mono font-semibold text-[#31372B]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-xl findora-btn-coral text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Spell
                  </button>
                </form>

                <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5">
                  {ALPHABET.map((letter) => {
                    const isSelected = activeKeyframe?.isFingerspell && activeKeyframe?.letter === letter;
                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => handleFingerspellWord(letter)}
                        className={`h-10 rounded-xl font-mono text-xs font-bold transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-[0_8px_18px_-6px_rgba(249,92,75,0.45)]'
                            : 'bg-[#FAF7EE]/48 backdrop-blur-xl hover:bg-[#31372B] hover:text-[#FAF7EE] text-[#31372B] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]'
                        }`}
                      >
                        {letter}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
        </div>
      </main>
    </div>
  );
};

export default SignLanguageView;
