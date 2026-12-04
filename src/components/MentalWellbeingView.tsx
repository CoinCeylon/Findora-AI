import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Heart,
  ShieldAlert,
  Phone,
  Volume2,
  VolumeX,
  RotateCcw,
  Wind,
  Smile,
  Settings,
  CheckCheck,
  X,
  ExternalLink,
  Globe,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RadialOrbitMenu, type RadialOrbitSatellite } from './RadialOrbitMenu';
import {
  WhatsAppVoiceRecorder,
  VoiceNoteBubble,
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
import type { MentalWellbeingLanguageCode, MentalWellbeingVerifiedContact } from '../types';

interface WellbeingChatMessage {
  id: string;
  role: 'user' | 'companion';
  text: string;
  timestamp: string;
  status?: 'sending' | 'sent' | 'read';
  language?: MentalWellbeingLanguageCode;
  // Voice note fields
  isVoiceNote?: boolean;
  audioUrl?: string;
  audioBase64?: string;
  audioMimeType?: string;
  durationSec?: number;
  waveform?: number[];
  transcript?: string;
  spokenText?: string;
  spokenSummary?: string;
  isGeneratingAudio?: boolean;
  // Crisis fields
  requiresImmediateSafetyAttention?: boolean;
  crisisHeadline?: string | null;
  crisisGuidanceText?: string | null;
  crisisContacts?: MentalWellbeingVerifiedContact[];
}

const DEFAULT_SRI_LANKA_HELPLINES: MentalWellbeingVerifiedContact[] = [
  {
    id: 'lk-nimh-1926',
    slug: 'lk-nimh-1926',
    countryCode: 'LK',
    countryName: 'Sri Lanka',
    category: 'mental_health_helpline',
    title: 'National Mental Health Helpline (NIMH)',
    summary: 'Free, confidential national mental health support line.',
    phoneNumber: '1926',
    availabilityHours: '24/7 · Sinhala, Tamil & English',
    languagesSupported: ['en', 'si', 'ta'],
    isEmergencyLine: false,
    whenToSeekCare: 'Call anytime for emotional distress or mental health guidance.',
    sourceName: 'NIMH Sri Lanka',
    sourceUrl: 'https://nimh.health.gov.lk',
  },
  {
    id: 'lk-suwa-seriya-1990',
    slug: 'lk-suwa-seriya-1990',
    countryCode: 'LK',
    countryName: 'Sri Lanka',
    category: 'emergency',
    title: 'Suwa Seriya Emergency Ambulance',
    summary: 'Immediate medical & crisis emergency response.',
    phoneNumber: '1990',
    availabilityHours: '24/7 Island-wide Emergency',
    languagesSupported: ['en', 'si', 'ta'],
    isEmergencyLine: true,
    whenToSeekCare: 'Call immediately for urgent medical or physical emergencies.',
    sourceName: '1990 Suwa Seriya',
    sourceUrl: 'https://1990.lk',
  },
  {
    id: 'lk-cccline-1333',
    slug: 'lk-cccline-1333',
    countryCode: 'LK',
    countryName: 'Sri Lanka',
    category: 'crisis_line',
    title: 'CCCline Emotional Support',
    summary: 'Free telephone counseling for anyone feeling overwhelmed.',
    phoneNumber: '1333',
    availabilityHours: '24/7 Confidential Helpline',
    languagesSupported: ['en', 'si', 'ta'],
    isEmergencyLine: false,
    whenToSeekCare: 'Call whenever you need a caring listener.',
    sourceName: 'CCC Foundation',
    sourceUrl: 'https://cccfoundation.org.au/cccline',
  },
  {
    id: 'lk-police-119',
    slug: 'lk-police-119',
    countryCode: 'LK',
    countryName: 'Sri Lanka',
    category: 'emergency',
    title: 'Sri Lanka Police Emergency',
    summary: 'Immediate physical safety & emergency protection.',
    phoneNumber: '119',
    availabilityHours: '24/7 Emergency',
    languagesSupported: ['en', 'si', 'ta'],
    isEmergencyLine: true,
    whenToSeekCare: 'Call immediately if you or someone else is in danger.',
    sourceName: 'Sri Lanka Police',
    sourceUrl: 'https://www.police.lk',
  },
];

const QUICK_STARTER_CHIPS = [
  { id: 'stressed', label: 'Feeling stressed today', text: 'I am feeling really stressed and overwhelmed today.' },
  { id: 'breathe', label: 'Need calm breathing', text: 'Can you guide me through a quick calm breathing moment?' },
  { id: 'sleep', label: "Can't sleep well", text: "My thoughts keep racing and I can't sleep well lately." },
  { id: 'tamil', label: 'மன அழுத்தமாக உள்ளது', text: 'இன்று எனக்கு மிகவும் மன அழுத்தமாக உள்ளது, கொஞ்சம் பேசலாமா?' },
];

const MOOD_OPTIONS = [
  { id: 'calm', label: 'Calm', prompt: 'I am checking in — feeling relatively calm right now.' },
  { id: 'anxious', label: 'Anxious', prompt: 'I am feeling anxious and restless right now.' },
  { id: 'stressed', label: 'Overwhelmed', prompt: 'Everything feels a bit overwhelming today.' },
  { id: 'low', label: 'Feeling Low', prompt: 'My energy feels heavy and low today.' },
  { id: 'grateful', label: 'Grateful', prompt: 'I want to share something small I feel grateful for today.' },
];

const COUNTRY_OPTIONS = [
  { code: 'LK', name: 'Sri Lanka' },
  { code: 'IN', name: 'India' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'US', name: 'United States' },
  { code: 'AU', name: 'Australia' },
  { code: 'CA', name: 'Canada' },
  { code: 'SG', name: 'Singapore' },
];

type BreathingPhase = 'inhale' | 'hold' | 'exhale';
const BREATHING_CYCLE: Array<{ phase: BreathingPhase; label: string; seconds: number }> = [
  { phase: 'inhale', label: 'Breathe in slowly', seconds: 4 },
  { phase: 'hold', label: 'Hold gently', seconds: 4 },
  { phase: 'exhale', label: 'Release softly', seconds: 6 },
];

function formatClockTime(date: Date = new Date()): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function makeInitialWelcomeMessage(): WellbeingChatMessage {
  return {
    id: `welcome_${Date.now()}`,
    role: 'companion',
    text: "Ayubowan · Vanakkam · Hello. I'm your private Findora Wellness Companion — type or hold the mic to share what's on your mind in Tamil, Sinhala, or English.",
    timestamp: formatClockTime(),
    language: 'en',
  };
}

export const MentalWellbeingView: React.FC = () => {
  const { setActiveView } = useApp();

  const [messages, setMessages] = useState<WellbeingChatMessage[]>(() => [makeInitialWelcomeMessage()]);
  const [composerText, setComposerText] = useState('');
  const [companionActivity, setCompanionActivity] = useState<'online' | 'typing' | 'recording'>('online');
  const [autoVoiceReply, setAutoVoiceReply] = useState(false);
  const [countryCode, setCountryCode] = useState('LK');
  const [helplines, setHelplines] = useState<MentalWellbeingVerifiedContact[]>(DEFAULT_SRI_LANKA_HELPLINES);

  // Interactive panels toggled from the top-right Circular Wellness Orb
  const [showMoodBar, setShowMoodBar] = useState(false);
  const [showBreathingOverlay, setShowBreathingOverlay] = useState(false);
  const [showCrisisDrawer, setShowCrisisDrawer] = useState(false);

  // Calm Breathing Timer state
  const [breathStepIdx, setBreathStepIdx] = useState(0);
  const [breathCountdown, setBreathCountdown] = useState(BREATHING_CYCLE[0].seconds);

  // Expressive Streaming Voice Note state
  const [activeVoiceMsgId, setActiveVoiceMsgId] = useState<string | null>(null);
  const [loadingVoiceMsgId, setLoadingVoiceMsgId] = useState<string | null>(null);
  const [voiceSpeed, setVoiceSpeed] = useState<HumanVoiceSpeed>(1);
  const [voiceProgress, setVoiceProgress] = useState<{
    msgId: string | null;
    progress: number;
    currentTimeSec: number;
    durationSec: number;
  }>({ msgId: null, progress: 0, currentTimeSec: 0, durationSec: 0 });

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  // Scroll cleanly to newest message
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, companionActivity]);

  // Revoke local audio ObjectURLs & stop expressive voice on unmount
  useEffect(() => {
    return () => {
      stopHumanVoice();
      objectUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      objectUrlsRef.current = [];
    };
  }, []);

  // Load verified crisis helplines whenever country changes
  useEffect(() => {
    let active = true;
    fetch(`/api/mental-wellbeing/resources?country=${encodeURIComponent(countryCode)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const fetchedContacts = data?.countryContext?.contacts || data?.contacts;
        if (data?.success && Array.isArray(fetchedContacts) && fetchedContacts.length > 0) {
          setHelplines(fetchedContacts);
        } else if (countryCode === 'LK') {
          setHelplines(DEFAULT_SRI_LANKA_HELPLINES);
        }
      })
      .catch(() => {
        if (active && countryCode === 'LK') {
          setHelplines(DEFAULT_SRI_LANKA_HELPLINES);
        }
      });
    return () => {
      active = false;
    };
  }, [countryCode]);

  // Calm 4-4-6 Breathing Timer loop
  useEffect(() => {
    if (!showBreathingOverlay) {
      setBreathStepIdx(0);
      setBreathCountdown(BREATHING_CYCLE[0].seconds);
      return;
    }

    const timer = window.setInterval(() => {
      setBreathCountdown((prev) => {
        if (prev > 1) return prev - 1;
        setBreathStepIdx((step) => {
          const next = (step + 1) % BREATHING_CYCLE.length;
          setBreathCountdown(BREATHING_CYCLE[next].seconds);
          return next;
        });
        return 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [showBreathingOverlay]);

  const stopCompanionVoice = useCallback(() => {
    stopHumanVoice();
    setActiveVoiceMsgId(null);
    setLoadingVoiceMsgId(null);
    setVoiceProgress({ msgId: null, progress: 0, currentTimeSec: 0, durationSec: 0 });
  }, []);

  const toggleCompanionVoiceSpeed = useCallback(() => {
    setVoiceSpeed((prev) => {
      const next: HumanVoiceSpeed = prev === 1 ? 1.25 : 1;
      setHumanVoicePlaybackRate(next);
      return next;
    });
  }, []);

  const playCompanionVoiceStream = useCallback(
    async (msgId: string, textToSpeak: string, lang?: MentalWellbeingLanguageCode) => {
      if (activeVoiceMsgId === msgId || loadingVoiceMsgId === msgId) {
        stopCompanionVoice();
        return;
      }

      stopCompanionVoice();
      const cleaned = textToSpeak.trim();
      if (!cleaned) return;

      const estDuration = estimateSpeechDurationSec(cleaned);
      setLoadingVoiceMsgId(msgId);
      setVoiceProgress({ msgId, progress: 0, currentTimeSec: 0, durationSec: estDuration });

      await speakHumanVoice(cleaned, {
        messageId: msgId,
        language: lang === 'ta' || lang === 'si' ? lang : 'auto',
        style: 'calm',
        persona: 'wellbeing',
        playbackRate: voiceSpeed,
        onStart: () => {
          setLoadingVoiceMsgId(null);
          setActiveVoiceMsgId(msgId);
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
          setLoadingVoiceMsgId(null);
          setActiveVoiceMsgId(null);
          setVoiceProgress({ msgId: null, progress: 0, currentTimeSec: 0, durationSec: 0 });
        },
        onError: () => {
          setLoadingVoiceMsgId(null);
          setActiveVoiceMsgId(null);
        },
      });
    },
    [activeVoiceMsgId, loadingVoiceMsgId, stopCompanionVoice, voiceSpeed]
  );

  const buildConversationHistoryPayload = useCallback((currentMessages: WellbeingChatMessage[]) => {
    return currentMessages
      .filter((m) => !m.id.startsWith('welcome_'))
      .slice(-10)
      .map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
        text: (m.transcript || m.text || '').trim().slice(0, 1000),
      }))
      .filter((t) => t.text.length > 0);
  }, []);

  const dispatchChatRequest = useCallback(
    async (opts: {
      userMsgId: string;
      message?: string;
      audioBase64?: string;
      mimeType?: string;
      historySnapshot: WellbeingChatMessage[];
    }) => {
      setCompanionActivity(autoVoiceReply ? 'recording' : 'typing');

      try {
        const res = await fetch('/api/mental-wellbeing/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: opts.message,
            audioBase64: opts.audioBase64,
            mimeType: opts.mimeType,
            preferredLanguage: 'auto',
            confirmedCountryCode: countryCode,
            wantAudioReply: false,
            conversationHistory: buildConversationHistoryPayload(opts.historySnapshot),
          }),
        });

        const data = await res.json();

        // Mark user bubble as read & attach verified transcript if it was a voice note
        setMessages((prev) =>
          prev.map((m) =>
            m.id === opts.userMsgId
              ? {
                  ...m,
                  status: 'read',
                  transcript:
                    m.isVoiceNote && data?.userTranscript
                      ? String(data.userTranscript).trim()
                      : m.transcript,
                }
              : m
          )
        );

        if (res.ok && data?.success) {
          const detectedLang = (data.detectedLanguage as MentalWellbeingLanguageCode) || 'en';
          const spokenText = String(data.spokenText || data.spokenSummary || data.replyText || '').trim();
          const companionMsg: WellbeingChatMessage = {
            id: `companion_${Date.now()}`,
            role: 'companion',
            text: String(data.replyText || '').trim(),
            timestamp: formatClockTime(),
            language: detectedLang,
            spokenText,
            spokenSummary: spokenText,
            requiresImmediateSafetyAttention: Boolean(data.requiresImmediateSafetyAttention),
            crisisHeadline: data.crisisHeadline || null,
            crisisGuidanceText: data.crisisGuidanceText || null,
            crisisContacts:
              Array.isArray(data.crisisContacts) && data.crisisContacts.length > 0
                ? data.crisisContacts
                : helplines,
          };

          setMessages((prev) => [...prev, companionMsg]);

          if (autoVoiceReply && spokenText) {
            void playCompanionVoiceStream(companionMsg.id, spokenText, detectedLang);
          }

          if (data.requiresImmediateSafetyAttention) {
            if (Array.isArray(data.crisisContacts) && data.crisisContacts.length > 0) {
              setHelplines(data.crisisContacts);
            }
            setShowCrisisDrawer(true);
          }
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: `companion_err_${Date.now()}`,
              role: 'companion',
              text:
                data?.error ||
                'I had a brief trouble connecting. Take a gentle breath and try sending your message again.',
              timestamp: formatClockTime(),
              language: 'en',
            },
          ]);
        }
      } catch {
        setMessages((prev) => [
          ...prev.map((m) => (m.id === opts.userMsgId ? { ...m, status: 'sent' as const } : m)),
          {
            id: `companion_net_${Date.now()}`,
            role: 'companion',
            text: 'Connection paused for a moment. Please try again whenever you are ready.',
            timestamp: formatClockTime(),
            language: 'en',
          },
        ]);
      } finally {
        setCompanionActivity('online');
      }
    },
    [autoVoiceReply, buildConversationHistoryPayload, countryCode, helplines, playCompanionVoiceStream]
  );

  const handleSendText = useCallback(
    (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned || companionActivity !== 'online') return;

      const userMsg: WellbeingChatMessage = {
        id: `user_${Date.now()}`,
        role: 'user',
        text: cleaned,
        timestamp: formatClockTime(),
        status: 'sent',
      };

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setComposerText('');
      setShowMoodBar(false);

      void dispatchChatRequest({
        userMsgId: userMsg.id,
        message: cleaned,
        historySnapshot: messages,
      });
    },
    [companionActivity, dispatchChatRequest, messages]
  );

  const handleVoiceSend = useCallback(
    (payload: WhatsAppVoiceRecordingPayload) => {
      if (companionActivity !== 'online') return;

      const userMsgId = `user_voice_${Date.now()}`;
      if (payload.audioUrl.startsWith('blob:')) {
        objectUrlsRef.current.push(payload.audioUrl);
      }
      if (payload.audioBase64) {
        void saveRecordedVoiceNote(
          userMsgId,
          payload.audioBase64,
          payload.mimeType || 'audio/webm',
          payload.durationSec
        );
      }

      const userMsg: WellbeingChatMessage = {
        id: userMsgId,
        role: 'user',
        text: payload.liveTranscript || 'Voice note',
        timestamp: formatClockTime(),
        status: 'sent',
        isVoiceNote: true,
        audioUrl: payload.audioUrl,
        durationSec: payload.durationSec,
        waveform: payload.waveform,
        transcript: payload.liveTranscript || undefined,
      };

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setShowMoodBar(false);

      void dispatchChatRequest({
        userMsgId: userMsg.id,
        audioBase64: payload.audioBase64,
        mimeType: payload.mimeType,
        message: payload.liveTranscript || undefined,
        historySnapshot: messages,
      });
    },
    [companionActivity, dispatchChatRequest, messages]
  );

  const handleResetChat = useCallback(() => {
    stopCompanionVoice();
    objectUrlsRef.current.forEach((url) => {
      try {
        if (url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      } catch {
        // ignore
      }
    });
    objectUrlsRef.current = [];
    setMessages([makeInitialWelcomeMessage()]);
    setComposerText('');
    setShowMoodBar(false);
    setShowBreathingOverlay(false);
  }, [stopCompanionVoice]);

  const headerSatellites: RadialOrbitSatellite[] = useMemo(
    () => [
      {
        id: 'mood',
        icon: <Smile className="w-[17px] h-[17px]" />,
        ariaLabel: 'Mood Check-in',
        active: showMoodBar,
        onSelect: () => {
          setShowMoodBar((v) => !v);
          setShowBreathingOverlay(false);
        },
      },
      {
        id: 'breathing',
        icon: <Wind className="w-[17px] h-[17px]" />,
        ariaLabel: 'Calm Breathing Exercise',
        active: showBreathingOverlay,
        onSelect: () => {
          setShowBreathingOverlay((v) => !v);
          setShowMoodBar(false);
        },
      },
      {
        id: 'voice-reply',
        icon: autoVoiceReply ? (
          <Volume2 className="w-[17px] h-[17px]" />
        ) : (
          <VolumeX className="w-[17px] h-[17px]" />
        ),
        ariaLabel: autoVoiceReply ? 'Disable automatic voice replies' : 'Enable automatic voice replies',
        active: autoVoiceReply,
        onSelect: () => setAutoVoiceReply((v) => !v),
      },
      {
        id: 'crisis',
        icon: <ShieldAlert className="w-[17px] h-[17px]" />,
        ariaLabel: 'Urgent Crisis Helplines',
        active: showCrisisDrawer,
        onSelect: () => setShowCrisisDrawer((v) => !v),
      },
      {
        id: 'reset',
        icon: <RotateCcw className="w-[17px] h-[17px]" />,
        ariaLabel: 'Clear chat session',
        onSelect: handleResetChat,
      },
    ],
    [autoVoiceReply, handleResetChat, showBreathingOverlay, showCrisisDrawer, showMoodBar]
  );

  const currentBreath = BREATHING_CYCLE[breathStepIdx];
  const isInitialState = messages.length <= 1;

  return (
    <div className="fixed inset-0 z-40 flex flex-col w-screen h-[100dvh] bg-[#FAF7EE] overflow-hidden">
      {/* Sticky Full-Width Frosted-Glass WhatsApp Top Chat Header */}
      <header className="relative z-20 shrink-0 min-h-16 px-3 sm:px-6 pt-[max(0.625rem,env(safe-area-inset-top,0px))] pb-2.5 bg-[#FAF7EE]/58 backdrop-blur-2xl flex items-center justify-between gap-3 shadow-[0_8px_28px_-14px_rgba(49,55,43,0.12)]">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopHumanVoice();
              setActiveView('catalog');
            }}
            aria-label="Back to Findora"
            className="w-10 h-10 rounded-full bg-[#FAF7EE]/55 backdrop-blur-xl hover:bg-[#FAF7EE]/85 text-[#31372B] shadow-[0_6px_18px_-8px_rgba(49,55,43,0.14),inset_0_1px_0_rgba(255,255,255,0.65)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

            {/* Companion Avatar with Live Status Dot */}
            <div className="relative w-10 h-10 rounded-full bg-[#31372B] text-[#FAF7EE] flex items-center justify-center shrink-0 shadow-[0_8px_18px_-6px_rgba(49,55,43,0.28)]">
              <Heart className="w-4 h-4 text-[#F95C4B] fill-[#F95C4B]" />
              <span
                aria-hidden="true"
                className={`absolute bottom-0 right-0 w-3 h-3 rounded-full shadow-sm ${
                  companionActivity === 'online'
                    ? 'bg-emerald-500'
                    : 'bg-[#F95C4B] animate-pulse'
                }`}
              />
            </div>

            <div className="min-w-0">
              <h1 className="font-editorial text-sm sm:text-base font-bold text-[#31372B] truncate leading-tight">
                Findora Wellness Companion
              </h1>
              <p className="text-[11px] sm:text-xs font-medium leading-tight mt-0.5 truncate">
                {companionActivity === 'typing' ? (
                  <span className="text-[#F95C4B]">typing...</span>
                ) : companionActivity === 'recording' ? (
                  <span className="text-[#F95C4B]">recording audio...</span>
                ) : (
                  <span className="text-emerald-700">Online · Private session</span>
                )}
              </p>
            </div>
          </div>

          {/* Right Controls: Compact Crisis Quick Orb + Circular Wellness Settings Radial Orb */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCrisisDrawer((v) => !v)}
              aria-label="Urgent crisis helplines"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                showCrisisDrawer
                  ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-[0_10px_22px_-6px_rgba(249,92,75,0.5)]'
                  : 'bg-[#FAF7EE]/55 backdrop-blur-xl hover:bg-[#F95C4B]/14 text-[#F95C4B] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
            </button>

            <RadialOrbitMenu
              satellites={headerSatellites}
              triggerIcon={<Settings className="w-[18px] h-[18px]" strokeWidth={2} />}
              triggerAriaLabel="Wellness tools"
              startDeg={100}
              endDeg={178}
              radius={78}
              triggerSize={40}
              satelliteSize={38}
              rotateIconOnOpen={true}
              showActiveDot={autoVoiceReply || showMoodBar || showBreathingOverlay}
            />
          </div>
        </header>

        {/* Optional 1-Tap Mood Check-In Strip */}
        {showMoodBar && (
          <div className="shrink-0 px-4 py-2.5 bg-[#FAF7EE]/62 backdrop-blur-2xl flex items-center justify-between gap-2 overflow-x-auto shadow-[0_8px_20px_-14px_rgba(49,55,43,0.12)]">
            <div className="flex items-center gap-1.5">
              {MOOD_OPTIONS.map((mood) => (
                <button
                  key={mood.id}
                  type="button"
                  onClick={() => handleSendText(mood.prompt)}
                  className="px-3 py-1.5 rounded-full bg-[#FAF7EE]/55 backdrop-blur-xl hover:bg-[#31372B] hover:text-[#FAF7EE] text-[#31372B] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
                >
                  {mood.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowMoodBar(false)}
              aria-label="Close mood check-in"
              className="w-7 h-7 rounded-full text-[#5C6355] hover:text-[#31372B] hover:bg-[#31372B]/8 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Full-Bleed Scrollable WhatsApp Chat Thread with Subtle Luxury Editorial Grid Wallpaper */}
        <main
          className="relative flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4 pb-6"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(49,55,43,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(49,55,43,0.03) 1px, transparent 1px), radial-gradient(circle at 18% 15%, rgba(249,92,75,0.07) 0%, transparent 48%), radial-gradient(circle at 82% 85%, rgba(49,55,43,0.06) 0%, transparent 50%)',
            backgroundSize: '28px 28px, 28px 28px, 100% 100%, 100% 100%',
            backgroundColor: '#F6F4F1',
          }}
        >
          <div className="max-w-4xl mx-auto w-full space-y-3">
          {/* Today Date Label */}
          <div className="flex justify-center pb-1">
            <span className="px-3.5 py-1 rounded-full bg-[#FAF7EE]/55 backdrop-blur-xl text-[11px] font-medium text-[#5C6355] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
              Today · End-to-session private chat
            </span>
          </div>

          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[86%] sm:max-w-[76%] px-4 py-3 ${
                    isUser
                      ? 'bg-[#31372B]/92 backdrop-blur-xl text-[#FAF7EE] rounded-3xl rounded-tr-md shadow-[0_12px_28px_-10px_rgba(49,55,43,0.28)]'
                      : 'bg-[#FAF7EE]/62 backdrop-blur-2xl text-[#31372B] rounded-3xl rounded-tl-md shadow-[0_14px_34px_-14px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.7)]'
                  }`}
                >
                  {/* User Voice Note Bubble */}
                  {isUser && msg.isVoiceNote ? (
                    <div className="space-y-1.5">
                      <VoiceNoteBubble
                        messageId={msg.id}
                        variant="user"
                        audioUrl={msg.audioUrl}
                        durationSec={msg.durationSec}
                        waveform={msg.waveform}
                      />
                      {msg.transcript && msg.transcript !== 'Voice note' && (
                        <p className="text-xs text-[#FAF7EE]/80 pt-1.5 leading-relaxed">
                          “{msg.transcript}”
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                      {msg.text}
                    </p>
                  )}

                  {/* Companion Zero-Wait Expressive Human Voice Note Bubble */}
                  {!isUser && !msg.id.startsWith('welcome_') && (
                    <div className="mt-2.5 pt-1.5">
                      <VoiceNoteBubble
                        variant="companion"
                        label="Human voice"
                        streamingState={{
                          isPlaying: activeVoiceMsgId === msg.id,
                          isLoading: loadingVoiceMsgId === msg.id,
                          progress: voiceProgress.msgId === msg.id ? voiceProgress.progress : 0,
                          currentTimeSec: voiceProgress.msgId === msg.id ? voiceProgress.currentTimeSec : 0,
                          durationSec:
                            voiceProgress.msgId === msg.id && voiceProgress.durationSec > 0
                              ? voiceProgress.durationSec
                              : estimateSpeechDurationSec(msg.spokenText || msg.spokenSummary || msg.text),
                          playbackRate: voiceSpeed,
                          onTogglePlay: () =>
                            void playCompanionVoiceStream(
                              msg.id,
                              msg.spokenText || msg.spokenSummary || msg.text,
                              msg.language
                            ),
                          onToggleSpeed: toggleCompanionVoiceSpeed,
                        }}
                      />
                    </div>
                  )}

                  {/* Inline Urgent Crisis Support Card if high-risk detected */}
                  {!isUser && msg.requiresImmediateSafetyAttention && (
                    <div className="mt-3 rounded-2xl bg-[#F95C4B]/12 backdrop-blur-xl p-3 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#31372B]">
                        <ShieldAlert className="w-4 h-4 text-[#F95C4B] shrink-0" />
                        <span>{msg.crisisHeadline || 'Immediate Human Support Available Now'}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {(msg.crisisContacts || helplines).slice(0, 4).map((c) => (
                          <a
                            key={c.id}
                            href={`tel:${c.phoneNumber.replace(/[^+\d]/g, '')}`}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF7EE]/72 hover:bg-[#31372B] hover:text-[#FAF7EE] text-[#31372B] transition-colors text-xs font-semibold shadow-xs"
                          >
                            <span className="truncate">{c.title}</span>
                            <span className="inline-flex items-center gap-1 font-mono text-[#F95C4B] shrink-0">
                              <Phone className="w-3 h-3" />
                              {c.phoneNumber}
                            </span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Timestamp + WhatsApp Double-Tick Read Status */}
                  <div
                    className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                      isUser ? 'text-[#FAF7EE]/65' : 'text-[#5C6355]'
                    }`}
                  >
                    <span>{msg.timestamp}</span>
                    {isUser && (
                      <CheckCheck
                        className={`w-3.5 h-3.5 ${
                          msg.status === 'read' ? 'text-[#F95C4B]' : 'text-[#FAF7EE]/55'
                        }`}
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Animated Companion Typing / Recording Audio Bubble */}
          {companionActivity !== 'online' && (
            <div className="flex items-start">
              <div className="px-4 py-3 rounded-3xl rounded-tl-md bg-[#FAF7EE]/65 backdrop-blur-2xl shadow-[0_12px_28px_-12px_rgba(49,55,43,0.12)] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#F95C4B] animate-bounce [animation-delay:0ms]" />
                <span className="w-2 h-2 rounded-full bg-[#F95C4B]/75 animate-bounce [animation-delay:150ms]" />
                <span className="w-2 h-2 rounded-full bg-[#F95C4B]/50 animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          )}

          <div ref={threadEndRef} />

          {/* Interactive Calm Breathing Mini-Overlay */}
          {showBreathingOverlay && (
            <div className="sticky bottom-3 left-0 right-0 z-20 mx-auto max-w-sm rounded-3xl findora-glass-dark text-[#FAF7EE] p-5 flex flex-col items-center gap-3">
              <div className="w-full flex items-center justify-between">
                <span className="text-xs font-semibold text-[#E8DEC8] inline-flex items-center gap-1.5">
                  <Wind className="w-3.5 h-3.5 text-[#F95C4B]" />
                  Calm Breathing · 4-4-6
                </span>
                <button
                  type="button"
                  onClick={() => setShowBreathingOverlay(false)}
                  aria-label="Close breathing exercise"
                  className="w-7 h-7 rounded-full bg-[#FAF7EE]/10 hover:bg-[#FAF7EE]/20 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative w-28 h-28 flex items-center justify-center my-1">
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full bg-[#F95C4B]/25 transition-transform duration-1000 ease-in-out ${
                    currentBreath.phase === 'inhale'
                      ? 'scale-110'
                      : currentBreath.phase === 'hold'
                        ? 'scale-110'
                        : 'scale-75'
                  }`}
                />
                <span
                  className={`relative w-20 h-20 rounded-full bg-[#FAF7EE]/14 shadow-[0_0_28px_rgba(249,92,75,0.45)] flex items-center justify-center font-mono text-2xl font-bold transition-transform duration-1000 ease-in-out ${
                    currentBreath.phase === 'exhale' ? 'scale-90' : 'scale-100'
                  }`}
                >
                  {breathCountdown}
                </span>
              </div>

              <p className="text-sm font-semibold text-[#FAF7EE]">{currentBreath.label}</p>
            </div>
          )}
          </div>
        </main>

        {/* Smart Quick-Reply Chips (Shown Only When Chat Starts) */}
        {isInitialState && companionActivity === 'online' && (
          <div className="shrink-0 px-3 sm:px-6 pt-2.5 pb-1 bg-[#FAF7EE]/45 backdrop-blur-xl">
            <div className="max-w-4xl mx-auto w-full flex items-center gap-2 overflow-x-auto">
              {QUICK_STARTER_CHIPS.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => handleSendText(chip.text)}
                  className="shrink-0 px-3.5 py-1.5 rounded-full bg-[#FAF7EE]/62 backdrop-blur-xl hover:bg-[#31372B] hover:text-[#FAF7EE] text-[#31372B] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shadow-[0_6px_16px_-8px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.65)]"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Full-Width Bottom WhatsApp Interactive Input & Voice Note Bar */}
        <footer className="relative z-20 shrink-0 px-3 sm:px-6 py-3 bg-[#FAF7EE]/58 backdrop-blur-2xl pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] shadow-[0_-8px_28px_-14px_rgba(49,55,43,0.10)]">
          <div className="max-w-4xl mx-auto w-full">
            <WhatsAppVoiceRecorder
              mode="chatbar"
              value={composerText}
              onChange={setComposerText}
              onSendText={handleSendText}
              onVoiceSend={handleVoiceSend}
              busy={companionActivity !== 'online'}
              placeholder="Message or hold mic to speak..."
              speechLangCode="en-US"
            />
          </div>
        </footer>

        {/* Verified Crisis Helpline Slide-Over Drawer */}
        {showCrisisDrawer && (
          <div className="absolute inset-0 z-50 bg-[#31372B]/35 backdrop-blur-sm flex justify-end">
            <div className="w-full max-w-sm h-full findora-glass-elevated shadow-2xl flex flex-col">
              <div className="px-4 py-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-[#F95C4B]" />
                  <h2 className="font-editorial text-base font-bold text-[#31372B]">
                    Verified Crisis Helplines
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCrisisDrawer(false)}
                  aria-label="Close crisis helplines"
                  className="w-8 h-8 rounded-full hover:bg-[#31372B]/10 text-[#31372B] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto flex-1">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#5C6355] shrink-0" />
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    aria-label="Select country for crisis helplines"
                    className="flex-1 h-9 px-3 glass-input text-xs font-semibold text-[#31372B]"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <p className="text-xs text-[#5C6355] leading-relaxed">
                  If you or someone near you feels unsafe or in immediate distress, please reach out directly to a trained human responder below.
                </p>

                <div className="space-y-2.5">
                  {helplines.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-[#FAF7EE]/55 backdrop-blur-xl p-3.5 space-y-2 shadow-[0_8px_20px_-10px_rgba(49,55,43,0.10),inset_0_1px_0_rgba(255,255,255,0.6)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#31372B] leading-snug">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[#5C6355] mt-0.5">
                            {item.availabilityHours}
                          </p>
                        </div>
                        <a
                          href={`tel:${item.phoneNumber.replace(/[^+\d]/g, '')}`}
                          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F95C4B] hover:bg-[#E04C3C] text-[#FAF7EE] text-xs font-bold shadow-xs"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>{item.phoneNumber}</span>
                        </a>
                      </div>
                      {item.summary && (
                        <p className="text-xs text-[#5C6355] leading-relaxed">{item.summary}</p>
                      )}
                      {item.sourceUrl && (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#31372B] hover:text-[#F95C4B]"
                        >
                          <span>{item.sourceName || 'Official resource'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
    </div>
  );
};

export default MentalWellbeingView;
