import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCheck,
  CheckCircle2,
  Flame,
  HeartPulse,
  Hospital,
  PhoneCall,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RadialOrbitMenu } from './RadialOrbitMenu';
import {
  VoiceNoteBubble,
  WhatsAppVoiceRecorder,
  type WhatsAppVoiceRecordingPayload,
} from './WhatsAppVoiceRecorder';
import {
  estimateSpeechDurationSec,
  setHumanVoicePlaybackRate,
  speakHumanVoice,
  stopHumanVoice,
  type HumanVoiceSpeed,
} from '../utils/humanVoicePlayer';
import { saveRecordedVoiceNote } from '../utils/voiceNotesIndexedDb';

type UrgencyLevel = 'critical' | 'urgent' | 'moderate' | 'self_care';

interface FirstAidChatMessage {
  id: string;
  sender: 'user' | 'responder';
  createdAt: string;
  text: string;
  imagePreviewUrl?: string;
  voiceNote?: {
    audioUrl: string;
    durationSec: number;
    waveform: number[];
    transcript?: string;
  };
  urgencyLevel?: UrgencyLevel;
  urgencyLabel?: string;
  steps?: string[];
  doNotList?: string[];
  recommendEmergencyCall?: boolean;
  emergencyReason?: string | null;
  suggestedFollowUps?: string[];
  spokenText?: string;
  spokenSummary?: string;
  detectedLanguage?: 'en' | 'si' | 'ta';
}

interface PendingImageAttachment {
  previewUrl: string;
  base64: string;
  mimeType: string;
  fileName: string;
}

const EMERGENCY_QUICK_CHIPS = [
  { id: 'burns', label: 'Burns / தீக்காயம்', prompt: 'Someone got a hot water burn on their hand. What first aid steps should I do right now?' },
  { id: 'bleeding', label: 'Bleeding / இரத்தப்போக்கு', prompt: 'Deep cut with active bleeding on the arm. How do I stop the bleeding safely?' },
  { id: 'snakebite', label: 'Snake / Insect Bite', prompt: 'Suspected snake bite on the leg in Sri Lanka. What should I do immediately?' },
  { id: 'choking', label: 'Choking / மூச்சுத்திணறல்', prompt: 'An adult is choking on food and cannot cough properly. What do I do right now?' },
  { id: 'fainting', label: 'Fainting / மயக்கம்', prompt: 'Someone just fainted and fell down. How do I check and help them?' },
  { id: 'fracture', label: 'Fracture / எலும்பு முறிவு', prompt: 'Suspected arm fracture after a fall with swelling and pain. What first aid should I give?' },
];

const SRI_LANKA_EMERGENCY_NUMBERS = [
  { code: '1990', name: 'Suwa Seriya Ambulance', note: '24/7 Free Pre-Hospital Ambulance', critical: true },
  { code: '119', name: 'Police Emergency', note: 'Immediate Safety & Rescue', critical: false },
  { code: '110', name: 'Fire & Rescue Service', note: 'Fire, Entrapment & Disaster Rescue', critical: false },
  { code: '1926', name: 'National Mental Health', note: '24/7 Confidential Crisis Helpline', critical: false },
];

function formatChatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function getUrgencyBadgeMeta(level?: UrgencyLevel) {
  switch (level) {
    case 'critical':
      return {
        bg: 'bg-[#F95C4B] text-[#FAF7EE]',
        icon: <Siren className="w-3.5 h-3.5 shrink-0" />,
        fallbackLabel: 'Critical — Call 1990',
      };
    case 'urgent':
      return {
        bg: 'bg-amber-600/18 text-amber-950',
        icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />,
        fallbackLabel: 'Urgent Medical Care',
      };
    case 'moderate':
      return {
        bg: 'bg-[#31372B]/10 text-[#31372B]',
        icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-[#31372B]" />,
        fallbackLabel: 'Prompt First Aid',
      };
    default:
      return {
        bg: 'bg-emerald-700/14 text-emerald-950',
        icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-700" />,
        fallbackLabel: 'Home First Aid',
      };
  }
}

function buildWelcomeMessage(): FirstAidChatMessage {
  return {
    id: `welcome-${Date.now()}`,
    sender: 'responder',
    createdAt: new Date().toISOString(),
    text: 'I am Findora First Aid Responder. Describe the injury by typing, holding the mic to speak (English, தமிழ், සිංහල), or snapping a photo for calm, step-by-step triage.',
    urgencyLevel: 'self_care',
    urgencyLabel: '24/7 Triage Ready',
    steps: [
      'Check the scene is safe and see if the person is awake and breathing normally.',
      'For unconsciousness, choking, chest pain, snakebite, or severe bleeding, tap 1990 immediately.',
    ],
    doNotList: [
      'Do not delay calling 1990 Suwa Seriya during life-threatening emergencies.',
    ],
    suggestedFollowUps: ['Burns / தீக்காயம்', 'Bleeding / இரத்தப்போக்கு', 'Snake / Insect Bite'],
    spokenSummary: 'Findora First Aid Responder is ready. Tell me what happened or tap 1990 for an emergency ambulance.',
    detectedLanguage: 'en',
  };
}

export const FirstAidView: React.FC = () => {
  const { setActiveView, location } = useApp();

  const [messages, setMessages] = useState<FirstAidChatMessage[]>(() => [buildWelcomeMessage()]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [pendingImage, setPendingImage] = useState<PendingImageAttachment | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const [autoReadAloud, setAutoReadAloud] = useState(false);
  const [isEmergencyDrawerOpen, setIsEmergencyDrawerOpen] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isLoadingSpeechId, setIsLoadingSpeechId] = useState<string | null>(null);
  const [voiceSpeed, setVoiceSpeed] = useState<HumanVoiceSpeed>(1);
  const [voiceProgress, setVoiceProgress] = useState<{
    msgId: string | null;
    progress: number;
    currentTimeSec: number;
    durationSec: number;
  }>({ msgId: null, progress: 0, currentTimeSec: 0, durationSec: 0 });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);

  const locationLabel = useMemo(() => {
    const parts = [location?.city, location?.district].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : 'Sri Lanka';
  }, [location?.city, location?.district]);

  const nearestHospitalUrl = useMemo(() => {
    const query = location?.latitude && location?.longitude
      ? `hospital near ${location.latitude},${location.longitude}`
      : `hospital near ${locationLabel}, Sri Lanka`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }, [location?.latitude, location?.longitude, locationLabel]);

  // Smooth auto-scroll on new messages or typing state
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isSending]);

  const stopActiveSpeech = useCallback(() => {
    stopHumanVoice();
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.pause();
        ttsAudioRef.current.src = '';
      } catch {
        // Ignore
      }
      ttsAudioRef.current = null;
    }
    setSpeakingMessageId(null);
    setIsLoadingSpeechId(null);
    setVoiceProgress({ msgId: null, progress: 0, currentTimeSec: 0, durationSec: 0 });
  }, []);

  const toggleVoiceSpeed = useCallback(() => {
    setVoiceSpeed((prev) => {
      const next: HumanVoiceSpeed = prev === 1 ? 1.25 : 1;
      setHumanVoicePlaybackRate(next);
      return next;
    });
  }, []);

  // Revoke object URLs & stop speech on unmount
  useEffect(() => {
    return () => {
      stopActiveSpeech();
      objectUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore
        }
      });
      objectUrlsRef.current.clear();
    };
  }, [stopActiveSpeech]);

  const speakMessage = useCallback(
    async (msgId: string, textToSpeak: string, lang: 'en' | 'si' | 'ta' = 'en') => {
      if (speakingMessageId === msgId || isLoadingSpeechId === msgId) {
        stopActiveSpeech();
        return;
      }

      stopActiveSpeech();
      const cleaned = textToSpeak.trim();
      if (!cleaned) return;

      const estDur = estimateSpeechDurationSec(cleaned);
      setIsLoadingSpeechId(msgId);
      setVoiceProgress({ msgId, progress: 0, currentTimeSec: 0, durationSec: estDur });

      await speakHumanVoice(cleaned, {
        messageId: msgId,
        language: lang,
        style: 'urgent',
        persona: 'first_aid',
        playbackRate: voiceSpeed,
        onStart: () => {
          setIsLoadingSpeechId(null);
          setSpeakingMessageId(msgId);
        },
        onProgress: (p) => {
          setVoiceProgress({
            msgId,
            progress: p.progress,
            currentTimeSec: p.currentTimeSec,
            durationSec: p.durationSec,
          });
        },
        onEnd: () => {
          setIsLoadingSpeechId(null);
          setSpeakingMessageId(null);
          setVoiceProgress({ msgId: null, progress: 0, currentTimeSec: 0, durationSec: 0 });
        },
        onError: () => {
          setIsLoadingSpeechId(null);
          setSpeakingMessageId(null);
        },
      });
    },
    [isLoadingSpeechId, speakingMessageId, stopActiveSpeech, voiceSpeed]
  );

  const handleImageFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setImageError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setImageError('Please select a valid image file (JPEG, PNG, or WebP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setImageError('Photo must be under 10 MB.');
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    objectUrlsRef.current.add(previewUrl);

    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',').pop() || '' : result;
      if (!base64) {
        setImageError('Could not read the selected photo. Please try another.');
        return;
      }
      setPendingImage({
        previewUrl,
        base64,
        mimeType: file.type || 'image/jpeg',
        fileName: file.name,
      });
    };
    reader.onerror = () => {
      setImageError('Could not read the selected photo.');
    };
    reader.readAsDataURL(file);
  }, []);

  const clearPendingImage = useCallback(() => {
    setPendingImage(null);
    setImageError(null);
  }, []);

  const sendTriageTurn = useCallback(
    async (opts: {
      text?: string;
      voicePayload?: WhatsAppVoiceRecordingPayload;
    }) => {
      if (isSending) return;
      const trimmedText = (opts.text ?? '').trim();
      const attachedImage = pendingImage;
      const voicePayload = opts.voicePayload;

      if (!trimmedText && !voicePayload && !attachedImage) return;

      setImageError(null);
      setInputText('');
      setPendingImage(null);

      const userMsgId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (voicePayload?.audioUrl && voicePayload.audioUrl.startsWith('blob:')) {
        objectUrlsRef.current.add(voicePayload.audioUrl);
      }
      if (voicePayload?.audioBase64) {
        void saveRecordedVoiceNote(
          userMsgId,
          voicePayload.audioBase64,
          voicePayload.mimeType || 'audio/webm',
          voicePayload.durationSec
        );
      }

      const optimisticUserMsg: FirstAidChatMessage = {
        id: userMsgId,
        sender: 'user',
        createdAt: new Date().toISOString(),
        text: trimmedText || (voicePayload?.liveTranscript ? voicePayload.liveTranscript : attachedImage ? 'Attached photo for first aid triage' : ''),
        imagePreviewUrl: attachedImage?.previewUrl,
        voiceNote: voicePayload
          ? {
              audioUrl: voicePayload.audioUrl,
              durationSec: voicePayload.durationSec,
              waveform: voicePayload.waveform,
              transcript: voicePayload.liveTranscript || undefined,
            }
          : undefined,
      };

      const historyPayload = messages.slice(-10).map((m) => ({
        role: m.sender === 'user' ? ('user' as const) : ('assistant' as const),
        text: m.text || m.voiceNote?.transcript || '',
      }));

      setMessages((prev) => [...prev, optimisticUserMsg]);
      setIsSending(true);

      try {
        const res = await fetch('/api/first-aid/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmedText || undefined,
            audioBase64: voicePayload?.audioBase64 || undefined,
            audioMimeType: voicePayload?.mimeType || undefined,
            imageBase64: attachedImage?.base64 || undefined,
            imageMimeType: attachedImage?.mimeType || undefined,
            history: historyPayload,
            locationName: locationLabel,
            preferredLanguage: 'auto',
          }),
        });

        const data = await res.json();
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || 'Could not reach first aid responder.');
        }

        // Update user bubble transcript if audio was transcribed server-side
        if (voicePayload && typeof data.userTranscript === 'string' && data.userTranscript.trim()) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === userMsgId
                ? {
                    ...m,
                    voiceNote: m.voiceNote
                      ? { ...m.voiceNote, transcript: data.userTranscript.trim() }
                      : undefined,
                  }
                : m
            )
          );
        }

        const responderMsgId = `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const detectedLang: 'en' | 'si' | 'ta' =
          data.detectedLanguage === 'ta' || data.detectedLanguage === 'si' ? data.detectedLanguage : 'en';

        const resolvedSpoken =
          typeof data.spokenText === 'string' && data.spokenText.trim()
            ? data.spokenText.trim()
            : typeof data.spokenSummary === 'string' && data.spokenSummary.trim()
              ? data.spokenSummary.trim()
              : undefined;

        const responderMsg: FirstAidChatMessage = {
          id: responderMsgId,
          sender: 'responder',
          createdAt: new Date().toISOString(),
          text: String(data.replyText || 'Follow the safety steps below carefully.'),
          urgencyLevel: data.urgencyLevel || 'moderate',
          urgencyLabel: data.urgencyLabel || undefined,
          steps: Array.isArray(data.steps) ? data.steps : [],
          doNotList: Array.isArray(data.doNotList) ? data.doNotList : [],
          recommendEmergencyCall: Boolean(data.recommendEmergencyCall),
          emergencyReason: data.emergencyReason || null,
          suggestedFollowUps: Array.isArray(data.suggestedFollowUps) ? data.suggestedFollowUps : [],
          spokenText: resolvedSpoken,
          spokenSummary: resolvedSpoken,
          detectedLanguage: detectedLang,
        };

        setMessages((prev) => [...prev, responderMsg]);

        if (autoReadAloud && (responderMsg.spokenText || responderMsg.spokenSummary || responderMsg.text)) {
          void speakMessage(
            responderMsgId,
            responderMsg.spokenText || responderMsg.spokenSummary || responderMsg.text,
            detectedLang
          );
        }
      } catch (err: any) {
        const fallbackId = `err-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          {
            id: fallbackId,
            sender: 'responder',
            createdAt: new Date().toISOString(),
            text: err?.message || 'Connection interrupted. If someone is in immediate danger, call 1990 Suwa Seriya right now.',
            urgencyLevel: 'critical',
            urgencyLabel: 'Offline Safety Alert',
            steps: [
              'Call 1990 Suwa Seriya immediately for any breathing trouble, heavy bleeding, unconsciousness, or snakebite.',
              'Keep the person still, warm, and monitor breathing until help arrives.',
            ],
            doNotList: ['Do not leave an unresponsive person alone.'],
            recommendEmergencyCall: true,
            detectedLanguage: 'en',
          },
        ]);
      } finally {
        setIsSending(false);
      }
    },
    [autoReadAloud, isSending, locationLabel, messages, pendingImage, speakMessage]
  );

  const handleResetChat = useCallback(() => {
    stopActiveSpeech();
    setPendingImage(null);
    setInputText('');
    setMessages([buildWelcomeMessage()]);
  }, [stopActiveSpeech]);

  const radialSatellites = useMemo(
    () => [
      {
        id: 'emergency-numbers',
        icon: <PhoneCall className="w-4 h-4" />,
        ariaLabel: 'Emergency Hotlines',
        active: isEmergencyDrawerOpen,
        onSelect: () => setIsEmergencyDrawerOpen((v) => !v),
      },
      {
        id: 'nearest-hospital',
        icon: <Hospital className="w-4 h-4" />,
        ariaLabel: 'Nearest Hospital',
        onSelect: () => {
          const link = document.createElement('a');
          link.href = nearestHospitalUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.click();
        },
      },
      {
        id: 'auto-read',
        icon: autoReadAloud ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />,
        ariaLabel: autoReadAloud ? 'Auto Read-Aloud On' : 'Auto Read-Aloud Off',
        active: autoReadAloud,
        onSelect: () => {
          setAutoReadAloud((prev) => {
            if (prev) stopActiveSpeech();
            return !prev;
          });
        },
      },
      {
        id: 'clear-chat',
        icon: <Trash2 className="w-4 h-4" />,
        ariaLabel: 'Clear Chat',
        onSelect: handleResetChat,
      },
    ],
    [autoReadAloud, handleResetChat, isEmergencyDrawerOpen, nearestHospitalUrl, stopActiveSpeech]
  );

  const isStarterState = messages.length <= 1;

  return (
    <div className="fixed inset-0 z-40 flex flex-col w-screen h-[100dvh] bg-[#FAF7EE] overflow-hidden">
      {/* Hidden native camera / photo picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleImageFileSelect}
        className="hidden"
        aria-label="Attach injury photo"
      />

      {/* Sticky Full-Width Frosted-Glass WhatsApp Emergency Top Bar */}
      <header className="relative z-20 min-h-16 flex items-center justify-between gap-2.5 px-3 sm:px-6 pt-[max(0.625rem,env(safe-area-inset-top,0px))] pb-2.5 bg-[#31372B]/78 backdrop-blur-2xl text-[#FAF7EE] shrink-0 shadow-[0_12px_32px_-12px_rgba(30,34,26,0.38)]">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopActiveSpeech();
              setActiveView('catalog');
            }}
            aria-label="Back to Findora Marketplace"
            className="w-10 h-10 rounded-full bg-[#FAF7EE]/12 hover:bg-[#FAF7EE]/24 flex items-center justify-center text-[#FAF7EE] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#F95C4B] text-[#FAF7EE] flex items-center justify-center shadow-[0_8px_20px_-4px_rgba(249,92,75,0.65)] shrink-0">
            <HeartPulse className="w-5 h-5" />
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 shadow-sm" />
          </div>

          <div className="min-w-0">
            <h1 className="font-editorial text-sm sm:text-base font-bold text-[#FAF7EE] truncate leading-tight">
              Findora First Aid Responder
            </h1>
            <p className="text-[11px] text-[#FAF7EE]/75 truncate">
              {isSending ? 'typing first aid steps…' : `24/7 Ready · ${locationLabel}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* One-Tap 1990 Suwa Seriya Call Pill */}
          <a
            href="tel:1990"
            aria-label="Call 1990 Suwa Seriya Ambulance"
            className="h-10 px-3 sm:px-3.5 rounded-full bg-[#F95C4B] hover:bg-[#E14939] text-[#FAF7EE] font-mono font-bold text-xs flex items-center gap-1.5 shadow-[0_10px_24px_-6px_rgba(249,92,75,0.7)] transition-transform active:scale-95 whitespace-nowrap"
          >
            <PhoneCall className="w-3.5 h-3.5 shrink-0" />
            <span>1990</span>
          </a>

          {/* Circular Icon-Only Radial Settings Orb */}
          <RadialOrbitMenu
            satellites={radialSatellites}
            startDeg={100}
            endDeg={178}
            radius={78}
            triggerSize={40}
            satelliteSize={38}
            triggerAriaLabel="First aid responder tools"
            triggerIcon={<Settings className="w-4 h-4" />}
            rotateIconOnOpen
          />
        </div>
      </header>

      {/* Collapsible Emergency Hotlines Strip */}
      {isEmergencyDrawerOpen && (
        <div className="relative z-20 bg-[#FAF7EE]/65 backdrop-blur-2xl px-4 py-3 animate-in fade-in slide-in-from-top-2 duration-200 shadow-[0_12px_28px_-14px_rgba(49,55,43,0.14)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#31372B] flex items-center gap-1.5">
              <Siren className="w-4 h-4 text-[#F95C4B]" />
              Sri Lanka 24/7 Emergency Hotlines
            </span>
            <button
              type="button"
              onClick={() => setIsEmergencyDrawerOpen(false)}
              aria-label="Close emergency hotlines"
              className="w-7 h-7 rounded-full hover:bg-[#31372B]/10 flex items-center justify-center text-[#5C6355] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SRI_LANKA_EMERGENCY_NUMBERS.map((item) => (
              <a
                key={item.code}
                href={`tel:${item.code}`}
                className={`p-2.5 rounded-2xl transition-colors flex flex-col justify-between ${
                  item.critical
                    ? 'bg-[#F95C4B]/14 hover:bg-[#F95C4B]/22'
                    : 'bg-[#FAF7EE]/65 backdrop-blur-xl hover:bg-[#FAF7EE]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`font-mono text-sm font-bold ${item.critical ? 'text-[#C93B2B]' : 'text-[#31372B]'}`}>
                    {item.code}
                  </span>
                  <PhoneCall className={`w-3.5 h-3.5 ${item.critical ? 'text-[#F95C4B]' : 'text-[#5C6355]'}`} />
                </div>
                <span className="text-[11px] font-semibold text-[#31372B] mt-1 leading-tight">{item.name}</span>
                <span className="text-[10px] text-[#5C6355] leading-tight mt-0.5">{item.note}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Full-Bleed WhatsApp Chat Thread Canvas with Subtle Luxury Editorial Grid Wallpaper */}
      <div
        className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4 pb-6"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(49,55,43,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(49,55,43,0.03) 1px, transparent 1px), radial-gradient(circle at 18% 18%, rgba(249,92,75,0.07) 0%, transparent 48%), radial-gradient(circle at 82% 82%, rgba(49,55,43,0.06) 0%, transparent 50%)',
          backgroundSize: '28px 28px, 28px 28px, 100% 100%, 100% 100%',
          backgroundColor: '#F6F4F1',
        }}
      >
        <div className="max-w-4xl mx-auto w-full space-y-3.5">
        {/* Starter Emergency Quick-Action Chips */}
        {isStarterState && (
          <div className="p-4 rounded-3xl bg-[#FAF7EE]/58 backdrop-blur-2xl shadow-[0_14px_34px_-14px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.7)] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#31372B] flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#F95C4B]" />
                Quick Emergency Triage (EN / தமிழ் / සිංහල)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {EMERGENCY_QUICK_CHIPS.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  disabled={isSending}
                  onClick={() => void sendTriageTurn({ text: chip.prompt })}
                  className="px-3 py-1.5 rounded-full bg-[#FAF7EE]/60 hover:bg-[#F95C4B] hover:text-[#FAF7EE] text-[#31372B] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Chat Bubbles */}
        {messages.map((msg) => {
          const isUser = msg.sender === 'user';

          if (isUser) {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] sm:max-w-[75%] rounded-3xl rounded-tr-md px-4 py-3 bg-[#31372B]/92 backdrop-blur-xl text-[#FAF7EE] shadow-[0_12px_28px_-10px_rgba(49,55,43,0.28)] space-y-2">
                  {msg.imagePreviewUrl && (
                    <img
                      src={msg.imagePreviewUrl}
                      alt="Attached injury photo"
                      className="max-h-52 w-full object-cover rounded-2xl"
                    />
                  )}
                  {msg.voiceNote && (
                    <div className="space-y-1">
                      <VoiceNoteBubble
                        messageId={msg.id}
                        audioUrl={msg.voiceNote.audioUrl}
                        durationSec={msg.voiceNote.durationSec}
                        waveform={msg.voiceNote.waveform}
                        variant="user"
                      />
                      {msg.voiceNote.transcript && !msg.text && (
                        <p className="text-[11px] text-[#FAF7EE]/80 italic leading-snug">
                          &ldquo;{msg.voiceNote.transcript}&rdquo;
                        </p>
                      )}
                    </div>
                  )}
                  {msg.text && (
                    <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
                      {msg.text}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-1 text-[10px] text-[#FAF7EE]/65 font-mono tabular-nums">
                    <span>{formatChatTime(msg.createdAt)}</span>
                    <CheckCheck className="w-3.5 h-3.5 text-[#F95C4B]" />
                  </div>
                </div>
              </div>
            );
          }

          const urgencyMeta = getUrgencyBadgeMeta(msg.urgencyLevel);
          const isSpeakingThis = speakingMessageId === msg.id;
          const isLoadingThis = isLoadingSpeechId === msg.id;

          return (
            <div key={msg.id} className="flex justify-start">
              <div className="max-w-[92%] sm:max-w-[82%] rounded-3xl rounded-tl-md px-4 py-3.5 bg-[#FAF7EE]/62 backdrop-blur-2xl text-[#31372B] shadow-[0_14px_34px_-14px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.7)] space-y-3">
                {/* Triage Urgency Status */}
                {msg.urgencyLevel && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${urgencyMeta.bg}`}
                    >
                      {urgencyMeta.icon}
                      <span>{msg.urgencyLabel || urgencyMeta.fallbackLabel}</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#5C6355] tabular-nums">
                      {formatChatTime(msg.createdAt)}
                    </span>
                  </div>
                )}

                {/* Main Calm Responder Guidance */}
                <p className="text-xs sm:text-sm text-[#31372B] leading-relaxed font-medium">
                  {msg.text}
                </p>

                {/* Emergency Reason Callout */}
                {msg.recommendEmergencyCall && msg.emergencyReason && (
                  <div className="p-2.5 rounded-2xl bg-[#F95C4B]/14 text-xs text-[#9E2418] font-semibold flex items-start gap-2">
                    <Siren className="w-4 h-4 text-[#F95C4B] shrink-0 mt-0.5" />
                    <span>{msg.emergencyReason}</span>
                  </div>
                )}

                {/* Numbered Step-by-Step Checklist */}
                {msg.steps && msg.steps.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#5C6355] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Immediate First Aid Steps</span>
                    </div>
                    <ol className="space-y-1.5">
                      {msg.steps.map((step, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-[#FAF7EE]/55 text-xs text-[#31372B] leading-relaxed"
                        >
                          <span className="w-5 h-5 rounded-full bg-[#31372B] text-[#FAF7EE] text-[10px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span className="flex-1">{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Critical Do NOT Warning Strip */}
                {msg.doNotList && msg.doNotList.length > 0 && (
                  <div className="p-2.5 rounded-2xl bg-red-600/10 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-red-900 flex items-center gap-1.5">
                      <AlertOctagon className="w-3.5 h-3.5 text-[#F95C4B]" />
                      <span>Critical — Do NOT</span>
                    </div>
                    <ul className="space-y-1">
                      {msg.doNotList.map((warning, idx) => (
                        <li key={idx} className="text-xs text-red-950 leading-snug flex items-start gap-1.5">
                          <span className="text-[#F95C4B] font-bold">×</span>
                          <span>{warning}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Interactive Expressive Human Voice Note Bubble (Calm Kore Responder Voice) */}
                <div className="pt-1.5">
                  <VoiceNoteBubble
                    variant="companion"
                    label="Calm voice guide"
                    streamingState={{
                      isPlaying: isSpeakingThis,
                      isLoading: isLoadingThis,
                      progress: voiceProgress.msgId === msg.id ? voiceProgress.progress : 0,
                      currentTimeSec: voiceProgress.msgId === msg.id ? voiceProgress.currentTimeSec : 0,
                      durationSec:
                        voiceProgress.msgId === msg.id && voiceProgress.durationSec > 0
                          ? voiceProgress.durationSec
                          : estimateSpeechDurationSec(
                              msg.spokenText || msg.spokenSummary || `${msg.text} ${(msg.steps || []).slice(0, 3).join('. ')}`
                            ),
                      playbackRate: voiceSpeed,
                      onTogglePlay: () =>
                        void speakMessage(
                          msg.id,
                          msg.spokenText || msg.spokenSummary || `${msg.text} ${(msg.steps || []).slice(0, 3).join('. ')}`,
                          msg.detectedLanguage || 'en'
                        ),
                      onToggleSpeed: toggleVoiceSpeed,
                    }}
                  />
                </div>

                {/* Quick Action Pills: Call 1990 & Nearest Hospital */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <a
                    href="tel:1990"
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors ${
                      msg.recommendEmergencyCall
                        ? 'bg-[#F95C4B] hover:bg-[#E14939] text-[#FAF7EE] shadow-xs'
                        : 'bg-[#F95C4B]/14 hover:bg-[#F95C4B]/22 text-[#C93B2B]'
                    }`}
                  >
                    <PhoneCall className="w-3 h-3" />
                    <span>Call 1990</span>
                  </a>

                  <a
                    href={nearestHospitalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-full bg-[#31372B]/8 hover:bg-[#31372B]/14 text-[#31372B] text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Hospital className="w-3 h-3 text-[#C93B2B]" />
                    <span>Nearest Hospital</span>
                  </a>
                </div>

                {/* Clickable Follow-Up Chips */}
                {msg.suggestedFollowUps && msg.suggestedFollowUps.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {msg.suggestedFollowUps.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={isSending}
                        onClick={() => void sendTriageTurn({ text: q })}
                        className="px-2.5 py-1 rounded-full bg-[#FAF7EE]/65 hover:bg-[#31372B] hover:text-[#FAF7EE] text-[#5C6355] text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Typing Indicator Bubble */}
        {isSending && (
          <div className="flex justify-start">
            <div className="px-4 py-3 rounded-3xl rounded-tl-md bg-[#FAF7EE]/65 backdrop-blur-2xl shadow-[0_12px_28px_-12px_rgba(49,55,43,0.12)] flex items-center gap-2 text-xs text-[#5C6355]">
              <span className="flex gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F95C4B] animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-[#F95C4B] animate-bounce" style={{ animationDelay: '120ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-[#F95C4B] animate-bounce" style={{ animationDelay: '240ms' }} />
              </span>
              <span className="font-medium">Preparing first aid guidance…</span>
            </div>
          </div>
        )}

        <div ref={threadEndRef} />
        </div>
      </div>

      {/* Pending Photo Preview & Error Strip */}
      {(pendingImage || imageError) && (
        <div className="px-3 sm:px-4 py-2 bg-[#FAF7EE]/65 backdrop-blur-2xl flex items-center justify-between gap-3">
          {pendingImage ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={pendingImage.previewUrl}
                alt="Pending upload preview"
                className="w-11 h-11 rounded-xl object-cover shrink-0 shadow-xs"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#31372B] truncate">{pendingImage.fileName}</p>
                <p className="text-[11px] text-[#5C6355]">Ready to analyze — add a note or tap send</p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-red-700 font-medium">{imageError}</p>
          )}
          <div className="flex items-center gap-1.5 shrink-0">
            {pendingImage && !inputText.trim() && (
              <button
                type="button"
                disabled={isSending}
                onClick={() => void sendTriageTurn({ text: 'Please inspect this photo and give first aid steps.' })}
                className="px-3 py-1.5 rounded-full bg-[#F95C4B] text-[#FAF7EE] text-xs font-bold cursor-pointer"
              >
                Analyze Photo
              </button>
            )}
            <button
              type="button"
              onClick={clearPendingImage}
              aria-label="Remove attached photo"
              className="w-8 h-8 rounded-full bg-[#31372B]/10 hover:bg-[#31372B]/15 flex items-center justify-center text-[#31372B] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Full-Width Bottom WhatsApp Multimodal Input Bar (Camera + Text + Hold-to-Record Mic) */}
      <div className="relative z-20 px-3 sm:px-6 py-3 bg-[#FAF7EE]/58 backdrop-blur-2xl shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] shadow-[0_-8px_28px_-14px_rgba(49,55,43,0.10)]">
        <div className="max-w-4xl mx-auto w-full">
          <WhatsAppVoiceRecorder
            mode="chatbar"
            value={inputText}
            onChange={setInputText}
            onSendText={(txt) => void sendTriageTurn({ text: txt })}
            onVoiceSend={(payload) => void sendTriageTurn({ voicePayload: payload })}
            disabled={isSending}
            busy={isSending}
            placeholder="Describe injury, hold mic to speak, or snap photo…"
            leftAccessory={
              <button
                type="button"
                disabled={isSending}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach wound or emergency photo"
                title="Attach Photo"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  pendingImage
                    ? 'bg-[#F95C4B] text-[#FAF7EE]'
                    : 'bg-[#31372B]/8 hover:bg-[#31372B]/15 text-[#31372B]'
                }`}
              >
                <Camera className="w-4 h-4" />
              </button>
            }
          />
        </div>
      </div>
    </div>
  );
};
