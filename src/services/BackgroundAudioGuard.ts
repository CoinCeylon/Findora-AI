/**
 * Screen-Off & Lock-Screen Background Audio Guard
 * - Registers full navigator.mediaSession metadata + hardware controls (play, pause, nexttrack, previoustrack, seekto)
 * - Runs a silent 1Hz Web Audio OscillatorNode at 0.0001 gain during active playback so Android/iOS OS keeps audio alive
 * - Tracks userPausedRef: if native <audio> fires `pause` while userPaused === false (OS screen-off interruption),
 *   automatically calls audio.play() within 60ms.
 */

export interface MediaSessionTrackMeta {
  title: string;
  artist: string;
  album?: string;
  artwork?: string;
}

export interface BackgroundAudioGuardHandlers {
  onPlay: () => void;
  onPause: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onSeekTo: (seconds: number) => void;
}

export class BackgroundAudioGuard {
  private audioEl: HTMLAudioElement | null = null;
  private keepAliveCtx: AudioContext | null = null;
  private keepAliveOsc: OscillatorNode | null = null;
  private keepAliveGain: GainNode | null = null;

  private userPaused = true;
  private resumeTimer: number | null = null;
  private visibilityListener: (() => void) | null = null;
  private pauseListener: (() => void) | null = null;
  private playListener: (() => void) | null = null;
  private handlers: BackgroundAudioGuardHandlers | null = null;

  public attach(audio: HTMLAudioElement, handlers: BackgroundAudioGuardHandlers): void {
    this.detach();
    this.audioEl = audio;
    this.handlers = handlers;

    this.pauseListener = () => {
      // If pause fired unexpectedly while user did NOT pause (e.g. mobile OS screen-off / tab switch), resume within 60ms
      if (!this.userPaused && this.audioEl && !this.audioEl.ended && this.audioEl.src) {
        if (this.resumeTimer !== null) {
          window.clearTimeout(this.resumeTimer);
        }
        this.resumeTimer = window.setTimeout(() => {
          this.resumeTimer = null;
          if (!this.userPaused && this.audioEl && this.audioEl.paused && !this.audioEl.ended) {
            void this.audioEl.play().catch(() => {
              // Browser autoplay policy blocked recovery
            });
          }
        }, 60);
      } else {
        this.stopSilentKeepAlive();
        this.setPlaybackState('paused');
      }
    };

    this.playListener = () => {
      this.userPaused = false;
      this.startSilentKeepAlive();
      this.setPlaybackState('playing');
    };

    this.visibilityListener = () => {
      if (document.visibilityState === 'hidden' && !this.userPaused && this.audioEl && this.audioEl.paused && !this.audioEl.ended) {
        window.setTimeout(() => {
          if (!this.userPaused && this.audioEl && this.audioEl.paused && !this.audioEl.ended) {
            void this.audioEl.play().catch(() => {});
          }
        }, 60);
      }
    };

    audio.addEventListener('pause', this.pauseListener);
    audio.addEventListener('play', this.playListener);
    document.addEventListener('visibilitychange', this.visibilityListener);

    this.bindMediaSessionHandlers();
  }

  public updateHandlers(handlers: BackgroundAudioGuardHandlers): void {
    this.handlers = handlers;
    this.bindMediaSessionHandlers();
  }

  public markUserIntentPlay(): void {
    this.userPaused = false;
    this.startSilentKeepAlive();
    this.setPlaybackState('playing');
  }

  public markUserIntentPause(): void {
    this.userPaused = true;
    if (this.resumeTimer !== null) {
      window.clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
    this.stopSilentKeepAlive();
    this.setPlaybackState('paused');
  }

  public isUserPaused(): boolean {
    return this.userPaused;
  }

  public updateMetadata(meta: MediaSessionTrackMeta | null): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') {
      return;
    }
    try {
      if (!meta) {
        navigator.mediaSession.metadata = null;
        return;
      }
      const art = meta.artwork && meta.artwork.startsWith('https://')
        ? [
            { src: meta.artwork, sizes: '96x96', type: 'image/jpeg' },
            { src: meta.artwork, sizes: '256x256', type: 'image/jpeg' },
            { src: meta.artwork, sizes: '512x512', type: 'image/jpeg' },
          ]
        : [];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: meta.title,
        artist: meta.artist,
        album: meta.album || 'Findora Streaming Studio',
        artwork: art,
      });
    } catch {
      // Ignore MediaSession metadata restriction
    }
  }

  public updatePositionState(duration: number, position: number, playbackRate = 1): void {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function'
    ) {
      return;
    }
    if (!Number.isFinite(duration) || duration <= 0) return;
    try {
      const clampedPos = Math.min(duration, Math.max(0, Number.isFinite(position) ? position : 0));
      navigator.mediaSession.setPositionState({
        duration,
        position: clampedPos,
        playbackRate: Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1,
      });
    } catch {
      // Ignore invalid position state
    }
  }

  private setPlaybackState(state: MediaSessionPlaybackState): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch {
      // Ignore
    }
  }

  private bindMediaSessionHandlers(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const h = this.handlers;
    try {
      navigator.mediaSession.setActionHandler('play', h ? () => {
        this.markUserIntentPlay();
        h.onPlay();
      } : null);
      navigator.mediaSession.setActionHandler('pause', h ? () => {
        this.markUserIntentPause();
        h.onPause();
      } : null);
      navigator.mediaSession.setActionHandler('nexttrack', h ? () => h.onNextTrack() : null);
      navigator.mediaSession.setActionHandler('previoustrack', h ? () => h.onPrevTrack() : null);
      navigator.mediaSession.setActionHandler('seekto', h ? (details) => {
        if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
          h.onSeekTo(Math.max(0, details.seekTime));
        }
      } : null);
      navigator.mediaSession.setActionHandler('seekbackward', h ? (details) => {
        const cur = this.audioEl?.currentTime ?? 0;
        const offset = details.seekOffset || 10;
        h.onSeekTo(Math.max(0, cur - offset));
      } : null);
      navigator.mediaSession.setActionHandler('seekforward', h ? (details) => {
        const cur = this.audioEl?.currentTime ?? 0;
        const offset = details.seekOffset || 10;
        h.onSeekTo(cur + offset);
      } : null);
    } catch {
      // Some browsers omit specific MediaSession action types
    }
  }

  /**
   * Silent 1Hz OscillatorNode at 0.0001 gain keeps mobile OS background audio thread awake during screen-off.
   */
  private startSilentKeepAlive(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.keepAliveCtx) {
        this.keepAliveCtx = new AudioCtx();
      }
      if (this.keepAliveCtx.state === 'suspended') {
        void this.keepAliveCtx.resume();
      }
      if (this.keepAliveOsc) return;

      const osc = this.keepAliveCtx.createOscillator();
      const gain = this.keepAliveCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1, this.keepAliveCtx.currentTime);
      gain.gain.setValueAtTime(0.0001, this.keepAliveCtx.currentTime);
      osc.connect(gain);
      gain.connect(this.keepAliveCtx.destination);
      osc.start();

      this.keepAliveOsc = osc;
      this.keepAliveGain = gain;
    } catch {
      // Ignore AudioContext restriction
    }
  }

  private stopSilentKeepAlive(): void {
    if (this.keepAliveOsc) {
      try {
        this.keepAliveOsc.stop();
        this.keepAliveOsc.disconnect();
      } catch {
        // Ignore
      }
      this.keepAliveOsc = null;
    }
    if (this.keepAliveGain) {
      try {
        this.keepAliveGain.disconnect();
      } catch {
        // Ignore
      }
      this.keepAliveGain = null;
    }
  }

  public detach(): void {
    this.markUserIntentPause();
    if (this.audioEl && this.pauseListener) {
      this.audioEl.removeEventListener('pause', this.pauseListener);
    }
    if (this.audioEl && this.playListener) {
      this.audioEl.removeEventListener('play', this.playListener);
    }
    if (this.visibilityListener) {
      document.removeEventListener('visibilitychange', this.visibilityListener);
    }
    this.audioEl = null;
    this.pauseListener = null;
    this.playListener = null;
    this.visibilityListener = null;
    this.handlers = null;

    if (this.keepAliveCtx) {
      try {
        void this.keepAliveCtx.close();
      } catch {
        // Ignore
      }
      this.keepAliveCtx = null;
    }
  }
}
