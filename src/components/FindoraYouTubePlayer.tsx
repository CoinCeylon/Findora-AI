import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState
} from 'react';
import {
  Captions,
  FileText,
  Gauge,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Sliders,
} from 'lucide-react';

export interface YouTubePlayerVars {
  autoplay?: 0 | 1;
  controls?: 0 | 1;
  modestbranding?: 0 | 1;
  rel?: 0 | 1;
  iv_load_policy?: 1 | 3;
  disablekb?: 0 | 1;
  fs?: 0 | 1;
  playsinline?: 0 | 1;
  cc_load_policy?: 0 | 1;
  enablejsapi?: 0 | 1;
  origin?: string;
}

export interface YTPlayerOptions {
  videoId: string;
  width?: string | number;
  height?: string | number;
  playerVars?: YouTubePlayerVars;
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
    onPlaybackQualityChange?: (event: { target: YTPlayerInstance; data: string }) => void;
    onPlaybackRateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
    onError?: (event: { target: YTPlayerInstance; data: number }) => void;
  };
}

export interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  loadVideoById: (
    videoIdOrObj: string | { videoId: string; startSeconds?: number; suggestedQuality?: string }
  ) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  setPlaybackRate: (suggestedRate: number) => void;
  getPlaybackRate: () => number;
  getAvailablePlaybackRates: () => number[];
  setPlaybackQuality: (suggestedQuality: string) => void;
  getPlaybackQuality: () => string;
  getAvailableQualityLevels: () => string[];
  loadModule: (moduleName: string) => void;
  unloadModule: (moduleName: string) => void;
  setOption: (moduleName: string, option: string, value: unknown) => void;
  getIframe: () => HTMLIFrameElement | null;
  destroy: () => void;
}

export interface YTIFrameNamespace {
  Player: new (elementId: string | HTMLElement, options: YTPlayerOptions) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTIFrameNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YT_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5
} as const;

const QUALITY_OPTIONS = [
  { code: 'auto', label: 'Auto' },
  { code: 'hd1080', label: '1080p' },
  { code: 'hd720', label: '720p' },
  { code: 'large', label: '480p' },
  { code: 'medium', label: '360p' }
] as const;
type QualityLevel = (typeof QUALITY_OPTIONS)[number]['code'];

const SPEED_CYCLE = [1, 1.25, 1.5, 2] as const;
type PlaybackSpeed = (typeof SPEED_CYCLE)[number];

type SatelliteId =
  | 'playPause'
  | 'seekBack10'
  | 'seekForward10'
  | 'speed'
  | 'quality'
  | 'captions'
  | 'fullscreen';

interface SatelliteConfig {
  id: SatelliteId;
  dx: number;
  dy: number;
}

// Upward-left dual-tier curved radial arc from the 54px bottom-right Settings Orb (fits 16:9 mobile & desktop cleanly)
const RADIAL_SATELLITES: SatelliteConfig[] = [
  // Inner transport arc (r = 68px)
  { id: 'seekBack10', dx: -67, dy: -10 },
  { id: 'playPause', dx: -48, dy: -48 },
  { id: 'seekForward10', dx: -10, dy: -67 },
  // Outer settings arc (r = 122px)
  { id: 'fullscreen', dx: -121, dy: -13 },
  { id: 'captions', dx: -103, dy: -65 },
  { id: 'quality', dx: -65, dy: -103 },
  { id: 'speed', dx: -13, dy: -121 },
];

let ytApiLoadPromise: Promise<void> | null = null;

function loadYouTubeIframeAPI(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube Player requires a browser environment.'));
  }

  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve();
  }

  if (ytApiLoadPromise) {
    return ytApiLoadPromise;
  }

  ytApiLoadPromise = new Promise<void>((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === 'function') {
        try {
          previousReady();
        } catch {
          // Ignore errors from unrelated listeners
        }
      }
      finish();
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        if (settled) return;
        settled = true;
        ytApiLoadPromise = null;
        reject(new Error('Could not load YouTube Player API.'));
      };
      document.head.appendChild(script);
    }

    // Fallback poll in case API became ready between check and callback registration
    const pollId = window.setInterval(() => {
      if (window.YT && typeof window.YT.Player === 'function') {
        window.clearInterval(pollId);
        finish();
      }
    }, 100);

    window.setTimeout(() => {
      window.clearInterval(pollId);
      if (!settled) {
        if (window.YT && typeof window.YT.Player === 'function') {
          finish();
        } else {
          settled = true;
          ytApiLoadPromise = null;
          reject(new Error('Timed out loading YouTube Player API.'));
        }
      }
    }, 4500);
  });

  return ytApiLoadPromise;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export interface FindoraYouTubePlayerHandle {
  stopAndDestroy: () => void;
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  isReady: () => boolean;
  loadVideoById: (videoId: string, startSeconds?: number) => void;
}

export interface FindoraYouTubeLocalAction {
  type: 'play' | 'pause' | 'seek';
  currentTime: number;
}

export interface FindoraYouTubePlayerProps {
  videoId: string;
  title: string;
  hasNextVideo?: boolean;
  onNextVideo?: () => void;
  onLocalPlaybackAction?: (action: FindoraYouTubeLocalAction) => void;
  onTimeUpdate?: (currentTime: number, duration: number, isPlaying: boolean) => void;
  onPlayingChange?: (isPlaying: boolean) => void;
  isAudioMode?: boolean;
  isStudyMode?: boolean;
  isStudyNotepadOpen?: boolean;
  onToggleStudyNotepad?: () => void;
}

export const FindoraYouTubePlayer = forwardRef<FindoraYouTubePlayerHandle, FindoraYouTubePlayerProps>(
  (
    {
      videoId,
      title,
      hasNextVideo = false,
      onNextVideo,
      onLocalPlaybackAction,
      onTimeUpdate,
      onPlayingChange,
      isAudioMode = false,
      isStudyMode = false,
      isStudyNotepadOpen = false,
      onToggleStudyNotepad,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const playerSlotRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayerInstance | null>(null);
    const isPlayerReadyRef = useRef(false);
    const currentVideoIdRef = useRef(videoId);
    const onLocalPlaybackActionRef = useRef(onLocalPlaybackAction);
    onLocalPlaybackActionRef.current = onLocalPlaybackAction;
    const onTimeUpdateRef = useRef(onTimeUpdate);
    onTimeUpdateRef.current = onTimeUpdate;
    const onPlayingChangeRef = useRef(onPlayingChange);
    onPlayingChangeRef.current = onPlayingChange;

    const trackRef = useRef<HTMLDivElement | null>(null);
    const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
    const satelliteRefs = useRef<Record<SatelliteId, HTMLButtonElement | null>>({
      playPause: null,
      seekBack10: null,
      seekForward10: null,
      speed: null,
      quality: null,
      captions: null,
      fullscreen: null
    });

    const isScrubbingRef = useRef(false);
    const hudHideTimerRef = useRef<number | null>(null);
    const centerBurstTimerRef = useRef<number | null>(null);
    const longPressTimerRef = useRef<number | null>(null);
    const openedViaLongPressRef = useRef(false);
    const suppressNextSettingsClickRef = useRef(false);
    const activePointerIdRef = useRef<number | null>(null);

    // Volume long-press & vertical slide refs
    const volumeLongPressTimerRef = useRef<number | null>(null);
    const volumePointerIdRef = useRef<number | null>(null);
    const volumeStartYRef = useRef<number>(0);
    const volumeStartLevelRef = useRef<number>(100);
    const isVolumeDraggingRef = useRef(false);
    const suppressNextVolumeClickRef = useRef(false);
    const lastNonZeroVolumeRef = useRef<number>(100);

    // Center Quality Hub timers & 2.5s Direct Embed Watchdog
    const qualityDismissTimerRef = useRef<number | null>(null);
    const qualityPulseTimerRef = useRef<number | null>(null);
    const readyWatchdogRef = useRef<number | null>(null);
    const directEmbedIframeRef = useRef<HTMLIFrameElement | null>(null);

    const [isApiError, setIsApiError] = useState(false);
    const [isDirectEmbedFallback, setIsDirectEmbedFallback] = useState(false);
    const [isReady, setIsReady] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isBuffering, setIsBuffering] = useState(true);
    const [isMuted, setIsMuted] = useState(false);
    const [volume, setVolume] = useState<number>(100);
    const [isVolumeSliderVisible, setIsVolumeSliderVisible] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);

    const [isScrubbing, setIsScrubbing] = useState(false);
    const [scrubTime, setScrubTime] = useState<number | null>(null);
    const [hoverFraction, setHoverFraction] = useState<number | null>(null);

    const [isHudVisible, setIsHudVisible] = useState(true);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [centerFeedback, setCenterFeedback] = useState<'play' | 'pause' | null>(null);

    // Radial Settings & Center Quality Hub state
    const [isRadialOpen, setIsRadialOpen] = useState(false);
    const [hoveredSatellite, setHoveredSatellite] = useState<SatelliteId | null>(null);
    const [isQualityHubOpen, setIsQualityHubOpen] = useState(false);
    const [qualityPulseCode, setQualityPulseCode] = useState<QualityLevel | null>(null);
    const [availableQualityLevels, setAvailableQualityLevels] = useState<string[]>([]);
    const [quality, setQuality] = useState<QualityLevel>('auto');
    const [captionsEnabled, setCaptionsEnabled] = useState(false);
    const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
    const [loopEnabled, setLoopEnabled] = useState(false);

    // Live refs for player event closures
    const loopEnabledRef = useRef(loopEnabled);
    loopEnabledRef.current = loopEnabled;
    const playbackSpeedRef = useRef(playbackSpeed);
    playbackSpeedRef.current = playbackSpeed;
    const qualityRef = useRef(quality);
    qualityRef.current = quality;
    const captionsEnabledRef = useRef(captionsEnabled);
    captionsEnabledRef.current = captionsEnabled;
    const isQualityHubOpenRef = useRef(isQualityHubOpen);
    isQualityHubOpenRef.current = isQualityHubOpen;

    const triggerCenterFeedback = useCallback((kind: 'play' | 'pause') => {
      if (centerBurstTimerRef.current !== null) {
        window.clearTimeout(centerBurstTimerRef.current);
      }
      setCenterFeedback(kind);
      centerBurstTimerRef.current = window.setTimeout(() => {
        setCenterFeedback(null);
      }, 420);
    }, []);

    const scheduleHudAutoHide = useCallback(() => {
      if (hudHideTimerRef.current !== null) {
        window.clearTimeout(hudHideTimerRef.current);
      }
      setIsHudVisible(true);
      hudHideTimerRef.current = window.setTimeout(() => {
        if (!isScrubbingRef.current && !isVolumeDraggingRef.current && !isQualityHubOpenRef.current) {
          setIsHudVisible(false);
        }
      }, 2800);
    }, []);

    const syncAvailableQualityLevels = useCallback((instance: YTPlayerInstance | null) => {
      if (!instance) return;
      try {
        const levels = instance.getAvailableQualityLevels?.();
        if (Array.isArray(levels) && levels.length > 0) {
          setAvailableQualityLevels(levels);
        }
      } catch {
        // Ignore unavailable quality list before stream metadata loads
      }
    }, []);

    const destroyPlayerInstance = useCallback(() => {
      isPlayerReadyRef.current = false;
      const instance = playerRef.current;
      playerRef.current = null;
      if (instance) {
        try {
          instance.pauseVideo?.();
        } catch {
          // Ignore pause error during teardown
        }
        try {
          instance.stopVideo?.();
        } catch {
          // Ignore stop error during teardown
        }
        try {
          instance.destroy();
        } catch {
          // Ignore destroy error during teardown
        }
      }
    }, []);

    const sendDirectEmbedCommand = useCallback((func: string, args: unknown[] = []) => {
      const win = directEmbedIframeRef.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(
          JSON.stringify({ event: 'command', func, args }),
          'https://www.youtube-nocookie.com'
        );
      } catch {
        // Ignore postMessage origin restriction
      }
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        stopAndDestroy: () => {
          destroyPlayerInstance();
        },
        play: () => {
          if (isDirectEmbedFallback) {
            sendDirectEmbedCommand('playVideo');
            setIsPlaying(true);
            onPlayingChangeRef.current?.(true);
            return;
          }
          const instance = playerRef.current;
          if (!instance || !isPlayerReadyRef.current) return;
          try {
            instance.playVideo();
            setIsPlaying(true);
            onPlayingChangeRef.current?.(true);
          } catch {
            // Ignore transient play error
          }
        },
        pause: () => {
          if (isDirectEmbedFallback) {
            sendDirectEmbedCommand('pauseVideo');
            setIsPlaying(false);
            onPlayingChangeRef.current?.(false);
            return;
          }
          const instance = playerRef.current;
          if (!instance || !isPlayerReadyRef.current) return;
          try {
            instance.pauseVideo();
            setIsPlaying(false);
            onPlayingChangeRef.current?.(false);
          } catch {
            // Ignore transient pause error
          }
        },
        seekTo: (seconds: number) => {
          if (!Number.isFinite(seconds)) return;
          const safeSeconds = Math.max(0, seconds);
          if (isDirectEmbedFallback) {
            sendDirectEmbedCommand('seekTo', [safeSeconds, true]);
            setCurrentTime(safeSeconds);
            return;
          }
          const instance = playerRef.current;
          if (!instance || !isPlayerReadyRef.current) return;
          try {
            instance.seekTo(safeSeconds, true);
            setCurrentTime(safeSeconds);
          } catch {
            // Ignore transient seek error
          }
        },
        setVolume: (nextVol: number) => {
          const clamped = Math.min(100, Math.max(0, Math.round(nextVol)));
          setVolume(clamped);
          if (isDirectEmbedFallback) {
            sendDirectEmbedCommand('setVolume', [clamped]);
            return;
          }
          const instance = playerRef.current;
          if (!instance || !isPlayerReadyRef.current) return;
          try {
            instance.setVolume(clamped);
            if (clamped > 0 && instance.isMuted()) {
              instance.unMute();
              setIsMuted(false);
            }
          } catch {
            // Ignore transient volume error
          }
        },
        getVolume: () => {
          const instance = playerRef.current;
          if (instance && isPlayerReadyRef.current) {
            try {
              const v = instance.getVolume?.();
              if (Number.isFinite(v)) return Math.round(v);
            } catch {
              // fallback
            }
          }
          return volume;
        },
        getCurrentTime: () => {
          const instance = playerRef.current;
          if (instance && isPlayerReadyRef.current) {
            try {
              const t = instance.getCurrentTime?.();
              if (Number.isFinite(t) && t >= 0) return t;
            } catch {
              // fallback
            }
          }
          return currentTime;
        },
        getDuration: () => {
          const instance = playerRef.current;
          if (instance && isPlayerReadyRef.current) {
            try {
              const d = instance.getDuration?.();
              if (Number.isFinite(d) && d > 0) return d;
            } catch {
              // fallback
            }
          }
          return duration;
        },
        getPlayerState: () => {
          const instance = playerRef.current;
          if (instance && isPlayerReadyRef.current) {
            try {
              return instance.getPlayerState?.() ?? YT_STATE.UNSTARTED;
            } catch {
              return YT_STATE.UNSTARTED;
            }
          }
          return YT_STATE.UNSTARTED;
        },
        isReady: () => isPlayerReadyRef.current,
        loadVideoById: (nextId: string, startSeconds?: number) => {
          currentVideoIdRef.current = nextId;
          const instance = playerRef.current;
          if (!instance || !isPlayerReadyRef.current) return;
          try {
            if (typeof startSeconds === 'number' && Number.isFinite(startSeconds) && startSeconds > 0) {
              instance.loadVideoById({ videoId: nextId, startSeconds });
              setCurrentTime(startSeconds);
            } else {
              instance.loadVideoById(nextId);
              setCurrentTime(0);
            }
          } catch {
            // Ignore
          }
        },
      }),
      [currentTime, destroyPlayerInstance, duration, isDirectEmbedFallback, sendDirectEmbedCommand, volume]
    );

    // Ensure iframe element generated by YT.Player stays completely non-interactive
    const lockIframePointerEvents = useCallback((instance: YTPlayerInstance | null) => {
      if (!instance) return;
      try {
        const iframe = instance.getIframe?.();
        if (iframe) {
          iframe.style.pointerEvents = 'none';
          iframe.style.width = '100%';
          iframe.style.height = '100%';
          iframe.setAttribute('tabindex', '-1');
          iframe.setAttribute('aria-hidden', 'true');
        }
      } catch {
        // Ignore DOM restriction errors
      }
    }, []);

    // Arm 2.5-second watchdog fail-safe whenever loading a stream
    const armReadyWatchdog = useCallback(() => {
      if (readyWatchdogRef.current !== null) {
        window.clearTimeout(readyWatchdogRef.current);
      }
      readyWatchdogRef.current = window.setTimeout(() => {
        readyWatchdogRef.current = null;
        if (!isPlayerReadyRef.current) {
          destroyPlayerInstance();
          setIsApiError(false);
          setIsDirectEmbedFallback(true);
          setIsReady(true);
          setIsBuffering(false);
          setIsPlaying(true);
        }
      }, 2500);
    }, [destroyPlayerInstance]);

    const clearReadyWatchdog = useCallback(() => {
      if (readyWatchdogRef.current !== null) {
        window.clearTimeout(readyWatchdogRef.current);
        readyWatchdogRef.current = null;
      }
    }, []);

    // Initialize YouTube IFrame Player once per mount
    useEffect(() => {
      let cancelled = false;
      currentVideoIdRef.current = videoId;
      armReadyWatchdog();

      const init = async () => {
        try {
          setIsApiError(false);
          await loadYouTubeIframeAPI();
          if (cancelled || !window.YT?.Player || isDirectEmbedFallback) return;

          // Mount into a fresh per-instance DOM node inside playerSlotRef to avoid duplicate ID collisions
          const slot = playerSlotRef.current;
          if (!slot) return;
          const targetDiv = document.createElement('div');
          targetDiv.className = 'w-full h-full pointer-events-none';
          slot.innerHTML = '';
          slot.appendChild(targetDiv);

          const markReady = (instance: YTPlayerInstance) => {
            clearReadyWatchdog();
            playerRef.current = instance;
            isPlayerReadyRef.current = true;
            lockIframePointerEvents(instance);
            setIsDirectEmbedFallback(false);
            setIsReady(true);
            setIsBuffering(false);
          };

          const createdPlayer = new window.YT.Player(targetDiv, {
            videoId: currentVideoIdRef.current,
            width: '100%',
            height: '100%',
            playerVars: {
              autoplay: 1,
              controls: 0,
              modestbranding: 1,
              rel: 0,
              iv_load_policy: 3,
              disablekb: 1,
              fs: 0,
              playsinline: 1,
              cc_load_policy: 0,
              enablejsapi: 1,
              origin: typeof window !== 'undefined' ? window.location.origin : undefined
            },
            events: {
              onReady: (event) => {
                if (cancelled) {
                  try {
                    event.target.destroy();
                  } catch {
                    // Ignore
                  }
                  return;
                }
                markReady(event.target);

                try {
                  const totalDur = event.target.getDuration();
                  if (Number.isFinite(totalDur) && totalDur > 0) {
                    setDuration(totalDur);
                  }
                  const initialMuted = Boolean(event.target.isMuted());
                  setIsMuted(initialMuted);
                  const initialVol = event.target.getVolume?.();
                  if (Number.isFinite(initialVol) && initialVol >= 0 && initialVol <= 100) {
                    const roundedVol = Math.round(initialVol);
                    setVolume(roundedVol);
                    if (roundedVol > 0) {
                      lastNonZeroVolumeRef.current = roundedVol;
                    }
                  }
                  syncAvailableQualityLevels(event.target);
                  if (currentVideoIdRef.current !== videoId) {
                    event.target.loadVideoById(currentVideoIdRef.current);
                  }
                } catch {
                  // Ignore read failures before playback starts
                }
              },
              onStateChange: (event) => {
                if (cancelled) return;
                const state = event.data;
                // Immediately dismiss loading overlay on ANY state change
                if (!isPlayerReadyRef.current) {
                  markReady(event.target);
                } else {
                  clearReadyWatchdog();
                  lockIframePointerEvents(event.target);
                }

                try {
                  const totalDur = event.target.getDuration();
                  if (Number.isFinite(totalDur) && totalDur > 0) {
                    setDuration(totalDur);
                  }
                  syncAvailableQualityLevels(event.target);
                } catch {
                  // Ignore
                }

                if (state === YT_STATE.PLAYING) {
                  setIsPlaying(true);
                  setIsBuffering(false);
                  onPlayingChangeRef.current?.(true);
                  try {
                    if (event.target.getPlaybackRate() !== playbackSpeedRef.current) {
                      event.target.setPlaybackRate(playbackSpeedRef.current);
                    }
                    if (qualityRef.current !== 'auto') {
                      event.target.setPlaybackQuality(qualityRef.current);
                    }
                    if (captionsEnabledRef.current) {
                      event.target.loadModule('captions');
                    }
                  } catch {
                    // Ignore unsupported module/rate errors
                  }
                  scheduleHudAutoHide();
                } else if (state === YT_STATE.PAUSED) {
                  setIsPlaying(false);
                  setIsBuffering(false);
                  setIsHudVisible(true);
                  onPlayingChangeRef.current?.(false);
                } else if (state === YT_STATE.BUFFERING) {
                  setIsBuffering(true);
                } else if (state === YT_STATE.ENDED) {
                  if (loopEnabledRef.current) {
                    try {
                      event.target.seekTo(0, true);
                      event.target.playVideo();
                      setCurrentTime(0);
                      setIsPlaying(true);
                    } catch {
                      setIsPlaying(false);
                    }
                  } else {
                    setIsPlaying(false);
                    setIsBuffering(false);
                    setIsHudVisible(true);
                    onPlayingChangeRef.current?.(false);
                    try {
                      const totalDur = event.target.getDuration();
                      if (Number.isFinite(totalDur) && totalDur > 0) {
                        setCurrentTime(totalDur);
                      }
                    } catch {
                      // Ignore
                    }
                  }
                } else if (state === YT_STATE.CUED) {
                  setIsPlaying(false);
                  setIsBuffering(false);
                  setIsHudVisible(true);
                  onPlayingChangeRef.current?.(false);
                } else {
                  setIsBuffering(false);
                }
              },
              onPlaybackQualityChange: (event) => {
                if (cancelled) return;
                syncAvailableQualityLevels(event.target);
                if (qualityRef.current !== 'auto') {
                  const reported = event.data === 'default' ? 'auto' : event.data;
                  const matching = QUALITY_OPTIONS.find((q) => q.code === reported);
                  if (matching) {
                    setQuality(matching.code);
                  }
                }
              },
              onPlaybackRateChange: (event) => {
                if (cancelled) return;
                const matching = SPEED_CYCLE.find((s) => s === event.data);
                if (matching) {
                  setPlaybackSpeed(matching);
                }
              },
              onError: () => {
                if (cancelled) return;
                clearReadyWatchdog();
                // Switch seamlessly to direct youtube-nocookie iframe if JS player fails
                destroyPlayerInstance();
                setIsDirectEmbedFallback(true);
                setIsReady(true);
                setIsBuffering(false);
                setIsPlaying(false);
                setIsHudVisible(true);
              }
            }
          });

          playerRef.current = createdPlayer;
        } catch {
          if (!cancelled) {
            clearReadyWatchdog();
            setIsDirectEmbedFallback(true);
            setIsReady(true);
            setIsApiError(false);
            setIsBuffering(false);
          }
        }
      };

      void init();

      return () => {
        cancelled = true;
        clearReadyWatchdog();
        if (hudHideTimerRef.current !== null) window.clearTimeout(hudHideTimerRef.current);
        if (centerBurstTimerRef.current !== null) window.clearTimeout(centerBurstTimerRef.current);
        if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current);
        if (volumeLongPressTimerRef.current !== null) window.clearTimeout(volumeLongPressTimerRef.current);
        if (qualityDismissTimerRef.current !== null) window.clearTimeout(qualityDismissTimerRef.current);
        if (qualityPulseTimerRef.current !== null) window.clearTimeout(qualityPulseTimerRef.current);
        destroyPlayerInstance();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Switch video cleanly when videoId changes (e.g. Next Video button or selecting another card)
    useEffect(() => {
      currentVideoIdRef.current = videoId;
      if (isDirectEmbedFallback) {
        setCurrentTime(0);
        setDuration(0);
        setIsBuffering(false);
        setIsReady(true);
        return;
      }
      if (!isPlayerReadyRef.current || !playerRef.current) {
        armReadyWatchdog();
        return;
      }

      setCurrentTime(0);
      setDuration(0);
      setScrubTime(null);
      setIsBuffering(true);
      setIsHudVisible(true);
      setIsQualityHubOpen(false);
      setQualityPulseCode(null);
      setAvailableQualityLevels([]);
      setIsVolumeSliderVisible(false);

      // Brief 2.5s watchdog on video switch too in case loadVideoById stalls
      const switchWatchdog = window.setTimeout(() => {
        setIsBuffering(false);
      }, 2500);

      try {
        playerRef.current.loadVideoById(videoId);
        lockIframePointerEvents(playerRef.current);
      } catch {
        setIsBuffering(false);
      }
      return () => window.clearTimeout(switchWatchdog);
    }, [armReadyWatchdog, isDirectEmbedFallback, lockIframePointerEvents, videoId]);

    // Real-time playback polling (250ms while playing)
    useEffect(() => {
      if (!isReady || !isPlaying) return;

      const intervalId = window.setInterval(() => {
        const instance = playerRef.current;
        if (!instance || isScrubbingRef.current) return;
        try {
          const cur = instance.getCurrentTime();
          const dur = instance.getDuration();
          if (Number.isFinite(cur) && cur >= 0) {
            setCurrentTime(cur);
          }
          if (Number.isFinite(dur) && dur > 0) {
            setDuration(dur);
          }
          onTimeUpdateRef.current?.(
            Number.isFinite(cur) && cur >= 0 ? cur : 0,
            Number.isFinite(dur) && dur > 0 ? dur : 0,
            true
          );
          setIsMuted(Boolean(instance.isMuted()));
          if (!isVolumeDraggingRef.current) {
            const curVol = instance.getVolume?.();
            if (Number.isFinite(curVol) && curVol >= 0 && curVol <= 100) {
              const rounded = Math.round(curVol);
              setVolume(rounded);
              if (rounded > 0) {
                lastNonZeroVolumeRef.current = rounded;
              }
            }
          }
        } catch {
          // Ignore polling read error
        }
      }, 250);

      return () => window.clearInterval(intervalId);
    }, [isReady, isPlaying]);

    // Sync fullscreen state cleanly
    useEffect(() => {
      const handleFullscreenChange = () => {
        setIsFullscreen(document.fullscreenElement === containerRef.current);
      };
      document.addEventListener('fullscreenchange', handleFullscreenChange);
      return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    // Close radial orbit or center quality hub on Escape / outside pointerdown
    useEffect(() => {
      if (!isRadialOpen && !isQualityHubOpen) return;

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setIsRadialOpen(false);
          setHoveredSatellite(null);
          setIsQualityHubOpen(false);
        }
      };

      const handleOutsidePointerDown = (e: PointerEvent) => {
        if (!isRadialOpen) return;
        const target = e.target as Node | null;
        if (!target) return;
        if (settingsButtonRef.current?.contains(target)) return;
        const insideSatellite = (Object.values(satelliteRefs.current) as Array<HTMLButtonElement | null>).some(
          (btn) => btn?.contains(target)
        );
        if (!insideSatellite) {
          setIsRadialOpen(false);
          setHoveredSatellite(null);
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('pointerdown', handleOutsidePointerDown);
      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('pointerdown', handleOutsidePointerDown);
      };
    }, [isRadialOpen, isQualityHubOpen]);

    const togglePlayPause = useCallback(() => {
      const instance = playerRef.current;
      if (!instance || !isPlayerReadyRef.current) return;

      try {
        const state = instance.getPlayerState();
        const cur = Number.isFinite(instance.getCurrentTime?.()) ? instance.getCurrentTime() : currentTime;
        if (state === YT_STATE.PLAYING || state === YT_STATE.BUFFERING) {
          instance.pauseVideo();
          setIsPlaying(false);
          setIsHudVisible(true);
          triggerCenterFeedback('pause');
          onLocalPlaybackActionRef.current?.({ type: 'pause', currentTime: cur });
        } else {
          instance.playVideo();
          setIsPlaying(true);
          triggerCenterFeedback('play');
          scheduleHudAutoHide();
          onLocalPlaybackActionRef.current?.({ type: 'play', currentTime: cur });
        }
      } catch {
        // Ignore toggle error
      }
    }, [scheduleHudAutoHide, triggerCenterFeedback]);

    const applyVolumeLevel = useCallback((nextLevel: number) => {
      const clamped = Math.min(100, Math.max(0, Math.round(nextLevel)));
      setVolume(clamped);
      if (clamped > 0) {
        lastNonZeroVolumeRef.current = clamped;
      }

      const instance = playerRef.current;
      if (instance && isPlayerReadyRef.current) {
        try {
          instance.setVolume(clamped);
          if (clamped > 0) {
            if (instance.isMuted()) {
              instance.unMute();
            }
            setIsMuted(false);
          } else {
            if (!instance.isMuted()) {
              instance.mute();
            }
            setIsMuted(true);
          }
        } catch {
          // Ignore volume adjustment error
        }
      } else {
        setIsMuted(clamped === 0);
      }
    }, []);

    const toggleMute = useCallback(() => {
      const instance = playerRef.current;
      if (!instance || !isPlayerReadyRef.current) return;

      try {
        if (instance.isMuted() || volume === 0) {
          const restoreVol = lastNonZeroVolumeRef.current > 0 ? lastNonZeroVolumeRef.current : 65;
          instance.unMute();
          instance.setVolume(restoreVol);
          setVolume(restoreVol);
          setIsMuted(false);
        } else {
          lastNonZeroVolumeRef.current = volume > 0 ? volume : 100;
          instance.mute();
          setIsMuted(true);
        }
        scheduleHudAutoHide();
      } catch {
        // Ignore mute error
      }
    }, [scheduleHudAutoHide, volume]);

    const handleVolumePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      if (volumeLongPressTimerRef.current !== null) {
        window.clearTimeout(volumeLongPressTimerRef.current);
      }

      volumePointerIdRef.current = e.pointerId;
      volumeStartYRef.current = e.clientY;
      volumeStartLevelRef.current = isMuted ? 0 : volume;
      isVolumeDraggingRef.current = false;
      suppressNextVolumeClickRef.current = false;
      scheduleHudAutoHide();

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }

      volumeLongPressTimerRef.current = window.setTimeout(() => {
        isVolumeDraggingRef.current = true;
        suppressNextVolumeClickRef.current = true;
        setIsVolumeSliderVisible(true);
        setIsHudVisible(true);
      }, 250);
    };

    const handleVolumePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (volumePointerIdRef.current !== e.pointerId) return;
      if (!isVolumeDraggingRef.current) return;

      const deltaY = volumeStartYRef.current - e.clientY;
      const raw = volumeStartLevelRef.current + (deltaY / 110) * 100;
      const clamped = Math.min(100, Math.max(0, Math.round(raw)));

      if (raw > 100) {
        volumeStartLevelRef.current = 100;
        volumeStartYRef.current = e.clientY;
      } else if (raw < 0) {
        volumeStartLevelRef.current = 0;
        volumeStartYRef.current = e.clientY;
      }

      applyVolumeLevel(clamped);
    };

    const finishVolumePointer = (e: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
      e.stopPropagation();
      if (volumeLongPressTimerRef.current !== null) {
        window.clearTimeout(volumeLongPressTimerRef.current);
        volumeLongPressTimerRef.current = null;
      }

      if (volumePointerIdRef.current === e.pointerId) {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release failure
        }
        volumePointerIdRef.current = null;
      }

      if (isVolumeDraggingRef.current) {
        isVolumeDraggingRef.current = false;
        setIsVolumeSliderVisible(false);
        scheduleHudAutoHide();
        return;
      }

      if (!cancelled) {
        suppressNextVolumeClickRef.current = true;
        toggleMute();
      }
    };

    const toggleFullscreen = useCallback(async () => {
      const wrapper = containerRef.current;
      if (!wrapper) return;

      try {
        if (document.fullscreenElement === wrapper) {
          await document.exitFullscreen();
        } else if (wrapper.requestFullscreen) {
          await wrapper.requestFullscreen();
        }
      } catch {
        // Fullscreen may be restricted by parent iframe policy
      }
      scheduleHudAutoHide();
    }, [scheduleHudAutoHide]);

    const handleSelectQuality = useCallback(
      (nextQuality: QualityLevel) => {
        const instance = playerRef.current;
        setQuality(nextQuality);
        setQualityPulseCode(nextQuality);

        if (instance && isPlayerReadyRef.current) {
          try {
            const suggestedQuality = nextQuality === 'auto' ? 'default' : nextQuality;
            const currentPos = Number.isFinite(instance.getCurrentTime?.())
              ? Math.max(0, instance.getCurrentTime())
              : currentTime;
            const wasPaused = instance.getPlayerState?.() === YT_STATE.PAUSED;

            instance.setPlaybackQuality(suggestedQuality);
            instance.loadVideoById({
              videoId: currentVideoIdRef.current,
              startSeconds: currentPos,
              suggestedQuality,
            });
            if (wasPaused) {
              window.setTimeout(() => {
                try {
                  instance.pauseVideo();
                } catch {
                  // Ignore
                }
              }, 350);
            }
          } catch {
            // Ignore API refusal
          }
        }

        if (qualityPulseTimerRef.current !== null) {
          window.clearTimeout(qualityPulseTimerRef.current);
        }
        if (qualityDismissTimerRef.current !== null) {
          window.clearTimeout(qualityDismissTimerRef.current);
        }

        qualityPulseTimerRef.current = window.setTimeout(() => {
          setQualityPulseCode(null);
        }, 200);

        qualityDismissTimerRef.current = window.setTimeout(() => {
          setIsQualityHubOpen(false);
          scheduleHudAutoHide();
        }, 220);
      },
      [currentTime, scheduleHudAutoHide]
    );

    const executeSatelliteAction = useCallback(
      (id: SatelliteId) => {
        const instance = playerRef.current;
        scheduleHudAutoHide();

        if (id === 'playPause') {
          togglePlayPause();
          return;
        }

        if (id === 'seekBack10' || id === 'seekForward10') {
          const delta = id === 'seekForward10' ? 10 : -10;
          if (instance && isPlayerReadyRef.current) {
            try {
              const nowSec = instance.getCurrentTime?.() ?? currentTime;
              const dur = instance.getDuration?.() ?? duration;
              const target = Math.max(0, dur > 0 ? Math.min(dur, nowSec + delta) : nowSec + delta);
              instance.seekTo(target, true);
              setCurrentTime(target);
              onLocalPlaybackActionRef.current?.({ type: 'seek', currentTime: target });
            } catch {
              // Ignore seek error
            }
          }
          return;
        }

        if (id === 'fullscreen') {
          setIsRadialOpen(false);
          setHoveredSatellite(null);
          void toggleFullscreen();
          return;
        }

        if (id === 'quality') {
          syncAvailableQualityLevels(instance);
          setIsRadialOpen(false);
          setHoveredSatellite(null);
          setIsQualityHubOpen(true);
          return;
        }

        if (id === 'captions') {
          if (isStudyMode && onToggleStudyNotepad) {
            onToggleStudyNotepad();
            setIsRadialOpen(false);
            setHoveredSatellite(null);
            return;
          }
          const nextEnabled = !captionsEnabledRef.current;
          setCaptionsEnabled(nextEnabled);
          if (instance && isPlayerReadyRef.current) {
            try {
              if (nextEnabled) {
                instance.loadModule('captions');
                instance.setOption?.('captions', 'reload', true);
              } else {
                instance.unloadModule('captions');
              }
            } catch {
              // Video may lack captions module
            }
          }
          return;
        }

        if (id === 'speed') {
          const nextIdx = (SPEED_CYCLE.indexOf(playbackSpeedRef.current) + 1) % SPEED_CYCLE.length;
          const nextSpeed = SPEED_CYCLE[nextIdx];
          setPlaybackSpeed(nextSpeed);
          if (instance && isPlayerReadyRef.current) {
            try {
              instance.setPlaybackRate(nextSpeed);
            } catch {
              // Ignore API refusal
            }
          }
        }
      },
      [
        currentTime,
        duration,
        isStudyMode,
        onToggleStudyNotepad,
        scheduleHudAutoHide,
        syncAvailableQualityLevels,
        toggleFullscreen,
        togglePlayPause,
      ]
    );

    const findHitSatellite = useCallback((clientX: number, clientY: number): SatelliteId | null => {
      let bestMatch: SatelliteId | null = null;
      let bestDist = Infinity;

      for (const sat of RADIAL_SATELLITES) {
        const btn = satelliteRefs.current[sat.id];
        if (!btn) continue;
        const rect = btn.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dist = Math.hypot(clientX - cx, clientY - cy);
        if (dist <= 28 && dist < bestDist) {
          bestDist = dist;
          bestMatch = sat.id;
        }
      }

      return bestMatch;
    }, []);

    // Long-press (>= 220ms) + drag-to-release handler on Settings trigger
    const handleSettingsPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }

      openedViaLongPressRef.current = false;
      suppressNextSettingsClickRef.current = false;
      activePointerIdRef.current = e.pointerId;
      scheduleHudAutoHide();

      longPressTimerRef.current = window.setTimeout(() => {
        openedViaLongPressRef.current = true;
        setIsRadialOpen(true);
        navigator.vibrate?.(12);
      }, 220);

      const handleWindowPointerMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== activePointerIdRef.current) return;
        if (!openedViaLongPressRef.current) return;
        const hit = findHitSatellite(moveEvent.clientX, moveEvent.clientY);
        setHoveredSatellite(hit);
      };

      const cleanupListeners = () => {
        window.removeEventListener('pointermove', handleWindowPointerMove);
        window.removeEventListener('pointerup', handleWindowPointerUp);
        window.removeEventListener('pointercancel', handleWindowPointerCancel);
      };

      const handleWindowPointerUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== activePointerIdRef.current) return;
        activePointerIdRef.current = null;
        cleanupListeners();

        if (longPressTimerRef.current !== null) {
          window.clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }

        if (openedViaLongPressRef.current) {
          suppressNextSettingsClickRef.current = true;
          const hit = findHitSatellite(upEvent.clientX, upEvent.clientY);
          setHoveredSatellite(null);
          if (hit) {
            executeSatelliteAction(hit);
            setIsRadialOpen(false);
          }
          openedViaLongPressRef.current = false;
        }
      };

      const handleWindowPointerCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== activePointerIdRef.current) return;
        activePointerIdRef.current = null;
        cleanupListeners();

        if (longPressTimerRef.current !== null) {
          window.clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
        openedViaLongPressRef.current = false;
        setHoveredSatellite(null);
      };

      window.addEventListener('pointermove', handleWindowPointerMove);
      window.addEventListener('pointerup', handleWindowPointerUp);
      window.addEventListener('pointercancel', handleWindowPointerCancel);
    };

    const handleSettingsClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (suppressNextSettingsClickRef.current) {
        suppressNextSettingsClickRef.current = false;
        return;
      }
      setIsRadialOpen((prev) => !prev);
      scheduleHudAutoHide();
    };

    // Scrub bar calculations & pointer drag seeking
    const computeTrackFraction = (clientX: number): number => {
      const track = trackRef.current;
      if (!track) return 0;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return 0;
      return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    };

    const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      if (duration <= 0) return;

      const fraction = computeTrackFraction(e.clientX);
      const targetSeconds = fraction * duration;

      isScrubbingRef.current = true;
      setIsScrubbing(true);
      setScrubTime(targetSeconds);
      setHoverFraction(fraction);
      setIsHudVisible(true);

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture error
      }
    };

    const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      const fraction = computeTrackFraction(e.clientX);
      setHoverFraction(fraction);
      if (isScrubbingRef.current && duration > 0) {
        setScrubTime(fraction * duration);
      }
    };

    const finishScrub = (e: React.PointerEvent<HTMLDivElement>, commitSeek: boolean) => {
      e.stopPropagation();
      if (!isScrubbingRef.current) return;

      const fraction = computeTrackFraction(e.clientX);
      const targetSeconds = duration > 0 ? fraction * duration : 0;

      isScrubbingRef.current = false;
      setIsScrubbing(false);
      setScrubTime(null);

      if (commitSeek && duration > 0 && playerRef.current && isPlayerReadyRef.current) {
        try {
          playerRef.current.seekTo(targetSeconds, true);
          setCurrentTime(targetSeconds);
          onLocalPlaybackActionRef.current?.({ type: 'seek', currentTime: targetSeconds });
        } catch {
          // Ignore seek error
        }
      }

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      scheduleHudAutoHide();
    };

    const displayedTime = isScrubbing && scrubTime !== null ? scrubTime : currentTime;
    const progressPercent = duration > 0 ? Math.min(100, Math.max(0, (displayedTime / duration) * 100)) : 0;
    const hoverTooltipTime = hoverFraction !== null && duration > 0 ? hoverFraction * duration : null;
    const clampedHoverPercent =
      hoverFraction !== null ? Math.min(92, Math.max(8, hoverFraction * 100)) : 50;

    const showHud = isHudVisible || !isPlaying || isRadialOpen || isScrubbing || isVolumeSliderVisible;
    const effectiveVolume = isMuted ? 0 : volume;
    const isHdActive = quality === 'hd1080' || quality === 'hd720';
    const speedIndex = SPEED_CYCLE.indexOf(playbackSpeed);

    const visibleQualityOptions = React.useMemo(() => {
      if (availableQualityLevels.length === 0) return [...QUALITY_OPTIONS];
      const filtered = QUALITY_OPTIONS.filter(
        (opt) => opt.code === 'auto' || availableQualityLevels.includes(opt.code)
      );
      return filtered.length >= 2 ? filtered : [...QUALITY_OPTIONS];
    }, [availableQualityLevels]);

    const activeQualityLabel =
      QUALITY_OPTIONS.find((q) => q.code === quality)?.label || 'Auto';

    return (
      <div
        ref={containerRef}
        onPointerMove={() => scheduleHudAutoHide()}
        onPointerEnter={() => scheduleHudAutoHide()}
        className={`relative overflow-hidden bg-[#31372B] select-none ${
          isAudioMode
            ? 'w-px h-px opacity-0 pointer-events-none fixed -left-[9999px] top-0 -z-10'
            : `aspect-video w-full ${isFullscreen ? 'rounded-none' : 'rounded-xl'}`
        }`}
      >
        {/* YouTube Player Container OR Zero-YT-UI Direct Embed Fail-Safe (strictly pointer-events-none) */}
        {isDirectEmbedFallback ? (
          <>
            <iframe
              ref={directEmbedIframeRef}
              key={`nocookie-${videoId}`}
              title={title}
              src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&controls=0&rel=0&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0&playsinline=1&enablejsapi=1`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              className="absolute inset-0 w-full h-full [border-style:none] z-10 pointer-events-none select-none scale-[1.02]"
            />
            <div
              role="button"
              tabIndex={0}
              aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
              onClick={() => {
                if (isRadialOpen) {
                  setIsRadialOpen(false);
                  setHoveredSatellite(null);
                  return;
                }
                togglePlayPause();
              }}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  togglePlayPause();
                }
              }}
              className="absolute inset-0 z-15 pointer-events-auto cursor-pointer bg-transparent"
            />
          </>
        ) : (
          <>
            <div
              ref={playerSlotRef}
              aria-hidden="true"
              className="absolute inset-0 w-full h-full pointer-events-none select-none scale-[1.01] [&_iframe]:w-full [&_iframe]:h-full [&_iframe]:[border-style:none] [&_iframe]:pointer-events-none"
            />

            {/* Transparent click-shield overlay preventing any clicks/hovers from reaching YouTube UI */}
            <div
              role="button"
              tabIndex={0}
              aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
              onClick={() => {
                if (isRadialOpen) {
                  setIsRadialOpen(false);
                  setHoveredSatellite(null);
                  return;
                }
                togglePlayPause();
              }}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  togglePlayPause();
                }
              }}
              className={`absolute inset-0 z-10 pointer-events-auto cursor-pointer transition-colors duration-200 focus:outline-none ${
                !isPlaying && isReady && !isBuffering ? 'bg-[#31372B]/25' : 'bg-transparent'
              }`}
            />

            {/* Center tap feedback burst or paused/buffering overlay */}
            <div className="pointer-events-none absolute inset-0 z-15 flex items-center justify-center">
              {isApiError ? (
                <div className="px-4 py-2 rounded-2xl bg-[#31372B]/78 backdrop-blur-2xl text-xs text-[#FAF7EE] text-center max-w-xs shadow-[0_12px_28px_-8px_rgba(20,24,18,0.55),inset_0_1px_0_rgba(255,255,255,0.16)]">
                  Preview unavailable
                </div>
              ) : isBuffering && !isQualityHubOpen ? (
                <div className="w-12 h-12 rounded-full bg-[#31372B]/72 backdrop-blur-2xl flex items-center justify-center shadow-[0_12px_28px_-8px_rgba(20,24,18,0.55),inset_0_1px_0_rgba(255,255,255,0.16)]">
                  <Loader2 className="w-5 h-5 text-[#F95C4B] animate-spin" />
                </div>
              ) : centerFeedback && !isQualityHubOpen ? (
                <div className="w-14 h-14 rounded-full bg-[#31372B]/75 backdrop-blur-2xl text-[#FAF7EE] flex items-center justify-center shadow-[0_14px_32px_-8px_rgba(20,24,18,0.6),inset_0_1px_0_rgba(255,255,255,0.2)] scale-105 transition-transform duration-200">
                  {centerFeedback === 'play' ? (
                    <Play className="w-6 h-6 fill-[#FAF7EE] ml-0.5" />
                  ) : (
                    <Pause className="w-6 h-6 fill-[#FAF7EE]" />
                  )}
                </div>
              ) : !isPlaying && isReady && !isQualityHubOpen ? (
                <div className="w-14 h-14 rounded-full bg-[#31372B]/75 backdrop-blur-2xl text-[#FAF7EE] flex items-center justify-center shadow-[0_14px_32px_-8px_rgba(20,24,18,0.6),inset_0_1px_0_rgba(255,255,255,0.2)]">
                  <Play className="w-6 h-6 fill-[#FAF7EE] ml-0.5" />
                </div>
              ) : null}
            </div>
          </>
        )}

        {/* Center Backdrop-Blur Semicircular Quality Hub */}
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Video playback quality selector"
          onClick={(e) => {
            e.stopPropagation();
            setIsQualityHubOpen(false);
            scheduleHudAutoHide();
          }}
          className={`absolute inset-0 z-30 flex items-center justify-center transition-all duration-300 ${
            isQualityHubOpen
              ? 'opacity-100 pointer-events-auto backdrop-blur-md bg-[#31372B]/55'
              : 'opacity-0 pointer-events-none backdrop-blur-none bg-[#31372B]/0'
          }`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`relative flex items-center justify-center translate-y-8 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
              isQualityHubOpen ? 'scale-100 opacity-100' : 'scale-90 opacity-0'
            }`}
          >
            {/* Subtle Semicircular Arc Track */}
            <svg
              aria-hidden="true"
              width="220"
              height="120"
              viewBox="-110 -108 220 120"
              className="pointer-events-none overflow-visible"
            >
              <path
                d="M -83 -22 A 86 86 0 0 1 83 -22"
                fill="none"
                stroke="#FAF7EE"
                strokeOpacity="0.22"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            </svg>

            {/* Minimal Center Anchor Indicator */}
            <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 translate-y-2 flex items-center justify-center">
              <span className="text-xs font-mono font-bold text-[#FAF7EE] tabular-nums">
                {activeQualityLabel}
              </span>
            </div>

            {/* Semicircular Arc of Circular Quality Buttons */}
            {visibleQualityOptions.map((opt, idx) => {
              const count = visibleQualityOptions.length;
              const startDeg = -165;
              const endDeg = -15;
              const angleDeg = count === 1 ? -90 : startDeg + (idx / (count - 1)) * (endDeg - startDeg);
              const angleRad = (angleDeg * Math.PI) / 180;
              const radius = 86;
              const dx = Math.round(Math.cos(angleRad) * radius);
              const dy = Math.round(Math.sin(angleRad) * radius);
              const isSelected = quality === opt.code;
              const isPulsing = qualityPulseCode === opt.code;

              return (
                <button
                  key={opt.code}
                  type="button"
                  tabIndex={isQualityHubOpen ? 0 : -1}
                  aria-label={`Set playback quality to ${opt.label}`}
                  aria-pressed={isSelected}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectQuality(opt.code);
                  }}
                  style={{
                    transform: isQualityHubOpen
                      ? `translate(${dx}px, ${dy}px) scale(${isPulsing ? 1.22 : isSelected ? 1.1 : 1})`
                      : 'translate(0px, 0px) scale(0.5)',
                    transitionDelay: isQualityHubOpen ? `${idx * 25}ms` : '0ms'
                  }}
                  className={`absolute w-[46px] h-[46px] rounded-full flex items-center justify-center text-[11px] font-mono tabular-nums backdrop-blur-xl transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FAF7EE] ${
                    isSelected
                      ? 'bg-[#F95C4B] text-[#FAF7EE] font-bold shadow-[0_0_24px_rgba(249,92,75,0.65),inset_0_1px_0_rgba(255,255,255,0.45)]'
                      : 'bg-[#FAF7EE]/18 text-[#FAF7EE] font-medium hover:bg-[#FAF7EE]/32 shadow-[0_10px_24px_-8px_rgba(20,24,18,0.5),inset_0_1px_0_rgba(255,255,255,0.28)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Subtle Bottom Contrast Scrim + Minimal Timeline Scrubber (No wide control bar) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-15 h-20 bg-gradient-to-t from-[#1E221A]/80 via-[#1E221A]/30 to-transparent transition-opacity duration-200 ${
            showHud ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Slim Bottom-Left Timeline Scrubber (leaves bottom-right completely free for the 54px Radial Orb) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute left-3.5 right-[76px] bottom-5 z-20 pointer-events-auto transition-all duration-200 ${
            showHud ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'
          }`}
        >
          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label="Seek video timeline"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(displayedTime)}
            onPointerDown={handleTrackPointerDown}
            onPointerMove={handleTrackPointerMove}
            onPointerUp={(e) => finishScrub(e, true)}
            onPointerCancel={(e) => finishScrub(e, false)}
            onPointerLeave={() => {
              if (!isScrubbingRef.current) setHoverFraction(null);
            }}
            onKeyDown={(e) => {
              if (!playerRef.current || !isPlayerReadyRef.current || duration <= 0) return;
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const delta = e.key === 'ArrowRight' ? 10 : -10;
                const target = Math.min(duration, Math.max(0, displayedTime + delta));
                playerRef.current.seekTo(target, true);
                setCurrentTime(target);
                scheduleHudAutoHide();
              }
            }}
            className="relative h-6 flex items-center cursor-pointer touch-none group/scrub"
          >
            {hoverTooltipTime !== null && (
              <div
                style={{ left: `${clampedHoverPercent}%` }}
                className="pointer-events-none absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded-lg bg-[#31372B]/85 backdrop-blur-xl text-[11px] font-mono tabular-nums text-[#FAF7EE] whitespace-nowrap shadow-[0_8px_20px_-6px_rgba(20,24,18,0.55),inset_0_1px_0_rgba(255,255,255,0.16)]"
              >
                {formatTime(hoverTooltipTime)} / {formatTime(duration)}
              </div>
            )}
            <div className="relative w-full h-1.5 group-hover/scrub:h-2 transition-all rounded-full bg-[#FAF7EE]/30 overflow-visible">
              <div
                style={{ width: `${progressPercent}%` }}
                className="absolute inset-y-0 left-0 rounded-full bg-[#F95C4B]"
              />
              <div
                style={{ left: `${progressPercent}%` }}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#FAF7EE] shadow-[0_2px_8px_rgba(249,92,75,0.65),0_0_0_2px_rgba(249,92,75,0.9)] transition-transform duration-150 ${
                  isScrubbing ? 'scale-125' : 'scale-90 group-hover/scrub:scale-110'
                }`}
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#FAF7EE]/80 px-0.5">
            <span>{formatTime(displayedTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* UNIFIED BOTTOM-RIGHT 54px CIRCULAR SETTINGS ORB (Desktop, Tablet & Mobile) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute bottom-3.5 right-3.5 z-30 flex items-center justify-center transition-opacity duration-200 ${
            showHud ? 'opacity-100 pointer-events-auto' : 'opacity-80 hover:opacity-100 pointer-events-auto'
          }`}
        >
          {/* 7 Strictly Icon-Only Curved Radial Satellite Buttons (ZERO text labels) */}
          {RADIAL_SATELLITES.map((sat, idx) => {
            const isSatHovered = hoveredSatellite === sat.id;
            const transformValue = isRadialOpen
              ? `translate(${sat.dx}px, ${sat.dy}px) scale(${isSatHovered ? 1.15 : 1})`
              : 'translate(0px, 0px) scale(0)';

            const baseClass = `absolute w-[38px] h-[38px] rounded-full flex items-center justify-center backdrop-blur-2xl shadow-[0_10px_24px_-6px_rgba(20,24,18,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] cursor-pointer ${
              isRadialOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`;

            const styleObj = {
              transform: transformValue,
              transitionDelay: isRadialOpen ? `${idx * 24}ms` : '0ms',
            };

            if (sat.id === 'playPause') {
              return (
                <button
                  key={sat.id}
                  ref={(el) => {
                    satelliteRefs.current.playPause = el;
                  }}
                  type="button"
                  aria-label={isPlaying ? 'Pause video' : 'Play video'}
                  tabIndex={isRadialOpen ? 0 : -1}
                  onClick={(e) => {
                    e.stopPropagation();
                    executeSatelliteAction('playPause');
                  }}
                  style={styleObj}
                  className={`${baseClass} bg-[#F95C4B] text-[#FAF7EE] shadow-[0_6px_18px_rgba(249,92,75,0.55),inset_0_1px_0_rgba(255,255,255,0.35)]`}
                >
                  {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                </button>
              );
            }

            if (sat.id === 'seekBack10') {
              return (
                <button
                  key={sat.id}
                  ref={(el) => {
                    satelliteRefs.current.seekBack10 = el;
                  }}
                  type="button"
                  aria-label="Rewind 10 seconds"
                  tabIndex={isRadialOpen ? 0 : -1}
                  onClick={(e) => {
                    e.stopPropagation();
                    executeSatelliteAction('seekBack10');
                  }}
                  style={styleObj}
                  className={`${baseClass} bg-[#31372B]/78 text-[#FAF7EE] hover:bg-[#F95C4B]`}
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              );
            }

            if (sat.id === 'seekForward10') {
              return (
                <button
                  key={sat.id}
                  ref={(el) => {
                    satelliteRefs.current.seekForward10 = el;
                  }}
                  type="button"
                  aria-label="Forward 10 seconds"
                  tabIndex={isRadialOpen ? 0 : -1}
                  onClick={(e) => {
                    e.stopPropagation();
                    executeSatelliteAction('seekForward10');
                  }}
                  style={styleObj}
                  className={`${baseClass} bg-[#31372B]/78 text-[#FAF7EE] hover:bg-[#F95C4B]`}
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              );
            }

            if (sat.id === 'quality') {
              return (
                <button
                  key={sat.id}
                  ref={(el) => {
                    satelliteRefs.current.quality = el;
                  }}
                  type="button"
                  aria-label={`Quality selector (${activeQualityLabel})`}
                  tabIndex={isRadialOpen ? 0 : -1}
                  onClick={(e) => {
                    e.stopPropagation();
                    executeSatelliteAction('quality');
                  }}
                  style={styleObj}
                  className={`${baseClass} ${
                    isHdActive
                      ? 'bg-[#31372B]/85 text-[#F95C4B] shadow-[0_0_16px_rgba(249,92,75,0.45),inset_0_1px_0_rgba(255,255,255,0.22)]'
                      : 'bg-[#31372B]/78 text-[#FAF7EE] hover:bg-[#F95C4B]'
                  }`}
                >
                  <Sliders className="w-4 h-4" />
                  {isHdActive && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#F95C4B] shadow-sm"
                    />
                  )}
                </button>
              );
            }

            if (sat.id === 'captions') {
              const studyToggle = Boolean(isStudyMode && onToggleStudyNotepad);
              const isSatActive = studyToggle ? isStudyNotepadOpen : captionsEnabled;
              return (
                <button
                  key={sat.id}
                  ref={(el) => {
                    satelliteRefs.current.captions = el;
                  }}
                  type="button"
                  aria-label={
                    studyToggle
                      ? isStudyNotepadOpen
                        ? 'Hide study notepad'
                        : 'Open study notepad'
                      : captionsEnabled
                        ? 'Disable captions'
                        : 'Enable captions'
                  }
                  aria-pressed={isSatActive}
                  tabIndex={isRadialOpen ? 0 : -1}
                  onClick={(e) => {
                    e.stopPropagation();
                    executeSatelliteAction('captions');
                  }}
                  style={styleObj}
                  className={`${baseClass} ${
                    isSatActive
                      ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-[0_0_16px_rgba(249,92,75,0.65),inset_0_1px_0_rgba(255,255,255,0.3)]'
                      : 'bg-[#31372B]/78 text-[#FAF7EE] hover:bg-[#F95C4B]'
                  }`}
                >
                  {studyToggle ? <FileText className="w-4 h-4" /> : <Captions className="w-4 h-4" />}
                </button>
              );
            }

            if (sat.id === 'speed') {
              return (
                <button
                  key={sat.id}
                  ref={(el) => {
                    satelliteRefs.current.speed = el;
                  }}
                  type="button"
                  aria-label={`Playback speed (${playbackSpeed}x)`}
                  tabIndex={isRadialOpen ? 0 : -1}
                  onClick={(e) => {
                    e.stopPropagation();
                    executeSatelliteAction('speed');
                  }}
                  style={styleObj}
                  className={`${baseClass} ${
                    playbackSpeed > 1
                      ? 'bg-[#31372B]/85 text-[#F95C4B] shadow-[0_0_14px_rgba(249,92,75,0.45),inset_0_1px_0_rgba(255,255,255,0.22)]'
                      : 'bg-[#31372B]/78 text-[#FAF7EE] hover:bg-[#F95C4B]'
                  }`}
                >
                  <Gauge className="w-4 h-4 -translate-y-0.5" />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 left-1/2 -translate-x-1/2 flex items-center gap-[2px]"
                  >
                    {SPEED_CYCLE.map((rate, rIdx) => (
                      <span
                        key={rate}
                        className={`w-1 h-1 rounded-full ${
                          rIdx <= speedIndex ? 'bg-[#F95C4B]' : 'bg-[#FAF7EE]/25'
                        }`}
                      />
                    ))}
                  </span>
                </button>
              );
            }

            // fullscreen
            return (
              <button
                key={sat.id}
                ref={(el) => {
                  satelliteRefs.current.fullscreen = el;
                }}
                type="button"
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                tabIndex={isRadialOpen ? 0 : -1}
                onClick={(e) => {
                  e.stopPropagation();
                  executeSatelliteAction('fullscreen');
                }}
                style={styleObj}
                className={`${baseClass} ${
                  isFullscreen
                    ? 'bg-[#F95C4B] text-[#FAF7EE]'
                    : 'bg-[#31372B]/78 text-[#FAF7EE] hover:bg-[#F95C4B]'
                }`}
              >
                {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
            );
          })}

          {/* Single 54px x 54px Circular Settings Trigger Orb */}
          <button
            ref={settingsButtonRef}
            type="button"
            aria-label="Player radial controls (tap or hold)"
            aria-expanded={isRadialOpen}
            onPointerDown={handleSettingsPointerDown}
            onClick={handleSettingsClick}
            className={`relative w-[54px] h-[54px] rounded-full bg-[#31372B]/78 backdrop-blur-2xl text-[#FAF7EE] shadow-[0_12px_28px_-6px_rgba(20,24,18,0.75),inset_0_1px_0_rgba(255,255,255,0.2)] flex items-center justify-center transition-all duration-200 cursor-pointer touch-none focus-visible:ring-2 focus-visible:ring-[#F95C4B] ${
              isRadialOpen
                ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-[0_0_24px_rgba(249,92,75,0.6),inset_0_1px_0_rgba(255,255,255,0.35)] scale-105'
                : 'hover:bg-[#31372B]/92'
            }`}
          >
            <Settings
              className={`w-5 h-5 transition-transform duration-300 ${
                isRadialOpen ? 'rotate-45' : 'rotate-0'
              }`}
            />
          </button>
        </div>
      </div>
    );
  }
);

FindoraYouTubePlayer.displayName = 'FindoraYouTubePlayer';
