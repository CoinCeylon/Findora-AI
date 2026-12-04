import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { BackgroundAudioGuard } from '../services/BackgroundAudioGuard';
import {
  cacheTrackAudioInBackground,
  getCachedTrackBlobUrl,
} from '../services/IndexedDBAudioCache';
import type { MusicTrack } from '../services/MusicSearchService';

export interface HybridAudioEngineHandle {
  loadAndPlay: (track: MusicTrack, startSeconds?: number, autoPlay?: boolean) => Promise<void>;
  play: () => Promise<void>;
  pause: () => void;
  stop: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (percent0to100: number) => void;
  getVolume: () => number;
  getCurrentTime: () => number;
  getDuration: () => number;
  isPlaying: () => boolean;
}

export interface HybridAudioEngineProps {
  onTimeUpdate?: (currentTime: number, duration: number, isPlaying: boolean) => void;
  onPlayingChange?: (isPlaying: boolean) => void;
  onBufferingChange?: (isBuffering: boolean) => void;
  onEnded?: () => void;
  onTrackCached?: (trackId: string) => void;
  onPlaybackError?: (message: string) => void;
  onNextTrack?: () => void;
  onPrevTrack?: () => void;
  onSeekAction?: (seconds: number) => void;
}

const SINGLETON_AUDIO_ID = 'findora-hybrid-native-audio';

/**
 * Native DOM `<audio playsInline preload="auto">` Engine mounted directly on `document.body`.
 * - Zero IFrame IP-locks or background suspension
 * - Instant IndexedDB offline playback (`offline_audio_cache`) + automatic background caching
 * - Integrated `BackgroundAudioGuard` (1Hz silent Oscillator + 60ms screen-off auto-resume + MediaSession)
 */
export const HybridAudioEngine = forwardRef<HybridAudioEngineHandle, HybridAudioEngineProps>(
  (
    {
      onTimeUpdate,
      onPlayingChange,
      onBufferingChange,
      onEnded,
      onTrackCached,
      onPlaybackError,
      onNextTrack,
      onPrevTrack,
      onSeekAction,
    },
    ref
  ) => {
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const guardRef = useRef<BackgroundAudioGuard | null>(null);
    const activeTrackRef = useRef<MusicTrack | null>(null);
    const volumePercentRef = useRef<number>(100);
    const fallbackTriedRef = useRef<boolean>(false);

    const callbacksRef = useRef({
      onTimeUpdate,
      onPlayingChange,
      onBufferingChange,
      onEnded,
      onTrackCached,
      onPlaybackError,
      onNextTrack,
      onPrevTrack,
      onSeekAction,
    });
    callbacksRef.current = {
      onTimeUpdate,
      onPlayingChange,
      onBufferingChange,
      onEnded,
      onTrackCached,
      onPlaybackError,
      onNextTrack,
      onPrevTrack,
      onSeekAction,
    };

    // Mount single persistent native <audio playsInline preload="auto"> directly on document.body
    useEffect(() => {
      if (typeof document === 'undefined') return;

      let audio = document.getElementById(SINGLETON_AUDIO_ID) as HTMLAudioElement | null;
      if (!audio) {
        audio = document.createElement('audio');
        audio.id = SINGLETON_AUDIO_ID;
        audio.setAttribute('playsinline', '');
        audio.setAttribute('webkit-playsinline', '');
        audio.preload = 'auto';
        audio.crossOrigin = 'anonymous';
        audio.style.display = 'none';
        document.body.appendChild(audio);
      }

      audio.volume = Math.min(1, Math.max(0, volumePercentRef.current / 100));
      audioRef.current = audio;

      const guard = new BackgroundAudioGuard();
      guardRef.current = guard;
      guard.attach(audio, {
        onPlay: () => {
          void audio?.play().catch(() => {});
        },
        onPause: () => {
          audio?.pause();
        },
        onNextTrack: () => {
          callbacksRef.current.onNextTrack?.();
        },
        onPrevTrack: () => {
          callbacksRef.current.onPrevTrack?.();
        },
        onSeekTo: (sec: number) => {
          if (audio && Number.isFinite(sec)) {
            audio.currentTime = Math.max(0, sec);
            callbacksRef.current.onSeekAction?.(Math.max(0, sec));
          }
        },
      });

      const handleTimeUpdate = () => {
        if (!audio) return;
        const cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
        const dur =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration
            : activeTrackRef.current?.durationSeconds || 0;
        callbacksRef.current.onTimeUpdate?.(cur, dur, !audio.paused);
        if (dur > 0) {
          guard.updatePositionState(dur, cur, audio.playbackRate || 1);
        }
      };

      const handlePlaying = () => {
        callbacksRef.current.onBufferingChange?.(false);
        callbacksRef.current.onPlayingChange?.(true);
      };

      const handlePause = () => {
        if (guard.isUserPaused()) {
          callbacksRef.current.onPlayingChange?.(false);
        }
      };

      const handleWaiting = () => {
        callbacksRef.current.onBufferingChange?.(true);
      };

      const handleCanPlay = () => {
        callbacksRef.current.onBufferingChange?.(false);
      };

      const handleEnded = () => {
        guard.markUserIntentPause();
        callbacksRef.current.onPlayingChange?.(false);
        callbacksRef.current.onEnded?.();
      };

      const handleError = () => {
        const track = activeTrackRef.current;
        if (!audio || !track) return;

        // First retry via fallbackStreamUrl or CORS-safe backend audio stream proxy
        if (!fallbackTriedRef.current) {
          fallbackTriedRef.current = true;
          const nextUrl =
            track.fallbackStreamUrl ||
            (track.streamUrl.startsWith('https://')
              ? `/api/music/proxy-stream?url=${encodeURIComponent(track.streamUrl)}`
              : '');
          if (nextUrl && audio.src !== nextUrl) {
            audio.removeAttribute('crossorigin');
            audio.src = nextUrl;
            audio.load();
            void audio.play().catch(() => {
              callbacksRef.current.onBufferingChange?.(false);
              callbacksRef.current.onPlayingChange?.(false);
              callbacksRef.current.onPlaybackError?.('Unable to stream this track right now. Try another song.');
            });
            return;
          }
        }

        callbacksRef.current.onBufferingChange?.(false);
        callbacksRef.current.onPlayingChange?.(false);
        callbacksRef.current.onPlaybackError?.('Unable to stream this track right now. Try another song.');
      };

      audio.addEventListener('timeupdate', handleTimeUpdate);
      audio.addEventListener('loadedmetadata', handleTimeUpdate);
      audio.addEventListener('playing', handlePlaying);
      audio.addEventListener('pause', handlePause);
      audio.addEventListener('waiting', handleWaiting);
      audio.addEventListener('canplay', handleCanPlay);
      audio.addEventListener('ended', handleEnded);
      audio.addEventListener('error', handleError);

      return () => {
        audio?.removeEventListener('timeupdate', handleTimeUpdate);
        audio?.removeEventListener('loadedmetadata', handleTimeUpdate);
        audio?.removeEventListener('playing', handlePlaying);
        audio?.removeEventListener('pause', handlePause);
        audio?.removeEventListener('waiting', handleWaiting);
        audio?.removeEventListener('canplay', handleCanPlay);
        audio?.removeEventListener('ended', handleEnded);
        audio?.removeEventListener('error', handleError);
        guard.detach();
        guardRef.current = null;
        if (audio) {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
          audio.remove();
        }
        audioRef.current = null;
      };
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        loadAndPlay: async (track: MusicTrack, startSeconds = 0, autoPlay = true) => {
          const audio = audioRef.current;
          const guard = guardRef.current;
          if (!audio) return;

          activeTrackRef.current = track;
          fallbackTriedRef.current = false;
          callbacksRef.current.onBufferingChange?.(true);

          guard?.updateMetadata({
            title: track.title,
            artist: track.artist,
            album: track.album || 'Findora Streaming Studio',
            artwork: track.artwork,
          });

          // 1. Check IndexedDB offline cache FIRST for instant 100% offline playback
          const cachedBlobUrl = await getCachedTrackBlobUrl(track.id);
          const resolvedSrc = cachedBlobUrl || track.streamUrl;

          if (cachedBlobUrl) {
            audio.removeAttribute('crossorigin');
          } else {
            // Avoid CORS taint failures on streams that omit ACAO headers during direct playback
            audio.removeAttribute('crossorigin');
          }

          audio.src = resolvedSrc;
          audio.load();

          if (startSeconds > 0 && Number.isFinite(startSeconds)) {
            const applySeek = () => {
              try {
                audio.currentTime = startSeconds;
              } catch {
                // Ignore seek before metadata
              }
            };
            if (audio.readyState >= 1) {
              applySeek();
            } else {
              audio.addEventListener('loadedmetadata', applySeek, { once: true });
            }
          }

          if (autoPlay) {
            guard?.markUserIntentPlay();
            try {
              await audio.play();
              callbacksRef.current.onPlayingChange?.(true);
            } catch {
              callbacksRef.current.onBufferingChange?.(false);
              callbacksRef.current.onPlayingChange?.(false);
            }
          } else {
            guard?.markUserIntentPause();
            callbacksRef.current.onBufferingChange?.(false);
          }

          // 2. While streaming online, asynchronously cache Blob into IndexedDB (`offline_audio_cache`)
          if (!cachedBlobUrl && track.streamUrl) {
            void cacheTrackAudioInBackground({
              trackId: track.id,
              streamUrl: track.streamUrl,
              title: track.title,
              artist: track.artist,
              artwork: track.artwork,
            }).then((saved) => {
              if (saved) {
                callbacksRef.current.onTrackCached?.(track.id);
              }
            });
          }
        },
        play: async () => {
          const audio = audioRef.current;
          if (!audio || !audio.src) return;
          guardRef.current?.markUserIntentPlay();
          try {
            await audio.play();
            callbacksRef.current.onPlayingChange?.(true);
          } catch {
            // Ignore autoplay restriction
          }
        },
        pause: () => {
          guardRef.current?.markUserIntentPause();
          audioRef.current?.pause();
          callbacksRef.current.onPlayingChange?.(false);
        },
        stop: () => {
          guardRef.current?.markUserIntentPause();
          if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
          }
          callbacksRef.current.onPlayingChange?.(false);
        },
        seekTo: (seconds: number) => {
          const audio = audioRef.current;
          if (!audio || !Number.isFinite(seconds)) return;
          try {
            const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : seconds;
            audio.currentTime = Math.min(dur, Math.max(0, seconds));
          } catch {
            // Ignore seek failure
          }
        },
        setVolume: (percent0to100: number) => {
          const clamped = Math.min(100, Math.max(0, Math.round(percent0to100)));
          volumePercentRef.current = clamped;
          if (audioRef.current) {
            audioRef.current.volume = clamped / 100;
          }
        },
        getVolume: () => volumePercentRef.current,
        getCurrentTime: () => audioRef.current?.currentTime ?? 0,
        getDuration: () => {
          const d = audioRef.current?.duration;
          if (d && Number.isFinite(d) && d > 0) return d;
          return activeTrackRef.current?.durationSeconds ?? 0;
        },
        isPlaying: () => Boolean(audioRef.current && !audioRef.current.paused),
      }),
      []
    );

    return null;
  }
);

HybridAudioEngine.displayName = 'HybridAudioEngine';
