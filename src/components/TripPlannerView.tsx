import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BedDouble,
  Bookmark,
  BookmarkCheck,
  CalendarDays,
  Car,
  Check,
  CheckCheck,
  Clock,
  Compass,
  ExternalLink,
  Fuel,
  HeartHandshake,
  MapPin,
  Navigation,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  Route,
  Settings,
  Sparkles,
  Star,
  Utensils,
  Volume2,
  VolumeX,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RadialOrbitMenu, type RadialOrbitSatellite } from './RadialOrbitMenu';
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

type TripServiceId = 'stays' | 'rides' | 'dining' | 'tours' | 'mechanics' | 'ayurveda';

interface TripCalculationCard {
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

interface TripCategorizedServiceSection {
  categoryId: TripServiceId;
  categoryTitle: string;
  estimatedCostLkr: string;
  highlights: string[];
  localTip: string;
}

interface TripDayStop {
  day: number;
  title: string;
  stops: string[];
}

interface TripMarketplaceMatch {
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

interface TripChatMessage {
  id: string;
  sender: 'user' | 'concierge';
  createdAt: string;
  text: string;
  voiceNote?: {
    audioUrl: string;
    durationSec: number;
    waveform: number[];
    transcript?: string;
  };
  selectedServiceLabels?: string[];
  destinationFocus?: string | null;
  tripCalculation?: TripCalculationCard | null;
  askServiceExpectations?: boolean;
  serviceQuestionText?: string | null;
  recommendedServiceIds?: TripServiceId[];
  categorizedPlan?: TripCategorizedServiceSection[];
  dayByDay?: TripDayStop[];
  marketplaceMatches?: TripMarketplaceMatch[];
  suggestedFollowUps?: string[];
  spokenText?: string;
  spokenSummary?: string;
  detectedLanguage?: 'en' | 'si' | 'ta';
}

interface SavedTripSummary {
  id: string;
  savedAt: string;
  routeSummary: string;
  destination: string;
  days: number;
  distanceKm: number;
  budgetMinLkr: number;
  budgetMaxLkr: number;
}

const SAVED_TRIPS_STORAGE_KEY = 'findora_saved_concierge_trips_v1';

const SERVICE_PILL_OPTIONS: Array<{
  id: TripServiceId;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
}> = [
  { id: 'stays', label: 'Stays & Villas', shortLabel: 'Stays', icon: <BedDouble className="w-3.5 h-3.5" /> },
  { id: 'rides', label: 'Rides & Rentals', shortLabel: 'Transport', icon: <Car className="w-3.5 h-3.5" /> },
  { id: 'dining', label: 'Local Food & Dining', shortLabel: 'Dining', icon: <Utensils className="w-3.5 h-3.5" /> },
  { id: 'tours', label: 'Guided Tours', shortLabel: 'Experiences', icon: <Compass className="w-3.5 h-3.5" /> },
  { id: 'mechanics', label: 'Mechanics & Support', shortLabel: 'Support', icon: <Wrench className="w-3.5 h-3.5" /> },
  { id: 'ayurveda', label: 'Ayurveda & Wellness', shortLabel: 'Wellness', icon: <HeartHandshake className="w-3.5 h-3.5" /> },
];

const QUICK_DESTINATION_PROMPTS = [
  { id: 'ella', label: 'Vavuniya to Ella · 3 days', prompt: 'Vavuniya to Ella 3 days trip' },
  { id: 'kandy', label: 'Kandy weekend trip', prompt: 'Kandy weekend trip from Colombo' },
  { id: 'galle', label: 'Galle & Mirissa · 2 days', prompt: 'Colombo to Galle and Mirissa 2 days coastal trip' },
  { id: 'jaffna', label: 'Jaffna cultural circuit', prompt: 'Jaffna 3 days cultural & food trip' },
  { id: 'sigiriya', label: 'Sigiriya & Dambulla', prompt: 'Sigiriya and Dambulla 2 days heritage trip' },
];

const ORIGIN_CITY_OPTIONS = [
  'Colombo',
  'Vavuniya',
  'Kandy',
  'Jaffna',
  'Galle',
  'Negombo',
  'Kurunegala',
  'Anuradhapura',
  'Trincomalee',
  'Batticaloa',
];

function formatClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function getServicePillMeta(id: TripServiceId) {
  return SERVICE_PILL_OPTIONS.find((item) => item.id === id) || SERVICE_PILL_OPTIONS[0];
}

function makeWelcomeMessage(originCity: string): TripChatMessage {
  return {
    id: `concierge-welcome-${Date.now()}`,
    sender: 'concierge',
    createdAt: new Date().toISOString(),
    text: `Ayubowan & Vanakkam! I am Findora Trip Concierge. Tell me where you want to travel from ${originCity} (type or hold the mic to speak in English, தமிழ், or සිංහල) and I will calculate your route, budget, and match verified local stays, rides, food, and services.`,
    spokenSummary: `Welcome to Findora Trip Concierge. Tell me your Sri Lanka destination or hold the mic to plan your route, budget, stays, and local services.`,
    detectedLanguage: 'en',
  };
}

export const TripPlannerView: React.FC = () => {
  const {
    setActiveView,
    location,
    globalCurrency,
    formatDisplayPrice,
    products,
    stores,
    openProductDetail,
    openServiceDetail,
  } = useApp();

  const formatTripLkr = useCallback(
    (amountLkr: number) => formatDisplayPrice(amountLkr, 'LKR').formatted,
    [formatDisplayPrice]
  );

  const defaultOrigin = useMemo(() => {
    const city = location?.city || location?.district;
    return city && city.trim() ? city.trim() : 'Colombo';
  }, [location?.city, location?.district]);

  const [originCity, setOriginCity] = useState<string>(defaultOrigin);
  const [activeDestination, setActiveDestination] = useState<string | null>(null);
  const [messages, setMessages] = useState<TripChatMessage[]>(() => [makeWelcomeMessage(defaultOrigin)]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Per-message interactive multi-select service expectation pills
  const [selectedServicesByMsg, setSelectedServicesByMsg] = useState<Record<string, TripServiceId[]>>({});
  const [submittedServiceMsgIds, setSubmittedServiceMsgIds] = useState<Record<string, boolean>>({});

  // Audio playback & header drawers
  const [autoReadAloud, setAutoReadAloud] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [loadingSpeechId, setLoadingSpeechId] = useState<string | null>(null);
  const [voiceSpeed, setVoiceSpeed] = useState<HumanVoiceSpeed>(1);
  const [voiceProgress, setVoiceProgress] = useState<{
    msgId: string | null;
    progress: number;
    currentTimeSec: number;
    durationSec: number;
  }>({ msgId: null, progress: 0, currentTimeSec: 0, durationSec: 0 });
  const [showOriginPicker, setShowOriginPicker] = useState(false);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [savedTrips, setSavedTrips] = useState<SavedTripSummary[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_TRIPS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isSending]);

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
      objectUrlsRef.current.clear();
    };
  }, []);

  const persistSavedTrips = useCallback((next: SavedTripSummary[]) => {
    setSavedTrips(next);
    try {
      localStorage.setItem(SAVED_TRIPS_STORAGE_KEY, JSON.stringify(next.slice(0, 20)));
    } catch {
      // ignore storage quota
    }
  }, []);

  const toggleSaveTripCard = useCallback(
    (calc: TripCalculationCard) => {
      const exists = savedTrips.some(
        (t) =>
          t.destination.toLowerCase() === calc.destination.toLowerCase() &&
          t.days === calc.days &&
          t.distanceKm === calc.distanceKm
      );
      if (exists) {
        persistSavedTrips(
          savedTrips.filter(
            (t) =>
              !(
                t.destination.toLowerCase() === calc.destination.toLowerCase() &&
                t.days === calc.days &&
                t.distanceKm === calc.distanceKm
              )
          )
        );
      } else {
        const entry: SavedTripSummary = {
          id: `trip-${Date.now()}`,
          savedAt: new Date().toLocaleDateString(),
          routeSummary: calc.routeSummary,
          destination: calc.destination,
          days: calc.days,
          distanceKm: calc.distanceKm,
          budgetMinLkr: calc.budgetMinLkr,
          budgetMaxLkr: calc.budgetMaxLkr,
        };
        persistSavedTrips([entry, ...savedTrips]);
      }
    },
    [persistSavedTrips, savedTrips]
  );

  const stopSpeech = useCallback(() => {
    stopHumanVoice();
    setSpeakingMessageId(null);
    setLoadingSpeechId(null);
    setVoiceProgress({ msgId: null, progress: 0, currentTimeSec: 0, durationSec: 0 });
  }, []);

  const toggleVoiceSpeed = useCallback(() => {
    setVoiceSpeed((prev) => {
      const next: HumanVoiceSpeed = prev === 1 ? 1.25 : 1;
      setHumanVoicePlaybackRate(next);
      return next;
    });
  }, []);

  const speakBubble = useCallback(
    async (msgId: string, textToSpeak: string, lang: 'en' | 'si' | 'ta' = 'en') => {
      if (speakingMessageId === msgId || loadingSpeechId === msgId) {
        stopSpeech();
        return;
      }
      stopSpeech();
      const cleaned = textToSpeak.trim();
      if (!cleaned) return;

      const estDur = estimateSpeechDurationSec(cleaned);
      setLoadingSpeechId(msgId);
      setVoiceProgress({ msgId, progress: 0, currentTimeSec: 0, durationSec: estDur });

      await speakHumanVoice(cleaned, {
        messageId: msgId,
        language: lang,
        style: 'concierge',
        persona: 'concierge',
        playbackRate: voiceSpeed,
        onStart: () => {
          setLoadingSpeechId(null);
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
          setLoadingSpeechId(null);
          setSpeakingMessageId(null);
          setVoiceProgress({ msgId: null, progress: 0, currentTimeSec: 0, durationSec: 0 });
        },
        onError: () => {
          setLoadingSpeechId(null);
          setSpeakingMessageId(null);
        },
      });
    },
    [loadingSpeechId, speakingMessageId, stopSpeech, voiceSpeed]
  );

  // Client-side enrichment if server DB returned few items for the selected destination/categories
  const enrichMatchesFromContext = useCallback(
    (
      serverMatches: TripMarketplaceMatch[],
      destName: string | null,
      selectedServices: TripServiceId[]
    ): TripMarketplaceMatch[] => {
      if (serverMatches.length >= 6) return serverMatches;
      const destLower = (destName || '').toLowerCase();
      const wanted = new Set<TripServiceId>(
        selectedServices.length > 0 ? selectedServices : ['stays', 'rides', 'dining', 'tours', 'mechanics', 'ayurveda']
      );
      const existingIds = new Set(serverMatches.map((m) => `${m.kind}:${m.id}`));
      const extras: TripMarketplaceMatch[] = [];

      const classify = (txt: string): TripServiceId => {
        const l = txt.toLowerCase();
        if (/(hotel|villa|resort|stay|room|homestay|lodge|guesthouse|bungalow)/.test(l)) return 'stays';
        if (/(taxi|ride|driver|van|car|tuk|scooter|bike|rental|transport|vehicle)/.test(l)) return 'rides';
        if (/(food|dining|restaurant|cafe|bakery|curry|meal|coffee|tea|snack|seafood|biryani|kottu)/.test(l)) return 'dining';
        if (/(mechanic|garage|tyre|tire|repair|tow|battery|roadside|auto)/.test(l)) return 'mechanics';
        if (/(ayurveda|spa|massage|wellness|herbal|yoga|therapy|clinic)/.test(l)) return 'ayurveda';
        return 'tours';
      };

      for (const prod of products || []) {
        if (extras.length + serverMatches.length >= 9) break;
        const key = `product:${prod.id}`;
        if (existingIds.has(key)) continue;
        const st = (stores || []).find((s) => s.id === prod.storeId);
        const city = st?.location?.city || st?.location?.district || 'Sri Lanka';
        const combined = `${prod.title} ${prod.category || prod.categoryId || ''} ${prod.description || ''} ${st?.name || ''}`;
        const catId = classify(combined);
        if (!wanted.has(catId)) continue;
        const matchesDest = !destLower || `${city} ${prod.title}`.toLowerCase().includes(destLower);
        if (!matchesDest && extras.length >= 3) continue;

        existingIds.add(key);
        extras.push({
          id: String(prod.id),
          kind: 'product',
          categoryId: catId,
          title: prod.title,
          subtitle: String(prod.category || prod.categoryId || st?.name || 'Findora Verified'),
          city,
          priceLkr: Number.isFinite(Number(prod.basePrice)) ? Number(prod.basePrice) : null,
          rating: null,
          imageUrl: Array.isArray(prod.images) && prod.images[0]?.url ? prod.images[0].url : null,
          storeName: st?.name || null,
        });
      }

      return [...serverMatches, ...extras];
    },
    [products, stores]
  );

  const handleOpenMarketplaceMatch = useCallback(
    (match: TripMarketplaceMatch) => {
      stopSpeech();
      if (match.kind === 'product') {
        const found = (products || []).find((p) => String(p.id) === String(match.id));
        if (found) {
          openProductDetail(found.id);
          return;
        }
      }
      if (match.kind === 'service') {
        openServiceDetail(match.id);
        return;
      }
      if (match.categoryId === 'rides') {
        setActiveView('rides');
        return;
      }
      if (match.categoryId === 'stays') {
        setActiveView('rentals');
        return;
      }
      if (match.categoryId === 'mechanics') {
        setActiveView('services');
        return;
      }
      if (match.categoryId === 'ayurveda') {
        setActiveView('ayurveda');
        return;
      }
      setActiveView('catalog');
    },
    [openProductDetail, openServiceDetail, products, setActiveView, stopSpeech]
  );

  const sendConciergeTurn = useCallback(
    async (opts: {
      text?: string;
      voicePayload?: WhatsAppVoiceRecordingPayload;
      selectedServices?: TripServiceId[];
      sourceBubbleId?: string;
    }) => {
      if (isSending) return;
      const trimmedText = (opts.text ?? '').trim();
      const voicePayload = opts.voicePayload;
      const selectedServices = opts.selectedServices || [];

      if (!trimmedText && !voicePayload && selectedServices.length === 0) return;

      setInputText('');
      setShowOriginPicker(false);

      if (opts.sourceBubbleId) {
        setSubmittedServiceMsgIds((prev) => ({ ...prev, [opts.sourceBubbleId!]: true }));
      }

      const userMsgId = `u-trip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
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

      const selectedLabels = selectedServices.map((id) => getServicePillMeta(id).label);
      const userBubbleText =
        trimmedText ||
        (voicePayload?.liveTranscript
          ? voicePayload.liveTranscript
          : selectedLabels.length > 0
            ? `Arrange ${selectedLabels.join(', ')}${activeDestination ? ` for ${activeDestination}` : ''}`
            : '');

      const optimisticUserMsg: TripChatMessage = {
        id: userMsgId,
        sender: 'user',
        createdAt: new Date().toISOString(),
        text: userBubbleText,
        selectedServiceLabels: selectedLabels.length > 0 ? selectedLabels : undefined,
        voiceNote: voicePayload
          ? {
              audioUrl: voicePayload.audioUrl,
              durationSec: voicePayload.durationSec,
              waveform: voicePayload.waveform,
              transcript: voicePayload.liveTranscript || undefined,
            }
          : undefined,
      };

      const historyPayload = messages
        .filter((m) => !m.id.startsWith('concierge-welcome-'))
        .slice(-10)
        .map((m) => ({
          role: m.sender === 'user' ? ('user' as const) : ('assistant' as const),
          text: m.text || m.voiceNote?.transcript || '',
        }));

      setMessages((prev) => [...prev, optimisticUserMsg]);
      setIsSending(true);

      try {
        const res = await fetch('/api/trip-planner/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmedText || undefined,
            audioBase64: voicePayload?.audioBase64 || undefined,
            audioMimeType: voicePayload?.mimeType || undefined,
            selectedServices,
            history: historyPayload,
            originCity,
            activeDestination,
            currency: globalCurrency?.displayCurrency || 'LKR',
          }),
        });

        const data = await res.json();
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || 'Could not reach Findora Trip Concierge.');
        }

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

        const resolvedDest =
          typeof data.destinationFocus === 'string' && data.destinationFocus.trim()
            ? data.destinationFocus.trim()
            : data.tripCalculation?.destination || activeDestination;

        if (resolvedDest) {
          setActiveDestination(resolvedDest);
        }

        const conciergeMsgId = `c-trip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const detectedLang: 'en' | 'si' | 'ta' =
          data.detectedLanguage === 'ta' || data.detectedLanguage === 'si' ? data.detectedLanguage : 'en';

        const serverMatches: TripMarketplaceMatch[] = Array.isArray(data.marketplaceMatches)
          ? data.marketplaceMatches
          : [];
        const finalMatches =
          selectedServices.length > 0 || (Array.isArray(data.categorizedPlan) && data.categorizedPlan.length > 0)
            ? enrichMatchesFromContext(serverMatches, resolvedDest, selectedServices)
            : [];

        const resolvedSpoken =
          typeof data.spokenText === 'string' && data.spokenText.trim()
            ? data.spokenText.trim()
            : typeof data.spokenSummary === 'string' && data.spokenSummary.trim()
              ? data.spokenSummary.trim()
              : undefined;

        const conciergeMsg: TripChatMessage = {
          id: conciergeMsgId,
          sender: 'concierge',
          createdAt: new Date().toISOString(),
          text: String(data.replyText || 'Here is your personalized Sri Lanka travel calculation.'),
          destinationFocus: resolvedDest || null,
          tripCalculation: data.tripCalculation || null,
          askServiceExpectations: Boolean(data.askServiceExpectations),
          serviceQuestionText: data.serviceQuestionText || null,
          recommendedServiceIds: Array.isArray(data.recommendedServiceIds)
            ? data.recommendedServiceIds
            : ['stays', 'rides', 'dining', 'tours', 'mechanics', 'ayurveda'],
          categorizedPlan: Array.isArray(data.categorizedPlan) ? data.categorizedPlan : [],
          dayByDay: Array.isArray(data.dayByDay) ? data.dayByDay : [],
          marketplaceMatches: finalMatches,
          suggestedFollowUps: Array.isArray(data.suggestedFollowUps) ? data.suggestedFollowUps : [],
          spokenText: resolvedSpoken,
          spokenSummary: resolvedSpoken,
          detectedLanguage: detectedLang,
        };

        setMessages((prev) => [...prev, conciergeMsg]);

        if (autoReadAloud && (conciergeMsg.spokenText || conciergeMsg.spokenSummary || conciergeMsg.text)) {
          void speakBubble(
            conciergeMsgId,
            conciergeMsg.spokenText || conciergeMsg.spokenSummary || conciergeMsg.text,
            detectedLang
          );
        }
      } catch (err: any) {
        setMessages((prev) => [
          ...prev,
          {
            id: `c-err-${Date.now()}`,
            sender: 'concierge',
            createdAt: new Date().toISOString(),
            text:
              err?.message ||
              'I hit a brief snag calculating that route. Try typing a destination like "Vavuniya to Ella 3 days" or hold the mic to speak.',
            detectedLanguage: 'en',
          },
        ]);
      } finally {
        setIsSending(false);
      }
    },
    [
      activeDestination,
      autoReadAloud,
      enrichMatchesFromContext,
      globalCurrency?.displayCurrency,
      isSending,
      messages,
      originCity,
      speakBubble,
    ]
  );

  const toggleServicePill = useCallback((msgId: string, serviceId: TripServiceId) => {
    setSelectedServicesByMsg((prev) => {
      const current = prev[msgId] || [];
      const exists = current.includes(serviceId);
      const next = exists ? current.filter((s) => s !== serviceId) : [...current, serviceId];
      return { ...prev, [msgId]: next };
    });
  }, []);

  const handleResetChat = useCallback(() => {
    stopSpeech();
    setActiveDestination(null);
    setSelectedServicesByMsg({});
    setSubmittedServiceMsgIds({});
    setInputText('');
    setMessages([makeWelcomeMessage(originCity)]);
  }, [originCity, stopSpeech]);

  const headerSatellites: RadialOrbitSatellite[] = useMemo(
    () => [
      {
        id: 'voice-auto',
        icon: autoReadAloud ? <Volume2 className="w-[17px] h-[17px]" /> : <VolumeX className="w-[17px] h-[17px]" />,
        ariaLabel: autoReadAloud ? 'Auto Human Voice On' : 'Auto Human Voice Off',
        active: autoReadAloud,
        onSelect: () => {
          setAutoReadAloud((prev) => {
            if (prev) stopSpeech();
            return !prev;
          });
        },
      },
      {
        id: 'origin',
        icon: <MapPin className="w-[17px] h-[17px]" />,
        ariaLabel: 'Change Starting City',
        active: showOriginPicker,
        onSelect: () => {
          setShowOriginPicker((v) => !v);
          setShowSavedDrawer(false);
        },
      },
      {
        id: 'saved',
        icon: <Bookmark className="w-[17px] h-[17px]" />,
        ariaLabel: 'Saved Trips',
        active: showSavedDrawer,
        onSelect: () => {
          setShowSavedDrawer((v) => !v);
          setShowOriginPicker(false);
        },
      },
      {
        id: 'reset',
        icon: <RotateCcw className="w-[17px] h-[17px]" />,
        ariaLabel: 'New Trip Chat',
        onSelect: handleResetChat,
      },
    ],
    [autoReadAloud, handleResetChat, showOriginPicker, showSavedDrawer, stopSpeech]
  );

  const isStarterState = messages.length <= 1;

  return (
    <div className="fixed inset-0 z-40 flex flex-col w-screen h-[100dvh] bg-[#FAF7EE] overflow-hidden">
      {/* Sticky Full-Width Frosted-Glass WhatsApp Concierge Header */}
      <header className="relative z-20 shrink-0 min-h-16 px-3 sm:px-6 pt-[max(0.625rem,env(safe-area-inset-top,0px))] pb-2.5 bg-[#FAF7EE]/58 backdrop-blur-2xl flex items-center justify-between gap-2.5 shadow-[0_8px_28px_-14px_rgba(49,55,43,0.12)]">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setActiveView('catalog');
            }}
            aria-label="Back to Findora Marketplace"
            className="w-10 h-10 rounded-full bg-[#FAF7EE]/55 backdrop-blur-xl hover:bg-[#FAF7EE]/85 text-[#31372B] shadow-[0_6px_18px_-8px_rgba(49,55,43,0.14),inset_0_1px_0_rgba(255,255,255,0.65)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {/* Concierge Avatar with Live Status Indicator */}
          <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#31372B] text-[#FAF7EE] flex items-center justify-center shadow-[0_8px_18px_-6px_rgba(49,55,43,0.28)] shrink-0">
            <Compass className="w-5 h-5 text-[#F95C4B]" />
            <span
              aria-hidden="true"
              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full shadow-sm ${
                isSending ? 'bg-[#F95C4B] animate-pulse' : 'bg-emerald-500'
              }`}
            />
          </div>

          <div className="min-w-0">
            <h1 className="font-editorial text-sm sm:text-base font-bold text-[#31372B] truncate leading-tight">
              Findora Trip Concierge
            </h1>
            <p className="text-[11px] sm:text-xs font-medium truncate mt-0.5">
              {isSending ? (
                <span className="text-[#F95C4B]">calculating route & local matches…</span>
              ) : (
                <span className="text-emerald-700">
                  Online · From {originCity}
                  {activeDestination ? ` → ${activeDestination}` : ' · Sri Lanka Routes'}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowOriginPicker((v) => !v)}
            aria-label="Change origin city"
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#FAF7EE]/55 backdrop-blur-xl hover:bg-[#31372B] hover:text-[#FAF7EE] text-[#31372B] text-xs font-semibold transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
          >
            <MapPin className="w-3.5 h-3.5 text-[#F95C4B]" />
            <span>{originCity}</span>
          </button>

          <span className="h-9 px-2.5 rounded-full bg-[#FAF7EE]/45 backdrop-blur-xl text-[11px] font-mono font-bold text-[#31372B] flex items-center shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
            {globalCurrency?.displayCurrency || 'LKR'}
          </span>

          <RadialOrbitMenu
            satellites={headerSatellites}
            triggerIcon={<Settings className="w-[18px] h-[18px]" strokeWidth={2} />}
            triggerAriaLabel="Trip concierge tools"
            startDeg={100}
            endDeg={178}
            radius={78}
            triggerSize={40}
            satelliteSize={38}
            rotateIconOnOpen
            showActiveDot={autoReadAloud || savedTrips.length > 0}
          />
        </div>
      </header>

      {/* Collapsible Starting City Strip */}
      {showOriginPicker && (
        <div className="relative z-20 shrink-0 px-3 sm:px-6 py-2.5 bg-[#FAF7EE]/62 backdrop-blur-2xl shadow-[0_8px_20px_-14px_rgba(49,55,43,0.12)]">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
              <span className="text-[11px] font-bold text-[#5C6355] uppercase tracking-wider shrink-0 mr-1">
                Start From:
              </span>
              {ORIGIN_CITY_OPTIONS.map((city) => {
                const active = originCity.toLowerCase() === city.toLowerCase();
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => {
                      setOriginCity(city);
                      setShowOriginPicker(false);
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#31372B] text-[#FAF7EE]'
                        : 'bg-[#FAF7EE]/55 backdrop-blur-xl hover:bg-[#FAF7EE]/85 text-[#31372B] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]'
                    }`}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setShowOriginPicker(false)}
              aria-label="Close origin selector"
              className="w-7 h-7 rounded-full hover:bg-[#31372B]/10 text-[#5C6355] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Full-Bleed Scrollable WhatsApp Trip Canvas with Subtle Luxury Editorial Grid Wallpaper */}
      <main
        className="relative flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4 pb-6"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(49,55,43,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(49,55,43,0.03) 1px, transparent 1px), radial-gradient(circle at 18% 14%, rgba(249,92,75,0.07) 0%, transparent 48%), radial-gradient(circle at 82% 84%, rgba(49,55,43,0.06) 0%, transparent 50%)',
          backgroundSize: '28px 28px, 28px 28px, 100% 100%, 100% 100%',
          backgroundColor: '#F6F4F1',
        }}
      >
        <div className="max-w-4xl mx-auto w-full space-y-3.5">
          {/* Date & Currency Session Label */}
          <div className="flex justify-center">
            <span className="px-3.5 py-1 rounded-full bg-[#FAF7EE]/55 backdrop-blur-xl text-[11px] font-medium text-[#5C6355] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
              Live Sri Lanka Route Calculator · Verified Findora Partners
            </span>
          </div>

          {/* Starter Quick Destinations */}
          {isStarterState && (
            <div className="p-4 rounded-3xl bg-[#FAF7EE]/58 backdrop-blur-2xl shadow-[0_14px_34px_-14px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.7)] space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#31372B]">
                <Sparkles className="w-3.5 h-3.5 text-[#F95C4B]" />
                <span>Popular Sri Lanka Routes (Tap or Hold Mic to Speak)</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_DESTINATION_PROMPTS.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    disabled={isSending}
                    onClick={() => void sendConciergeTurn({ text: chip.prompt })}
                    className="px-3 py-1.5 rounded-full bg-[#FAF7EE]/60 hover:bg-[#F95C4B] hover:text-[#FAF7EE] text-[#31372B] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Chat Message Thread */}
          {messages.map((msg) => {
            const isUser = msg.sender === 'user';

            if (isUser) {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] sm:max-w-[74%] rounded-3xl rounded-tr-md px-4 py-3 bg-[#31372B]/92 backdrop-blur-xl text-[#FAF7EE] shadow-[0_12px_28px_-10px_rgba(49,55,43,0.28)] space-y-2">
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

                    {msg.selectedServiceLabels && msg.selectedServiceLabels.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {msg.selectedServiceLabels.map((lbl) => (
                          <span
                            key={lbl}
                            className="px-2 py-0.5 rounded-full bg-[#F95C4B]/24 text-[10px] font-semibold text-[#FAF7EE]"
                          >
                            {lbl}
                          </span>
                        ))}
                      </div>
                    )}

                    {msg.text && (
                      <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
                        {msg.text}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-1 text-[10px] text-[#FAF7EE]/65 font-mono tabular-nums">
                      <span>{formatClock(msg.createdAt)}</span>
                      <CheckCheck className="w-3.5 h-3.5 text-[#F95C4B]" />
                    </div>
                  </div>
                </div>
              );
            }

            const calc = msg.tripCalculation;
            const isSaved = calc
              ? savedTrips.some(
                  (t) =>
                    t.destination.toLowerCase() === calc.destination.toLowerCase() &&
                    t.days === calc.days &&
                    t.distanceKm === calc.distanceKm
                )
              : false;
            const chosenServices = selectedServicesByMsg[msg.id] || [];
            const alreadySubmittedServices = Boolean(submittedServiceMsgIds[msg.id]);
            const isSpeakingThis = speakingMessageId === msg.id;
            const isLoadingThis = loadingSpeechId === msg.id;

            return (
              <div key={msg.id} className="flex justify-start">
                <div className="max-w-[94%] sm:max-w-[85%] rounded-3xl rounded-tl-md px-4 py-3.5 bg-[#FAF7EE]/62 backdrop-blur-2xl text-[#31372B] shadow-[0_14px_34px_-14px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.7)] space-y-3.5">
                  {/* Concierge Message Text */}
                  <p className="text-xs sm:text-sm text-[#31372B] leading-relaxed font-medium">
                    {msg.text}
                  </p>

                  {/* STEP 1: Instant Smart Trip Calculation Card */}
                  {calc && (
                    <div className="rounded-2xl bg-[#FAF7EE]/55 backdrop-blur-xl p-3.5 space-y-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F95C4B]">
                            <Route className="w-3.5 h-3.5" />
                            <span>Smart Trip Calculation</span>
                          </div>
                          <h2 className="font-editorial text-sm sm:text-base font-bold text-[#31372B] mt-0.5 leading-snug">
                            {calc.origin} → {calc.destination} · {calc.days} {calc.days === 1 ? 'Day' : 'Days'}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSaveTripCard(calc)}
                          aria-label={isSaved ? 'Remove saved trip' : 'Save trip calculation'}
                          className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                            isSaved
                              ? 'bg-[#F95C4B] text-[#FAF7EE]'
                              : 'bg-[#FAF7EE]/70 hover:bg-[#31372B] hover:text-[#FAF7EE] text-[#31372B]'
                          }`}
                        >
                          {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                        </button>
                      </div>

                      {/* 4 Core Trip Metrics */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div className="p-2.5 rounded-xl bg-[#FAF7EE]/70">
                          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#5C6355]">
                            <Navigation className="w-3 h-3 text-[#F95C4B]" />
                            <span>Distance</span>
                          </div>
                          <p className="font-mono text-sm font-bold text-[#31372B] mt-1 tabular-nums">
                            {calc.distanceKm} km
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-[#FAF7EE]/70">
                          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#5C6355]">
                            <Clock className="w-3 h-3 text-[#F95C4B]" />
                            <span>Drive Time</span>
                          </div>
                          <p className="font-mono text-sm font-bold text-[#31372B] mt-1 tabular-nums">
                            {calc.durationText}
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-[#FAF7EE]/70">
                          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#5C6355]">
                            <Wallet className="w-3 h-3 text-[#F95C4B]" />
                            <span>Est. Budget</span>
                          </div>
                          <p className="font-mono text-xs font-bold text-[#31372B] mt-1 tabular-nums leading-tight">
                            {formatTripLkr(calc.budgetMinLkr)} – {formatTripLkr(calc.budgetMaxLkr)}
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-[#FAF7EE]/70">
                          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#5C6355]">
                            <Fuel className="w-3 h-3 text-[#F95C4B]" />
                            <span>Fuel / Ride</span>
                          </div>
                          <p className="font-mono text-xs font-bold text-[#31372B] mt-1 tabular-nums leading-tight">
                            ~{formatTripLkr(calc.fuelEstimateLkr)}
                          </p>
                        </div>
                      </div>

                      {/* Best Travel Window Strip */}
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#31372B]/6 text-[11px] text-[#31372B]">
                        <CalendarDays className="w-3.5 h-3.5 text-[#F95C4B] shrink-0" />
                        <span className="font-semibold">Best Window:</span>
                        <span className="text-[#5C6355]">{calc.bestTravelWindow}</span>
                      </div>
                    </div>
                  )}

                  {/* STEP 2: Interactive Multi-Select Service Expectation Pill Buttons */}
                  {msg.askServiceExpectations && (
                    <div className="rounded-2xl bg-[#FAF7EE]/55 backdrop-blur-xl p-3.5 space-y-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                      <p className="text-xs font-bold text-[#31372B]">
                        {msg.serviceQuestionText || 'What services would you like arranged at your destination?'}
                      </p>

                      <div className="flex flex-wrap gap-1.5">
                        {SERVICE_PILL_OPTIONS.map((pill) => {
                          const isSelected = chosenServices.includes(pill.id);
                          return (
                            <button
                              key={pill.id}
                              type="button"
                              disabled={isSending || alreadySubmittedServices}
                              onClick={() => toggleServicePill(msg.id, pill.id)}
                              className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 ${
                                isSelected
                                  ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-xs'
                                  : 'bg-[#FAF7EE]/70 hover:bg-[#31372B]/8 text-[#31372B]'
                              }`}
                            >
                              {isSelected ? <Check className="w-3.5 h-3.5" /> : pill.icon}
                              <span>{pill.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {!alreadySubmittedServices ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-[#5C6355]">
                            Select one or more, or hold the mic below to speak preferences.
                          </span>
                          <button
                            type="button"
                            disabled={isSending || chosenServices.length === 0}
                            onClick={() =>
                              void sendConciergeTurn({
                                selectedServices: chosenServices,
                                sourceBubbleId: msg.id,
                              })
                            }
                            className="px-4 py-2 rounded-full bg-[#31372B] hover:bg-[#F95C4B] disabled:bg-[#31372B]/25 text-[#FAF7EE] text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>
                              Arrange Selected ({chosenServices.length})
                            </span>
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>Preferences sent — see your curated breakdown below</span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* STEP 3A: Categorized Service Breakdown */}
                  {msg.categorizedPlan && msg.categorizedPlan.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#5C6355]">
                        Categorized Service Breakdown
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {msg.categorizedPlan.map((sec) => {
                          const meta = getServicePillMeta(sec.categoryId);
                          return (
                            <div
                              key={sec.categoryId}
                              className="p-3 rounded-2xl bg-[#FAF7EE]/55 backdrop-blur-xl space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#31372B]">
                                  <span className="text-[#F95C4B]">{meta.icon}</span>
                                  <span>{sec.categoryTitle}</span>
                                </span>
                                <span className="text-[10px] font-mono font-semibold text-[#5C6355]">
                                  {sec.estimatedCostLkr}
                                </span>
                              </div>
                              {sec.highlights.length > 0 && (
                                <ul className="space-y-1">
                                  {sec.highlights.map((hl, i) => (
                                    <li key={i} className="text-[11px] text-[#31372B] leading-snug flex items-start gap-1.5">
                                      <span className="text-[#F95C4B] font-bold">•</span>
                                      <span>{hl}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {sec.localTip && (
                                <p className="text-[10px] text-[#5C6355] italic pt-0.5">
                                  Tip: {sec.localTip}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* STEP 3B: Concise Day-by-Day Flow */}
                  {msg.dayByDay && msg.dayByDay.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#5C6355]">
                        Suggested Route Flow
                      </div>
                      <div className="space-y-1.5">
                        {msg.dayByDay.map((d) => (
                          <div
                            key={d.day}
                            className="p-2.5 rounded-xl bg-[#FAF7EE]/55 flex items-start gap-2.5"
                          >
                            <span className="px-2 py-0.5 rounded-full bg-[#31372B] text-[#FAF7EE] font-mono text-[10px] font-bold shrink-0 mt-0.5">
                              Day {d.day}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#31372B]">{d.title}</p>
                              <p className="text-[11px] text-[#5C6355] mt-0.5 leading-snug">
                                {d.stops.join(' · ')}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* STEP 3C: Live Verified Findora Marketplace Matches */}
                  {msg.marketplaceMatches && msg.marketplaceMatches.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C6355]">
                          Verified Findora Local Matches
                        </span>
                        <span className="text-[10px] font-mono text-[#F95C4B] font-bold">
                          {msg.marketplaceMatches.length} Live Listings
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {msg.marketplaceMatches.slice(0, 6).map((match) => {
                          const meta = getServicePillMeta(match.categoryId);
                          return (
                            <div
                              key={`${match.kind}-${match.id}`}
                              className="p-2.5 rounded-2xl bg-[#FAF7EE]/68 hover:bg-[#FAF7EE]/90 transition-colors flex items-center gap-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
                            >
                              {match.imageUrl ? (
                                <img
                                  src={match.imageUrl}
                                  alt={match.title}
                                  className="w-12 h-12 rounded-xl object-cover shrink-0"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-xl bg-[#31372B]/8 text-[#F95C4B] flex items-center justify-center shrink-0">
                                  {meta.icon}
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1 text-[10px] font-bold text-[#F95C4B] uppercase">
                                  <span>{meta.shortLabel}</span>
                                  <span>·</span>
                                  <span className="text-[#5C6355] truncate">{match.city}</span>
                                </div>
                                <p className="text-xs font-bold text-[#31372B] truncate">{match.title}</p>
                                <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                                  {match.priceLkr ? (
                                    <span className="font-mono font-bold text-[#31372B]">
                                      {formatTripLkr(match.priceLkr)}
                                    </span>
                                  ) : (
                                    <span className="text-[#5C6355] truncate">{match.subtitle}</span>
                                  )}
                                  {match.rating && match.rating > 0 && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700">
                                      <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                                      {match.rating.toFixed(1)}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-col gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleOpenMarketplaceMatch(match)}
                                  className="px-2.5 py-1 rounded-full bg-[#31372B] hover:bg-[#F95C4B] text-[#FAF7EE] text-[10px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <span>View</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </button>
                                {match.phone && (
                                  <a
                                    href={`tel:${match.phone.replace(/[^+\d]/g, '')}`}
                                    aria-label={`Call ${match.title}`}
                                    className="px-2.5 py-1 rounded-full bg-[#FAF7EE]/80 hover:bg-[#E8DEC8] text-[#31372B] text-[10px] font-bold inline-flex items-center justify-center gap-1"
                                  >
                                    <PhoneCall className="w-2.5 h-2.5 text-[#F95C4B]" />
                                    <span>Call</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Footer Actions: Interactive Expressive Human Voice Note Bubble + Timestamp */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
                    <VoiceNoteBubble
                      variant="companion"
                      label="Concierge voice"
                      streamingState={{
                        isPlaying: isSpeakingThis,
                        isLoading: isLoadingThis,
                        progress: voiceProgress.msgId === msg.id ? voiceProgress.progress : 0,
                        currentTimeSec: voiceProgress.msgId === msg.id ? voiceProgress.currentTimeSec : 0,
                        durationSec:
                          voiceProgress.msgId === msg.id && voiceProgress.durationSec > 0
                            ? voiceProgress.durationSec
                            : estimateSpeechDurationSec(msg.spokenText || msg.spokenSummary || msg.text),
                        playbackRate: voiceSpeed,
                        onTogglePlay: () =>
                          void speakBubble(
                            msg.id,
                            msg.spokenText || msg.spokenSummary || msg.text,
                            msg.detectedLanguage || 'en'
                          ),
                        onToggleSpeed: toggleVoiceSpeed,
                      }}
                    />

                    <span className="text-[10px] font-mono text-[#5C6355] tabular-nums ml-auto">
                      {formatClock(msg.createdAt)}
                    </span>
                  </div>

                  {/* Quick Follow-Up Suggestions */}
                  {msg.suggestedFollowUps && msg.suggestedFollowUps.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.suggestedFollowUps.map((q, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={isSending}
                          onClick={() => void sendConciergeTurn({ text: q })}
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

          {/* Concierge Typing Indicator */}
          {isSending && (
            <div className="flex justify-start">
              <div className="px-4 py-3 rounded-3xl rounded-tl-md bg-[#FAF7EE]/65 backdrop-blur-2xl shadow-[0_12px_28px_-12px_rgba(49,55,43,0.12)] flex items-center gap-2 text-xs text-[#5C6355]">
                <span className="flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F95C4B] animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F95C4B] animate-bounce" style={{ animationDelay: '120ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F95C4B] animate-bounce" style={{ animationDelay: '240ms' }} />
                </span>
                <span className="font-medium">Calculating route, budget & local listings…</span>
              </div>
            </div>
          )}

          <div ref={threadEndRef} />
        </div>
      </main>

      {/* Full-Width Bottom WhatsApp Input Bar (Text + Hold-to-Record Voice Note) */}
      <footer className="relative z-20 shrink-0 px-3 sm:px-6 py-3 bg-[#FAF7EE]/58 backdrop-blur-2xl pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] shadow-[0_-8px_28px_-14px_rgba(49,55,43,0.10)]">
        <div className="max-w-4xl mx-auto w-full">
          <WhatsAppVoiceRecorder
            mode="chatbar"
            value={inputText}
            onChange={setInputText}
            onSendText={(txt) => void sendConciergeTurn({ text: txt })}
            onVoiceSend={(payload) => void sendConciergeTurn({ voicePayload: payload })}
            disabled={isSending}
            busy={isSending}
            placeholder="Type destination (e.g. Vavuniya to Ella 3 days) or hold mic…"
          />
        </div>
      </footer>

      {/* Saved Trips Slide-Over Drawer */}
      {showSavedDrawer && (
        <div className="absolute inset-0 z-50 bg-[#31372B]/35 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-sm h-full findora-glass-elevated shadow-2xl flex flex-col">
            <div className="px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookmarkCheck className="w-5 h-5 text-[#F95C4B]" />
                <h2 className="font-editorial text-base font-bold text-[#31372B]">Saved Trips</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSavedDrawer(false)}
                aria-label="Close saved trips"
                className="w-8 h-8 rounded-full hover:bg-[#31372B]/10 text-[#31372B] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5 overflow-y-auto flex-1">
              {savedTrips.length === 0 ? (
                <p className="text-xs text-[#5C6355] text-center py-8">
                  No saved trips yet. Bookmark any Smart Trip Calculation card in chat to revisit it here.
                </p>
              ) : (
                savedTrips.map((trip) => (
                  <div
                    key={trip.id}
                    className="p-3.5 rounded-2xl bg-[#FAF7EE]/55 backdrop-blur-xl shadow-[0_8px_20px_-10px_rgba(49,55,43,0.10),inset_0_1px_0_rgba(255,255,255,0.6)] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#31372B]">{trip.destination}</p>
                        <p className="text-[11px] text-[#5C6355]">
                          {trip.distanceKm} km · {trip.days} {trip.days === 1 ? 'day' : 'days'} · Saved {trip.savedAt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => persistSavedTrips(savedTrips.filter((t) => t.id !== trip.id))}
                        aria-label="Remove saved trip"
                        className="w-7 h-7 rounded-full hover:bg-[#31372B]/10 text-[#5C6355] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="font-mono text-xs font-bold text-[#31372B]">
                      {formatTripLkr(trip.budgetMinLkr)} – {formatTripLkr(trip.budgetMaxLkr)}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSavedDrawer(false);
                        void sendConciergeTurn({
                          text: `Re-open ${trip.destination} ${trip.days} days trip from ${originCity}`,
                        });
                      }}
                      className="w-full py-1.5 rounded-full bg-[#31372B] hover:bg-[#F95C4B] text-[#FAF7EE] text-xs font-bold transition-colors cursor-pointer"
                    >
                      Continue in Chat
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TripPlannerView;
