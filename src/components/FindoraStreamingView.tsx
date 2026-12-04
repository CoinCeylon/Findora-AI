import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clapperboard,
  Clock,
  Cookie,
  Copy,
  Disc3,
  Download,
  FileText,
  Film,
  Headphones,
  Loader2,
  MapPin,
  Mic,
  Music2,
  Pause,
  Phone,
  Play,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  SkipBack,
  SkipForward,
  Sparkles,
  User,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import {
  isValidDeviceCode,
  normalizeDeviceCode,
  peekCachedDeviceCode,
  resolveOrCreatePermanentDeviceCode,
} from '../utils/streamingDeviceCode';
import {
  FindoraWebRtcSignalingService,
  type CallConnectionStatus,
  type MediaAcquisitionMode,
} from '../services/webrtcSignalingService';
import {
  MUSIC_DISCOVERY_CHIPS,
  searchRealMusicTracks,
  type MusicTrack,
} from '../services/MusicSearchService';
import { listCachedTrackIds } from '../services/IndexedDBAudioCache';
import {
  HybridAudioEngine,
  type HybridAudioEngineHandle,
} from './HybridAudioEngine';
import { useVoiceActivityDucking } from '../hooks/useVoiceActivityDucking';
import {
  FindoraYouTubePlayer,
  type FindoraYouTubeLocalAction,
  type FindoraYouTubePlayerHandle,
} from './FindoraYouTubePlayer';
import {
  IncomingCallBlurOverlay,
  PeerLiveCallStage,
  StreamingLiveRadialOrb,
  type CoWatchCallMode,
  type IncomingCoWatchRequest,
} from './PeerLiveCallStage';
import { UnifiedVoiceModal } from './UnifiedVoiceModal';
import {
  WhatsAppVoiceRecorder,
  type WhatsAppVoiceRecordingPayload,
} from './WhatsAppVoiceRecorder';

type StreamingMode = 'movie' | 'audio' | 'study';
type WatchSessionMode = 'solo' | 'group';

interface YouTubeSearchVideo {
  videoId: string;
  title: string;
  thumbnail: string;
  duration: string;
  author: string;
  views?: number;
  ago?: string;
}

const DISCOVERY_CHIPS = [
  { id: 'sl-cinema', label: 'Sri Lankan Cinema', query: 'Sri Lankan Tamil Sinhala full movie cinema trailer' },
  { id: 'action-movies', label: 'Action & Thriller', query: 'Tamil Hollywood action thriller movie official trailer 4K' },
  { id: 'documentary', label: 'Documentaries', query: 'Sri Lanka travel nature documentary 4K' },
  { id: 'al-science', label: 'A/L Physics', query: 'A/L Physics Sinhala Tamil English lecture' },
  { id: 'coding-study', label: 'Tech & Study', query: 'computer science full course lecture' },
];

const SNACK_KEYWORDS = [
  'snack', 'short eat', 'short-eat', 'bakery', 'pastry', 'roll', 'patty', 'samosa', 'cutlet',
  'biscuit', 'chip', 'crisp', 'chocolate', 'cake', 'cookie', 'bun', 'bread', 'kottu', 'popcorn',
  'nuts', 'cashew', 'murukku', 'mixture', 'drink', 'juice', 'soda', 'cola', 'tea', 'coffee',
  'milk', 'ice cream', 'beverage', 'water', 'energy', 'sweet', 'dessert', 'bite', 'wafer',
];

const YT_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

interface LiveInstantCacheEntry {
  suggestions: string[];
  videos: YouTubeSearchVideo[];
  tracks: MusicTrack[];
  cachedAt: number;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedMatch(text: string, query: string): React.ReactNode {
  const cleanQuery = query.trim();
  if (!cleanQuery) return text;
  const tokens = Array.from(
    new Set(
      cleanQuery
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 1)
    )
  ).sort((a, b) => b.length - a.length);
  if (tokens.length === 0) return text;

  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);
  const lowerTokens = new Set(tokens.map((t) => t.toLowerCase()));
  return parts.map((part, idx) =>
    lowerTokens.has(part.toLowerCase()) ? (
      <mark
        key={idx}
        className="bg-[#F95C4B]/20 text-[#C93B2B] font-bold rounded-[4px] px-0.5"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function formatSecToTimestamp(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const rem = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function parseTimestampTokenToSeconds(token: string): number | null {
  const cleaned = token.replace(/[\[\]]/g, '').trim();
  const parts = cleaned.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function extractTimestampsFromNotes(notes: string): Array<{ label: string; seconds: number; snippet: string }> {
  const lines = notes.split('\n');
  const results: Array<{ label: string; seconds: number; snippet: string }> = [];
  const regex = /\[(\d{1,2}:\d{2}(?::\d{2})?)\]/g;
  for (const line of lines) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      const sec = parseTimestampTokenToSeconds(match[1]);
      if (sec !== null) {
        const snippet = line.replace(match[0], '').trim().slice(0, 64) || 'Jump to moment';
        results.push({ label: match[1], seconds: sec, snippet });
      }
    }
  }
  return results;
}

function makeEventId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const FindoraStreamingView: React.FC = () => {
  const {
    setActiveView,
    products,
    stores,
    activeStoresInLocation,
    location,
    addToBasket,
    basket,
    formatPrice,
    currentUser,
  } = useApp();

  // Entry Gate & Solo vs. Group session state
  const [showEntryGate, setShowEntryGate] = useState<boolean>(true);
  const [sessionMode, setSessionMode] = useState<WatchSessionMode>('solo');

  // Permanent Device Secret Code (multi-layer durable persistence)
  const [myDeviceCode, setMyDeviceCode] = useState<string>(() => peekCachedDeviceCode() || '');
  const [codeSource, setCodeSource] = useState<'supabase' | 'indexeddb' | 'cache' | 'local' | 'generated' | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);

  // Content & Mode State
  const [mode, setMode] = useState<StreamingMode>('movie');
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(MUSIC_DISCOVERY_CHIPS[0].id);
  const [searchInput, setSearchInput] = useState('');
  const [isVoiceSearchOpen, setIsVoiceSearchOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [videos, setVideos] = useState<YouTubeSearchVideo[]>([]);
  // Strictly null on entry — NEVER auto-play a video before the user picks one!
  const [activeVideo, setActiveVideo] = useState<YouTubeSearchVideo | null>(null);

  // Lightning-Fast (<120ms) Letter-by-Letter Instant Dropdown & Client-Side Prefix Cache
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isInstantLoading, setIsInstantLoading] = useState(false);
  const [liveSuggestions, setLiveSuggestions] = useState<string[]>([]);
  const [liveDropdownVideos, setLiveDropdownVideos] = useState<YouTubeSearchVideo[]>([]);
  const [liveDropdownTracks, setLiveDropdownTracks] = useState<MusicTrack[]>([]);
  const [activeDropdownIdx, setActiveDropdownIdx] = useState(-1);
  const liveSearchCacheRef = useRef<Map<string, LiveInstantCacheEntry>>(new Map());
  const instantDebounceRef = useRef<number | null>(null);
  const instantAbortRef = useRef<AbortController | null>(null);
  const searchDropdownContainerRef = useRef<HTMLDivElement | null>(null);

  // Keyless JioSaavn + Audius Native Audio Music State (ZERO fake cards!)
  const [musicTracks, setMusicTracks] = useState<MusicTrack[]>([]);
  const [activeMusicTrack, setActiveMusicTrack] = useState<MusicTrack | null>(null);
  const [isMusicSearching, setIsMusicSearching] = useState(false);
  const [isMusicBuffering, setIsMusicBuffering] = useState(false);
  const [musicCurrentTime, setMusicCurrentTime] = useState(0);
  const [musicDuration, setMusicDuration] = useState(0);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [cachedTrackIds, setCachedTrackIds] = useState<Set<string>>(() => new Set());

  // Synced video playback telemetry
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  // Study Mode Interactive Notepad (toggled from radial orb or Study section)
  const [isStudyNotepadOpen, setIsStudyNotepadOpen] = useState(true);
  const [studyNotes, setStudyNotes] = useState('');
  const [noteSavedTick, setNoteSavedTick] = useState(false);

  // Hyperlocal Snacks Slide-Up Drawer
  const [isSnacksOpen, setIsSnacksOpen] = useState(false);
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);

  // Group / Co-Watch & Live Talk State (Native WebRTC + Supabase Realtime)
  const [isGroupHubOpen, setIsGroupHubOpen] = useState(false);
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [requestedCallMode, setRequestedCallMode] = useState<CoWatchCallMode>('voice');
  const [activeCallMode, setActiveCallMode] = useState<CoWatchCallMode>('voice');
  const [peerStatus, setPeerStatus] = useState<'initializing' | 'ready' | 'connecting' | 'waiting_accept' | 'connected' | 'error'>('ready');
  const [callConnectionStatus, setCallConnectionStatus] = useState<CallConnectionStatus>('idle');
  const [mediaAcquisitionMode, setMediaAcquisitionMode] = useState<MediaAcquisitionMode>('audio-only');
  const [peerStatusMessage, setPeerStatusMessage] = useState<string>('');
  const [connectedFriendCode, setConnectedFriendCode] = useState<string | null>(null);
  const [connectedFriendName, setConnectedFriendName] = useState<string>('Co-Watch Partner');
  const [incomingInvite, setIncomingInvite] = useState<IncomingCoWatchRequest | null>(null);
  const [lastSyncNotice, setLastSyncNotice] = useState<string | null>(null);

  // Live Media State
  const [localMediaStream, setLocalMediaStream] = useState<MediaStream | null>(null);
  const [remoteMediaStream, setRemoteMediaStream] = useState<MediaStream | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraEnabled, setIsCameraEnabled] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  // Refs for real-time callbacks & loop prevention
  const playerRef = useRef<FindoraYouTubePlayerHandle | null>(null);
  const hybridAudioRef = useRef<HybridAudioEngineHandle | null>(null);
  const signalingRef = useRef<FindoraWebRtcSignalingService | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioElRef = useRef<HTMLAudioElement | null>(null);
  const isApplyingRemoteSyncRef = useRef<boolean>(false);
  const modeRef = useRef<StreamingMode>(mode);
  modeRef.current = mode;
  const activeVideoRef = useRef<YouTubeSearchVideo | null>(activeVideo);
  activeVideoRef.current = activeVideo;
  const activeMusicTrackRef = useRef<MusicTrack | null>(activeMusicTrack);
  activeMusicTrackRef.current = activeMusicTrack;
  const isPlayingRef = useRef<boolean>(false);
  isPlayingRef.current = isPlaying;
  const isMusicPlayingRef = useRef<boolean>(false);
  isMusicPlayingRef.current = isMusicPlaying;
  const myDeviceCodeRef = useRef<string>(myDeviceCode);
  myDeviceCodeRef.current = myDeviceCode;
  const requestedCallModeRef = useRef<CoWatchCallMode>(requestedCallMode);
  requestedCallModeRef.current = requestedCallMode;
  const activeCallModeRef = useRef<CoWatchCallMode>(activeCallMode);
  activeCallModeRef.current = activeCallMode;

  // Hydrate offline-cached track IDs from IndexedDB (`offline_audio_cache`)
  useEffect(() => {
    let active = true;
    void listCachedTrackIds().then((ids) => {
      if (active) setCachedTrackIds(ids);
    });
    return () => {
      active = false;
    };
  }, []);

  // 1. Hydrate Permanent Device Secret Code across Supabase + IndexedDB + CacheStorage + localStorage
  useEffect(() => {
    let active = true;
    void resolveOrCreatePermanentDeviceCode(currentUser?.id).then(({ code, source }) => {
      if (!active) return;
      setMyDeviceCode(code);
      setCodeSource(source);
    });
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  // Helper to show brief sync attribution badge
  const flashSyncNotice = useCallback((notice: string) => {
    setLastSyncNotice(notice);
    window.setTimeout(() => {
      setLastSyncNotice((cur) => (cur === notice ? null : cur));
    }, 2600);
  }, []);

  // Fetch real live YouTube feeds via keyless Piped/Invidious + yt-search pool (ZERO fake/hardcoded placeholders!)
  const searchYouTube = useCallback(
    async (query: string, autoSelectFirst = false, targetMode?: StreamingMode) => {
      const effectiveMode = targetMode || mode;
      const q = query.trim();
      setIsSearching(true);
      setSearchError(null);
      try {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (effectiveMode === 'movie') {
          params.set('category', 'movies');
          params.set('maxResults', '12');
        } else {
          if (!q) params.set('q', 'A/L Physics Mathematics programming full lecture');
          params.set('maxResults', '12');
        }

        const res = await fetch(`/api/youtube/search?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Could not load live YouTube results right now.');
        }
        const list: YouTubeSearchVideo[] = Array.isArray(data)
          ? data.filter((v: any) => v && typeof v.videoId === 'string' && YT_VIDEO_ID_RE.test(v.videoId))
          : [];
        setVideos(list);
        if (list.length === 0) {
          setSearchError('No matching live YouTube streams found. Try another search term.');
        } else if (autoSelectFirst) {
          hybridAudioRef.current?.pause();
          setActiveVideo(list[0]);
        }
      } catch (err: any) {
        setSearchError(err?.message || 'Unable to load live YouTube feed right now. Tap Search to retry.');
      } finally {
        setIsSearching(false);
      }
    },
    [mode]
  );

  // Fetch real songs via keyless JioSaavn + Audius Discovery APIs (ZERO fake/hardcoded songs!)
  const searchMusic = useCallback(
    async (query: string, autoPlayFirst = false) => {
      const q = query.trim() || MUSIC_DISCOVERY_CHIPS[0].query;
      setIsMusicSearching(true);
      setSearchError(null);
      try {
        const tracks = await searchRealMusicTracks(q, 16);
        setMusicTracks(tracks);
        if (tracks.length === 0) {
          setSearchError('No matching music tracks found right now. Try another artist or song title.');
        } else if (autoPlayFirst && tracks[0]) {
          playerRef.current?.pause();
          setActiveMusicTrack(tracks[0]);
          setMusicCurrentTime(0);
          setMusicDuration(tracks[0].durationSeconds || 0);
          void hybridAudioRef.current?.loadAndPlay(tracks[0], 0, true);
        }
      } catch (err: any) {
        setSearchError(err?.message || 'Unable to load music tracks right now. Tap Search to retry.');
      } finally {
        setIsMusicSearching(false);
      }
    },
    []
  );

  // Close live instant dropdown on outside click or Escape key
  useEffect(() => {
    const handlePointerDownOutside = (e: MouseEvent | TouchEvent) => {
      if (
        searchDropdownContainerRef.current &&
        !searchDropdownContainerRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    const handleKeyDownGlobal = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDownOutside);
    document.addEventListener('touchstart', handlePointerDownOutside, { passive: true });
    document.addEventListener('keydown', handleKeyDownGlobal);
    return () => {
      document.removeEventListener('mousedown', handlePointerDownOutside);
      document.removeEventListener('touchstart', handlePointerDownOutside);
      document.removeEventListener('keydown', handleKeyDownGlobal);
      if (instantDebounceRef.current) window.clearTimeout(instantDebounceRef.current);
      instantAbortRef.current?.abort();
    };
  }, []);

  // 0ms client-side prefix filter + 120ms debounced AbortController instant search pipeline
  const triggerInstantKeystrokeSearch = useCallback(
    (rawValue: string, targetMode?: StreamingMode) => {
      const effectiveMode = targetMode || modeRef.current;
      const apiMode = effectiveMode === 'audio' ? 'music' : effectiveMode;
      const trimmed = rawValue.trim();

      if (instantDebounceRef.current) {
        window.clearTimeout(instantDebounceRef.current);
        instantDebounceRef.current = null;
      }
      if (instantAbortRef.current) {
        instantAbortRef.current.abort();
        instantAbortRef.current = null;
      }

      if (!trimmed) {
        setIsDropdownOpen(false);
        setIsInstantLoading(false);
        setLiveSuggestions([]);
        setLiveDropdownVideos([]);
        setLiveDropdownTracks([]);
        setActiveDropdownIdx(-1);
        return;
      }

      setIsDropdownOpen(true);
      setActiveDropdownIdx(-1);

      const lower = trimmed.toLowerCase();
      const cacheKey = `${apiMode}::${lower}`;
      const cache = liveSearchCacheRef.current;

      // 1. Exact 0ms client-side cache hit (fresh within 10 minutes)
      const exactHit = cache.get(cacheKey);
      if (exactHit && Date.now() - exactHit.cachedAt < 10 * 60 * 1000) {
        setLiveSuggestions(exactHit.suggestions);
        setLiveDropdownVideos(exactHit.videos);
        setLiveDropdownTracks(exactHit.tracks);
        setIsInstantLoading(false);
        return;
      }

      // 2. Instant 0ms prefix-filtered preview from cached shorter/longer prefixes or current feed
      let bestPrefixEntry: LiveInstantCacheEntry | null = null;
      let bestPrefixLen = 0;
      for (const [k, entry] of cache.entries()) {
        if (!k.startsWith(`${apiMode}::`)) continue;
        const cachedTerm = k.slice(apiMode.length + 2);
        if (lower.startsWith(cachedTerm) && cachedTerm.length > bestPrefixLen) {
          bestPrefixLen = cachedTerm.length;
          bestPrefixEntry = entry;
        }
      }

      const tokens = lower.split(/\s+/).filter(Boolean);
      const matchesTokens = (haystack: string) =>
        tokens.every((tok) => haystack.toLowerCase().includes(tok));

      if (bestPrefixEntry) {
        const filteredSugg = bestPrefixEntry.suggestions.filter((s) => matchesTokens(s));
        const filteredVids = bestPrefixEntry.videos.filter((v) =>
          matchesTokens(`${v.title} ${v.author}`)
        );
        const filteredTracks = bestPrefixEntry.tracks.filter((t) =>
          matchesTokens(`${t.title} ${t.artist} ${t.album}`)
        );
        if (filteredSugg.length > 0 || filteredVids.length > 0 || filteredTracks.length > 0) {
          setLiveSuggestions(filteredSugg.slice(0, 3));
          setLiveDropdownVideos(filteredVids.slice(0, 8));
          setLiveDropdownTracks(filteredTracks.slice(0, 8));
        }
      } else if (effectiveMode === 'audio' && musicTracks.length > 0) {
        const quickTracks = musicTracks
          .filter((t) => matchesTokens(`${t.title} ${t.artist} ${t.album}`))
          .slice(0, 6);
        if (quickTracks.length > 0) setLiveDropdownTracks(quickTracks);
      } else if (effectiveMode !== 'audio' && videos.length > 0) {
        const quickVids = videos
          .filter((v) => matchesTokens(`${v.title} ${v.author}`))
          .slice(0, 6);
        if (quickVids.length > 0) setLiveDropdownVideos(quickVids);
      }

      // 3. 120ms Smart Debounce + AbortController fresh live fetch
      setIsInstantLoading(true);
      instantDebounceRef.current = window.setTimeout(async () => {
        const controller = new AbortController();
        instantAbortRef.current = controller;
        try {
          const instantPromise = fetch(
            `/api/youtube/instant?q=${encodeURIComponent(trimmed)}&mode=${encodeURIComponent(apiMode)}`,
            { signal: controller.signal }
          ).then(async (r) => (r.ok ? r.json() : null));

          const musicPromise =
            effectiveMode === 'audio'
              ? searchRealMusicTracks(trimmed, 8).catch(() => [] as MusicTrack[])
              : Promise.resolve([] as MusicTrack[]);

          const [instantData, fetchedTracks] = await Promise.all([instantPromise, musicPromise]);
          if (controller.signal.aborted) return;

          const nextSuggestions: string[] = Array.isArray(instantData?.suggestions)
            ? instantData.suggestions.filter((s: unknown): s is string => typeof s === 'string').slice(0, 6)
            : [];
          const nextVideos: YouTubeSearchVideo[] = Array.isArray(instantData?.videos)
            ? instantData.videos
                .filter((v: any) => v && typeof v.videoId === 'string' && YT_VIDEO_ID_RE.test(v.videoId))
                .slice(0, 8)
            : [];
          const nextTracks: MusicTrack[] = Array.isArray(fetchedTracks) ? fetchedTracks.slice(0, 8) : [];

          if (cache.size >= 150) {
            const oldest = cache.keys().next().value;
            if (oldest !== undefined) cache.delete(oldest);
          }
          cache.set(cacheKey, {
            suggestions: nextSuggestions,
            videos: nextVideos,
            tracks: nextTracks,
            cachedAt: Date.now(),
          });

          setLiveSuggestions(nextSuggestions);
          setLiveDropdownVideos(nextVideos);
          setLiveDropdownTracks(nextTracks);
        } catch (err: any) {
          if (err?.name === 'AbortError') return;
        } finally {
          if (!controller.signal.aborted) {
            setIsInstantLoading(false);
          }
        }
      }, 120);
    },
    [musicTracks, videos]
  );

  const handleSearchInputChange = useCallback(
    (nextVal: string) => {
      setSearchInput(nextVal);
      triggerInstantKeystrokeSearch(nextVal);
    },
    [triggerInstantKeystrokeSearch]
  );

  const handleSubmitSearchQuery = useCallback(
    (queryToRun?: string) => {
      const q = (queryToRun ?? searchInput).trim();
      setIsDropdownOpen(false);
      setActivePlaylistId(null);
      if (modeRef.current === 'audio') {
        void searchMusic(q, true);
      } else {
        void searchYouTube(q, true);
      }
    },
    [searchInput, searchMusic, searchYouTube]
  );

  const handleVoiceSearchTranscript = useCallback(
    (transcript: string) => {
      const cleaned = transcript.trim();
      if (!cleaned) return;
      setSearchInput(cleaned);
      setActivePlaylistId(null);
      triggerInstantKeystrokeSearch(cleaned);
    },
    [triggerInstantKeystrokeSearch]
  );

  const handleVoiceSearchPayload = useCallback(
    (payload: WhatsAppVoiceRecordingPayload) => {
      const spoken = payload.liveTranscript?.trim();
      if (spoken) {
        setSearchInput(spoken);
        setActivePlaylistId(null);
        triggerInstantKeystrokeSearch(spoken);
      }
    },
    [triggerInstantKeystrokeSearch]
  );

  // Load real YouTube Movies discovery feed on entry WITHOUT auto-playing any video
  useEffect(() => {
    void searchYouTube('', false, 'movie');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load & persist Study Notes in localStorage per videoId
  useEffect(() => {
    if (!activeVideo?.videoId) return;
    try {
      const saved = localStorage.getItem(`findora_study_notes_${activeVideo.videoId}`);
      setStudyNotes(saved || '');
    } catch {
      setStudyNotes('');
    }
  }, [activeVideo?.videoId]);

  useEffect(() => {
    if (!activeVideo?.videoId) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(`findora_study_notes_${activeVideo.videoId}`, studyNotes);
        if (studyNotes.trim()) {
          setNoteSavedTick(true);
          window.setTimeout(() => setNoteSavedTick(false), 1200);
        }
      } catch {
        // Ignore storage quota issues
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [activeVideo?.videoId, studyNotes]);

  // Navigator MediaSession for Movie/Study video playback (Music mode uses BackgroundAudioGuard inside HybridAudioEngine)
  useEffect(() => {
    if (mode === 'audio' || typeof navigator === 'undefined' || !('mediaSession' in navigator) || !activeVideo) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: activeVideo.title,
        artist: activeVideo.author || 'Findora Streaming Studio',
        album: 'Findora Streaming Studio',
        artwork: activeVideo.thumbnail
          ? [
              { src: activeVideo.thumbnail, sizes: '320x180', type: 'image/jpeg' },
              { src: activeVideo.thumbnail, sizes: '480x360', type: 'image/jpeg' },
            ]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => playerRef.current?.play());
      navigator.mediaSession.setActionHandler('pause', () => playerRef.current?.pause());
      navigator.mediaSession.setActionHandler('seekbackward', () => {
        const cur = playerRef.current?.getCurrentTime() ?? 0;
        playerRef.current?.seekTo(Math.max(0, cur - 10));
      });
      navigator.mediaSession.setActionHandler('seekforward', () => {
        const cur = playerRef.current?.getCurrentTime() ?? 0;
        playerRef.current?.seekTo(cur + 10);
      });
    } catch {
      // MediaSession not supported in this context
    }
  }, [activeVideo, isPlaying, mode]);

  // Auto-Volume Ducking via dedicated hook (120ms ramp down to 20% on speech, smooth restore to 100%)
  const getDuckTargetVolume = useCallback(() => {
    if (modeRef.current === 'audio' || isMusicPlayingRef.current) {
      return hybridAudioRef.current?.getVolume() ?? 100;
    }
    return playerRef.current?.getVolume() ?? 100;
  }, []);

  const setDuckTargetVolume = useCallback((percent: number) => {
    hybridAudioRef.current?.setVolume(percent);
    playerRef.current?.setVolume(percent);
  }, []);

  const { isAudioDucked } = useVoiceActivityDucking({
    localStream: localMediaStream,
    remoteStream: remoteMediaStream,
    enabled: Boolean(connectedFriendCode),
    getVolume: getDuckTargetVolume,
    setVolume: setDuckTargetVolume,
    duckVolumePercent: 20,
    rampDownMs: 120,
    rampUpMs: 520,
  });

  // Reset UI call state (keeps persistent inbox listener alive!)
  const cleanupActiveSession = useCallback(() => {
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    if (remoteAudioElRef.current) {
      remoteAudioElRef.current.srcObject = null;
    }
    setLocalMediaStream(null);
    setRemoteMediaStream(null);
    setConnectedFriendCode(null);
    setIsMicMuted(false);
    setIsCameraEnabled(false);
    setIsScreenSharing(false);
    setSessionMode('solo');
    setPeerStatus('ready');
    setCallConnectionStatus('idle');
    setPeerStatusMessage('');
  }, []);

  const attachRemoteMediaStream = useCallback((stream: MediaStream | null) => {
    remoteStreamRef.current = stream;
    setRemoteMediaStream(stream);
    if (remoteAudioElRef.current) {
      remoteAudioElRef.current.srcObject = stream;
      if (stream) {
        void remoteAudioElRef.current.play().catch(() => {});
      }
    }
  }, []);

  // Broadcast shared dual-control events over BOTH WebRTC DataChannel & Supabase Realtime Call Room
  const broadcastSyncEvent = useCallback((payload: Record<string, unknown>) => {
    signalingRef.current?.broadcastSyncEvent({
      ...payload,
      updatedAt: Date.now(),
    });
  }, []);

  // Unified handler for incoming latency-compensated synchronized playback/video/music events
  const applyIncomingSyncEvent = useCallback(
    (msg: Record<string, unknown>) => {
      const action = typeof msg.action === 'string' ? msg.action : typeof msg.type === 'string' ? msg.type : '';
      const updatedAt = typeof msg.updatedAt === 'number' && Number.isFinite(msg.updatedAt) ? msg.updatedAt : 0;
      const rawPos =
        typeof msg.positionSeconds === 'number' && Number.isFinite(msg.positionSeconds)
          ? msg.positionSeconds
          : typeof msg.currentTime === 'number' && Number.isFinite(msg.currentTime)
            ? msg.currentTime
            : 0;
      // Latency compensation: adjust positionSeconds by (Date.now() - updatedAt) / 1000 when playing
      const networkLatencySec =
        action === 'play' && updatedAt > 0
          ? Math.min(4, Math.max(0, (Date.now() - updatedAt) / 1000))
          : 0;
      const targetTime = Math.max(0, rawPos + networkLatencySec);
      const isMusicSync = msg.mediaKind === 'music';

      if (action === 'play' || action === 'pause' || action === 'seek') {
        isApplyingRemoteSyncRef.current = true;
        if (isMusicSync && activeMusicTrackRef.current) {
          const localTime = hybridAudioRef.current?.getCurrentTime() ?? 0;
          if (action === 'seek' || Math.abs(localTime - targetTime) > 0.85) {
            hybridAudioRef.current?.seekTo(targetTime);
            setMusicCurrentTime(targetTime);
          }
          if (action === 'play') {
            void hybridAudioRef.current?.play();
            setIsMusicPlaying(true);
            flashSyncNotice(`Partner resumed song at ${formatSecToTimestamp(targetTime)}`);
          } else if (action === 'pause') {
            hybridAudioRef.current?.pause();
            setIsMusicPlaying(false);
            flashSyncNotice(`Partner paused song at ${formatSecToTimestamp(targetTime)}`);
          } else {
            flashSyncNotice(`Partner jumped song to ${formatSecToTimestamp(targetTime)}`);
          }
        } else {
          const localTime = playerRef.current?.getCurrentTime() ?? 0;
          if (action === 'seek' || Math.abs(localTime - targetTime) > 0.85) {
            playerRef.current?.seekTo(targetTime);
            setCurrentTime(targetTime);
          }
          if (action === 'play') {
            playerRef.current?.play();
            setIsPlaying(true);
            flashSyncNotice(`Partner resumed at ${formatSecToTimestamp(targetTime)}`);
          } else if (action === 'pause') {
            playerRef.current?.pause();
            setIsPlaying(false);
            flashSyncNotice(`Partner paused at ${formatSecToTimestamp(targetTime)}`);
          } else {
            flashSyncNotice(`Partner jumped to ${formatSecToTimestamp(targetTime)}`);
          }
        }
        window.setTimeout(() => {
          isApplyingRemoteSyncRef.current = false;
        }, 480);
        return;
      }

      if (action === 'musicChange' && msg.track && typeof msg.track === 'object') {
        const t = msg.track as Partial<MusicTrack>;
        if (!t.id || !t.streamUrl || !String(t.streamUrl).startsWith('https://')) return;
        const incomingTrack: MusicTrack = {
          id: String(t.id),
          title: String(t.title || 'Synced Song').slice(0, 140),
          artist: String(t.artist || 'Artist').slice(0, 100),
          album: String(t.album || 'Single').slice(0, 100),
          artwork: typeof t.artwork === 'string' && t.artwork.startsWith('https://') ? t.artwork : '',
          streamUrl: String(t.streamUrl),
          fallbackStreamUrl:
            typeof t.fallbackStreamUrl === 'string' && t.fallbackStreamUrl.startsWith('https://')
              ? t.fallbackStreamUrl
              : undefined,
          durationSeconds: Number(t.durationSeconds || 0),
          durationLabel: typeof t.durationLabel === 'string' ? t.durationLabel : '--:--',
          source: t.source === 'audius' ? 'audius' : 'jiosaavn',
          bitrate: typeof t.bitrate === 'string' ? t.bitrate : undefined,
        };
        isApplyingRemoteSyncRef.current = true;
        playerRef.current?.pause();
        setMode('audio');
        setActiveMusicTrack(incomingTrack);
        setMusicCurrentTime(targetTime);
        setMusicDuration(incomingTrack.durationSeconds || 0);
        void hybridAudioRef.current?.loadAndPlay(incomingTrack, targetTime, true);
        flashSyncNotice(`Partner switched song: ${incomingTrack.title.slice(0, 32)}`);
        window.setTimeout(() => {
          isApplyingRemoteSyncRef.current = false;
        }, 700);
        return;
      }

      if (action === 'videoChange') {
        const nextId = typeof msg.videoId === 'string' && YT_VIDEO_ID_RE.test(msg.videoId) ? msg.videoId : null;
        if (!nextId) return;
        const nextTitle = typeof msg.title === 'string' ? msg.title.slice(0, 140) : 'Synced Co-Watch Stream';
        isApplyingRemoteSyncRef.current = true;
        hybridAudioRef.current?.pause();
        if (modeRef.current === 'audio') {
          setMode('movie');
        }
        setActiveVideo({
          videoId: nextId,
          title: nextTitle,
          thumbnail:
            typeof msg.thumbnail === 'string' && msg.thumbnail.startsWith('https://')
              ? msg.thumbnail
              : `https://i.ytimg.com/vi/${nextId}/hqdefault.jpg`,
          duration: typeof msg.duration === 'string' ? msg.duration.slice(0, 20) : '',
          author: typeof msg.author === 'string' ? msg.author.slice(0, 80) : 'YouTube',
        });
        playerRef.current?.loadVideoById(nextId, targetTime);
        flashSyncNotice(`Partner switched stream: ${nextTitle.slice(0, 34)}`);
        window.setTimeout(() => {
          isApplyingRemoteSyncRef.current = false;
        }, 700);
      }
    },
    [flashSyncNotice]
  );

  // Instantiate & keep native WebRTC + Supabase Realtime Signaling Service synchronized
  const buildSignalingCallbacks = useCallback(
    () => ({
      onIncomingInvite: (request: IncomingCoWatchRequest) => {
        setShowEntryGate(false);
        setIncomingInvite(request);
        try {
          navigator.vibrate?.([120, 80, 120]);
        } catch {
          // Ignore unsupported vibration
        }
      },
      onCallAcceptedByPartner: (partner: {
        partnerCode: string;
        partnerName: string;
        callMode: CoWatchCallMode;
      }) => {
        setConnectedFriendCode(partner.partnerCode);
        setConnectedFriendName(partner.partnerName);
        setActiveCallMode(partner.callMode);
        setSessionMode('group');
        setPeerStatus('connected');
        setPeerStatusMessage('');
        setIsGroupHubOpen(false);
        setShowEntryGate(false);
      },
      onCallDeclinedByPartner: (reason?: string) => {
        setPeerStatus('ready');
        setCallConnectionStatus('declined');
        setPeerStatusMessage(reason || 'Connection request was declined.');
      },
      onLocalStreamChanged: (stream: MediaStream | null, acquisitionMode: MediaAcquisitionMode) => {
        localStreamRef.current = stream;
        setLocalMediaStream(stream);
        setMediaAcquisitionMode(acquisitionMode);
        setIsCameraEnabled(Boolean(stream && stream.getVideoTracks().some((t) => t.enabled)));
        setIsMicMuted(false);
      },
      onRemoteStreamChanged: (stream: MediaStream | null) => {
        attachRemoteMediaStream(stream);
      },
      onSyncEvent: (payload: Record<string, unknown>) => {
        applyIncomingSyncEvent(payload);
      },
      onConnectionStatusChanged: (status: CallConnectionStatus, message?: string) => {
        setCallConnectionStatus(status);
        if (status === 'connected') setPeerStatus('connected');
        else if (status === 'connecting' || status === 'reconnecting') setPeerStatus('connecting');
        else if (status === 'waiting_accept') setPeerStatus('waiting_accept');
        else if (status === 'error') setPeerStatus('error');
        else setPeerStatus('ready');
        if (message !== undefined) {
          setPeerStatusMessage(message);
        }
      },
      onPartnerLeft: () => {
        flashSyncNotice('Partner left the co-watch session.');
        cleanupActiveSession();
      },
    }),
    [applyIncomingSyncEvent, attachRemoteMediaStream, cleanupActiveSession, flashSyncNotice]
  );

  useEffect(() => {
    const service = new FindoraWebRtcSignalingService(buildSignalingCallbacks());
    signalingRef.current = service;
    return () => {
      service.destroy();
      if (signalingRef.current === service) {
        signalingRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    signalingRef.current?.updateCallbacks(buildSignalingCallbacks());
  }, [buildSignalingCallbacks]);

  useEffect(() => {
    if (!myDeviceCode || !signalingRef.current) return;
    setPeerStatus('ready');
    void signalingRef.current.connectPersonalInbox(
      myDeviceCode,
      currentUser?.name || 'Findora Friend'
    );
  }, [currentUser?.name, myDeviceCode]);

  // Send Group / Co-Watch Invite via strictly SUBSCRIBED personal inbox channel
  const handleSendInviteToFriend = useCallback(async () => {
    if (!isValidDeviceCode(friendCodeInput)) {
      setPeerStatusMessage('Enter a valid Device Secret Code (e.g. FND-84K2).');
      return;
    }
    const targetCode = normalizeDeviceCode(friendCodeInput);
    const myNorm = normalizeDeviceCode(myDeviceCode);
    if (targetCode === myNorm) {
      setPeerStatusMessage('That is your own permanent Device Code. Enter a friend’s code.');
      return;
    }

    const service = signalingRef.current;
    if (!service) {
      setPeerStatusMessage('Signaling service is initializing. Please try again.');
      return;
    }

    setPeerStatus('waiting_accept');
    setPeerStatusMessage(`Calling ${targetCode}… waiting for response`);

    const res = await service.sendCallInvite(targetCode, requestedCallMode, {
      videoId: activeVideoRef.current?.videoId,
      title: activeVideoRef.current?.title,
      thumbnail: activeVideoRef.current?.thumbnail,
      duration: activeVideoRef.current?.duration,
      author: activeVideoRef.current?.author,
      currentTime: playerRef.current?.getCurrentTime() ?? currentTime,
      isPlaying: isPlayingRef.current,
    });

    if (!res.ok) {
      setPeerStatus('error');
      setPeerStatusMessage(res.error || 'Could not reach friend right now.');
    }
  }, [currentTime, friendCodeInput, myDeviceCode, requestedCallMode]);

  // Accept incoming blur-overlay invitation: lock to caller's video + timestamp & connect WebRTC!
  const handleAcceptIncomingInvite = useCallback(() => {
    if (!incomingInvite) return;
    const req = incomingInvite;
    setIncomingInvite(null);

    setConnectedFriendCode(req.fromCode);
    setConnectedFriendName(req.fromName);
    setActiveCallMode(req.callMode);
    setSessionMode('group');
    setPeerStatus('connecting');
    setCallConnectionStatus('connecting');
    setPeerStatusMessage('');
    setIsGroupHubOpen(false);
    setShowEntryGate(false);

    if (req.videoId && YT_VIDEO_ID_RE.test(req.videoId)) {
      const targetStart = typeof req.currentTime === 'number' && req.currentTime > 0 ? req.currentTime : 0;
      isApplyingRemoteSyncRef.current = true;
      setActiveVideo({
        videoId: req.videoId,
        title: req.title || 'Synced Co-Watch Stream',
        thumbnail: req.thumbnail || `https://i.ytimg.com/vi/${req.videoId}/hqdefault.jpg`,
        duration: req.duration || '',
        author: req.author || 'YouTube',
      });
      playerRef.current?.loadVideoById(req.videoId, targetStart);
      window.setTimeout(() => {
        if (targetStart > 0) {
          playerRef.current?.seekTo(targetStart);
        }
        if (req.isPlaying) {
          playerRef.current?.play();
        } else {
          playerRef.current?.pause();
        }
        isApplyingRemoteSyncRef.current = false;
      }, 750);
    }

    void signalingRef.current?.acceptIncomingInvite(req);
  }, [incomingInvite]);

  const handleDeclineIncomingInvite = useCallback(() => {
    if (!incomingInvite) return;
    const req = incomingInvite;
    setIncomingInvite(null);
    void signalingRef.current?.declineIncomingInvite(req);
  }, [incomingInvite]);

  const handleLeaveGroupSession = useCallback(() => {
    void signalingRef.current?.cleanupCallSession(true);
    cleanupActiveSession();
  }, [cleanupActiveSession]);

  // Live Call Media Controls: Mic Mute, Camera Toggle, Screen Share Toggle
  const handleToggleMicMute = useCallback(() => {
    const nextMuted = !isMicMuted;
    const changed = signalingRef.current?.setMicMuted(nextMuted);
    if (changed) {
      setIsMicMuted(nextMuted);
    }
  }, [isMicMuted]);

  const handleToggleCamera = useCallback(async () => {
    const service = signalingRef.current;
    if (!service) return;
    const res = await service.setCameraEnabled(!isCameraEnabled);
    setIsCameraEnabled(res.enabled);
    setLocalMediaStream(res.stream);
  }, [isCameraEnabled]);

  const handleToggleScreenShare = useCallback(async () => {
    const service = signalingRef.current;
    if (!service) return;
    const res = await service.toggleScreenShare(isScreenSharing);
    if (res.error) {
      flashSyncNotice(res.error);
      return;
    }
    setIsScreenSharing(res.sharing);
    setLocalMediaStream(res.stream);
  }, [flashSyncNotice, isScreenSharing]);

  // Shared Dual-Control Video Playback Handlers (Host OR Guest can control seamlessly with latency compensation!)
  const handleSelectVideo = useCallback(
    (video: YouTubeSearchVideo) => {
      hybridAudioRef.current?.pause();
      setActiveVideo(video);
      setCurrentTime(0);
      if (connectedFriendCode && !isApplyingRemoteSyncRef.current) {
        broadcastSyncEvent({
          action: 'videoChange',
          type: 'videoChange',
          mediaKind: 'video',
          videoId: video.videoId,
          title: video.title,
          thumbnail: video.thumbnail,
          duration: video.duration,
          author: video.author,
          positionSeconds: 0,
          currentTime: 0,
        });
      }
    },
    [broadcastSyncEvent, connectedFriendCode]
  );

  const handleLocalPlaybackAction = useCallback(
    (action: FindoraYouTubeLocalAction) => {
      if (isApplyingRemoteSyncRef.current || !connectedFriendCode) return;
      broadcastSyncEvent({
        action: action.type,
        type: action.type,
        mediaKind: 'video',
        videoId: activeVideoRef.current?.videoId,
        positionSeconds: action.currentTime,
        currentTime: action.currentTime,
      });
    },
    [broadcastSyncEvent, connectedFriendCode]
  );

  // Native JioSaavn + Audius Music Playback Handlers (IndexedDB auto-offline + lock-screen guard + Co-Watch sync)
  const handleSelectMusicTrack = useCallback(
    (track: MusicTrack) => {
      playerRef.current?.pause();
      setActiveMusicTrack(track);
      setMusicCurrentTime(0);
      setMusicDuration(track.durationSeconds || 0);
      setSearchError(null);
      void hybridAudioRef.current?.loadAndPlay(track, 0, true);

      if (connectedFriendCode && !isApplyingRemoteSyncRef.current) {
        broadcastSyncEvent({
          action: 'musicChange',
          type: 'musicChange',
          mediaKind: 'music',
          track,
          positionSeconds: 0,
          currentTime: 0,
        });
      }
    },
    [broadcastSyncEvent, connectedFriendCode]
  );

  const handleMusicPlaybackSync = useCallback(
    (actionType: 'play' | 'pause' | 'seek', positionSec: number) => {
      if (isApplyingRemoteSyncRef.current || !connectedFriendCode) return;
      broadcastSyncEvent({
        action: actionType,
        type: actionType,
        mediaKind: 'music',
        videoId: activeMusicTrackRef.current?.id,
        positionSeconds: positionSec,
        currentTime: positionSec,
      });
    },
    [broadcastSyncEvent, connectedFriendCode]
  );

  const handleNextMusicTrack = useCallback(() => {
    if (musicTracks.length === 0 || !activeMusicTrack) return;
    const idx = musicTracks.findIndex((t) => t.id === activeMusicTrack.id);
    const next = musicTracks[(idx + 1) % musicTracks.length];
    if (next) handleSelectMusicTrack(next);
  }, [activeMusicTrack, handleSelectMusicTrack, musicTracks]);

  const handlePrevMusicTrack = useCallback(() => {
    if (musicTracks.length === 0 || !activeMusicTrack) return;
    const idx = musicTracks.findIndex((t) => t.id === activeMusicTrack.id);
    const prev = musicTracks[(idx - 1 + musicTracks.length) % musicTracks.length];
    if (prev) handleSelectMusicTrack(prev);
  }, [activeMusicTrack, handleSelectMusicTrack, musicTracks]);

  const handleNextVideo = useCallback(() => {
    if (videos.length === 0 || !activeVideo) return;
    const idx = videos.findIndex((v) => v.videoId === activeVideo.videoId);
    const next = videos[(idx + 1) % videos.length];
    if (next) handleSelectVideo(next);
  }, [activeVideo, handleSelectVideo, videos]);

  const handlePrevVideo = useCallback(() => {
    if (videos.length === 0 || !activeVideo) return;
    const idx = videos.findIndex((v) => v.videoId === activeVideo.videoId);
    const prev = videos[(idx - 1 + videos.length) % videos.length];
    if (prev) handleSelectVideo(prev);
  }, [activeVideo, handleSelectVideo, videos]);

  useEffect(() => {
    if (mode === 'audio' || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('previoustrack', activeVideo ? () => handlePrevVideo() : null);
      navigator.mediaSession.setActionHandler('nexttrack', activeVideo ? () => handleNextVideo() : null);
    } catch {
      // MediaSession track actions not supported in this browser
    }
  }, [activeVideo, handleNextVideo, handlePrevVideo, mode]);

  // Study Mode Helpers
  const handleInsertTimestamp = useCallback(() => {
    const sec = playerRef.current?.getCurrentTime() ?? currentTime;
    const token = `[${formatSecToTimestamp(sec)}] `;
    setStudyNotes((prev) => {
      if (!prev.trim()) return token;
      return `${prev.trimEnd()}\n${token}`;
    });
  }, [currentTime]);

  const handleExportNotes = useCallback(
    (ext: 'txt' | 'md') => {
      const title = activeVideo?.title || 'Study Session';
      const content =
        ext === 'md'
          ? `# ${title}\n\n${studyNotes}\n`
          : `${title}\n${'='.repeat(Math.min(48, title.length))}\n\n${studyNotes}\n`;
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `findora-study-notes-${activeVideo?.videoId || 'session'}.${ext}`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    [activeVideo?.title, activeVideo?.videoId, studyNotes]
  );

  const parsedNoteTimestamps = useMemo(() => extractTimestampsFromNotes(studyNotes), [studyNotes]);

  // Hyperlocal Snacks, Short Eats, Bakery & Beverages strictly filtered to active Sri Lanka zone
  const localSnacksData = useMemo(() => {
    const zoneStores = activeStoresInLocation.length > 0 ? activeStoresInLocation : stores;
    const storeMap = new Map(zoneStores.map((s) => [s.id, s]));
    const locationTokens = [location?.city, location?.district, location?.dsDivision]
      .filter((t): t is string => Boolean(t && t.trim()))
      .map((t) => t.toLowerCase());

    const isSnackProduct = (p: Product): boolean => {
      const haystack = `${p.title} ${p.description || ''} ${p.categoryId || p.category || ''} ${(p.aliases || []).join(' ')}`.toLowerCase();
      if (SNACK_KEYWORDS.some((kw) => haystack.includes(kw))) return true;
      return (p.categoryId || p.category) === 'groceries';
    };

    const inActiveZone = products.filter((p) => {
      if (p.stockState === 'out_of_stock') return false;
      const store = storeMap.get(p.storeId);
      if (!store) return false;
      if (activeStoresInLocation.length > 0) {
        return isSnackProduct(p);
      }
      if (locationTokens.length > 0) {
        const storeLoc = `${store.location?.city || ''} ${store.location?.district || ''} ${store.location?.physicalAddress || ''} ${store.formattedAddress || ''}`.toLowerCase();
        const matchesLoc = locationTokens.some((tok) => storeLoc.includes(tok));
        return matchesLoc && isSnackProduct(p);
      }
      return isSnackProduct(p);
    });

    inActiveZone.sort((a, b) => {
      const aHay = `${a.title} ${a.description || ''}`.toLowerCase();
      const bHay = `${b.title} ${b.description || ''}`.toLowerCase();
      const aExact = SNACK_KEYWORDS.some((kw) => aHay.includes(kw)) ? 1 : 0;
      const bExact = SNACK_KEYWORDS.some((kw) => bHay.includes(kw)) ? 1 : 0;
      return bExact - aExact;
    });

    return {
      items: inActiveZone.slice(0, 20),
      storeMap,
      zoneLabel: [location?.city, location?.district].filter(Boolean).join(', ') || 'Your Local Zone',
    };
  }, [activeStoresInLocation, location?.city, location?.district, location?.dsDivision, products, stores]);

  const totalBasketCount = useMemo(
    () => basket.reduce((sum, item) => sum + item.quantity, 0),
    [basket]
  );

  const handleQuickAddSnack = useCallback(
    (product: Product) => {
      addToBasket(product, 1);
      setRecentlyAddedId(product.id);
      window.setTimeout(() => {
        setRecentlyAddedId((cur) => (cur === product.id ? null : cur));
      }, 1100);
    },
    [addToBasket]
  );

  const handleCopyCode = useCallback(async () => {
    if (!myDeviceCode) return;
    try {
      await navigator.clipboard.writeText(myDeviceCode);
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  }, [myDeviceCode]);

  const handleShareCode = useCallback(async () => {
    if (!myDeviceCode) return;
    const shareText = `Join me on Findora Streaming Studio! Enter my permanent Device Secret Code: ${myDeviceCode}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Findora Co-Watch Invite', text: shareText });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyCode();
  }, [handleCopyCode, myDeviceCode]);

  const handleSelectMusicGenre = useCallback(
    (genre: (typeof MUSIC_DISCOVERY_CHIPS)[number]) => {
      setActivePlaylistId(genre.id);
      setSearchInput('');
      void searchMusic(genre.query, false);
    },
    [searchMusic]
  );

  const handleSwitchMode = useCallback(
    (nextMode: StreamingMode) => {
      setMode(nextMode);
      setSearchError(null);
      setIsDropdownOpen(false);
      setLiveSuggestions([]);
      setLiveDropdownVideos([]);
      setLiveDropdownTracks([]);
      if (nextMode === 'audio') {
        setActivePlaylistId(MUSIC_DISCOVERY_CHIPS[0].id);
        if (musicTracks.length === 0) {
          void searchMusic(MUSIC_DISCOVERY_CHIPS[0].query, false);
        }
      } else if (nextMode === 'movie') {
        void searchYouTube('', false, 'movie');
      } else {
        setIsStudyNotepadOpen(true);
        void searchYouTube('A/L Physics Mathematics coding full course lecture', false, 'study');
      }
    },
    [musicTracks.length, searchMusic, searchYouTube]
  );

  return (
    <div className="fixed inset-0 z-40 flex flex-col w-screen h-[100dvh] bg-[#FAF7EE] overflow-hidden">
      {/* Persistent Native DOM <audio> Engine on document.body (IndexedDB Offline + 1Hz Screen-Off Guard) */}
      <HybridAudioEngine
        ref={hybridAudioRef}
        onTimeUpdate={(cur, dur, playing) => {
          setMusicCurrentTime(cur);
          if (dur > 0) setMusicDuration(dur);
          setIsMusicPlaying(playing);
        }}
        onPlayingChange={(playing) => setIsMusicPlaying(playing)}
        onBufferingChange={(buffering) => setIsMusicBuffering(buffering)}
        onEnded={handleNextMusicTrack}
        onTrackCached={(trackId) => {
          setCachedTrackIds((prev) => {
            if (prev.has(trackId)) return prev;
            const next = new Set(prev);
            next.add(trackId);
            return next;
          });
        }}
        onPlaybackError={(msg) => setSearchError(msg)}
        onNextTrack={handleNextMusicTrack}
        onPrevTrack={handlePrevMusicTrack}
        onSeekAction={(sec) => {
          setMusicCurrentTime(sec);
          handleMusicPlaybackSync('seek', sec);
        }}
      />

      {/* Hidden Remote Peer Voice Audio Element */}
      <audio ref={remoteAudioElRef} autoPlay playsInline className="hidden" />

      {/* 1. IMMEDIATE "SOLO VS. GROUP / CO-WATCH" ENTRY MODE GATE */}
      {showEntryGate && !incomingInvite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose streaming mode"
          className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-200"
        >
          <div className="findora-glass-elevated rounded-3xl max-w-lg w-full p-6 sm:p-7 space-y-5 text-[#31372B] shadow-[0_32px_90px_-18px_rgba(24,28,21,0.55)]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#31372B] text-[#FAF7EE] flex items-center justify-center shadow-md shrink-0">
                  <Clapperboard className="w-5 h-5 text-[#F95C4B]" />
                </div>
                <div>
                  <h2 className="font-editorial text-xl font-bold text-[#31372B]">
                    Findora Streaming Studio
                  </h2>
                  <p className="text-xs text-[#5C6355]">
                    How would you like to watch or listen today?
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('catalog')}
                aria-label="Back to marketplace"
                className="w-9 h-9 rounded-full hover:bg-[#31372B]/10 flex items-center justify-center text-[#5C6355] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Watch Solo Card */}
              <button
                type="button"
                onClick={() => {
                  setSessionMode('solo');
                  setShowEntryGate(false);
                }}
                className="group text-left p-5 rounded-3xl bg-[#FAF7EE]/55 backdrop-blur-xl hover:bg-[#31372B] transition-all cursor-pointer flex flex-col justify-between gap-4 shadow-[0_12px_30px_-14px_rgba(49,55,43,0.14),inset_0_1px_0_rgba(255,255,255,0.7)] hover:shadow-xl"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#31372B]/8 group-hover:bg-[#FAF7EE]/15 text-[#31372B] group-hover:text-[#FAF7EE] flex items-center justify-center transition-colors">
                  <User className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="font-editorial text-lg font-bold text-[#31372B] group-hover:text-[#FAF7EE]">
                    Watch Solo
                  </p>
                  <p className="text-xs font-semibold text-[#C93B2B] group-hover:text-[#F95C4B]">
                    தனியாக
                  </p>
                  <p className="text-[11px] text-[#5C6355] group-hover:text-[#FAF7EE]/75 leading-relaxed pt-1">
                    Personal Movies, Spotify-style Music Cards, or Study Notes.
                  </p>
                </div>
              </button>

              {/* Group / Co-Watch Card */}
              <button
                type="button"
                onClick={() => {
                  setSessionMode('group');
                  setShowEntryGate(false);
                  setIsGroupHubOpen(true);
                }}
                className="group text-left p-5 rounded-3xl bg-[#31372B]/90 backdrop-blur-xl hover:bg-[#F95C4B] text-[#FAF7EE] transition-all cursor-pointer flex flex-col justify-between gap-4 shadow-[0_16px_36px_-14px_rgba(49,55,43,0.38)] hover:shadow-xl"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#F95C4B] group-hover:bg-[#FAF7EE] text-[#FAF7EE] group-hover:text-[#F95C4B] flex items-center justify-center transition-colors shadow-sm">
                  <Users className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="font-editorial text-lg font-bold text-[#FAF7EE]">
                    Group / Co-Watch
                  </p>
                  <p className="text-xs font-semibold text-[#F95C4B] group-hover:text-[#FAF7EE]">
                    சேர்ந்து பார்க்க
                  </p>
                  <p className="text-[11px] text-[#FAF7EE]/75 group-hover:text-[#FAF7EE]/90 leading-relaxed pt-1">
                    Pair by permanent Device Code for live sync, voice &amp; video.
                  </p>
                </div>
              </button>
            </div>

            {/* Permanent Device Code Preview Strip */}
            <div className="px-4 py-2.5 rounded-2xl bg-[#FAF7EE]/48 backdrop-blur-xl flex items-center justify-between gap-2 text-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-[#F95C4B] shrink-0" />
                <span className="text-[#5C6355] truncate">Permanent Device Code:</span>
                <span className="font-mono font-bold tracking-[0.14em] text-[#31372B]">
                  {myDeviceCode || '…'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="px-2.5 py-1 rounded-full bg-[#31372B]/10 hover:bg-[#31372B] hover:text-[#FAF7EE] text-[#31372B] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
              >
                {codeCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{codeCopied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOP STUDIO HEADER BAR WITH SEAMLESS MID-SESSION SOLO / GROUP LIVE SWITCHER */}
      <header className="relative z-30 shrink-0 bg-[#FAF7EE]/55 backdrop-blur-2xl px-3 sm:px-6 pt-[max(0.625rem,env(safe-area-inset-top,0px))] pb-3 shadow-[0_10px_30px_-14px_rgba(49,55,43,0.12)]">
        <div className="max-w-6xl mx-auto w-full flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveView('catalog')}
                aria-label="Back to Findora Marketplace"
                className="w-10 h-10 rounded-full bg-[#FAF7EE]/55 backdrop-blur-xl hover:bg-[#FAF7EE]/85 text-[#31372B] shadow-[0_6px_18px_-8px_rgba(49,55,43,0.14),inset_0_1px_0_rgba(255,255,255,0.65)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="w-10 h-10 rounded-2xl bg-[#31372B] text-[#FAF7EE] flex items-center justify-center shrink-0">
                <Clapperboard className="w-5 h-5 text-[#F95C4B]" />
              </div>
              <div className="min-w-0">
                <h1 className="font-editorial text-base sm:text-xl font-bold text-[#31372B] tracking-tight truncate">
                  Findora Streaming Studio
                </h1>
                <p className="text-[11px] text-[#5C6355] truncate">
                  Code <span className="font-mono font-bold text-[#31372B]">{myDeviceCode || '…'}</span> · Ready for live invites
                </p>
              </div>
            </div>

            {/* Seamless Mid-Session Solo / Group Live Mode Pill + Category Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Solo / Group Live Switcher */}
              <div
                role="group"
                aria-label="Solo or Group Live switcher"
                className="flex items-center bg-[#FAF7EE]/45 backdrop-blur-xl p-1 rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (connectedFriendCode) {
                      handleLeaveGroupSession();
                    } else {
                      setSessionMode('solo');
                      setIsGroupHubOpen(false);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    sessionMode === 'solo' && !connectedFriendCode
                      ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                      : 'text-[#5C6355] hover:text-[#31372B]'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Solo</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSessionMode('group');
                    setIsGroupHubOpen(true);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    sessionMode === 'group' || Boolean(connectedFriendCode)
                      ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-xs'
                      : 'text-[#5C6355] hover:text-[#31372B]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      connectedFriendCode ? 'bg-emerald-300 animate-pulse' : 'bg-current'
                    }`}
                  />
                  <span>{connectedFriendCode ? 'Group Live' : 'Group'}</span>
                </button>
              </div>

              {/* Movie / Music / Study Category Switcher */}
              <div className="flex items-center bg-[#FAF7EE]/45 backdrop-blur-xl p-1 rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
                {([
                  { id: 'movie', icon: Film, label: 'Movie' },
                  { id: 'audio', icon: Headphones, label: 'Music' },
                  { id: 'study', icon: BookOpen, label: 'Study' },
                ] as const).map((item) => {
                  const Icon = item.icon;
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSwitchMode(item.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                          : 'text-[#5C6355] hover:text-[#31372B]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Lightning-Fast (<120ms) Letter-by-Letter Instant Search + Unified WhatsAppVoiceRecorder + Frosted-Glass Live Dropdown */}
          <div ref={searchDropdownContainerRef} className="relative z-40">
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <WhatsAppVoiceRecorder
                  mode="chatbar"
                  value={searchInput}
                  onChange={handleSearchInputChange}
                  onSendText={handleSubmitSearchQuery}
                  onVoiceSend={handleVoiceSearchPayload}
                  onTranscript={handleVoiceSearchTranscript}
                  autoTranscribe={true}
                  busy={mode === 'audio' ? isMusicSearching : isSearching}
                  placeholder={
                    mode === 'audio'
                      ? 'Type any letter to search songs, artists, Tamil/Sinhala/English…'
                      : 'Type any letter for instant YouTube movies, trailers, lectures…'
                  }
                  leftAccessory={
                    <div className="flex items-center gap-1.5 pl-0.5">
                      {isInstantLoading ? (
                        <Loader2 className="w-4 h-4 text-[#F95C4B] animate-spin" />
                      ) : (
                        <Search className="w-4 h-4 text-[#5C6355]" />
                      )}
                      {searchInput.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSearchInputChange('')}
                          aria-label="Clear search"
                          className="w-5 h-5 rounded-full bg-[#31372B]/10 hover:bg-[#31372B]/20 text-[#31372B] flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  }
                />
              </div>
            </div>

            {/* Sleek Frosted-Glass Live Video / Song & Autocomplete Dropdown */}
            {isDropdownOpen && searchInput.trim().length >= 1 && (
              <div
                role="listbox"
                aria-label="Live instant search results"
                className="absolute left-0 right-0 top-full mt-2 z-50 rounded-3xl findora-glass-elevated shadow-[0_28px_70px_-14px_rgba(49,55,43,0.28)] overflow-hidden"
              >
                {/* Top 3 Instant Query Autocomplete Pills */}
                {liveSuggestions.length > 0 && (
                  <div className="px-3.5 pt-3 pb-2 flex items-center gap-1.5 flex-wrap">
                    {liveSuggestions.slice(0, 3).map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          setSearchInput(suggestion);
                          setIsDropdownOpen(false);
                          setActivePlaylistId(null);
                          if (mode === 'audio') {
                            void searchMusic(suggestion, true);
                          } else {
                            void searchYouTube(suggestion, true);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF7EE]/65 hover:bg-[#F95C4B] text-[#31372B] hover:text-[#FAF7EE] text-xs font-semibold transition-all cursor-pointer max-w-full shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
                      >
                        <Search className="w-3 h-3 shrink-0 opacity-75" />
                        <span className="truncate">{suggestion}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Live Matching Rows (Native Audio Tracks in Music Mode OR YouTube Videos in Movie/Study Mode) */}
                <div className="max-h-[min(62vh,420px)] overflow-y-auto space-y-0.5 p-1">
                  {mode === 'audio' && liveDropdownTracks.length > 0 ? (
                    liveDropdownTracks.slice(0, 8).map((track, idx) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => {
                          setIsDropdownOpen(false);
                          setMusicTracks((prev) =>
                            prev.some((t) => t.id === track.id) ? prev : [track, ...prev]
                          );
                          handleSelectMusicTrack(track);
                        }}
                        className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors group cursor-pointer ${
                          activeDropdownIdx === idx
                            ? 'bg-[#F95C4B]/12'
                            : 'hover:bg-[#31372B]/6'
                        }`}
                      >
                        <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-[#31372B]/10 shrink-0">
                          {track.artwork ? (
                            <img
                              src={track.artwork}
                              alt={track.title}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#5C6355]">
                              <Music2 className="w-5 h-5" />
                            </div>
                          )}
                          {track.durationLabel && (
                            <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-[#31372B]/85 text-[#FAF7EE] text-[9px] font-mono leading-none">
                              {track.durationLabel}
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-[#31372B] truncate">
                            {renderHighlightedMatch(track.title, searchInput)}
                          </p>
                          <p className="text-[11px] text-[#5C6355] truncate mt-0.5">
                            {track.artist}
                            {track.album ? ` · ${track.album}` : ''}
                          </p>
                        </div>
                        <span className="w-8 h-8 rounded-full bg-[#F95C4B]/12 group-hover:bg-[#F95C4B] text-[#C93B2B] group-hover:text-[#FAF7EE] flex items-center justify-center shrink-0 transition-colors">
                          <Play className="w-3.5 h-3.5 translate-x-[1px]" />
                        </span>
                      </button>
                    ))
                  ) : liveDropdownVideos.length > 0 ? (
                    liveDropdownVideos.slice(0, 8).map((video, idx) => (
                      <button
                        key={video.videoId}
                        type="button"
                        onClick={() => {
                          setIsDropdownOpen(false);
                          if (mode === 'audio') {
                            setSearchInput(video.title);
                            void searchMusic(video.title, true);
                            return;
                          }
                          setVideos((prev) =>
                            prev.some((v) => v.videoId === video.videoId) ? prev : [video, ...prev]
                          );
                          handleSelectVideo(video);
                        }}
                        className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors group cursor-pointer ${
                          activeDropdownIdx === idx
                            ? 'bg-[#F95C4B]/12'
                            : 'hover:bg-[#31372B]/6'
                        }`}
                      >
                        <div className="relative w-20 h-[45px] sm:w-24 sm:h-[54px] rounded-xl overflow-hidden bg-[#31372B]/12 shrink-0">
                          <img
                            src={video.thumbnail}
                            alt={video.title}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                          {video.duration && (
                            <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-[#31372B]/88 text-[#FAF7EE] text-[10px] font-mono leading-none">
                              {video.duration}
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-[#31372B] truncate">
                            {renderHighlightedMatch(video.title, searchInput)}
                          </p>
                          <p className="text-[11px] text-[#5C6355] truncate mt-0.5">
                            {video.author}
                            {video.ago ? ` · ${video.ago}` : ''}
                          </p>
                        </div>
                        <span className="w-8 h-8 rounded-full bg-[#F95C4B]/12 group-hover:bg-[#F95C4B] text-[#C93B2B] group-hover:text-[#FAF7EE] flex items-center justify-center shrink-0 transition-colors">
                          <Play className="w-3.5 h-3.5 translate-x-[1px]" />
                        </span>
                      </button>
                    ))
                  ) : isInstantLoading ? (
                    <div className="px-4 py-5 flex items-center justify-center gap-2 text-xs text-[#5C6355]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#F95C4B]" />
                      <span>Searching live streams for “{searchInput.trim()}”…</span>
                    </div>
                  ) : (
                    <div className="px-4 py-4 flex items-center justify-between gap-3 text-xs text-[#5C6355]">
                      <span className="truncate">
                        Press Send to search full catalog for “{searchInput.trim()}”
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSubmitSearchQuery()}
                        className="px-3 py-1 rounded-full bg-[#31372B] text-[#FAF7EE] font-semibold shrink-0 cursor-pointer"
                      >
                        Search
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4 pb-[max(2rem,env(safe-area-inset-bottom,0px))]">
        <div className="max-w-6xl mx-auto w-full space-y-5">
      {/* Curated Quick Discovery Chips (Movie & Study Modes) */}
      {mode !== 'audio' && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {DISCOVERY_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => {
                setSearchInput(chip.label);
                void searchYouTube(chip.query, true);
              }}
              className="px-3.5 py-1.5 rounded-full bg-[#FAF7EE]/55 backdrop-blur-xl hover:bg-[#31372B] hover:text-[#FAF7EE] text-[#31372B] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {/* MAIN PLAYER / MUSIC STAGE — ONLY RENDERS WHEN USER SELECTS A STREAM/SONG OR INCOMING CALL ARRIVES (NO AUTO-PLAY!) */}
      {((mode !== 'audio' && activeVideo) || (mode === 'audio' && activeMusicTrack) || incomingInvite || connectedFriendCode) && (
      <section className="relative">
        {/* Ambient Cinema Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3 rounded-[2rem] opacity-40 blur-2xl"
          style={{
            background:
              mode === 'audio'
                ? 'radial-gradient(circle at 50% 50%, rgba(249,92,75,0.22), rgba(49,55,43,0.12) 65%, transparent)'
                : 'radial-gradient(circle at 50% 45%, rgba(49,55,43,0.22), rgba(249,92,75,0.12) 70%, transparent)',
          }}
        />

        <div className="relative rounded-3xl overflow-hidden findora-glass-elevated p-3 sm:p-4 space-y-3.5">
          {/* LIVE BLUR INVITATION OVERLAY DIRECTLY OVER ACTIVE VIDEO / MUSIC PLAYER */}
          {incomingInvite && (
            <IncomingCallBlurOverlay
              request={incomingInvite}
              onAccept={handleAcceptIncomingInvite}
              onDecline={handleDeclineIncomingInvite}
            />
          )}

          {/* Custom Findora YouTube Player (Movie & Study Modes ONLY — zero YouTube UI/branding!) */}
          {mode !== 'audio' && activeVideo && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  playerRef.current?.pause();
                  setActiveVideo(null);
                }}
                aria-label="Close player and browse feed"
                className="absolute top-3 right-3 z-30 w-9 h-9 rounded-full bg-[#31372B]/72 hover:bg-[#F95C4B] text-[#FAF7EE] backdrop-blur-xl flex items-center justify-center transition-colors cursor-pointer shadow-md"
              >
                <X className="w-4 h-4" />
              </button>
              <FindoraYouTubePlayer
                ref={playerRef}
                videoId={activeVideo.videoId}
                title={activeVideo.title}
                hasNextVideo={videos.length > 1}
                onNextVideo={handleNextVideo}
                onLocalPlaybackAction={handleLocalPlaybackAction}
                onTimeUpdate={(t, d, playing) => {
                  setCurrentTime(t);
                  if (d > 0) setDuration(d);
                  setIsPlaying(playing);
                }}
                onPlayingChange={(playing) => setIsPlaying(playing)}
                isAudioMode={false}
                isStudyMode={mode === 'study'}
                isStudyNotepadOpen={isStudyNotepadOpen}
                onToggleStudyNotepad={() => setIsStudyNotepadOpen((prev) => !prev)}
              />
            </div>
          )}

          {/* SPOTIFY-STYLE NOW-PLAYING NATIVE AUDIO BAR (JioSaavn + Audius + IndexedDB Auto-Offline + Screen-Off Guard) */}
          {mode === 'audio' && activeMusicTrack && (
            <div className="rounded-3xl bg-gradient-to-br from-[#31372B]/94 via-[#282D23]/94 to-[#1D2119]/94 backdrop-blur-2xl text-[#FAF7EE] p-4 sm:p-5 space-y-3.5 shadow-[0_18px_42px_-16px_rgba(20,24,18,0.45)]">
              <div className="flex items-center gap-3.5 sm:gap-4">
                <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden shadow-lg shrink-0 bg-[#1E221A]">
                  {activeMusicTrack.artwork ? (
                    <img
                      src={activeMusicTrack.artwork}
                      alt={activeMusicTrack.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Music2 className="w-7 h-7 text-[#F95C4B]" />
                    </div>
                  )}
                  <span
                    className={`absolute bottom-1.5 right-1.5 w-5 h-5 rounded-full bg-[#31372B]/85 flex items-center justify-center shadow-sm ${
                      isMusicPlaying ? 'animate-spin' : ''
                    }`}
                    style={{ animationDuration: '5s' }}
                  >
                    <Disc3 className="w-3 h-3 text-[#F95C4B]" />
                  </span>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-[11px] text-[#FAF7EE]/75 flex-wrap">
                    <span className="font-semibold text-[#F95C4B]">
                      {activeMusicTrack.source === 'jiosaavn' ? 'JioSaavn HD' : 'Audius Stream'}
                    </span>
                    {activeMusicTrack.bitrate && <span>· {activeMusicTrack.bitrate}</span>}
                    {cachedTrackIds.has(activeMusicTrack.id) && (
                      <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Offline Ready</span>
                      </span>
                    )}
                  </div>
                  <h2 className="font-editorial text-sm sm:text-lg font-bold text-[#FAF7EE] truncate mt-0.5">
                    {activeMusicTrack.title}
                  </h2>
                  <p className="text-xs text-[#FAF7EE]/70 truncate">
                    {activeMusicTrack.artist}
                    {activeMusicTrack.album ? ` · ${activeMusicTrack.album}` : ''}
                  </p>
                </div>

                {/* Native Transport Orbs */}
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handlePrevMusicTrack}
                    aria-label="Previous song"
                    className="w-9 h-9 rounded-full bg-[#FAF7EE]/12 hover:bg-[#FAF7EE]/22 flex items-center justify-center cursor-pointer"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isMusicPlaying) {
                        hybridAudioRef.current?.pause();
                        handleMusicPlaybackSync('pause', musicCurrentTime);
                      } else {
                        void hybridAudioRef.current?.play();
                        handleMusicPlaybackSync('play', musicCurrentTime);
                      }
                    }}
                    aria-label={isMusicPlaying ? 'Pause song' : 'Play song'}
                    className="w-11 h-11 rounded-full bg-[#F95C4B] hover:bg-[#E14939] text-[#FAF7EE] flex items-center justify-center shadow-[0_10px_24px_-6px_rgba(249,92,75,0.7)] cursor-pointer"
                  >
                    {isMusicBuffering ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isMusicPlaying ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMusicTrack}
                    aria-label="Next song"
                    className="w-9 h-9 rounded-full bg-[#FAF7EE]/12 hover:bg-[#FAF7EE]/22 flex items-center justify-center cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Clean Native Audio Scrubber */}
              <div className="space-y-1">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, Math.floor(musicDuration || activeMusicTrack.durationSeconds || 100))}
                  value={Math.floor(musicCurrentTime)}
                  onChange={(e) => {
                    const nextSec = Number(e.target.value);
                    setMusicCurrentTime(nextSec);
                    hybridAudioRef.current?.seekTo(nextSec);
                    handleMusicPlaybackSync('seek', nextSec);
                  }}
                  aria-label="Seek audio track"
                  className="w-full accent-[#F95C4B] cursor-pointer"
                />
                <div className="flex items-center justify-between text-[11px] font-mono text-[#FAF7EE]/70 tabular-nums">
                  <span>{formatSecToTimestamp(musicCurrentTime)}</span>
                  <span>
                    {musicDuration > 0
                      ? formatSecToTimestamp(musicDuration)
                      : activeMusicTrack.durationLabel || '--:--'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* LIVE GROUP CO-WATCH & CALL STAGE (VOICE / VIDEO / SCREEN SHARE / DUAL SYNC) */}
          {connectedFriendCode && (
            <PeerLiveCallStage
              friendCode={connectedFriendCode}
              friendName={connectedFriendName}
              callMode={activeCallMode}
              localStream={localMediaStream}
              remoteStream={remoteMediaStream}
              isMicMuted={isMicMuted}
              isCameraEnabled={isCameraEnabled}
              isScreenSharing={isScreenSharing}
              isAudioDucked={isAudioDucked}
              connectionStatus={callConnectionStatus}
              mediaAcquisitionMode={mediaAcquisitionMode}
              lastSyncNotice={lastSyncNotice}
              onToggleMic={handleToggleMicMute}
              onToggleCamera={() => void handleToggleCamera()}
              onToggleScreenShare={() => void handleToggleScreenShare()}
              onLeave={handleLeaveGroupSession}
            />
          )}

          {/* Video / Audio Meta & Action Dock: Snacks + Live Talk */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-0.5">
            {mode !== 'audio' ? (
              <div className="min-w-0">
                <h2 className="font-editorial text-sm sm:text-base font-bold text-[#31372B] line-clamp-1">
                  {activeVideo?.title || 'Select a stream to start watching'}
                </h2>
                <p className="text-xs text-[#5C6355] flex items-center gap-2 mt-0.5">
                  <span className="truncate">{activeVideo?.author || 'Findora Streaming Studio'}</span>
                  {activeVideo?.duration && (
                    <span className="font-mono text-[11px] tabular-nums">· {activeVideo.duration}</span>
                  )}
                </p>
              </div>
            ) : (
              <div className="text-xs text-[#5C6355] flex items-center gap-2">
                <Headphones className="w-3.5 h-3.5 text-[#F95C4B] shrink-0" />
                <span>Native background audio · Screen-off guard &amp; auto-offline cache active</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Hyperlocal Snacks Quick-Order Button */}
              <button
                type="button"
                onClick={() => setIsSnacksOpen(true)}
                className="h-10 px-4 rounded-full glass-btn-secondary text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Cookie className="w-4 h-4 text-[#F95C4B]" />
                <span>Snacks</span>
                {totalBasketCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#F95C4B] text-[#FAF7EE] text-[10px] font-mono tabular-nums">
                    {totalBasketCount}
                  </span>
                )}
              </button>

              {/* Group / Invite Friend Button */}
              {!connectedFriendCode && (
                <button
                  type="button"
                  onClick={() => setIsGroupHubOpen(true)}
                  className="h-10 px-4 rounded-full findora-btn-coral text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Live Talk</span>
                </button>
              )}
            </div>
          </div>

          {peerStatusMessage && !isGroupHubOpen && (
            <div className="px-3.5 py-2 rounded-2xl bg-[#31372B]/8 text-xs text-[#31372B] flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Users className="w-3.5 h-3.5 text-[#F95C4B]" />
                {peerStatusMessage}
              </span>
              <button
                type="button"
                onClick={() => setPeerStatusMessage('')}
                aria-label="Dismiss notice"
                className="text-[#5C6355] hover:text-[#31372B] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </section>
      )}

      {/* STUDY MODE: Interactive Timestamped Study Notepad (toggled via bottom-right radial orb or header) */}
      {mode === 'study' && isStudyNotepadOpen && (
        <section className="findora-glass-elevated rounded-3xl p-4 sm:p-5 space-y-3.5 animate-in fade-in slide-in-from-bottom-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-2xl bg-[#31372B] text-[#FAF7EE] flex items-center justify-center">
                <FileText className="w-4 h-4 text-[#F95C4B]" />
              </div>
              <div>
                <h3 className="font-editorial text-sm sm:text-base font-bold text-[#31372B]">
                  Interactive Study Notepad
                </h3>
                <p className="text-[11px] text-[#5C6355]">
                  Auto-saved for this video · Click any timestamp to jump straight to that moment
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleInsertTimestamp}
                className="px-3.5 py-2 rounded-full findora-btn-coral text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>+ Timestamp ({formatSecToTimestamp(currentTime)})</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportNotes('txt')}
                disabled={!studyNotes.trim()}
                className="px-3 py-2 rounded-full glass-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.txt</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportNotes('md')}
                disabled={!studyNotes.trim()}
                className="px-3 py-2 rounded-full glass-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.md</span>
              </button>
            </div>
          </div>

          <textarea
            rows={5}
            value={studyNotes}
            onChange={(e) => setStudyNotes(e.target.value)}
            placeholder="Write lecture notes here… Tap '+ Timestamp' to insert clickable [MM:SS] markers."
            className="glass-input w-full p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed font-sans resize-y"
          />

          <div className="flex items-center justify-between text-[11px] text-[#5C6355]">
            <span>{parsedNoteTimestamps.length} clickable timestamp{parsedNoteTimestamps.length === 1 ? '' : 's'} detected</span>
            {noteSavedTick && <span className="text-emerald-700 font-semibold">Saved locally</span>}
          </div>

          {parsedNoteTimestamps.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {parsedNoteTimestamps.map((item, idx) => (
                <button
                  key={`${item.label}-${idx}`}
                  type="button"
                  onClick={() => {
                    playerRef.current?.seekTo(item.seconds);
                    playerRef.current?.play();
                    handleLocalPlaybackAction({ type: 'seek', currentTime: item.seconds });
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#31372B]/8 hover:bg-[#F95C4B] hover:text-[#FAF7EE] text-[#31372B] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer max-w-full"
                >
                  <span className="font-mono font-bold text-[#C93B2B]">[{item.label}]</span>
                  <span className="truncate max-w-[180px]">{item.snippet}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Search Error */}
      {searchError && (
        <div className="p-3.5 rounded-2xl bg-red-500/10 text-xs text-red-900 font-medium">
          {searchError}
        </div>
      )}

      {/* 4. SPOTIFY-STYLE REAL JIOSAAVN + AUDIUS MUSIC CARDS (ZERO FAKE CARDS · AUTO-OFFLINE INDEXEDDB!) */}
      {mode === 'audio' ? (
        <section className="space-y-5">
          {/* Interactive Discovery Filter Strip -> Queries Real JioSaavn + Audius Tracks */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {MUSIC_DISCOVERY_CHIPS.map((genre) => {
              const isSelected = activePlaylistId === genre.id;
              return (
                <button
                  key={genre.id}
                  type="button"
                  onClick={() => handleSelectMusicGenre(genre)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    isSelected
                      ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                      : 'bg-[#FAF7EE]/55 backdrop-blur-xl hover:bg-[#31372B] hover:text-[#FAF7EE] text-[#31372B] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]'
                  }`}
                >
                  {genre.label}
                </button>
              );
            })}
          </div>

          {/* Featured Spotify-Style Horizontal Album Cards (Real JioSaavn & Audius Tracks Only) */}
          {!isMusicSearching && musicTracks.length >= 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 items-stretch">
              {musicTracks.slice(0, 2).map((featured) => {
                const isCurrent = activeMusicTrack?.id === featured.id;
                const isTrackPlaying = isCurrent && isMusicPlaying;
                const isOfflineReady = cachedTrackIds.has(featured.id);
                return (
                  <button
                    key={`banner-${featured.id}`}
                    type="button"
                    onClick={() => handleSelectMusicTrack(featured)}
                    className={`relative overflow-hidden text-left p-4 rounded-3xl transition-all cursor-pointer group flex items-center gap-3.5 ${
                      isCurrent
                        ? 'bg-[#31372B]/94 backdrop-blur-2xl text-[#FAF7EE] shadow-[0_18px_40px_-14px_rgba(249,92,75,0.45)]'
                        : 'bg-gradient-to-br from-[#31372B]/90 via-[#3A4133]/90 to-[#23281F]/90 backdrop-blur-2xl text-[#FAF7EE] shadow-[0_14px_34px_-14px_rgba(49,55,43,0.3)] hover:shadow-[0_20px_44px_-14px_rgba(249,92,75,0.32)]'
                    }`}
                  >
                    <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 bg-[#1E221A]">
                      {featured.artwork ? (
                        <img
                          src={featured.artwork}
                          alt={featured.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Music2 className="w-6 h-6 text-[#F95C4B]" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-editorial text-sm sm:text-base font-bold line-clamp-2 leading-snug">
                        {featured.title}
                      </p>
                      <p className="text-[11px] text-[#FAF7EE]/75 truncate mt-1 flex items-center gap-1.5">
                        <span className="truncate">{featured.artist}</span>
                        {featured.durationLabel && (
                          <span className="font-mono tabular-nums shrink-0">· {featured.durationLabel}</span>
                        )}
                        {isOfflineReady && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-label="Cached offline" />
                        )}
                      </p>
                    </div>
                    <span className="w-10 h-10 rounded-full bg-[#F95C4B] text-[#FAF7EE] flex items-center justify-center shadow-md shrink-0 group-hover:scale-105 transition-transform">
                      {isTrackPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Spotify-Style Horizontal Track Rows with Animated Coral Equalizer & Offline IndexedDB Checkmark */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-base font-bold text-[#31372B] flex items-center gap-2">
                <Music2 className="w-4 h-4 text-[#F95C4B]" />
                <span>Direct Native Audio Tracks</span>
              </h3>
              <span className="text-xs text-[#5C6355] font-mono tabular-nums">
                {isMusicSearching ? 'Loading…' : `${musicTracks.length} songs`}
              </span>
            </div>

            {isMusicSearching && musicTracks.length === 0 ? (
              <div className="space-y-2">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-[72px] px-3 rounded-3xl bg-[#FAF7EE]/42 backdrop-blur-xl animate-pulse flex items-center gap-3.5"
                  >
                    <div className="w-[52px] h-[52px] rounded-xl bg-[#31372B]/12 shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-2/3 rounded bg-[#31372B]/12" />
                      <div className="h-2.5 w-1/3 rounded bg-[#31372B]/8" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {musicTracks.map((track) => {
                  const isCurrent = activeMusicTrack?.id === track.id;
                  const isTrackPlaying = isCurrent && isMusicPlaying;
                  const isOfflineCached = cachedTrackIds.has(track.id);
                  return (
                    <div
                      key={track.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (isCurrent) {
                          if (isMusicPlaying) {
                            hybridAudioRef.current?.pause();
                            handleMusicPlaybackSync('pause', musicCurrentTime);
                          } else {
                            void hybridAudioRef.current?.play();
                            handleMusicPlaybackSync('play', musicCurrentTime);
                          }
                        } else {
                          handleSelectMusicTrack(track);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectMusicTrack(track);
                        }
                      }}
                      className={`h-[72px] px-3 rounded-3xl transition-all cursor-pointer flex items-center gap-3.5 group ${
                        isCurrent
                          ? 'bg-[#31372B]/92 backdrop-blur-2xl text-[#FAF7EE] shadow-[0_14px_32px_-12px_rgba(249,92,75,0.4)]'
                          : 'findora-glass glass-card-hover text-[#31372B]'
                      }`}
                    >
                      <div className="w-[52px] h-[52px] rounded-2xl overflow-hidden shrink-0 bg-[#1E221A] relative">
                        {track.artwork ? (
                          <img
                            src={track.artwork}
                            alt={track.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Music2 className="w-5 h-5 text-[#F95C4B]" />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className={`text-xs sm:text-sm font-bold truncate ${isCurrent ? 'text-[#FAF7EE]' : 'text-[#31372B]'}`}>
                          {track.title}
                        </p>
                        <div className={`text-[11px] flex items-center gap-1.5 mt-0.5 truncate ${isCurrent ? 'text-[#FAF7EE]/70' : 'text-[#5C6355]'}`}>
                          <span className="truncate">{track.artist}</span>
                          {track.durationLabel && (
                            <span className="font-mono tabular-nums shrink-0">· {track.durationLabel}</span>
                          )}
                          <span className="hidden sm:inline shrink-0">
                            · {track.source === 'jiosaavn' ? 'JioSaavn' : 'Audius'}
                          </span>
                          {isOfflineCached && (
                            <span
                              className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                                isCurrent ? 'text-emerald-300' : 'text-emerald-700'
                              }`}
                            >
                              · <CheckCircle2 className="w-3 h-3" /> Offline
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {isTrackPlaying && (
                          <div className="flex items-end gap-0.5 h-5" aria-hidden="true">
                            {[55, 95, 70, 88].map((h, i) => (
                              <span
                                key={i}
                                className="w-1 rounded-full bg-[#F95C4B] animate-pulse"
                                style={{ height: `${h}%`, animationDelay: `${i * 110}ms` }}
                              />
                            ))}
                          </div>
                        )}
                        <span
                          className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                            isCurrent
                              ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-md'
                              : 'bg-[#31372B]/8 group-hover:bg-[#F95C4B] text-[#31372B] group-hover:text-[#FAF7EE]'
                          }`}
                        >
                          {isTrackPlaying ? (
                            <Pause className="w-4 h-4 fill-current" />
                          ) : (
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      ) : (
        /* MOVIE & STUDY MODE: Live YouTube Discovery Feed Grid First (Zero Auto-Play!) */
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-base font-bold text-[#31372B] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#F95C4B]" />
              <span>{activeVideo ? 'Up Next & Search Results' : 'Live YouTube Discovery Feed'}</span>
            </h3>
            <span className="text-xs text-[#5C6355] font-mono tabular-nums">
              {isSearching ? 'Loading…' : `${videos.length} videos`}
            </span>
          </div>

          {isSearching && videos.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-3xl overflow-hidden bg-[#FAF7EE]/42 backdrop-blur-xl animate-pulse"
                >
                  <div className="aspect-video w-full bg-[#31372B]/12" />
                  <div className="p-3 space-y-2">
                    <div className="h-3.5 w-4/5 rounded bg-[#31372B]/12" />
                    <div className="h-2.5 w-1/2 rounded bg-[#31372B]/8" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 items-stretch">
              {videos.map((video) => {
                const isActive = activeVideo?.videoId === video.videoId;
                return (
                  <button
                    key={video.videoId}
                    type="button"
                    onClick={() => handleSelectVideo(video)}
                    className={`text-left rounded-3xl overflow-hidden transition-all cursor-pointer group ${
                      isActive
                        ? 'bg-[#31372B]/94 backdrop-blur-2xl text-[#FAF7EE] shadow-[0_18px_40px_-14px_rgba(249,92,75,0.45)]'
                        : 'findora-glass glass-card-hover text-[#31372B]'
                    }`}
                  >
                    <div className="relative aspect-video w-full bg-[#1E221A] overflow-hidden">
                      {video.thumbnail && (
                        <img
                          src={video.thumbnail}
                          alt={video.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}
                      {video.duration && (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-lg bg-[#1E221A]/85 text-[#FAF7EE] text-[10px] font-mono tabular-nums">
                          {video.duration}
                        </span>
                      )}
                      {isActive && (
                        <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-[#F95C4B] text-[#FAF7EE] text-[10px] font-bold">
                          Now Playing
                        </span>
                      )}
                    </div>
                    <div className="p-3.5 space-y-1">
                      <p className="text-xs font-bold line-clamp-2 leading-snug">{video.title}</p>
                      <p className={`text-[11px] truncate ${isActive ? 'text-[#FAF7EE]/70' : 'text-[#5C6355]'}`}>
                        {video.author} {video.ago ? `· ${video.ago}` : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
        </div>
      </main>

      {/* CURVED RADIAL LIVE ORB (Secret Code, Voice Talk, HD Video Call, Screen Share, End Call) */}
      <StreamingLiveRadialOrb
        isConnected={Boolean(connectedFriendCode)}
        isMicMuted={isMicMuted}
        isCameraEnabled={isCameraEnabled}
        isScreenSharing={isScreenSharing}
        isAudioDucked={isAudioDucked}
        onOpenSecretCode={() => setIsGroupHubOpen(true)}
        onVoiceAction={() => {
          if (connectedFriendCode) {
            handleToggleMicMute();
          } else {
            setRequestedCallMode('voice');
            setIsGroupHubOpen(true);
          }
        }}
        onVideoAction={() => {
          if (connectedFriendCode) {
            void handleToggleCamera();
          } else {
            setRequestedCallMode('video');
            setIsGroupHubOpen(true);
          }
        }}
        onScreenShareAction={() => {
          if (connectedFriendCode) {
            void handleToggleScreenShare();
          } else {
            setRequestedCallMode('video');
            setIsGroupHubOpen(true);
          }
        }}
        onEndCall={handleLeaveGroupSession}
      />

      {/* HYPERLOCAL SNACKS SLIDE-UP GLASS DRAWER (Video/Music Keeps Playing Uninterrupted!) */}
      {isSnacksOpen && (
        <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center pointer-events-none px-2 sm:px-4 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
          <div className="pointer-events-auto w-full max-w-3xl max-h-[65dvh] flex flex-col rounded-3xl findora-glass-elevated shadow-[0_-20px_60px_-15px_rgba(30,34,26,0.35)] overflow-hidden animate-in slide-in-from-bottom-5 duration-200">
            <div className="px-4 sm:px-5 py-3.5 bg-[#31372B]/90 backdrop-blur-xl text-[#FAF7EE] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Cookie className="w-5 h-5 text-[#F95C4B] shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-editorial text-sm sm:text-base font-bold truncate">
                    Local Snacks, Short Eats &amp; Drinks
                  </h3>
                  <p className="text-[11px] text-[#FAF7EE]/75 flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 text-[#F95C4B] shrink-0" />
                    <span>{localSnacksData.zoneLabel} · Stream keeps playing</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {totalBasketCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSnacksOpen(false);
                      setActiveView('basket');
                    }}
                    className="px-3 py-1.5 rounded-full bg-[#F95C4B] text-[#FAF7EE] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Cart ({totalBasketCount})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsSnacksOpen(false)}
                  aria-label="Close snacks drawer"
                  className="w-9 h-9 rounded-full bg-[#FAF7EE]/12 hover:bg-[#FAF7EE]/20 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {localSnacksData.items.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Cookie className="w-8 h-8 text-[#5C6355]/50 mx-auto" />
                  <p className="text-sm font-bold text-[#31372B]">
                    No local snacks listed in {localSnacksData.zoneLabel} yet
                  </p>
                  <p className="text-xs text-[#5C6355]">
                    Switch your delivery zone or browse the full local marketplace.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {localSnacksData.items.map((item) => {
                    const store = localSnacksData.storeMap.get(item.storeId);
                    const thumb = item.images?.[0]?.url || item.image;
                    const justAdded = recentlyAddedId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="p-3 rounded-2xl bg-[#FAF7EE]/55 backdrop-blur-xl shadow-[0_8px_20px_-10px_rgba(49,55,43,0.10),inset_0_1px_0_rgba(255,255,255,0.65)] flex items-center gap-3"
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 rounded-xl object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-xl bg-[#E8DEC8]/60 flex items-center justify-center shrink-0">
                            <Cookie className="w-5 h-5 text-[#5C6355]" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-[#31372B] truncate">{item.title}</p>
                          <p className="text-[11px] text-[#5C6355] truncate">
                            {store?.name || 'Local Store'}
                          </p>
                          <p className="text-xs font-mono font-bold text-[#C93B2B] mt-0.5 tabular-nums">
                            {formatPrice(item.basePrice, item.currency || 'LKR')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQuickAddSnack(item)}
                          className={`h-9 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 transition-all cursor-pointer shrink-0 ${
                            justAdded
                              ? 'bg-emerald-700 text-white'
                              : 'bg-[#31372B] hover:bg-[#F95C4B] text-[#FAF7EE]'
                          }`}
                        >
                          {justAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          <span>{justAdded ? 'Added' : 'Add'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* GROUP / CO-WATCH PERMANENT DEVICE CODE PAIRING HUB */}
      {isGroupHubOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Group Co-Watch and Live Talk Pairing"
        >
          <div className="findora-glass-elevated rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-5 text-[#31372B] animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#F95C4B] text-[#FAF7EE] flex items-center justify-center shadow-md">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-editorial text-lg font-bold text-[#31372B]">
                    Group / Co-Watch Pairing
                  </h2>
                  <p className="text-xs text-[#5C6355]">
                    Dual-control sync + live voice &amp; video
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGroupHubOpen(false)}
                aria-label="Close pairing hub"
                className="w-9 h-9 rounded-full hover:bg-[#31372B]/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Permanent Device Secret Code Badge */}
            <div className="p-4 rounded-2xl bg-[#31372B]/92 backdrop-blur-xl text-[#FAF7EE] space-y-2.5 shadow-md">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#FAF7EE]/70 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#F95C4B]" />
                  Permanent Device Code
                </span>
                {codeSource && (
                  <span className="text-[10px] font-mono text-emerald-300">
                    {codeSource === 'supabase' ? 'Account Synced' : 'Vault Saved'}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-2xl font-mono font-bold tracking-[0.2em] text-[#FAF7EE]">
                  {myDeviceCode || '…'}
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="px-3 py-2 rounded-xl bg-[#FAF7EE]/12 hover:bg-[#F95C4B] text-[#FAF7EE] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {codeCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{codeCopied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareCode()}
                    aria-label="Share permanent device code"
                    className="w-9 h-9 rounded-xl bg-[#FAF7EE]/12 hover:bg-[#FAF7EE]/22 text-[#FAF7EE] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Requested Call Mode Selector */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#31372B] block">Call Mode</span>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'voice', icon: Phone, label: 'Voice' },
                  { id: 'video', icon: Video, label: 'Video' },
                  { id: 'cowatch', icon: Users, label: 'Co-Watch' },
                ] as const).map((opt) => {
                  const Icon = opt.icon;
                  const active = requestedCallMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRequestedCallMode(opt.id)}
                      className={`py-2 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#31372B] text-[#FAF7EE] shadow-sm'
                          : 'bg-[#FAF7EE]/55 backdrop-blur-xl text-[#31372B] hover:bg-[#FAF7EE]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Enter Friend's Permanent Device Code */}
            <div className="space-y-2">
              <label htmlFor="friend-device-code" className="text-xs font-bold text-[#31372B] block">
                Enter Friend&apos;s Permanent Device Code
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="friend-device-code"
                  type="text"
                  maxLength={9}
                  value={friendCodeInput}
                  onChange={(e) =>
                    setFriendCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSendInviteToFriend();
                    }
                  }}
                  placeholder="FND-84K2"
                  className="glass-input flex-1 px-4 py-2.5 font-mono text-base tracking-[0.16em] uppercase text-center rounded-2xl"
                />
                <button
                  type="button"
                  onClick={() => void handleSendInviteToFriend()}
                  disabled={peerStatus === 'connecting' || peerStatus === 'waiting_accept'}
                  className="px-5 py-2.5 rounded-2xl findora-btn-coral text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {peerStatus === 'waiting_accept' ? 'Ringing…' : 'Call'}
                </button>
              </div>
              {peerStatusMessage && (
                <p className="text-xs text-[#C93B2B] font-medium">{peerStatusMessage}</p>
              )}
            </div>

            <div className="p-3 rounded-2xl bg-[#FAF7EE]/48 backdrop-blur-xl text-[11px] text-[#5C6355] space-y-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
              <p className="font-semibold text-[#31372B] flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-[#F95C4B]" />
                Shared Dual Control &amp; Auto-Ducking
              </p>
              <p>
                Once accepted, both screens lock to the same video &amp; timestamp. Either friend can Play, Pause, Seek, or switch streams while voice automatically ducks video audio to 20%.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp-Style Voice Search Modal for Streaming Studio */}
      <UnifiedVoiceModal
        isOpen={isVoiceSearchOpen}
        onClose={() => setIsVoiceSearchOpen(false)}
        title="Voice Search Streams"
        subtitle="Speak in English, Tamil, or Sinhala to find movies, songs, or lectures"
        actionButtonLabel="Search Streams"
        onConfirm={(transcript) => {
          setSearchInput(transcript);
          setActivePlaylistId(null);
          setIsVoiceSearchOpen(false);
          if (mode === 'audio') {
            void searchMusic(transcript, true);
          } else {
            void searchYouTube(transcript, true);
          }
        }}
      />
    </div>
  );
};
