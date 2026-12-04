import { useCallback, useEffect, useRef, useState } from 'react';

export interface VoiceActivityDuckingOptions {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  enabled: boolean;
  getVolume: () => number;
  setVolume: (percent: number) => void;
  duckVolumePercent?: number;
  rampDownMs?: number;
  rampUpMs?: number;
  holdSilenceMs?: number;
  rmsThreshold?: number;
}

/**
 * Monitors local & remote microphone RMS energy via AudioContext AnalyserNode.
 * Smoothly ramps active YouTube or Music playback volume down to 20% (120ms ramp)
 * whenever either peer speaks, and restores smoothly to 100% when silent.
 */
export function useVoiceActivityDucking({
  localStream,
  remoteStream,
  enabled,
  getVolume,
  setVolume,
  duckVolumePercent = 20,
  rampDownMs = 120,
  rampUpMs = 520,
  holdSilenceMs = 950,
  rmsThreshold = 0.032,
}: VoiceActivityDuckingOptions): { isAudioDucked: boolean } {
  const [isAudioDucked, setIsAudioDucked] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const pollIntervalRef = useRef<number | null>(null);
  const rampTimerRef = useRef<number | null>(null);
  const isDuckedRef = useRef<boolean>(false);
  const preDuckVolumeRef = useRef<number>(100);
  const lastSpeechMsRef = useRef<number>(0);

  const getVolumeRef = useRef(getVolume);
  getVolumeRef.current = getVolume;
  const setVolumeRef = useRef(setVolume);
  setVolumeRef.current = setVolume;

  const smoothRampVolume = useCallback((targetVol: number, durationMs: number) => {
    if (rampTimerRef.current !== null) {
      window.clearInterval(rampTimerRef.current);
      rampTimerRef.current = null;
    }

    const startVol = getVolumeRef.current();
    const clampedTarget = Math.min(100, Math.max(0, Math.round(targetVol)));
    if (Math.abs(startVol - clampedTarget) <= 1) {
      setVolumeRef.current(clampedTarget);
      return;
    }

    const stepIntervalMs = 20;
    const steps = Math.max(3, Math.round(durationMs / stepIntervalMs));
    let currentStep = 0;

    rampTimerRef.current = window.setInterval(() => {
      currentStep += 1;
      const t = Math.min(1, currentStep / steps);
      const next = Math.round(startVol + (clampedTarget - startVol) * t);
      setVolumeRef.current(next);
      if (t >= 1 && rampTimerRef.current !== null) {
        window.clearInterval(rampTimerRef.current);
        rampTimerRef.current = null;
      }
    }, stepIntervalMs);
  }, []);

  const teardown = useCallback(() => {
    if (pollIntervalRef.current !== null) {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (rampTimerRef.current !== null) {
      window.clearInterval(rampTimerRef.current);
      rampTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore close error
      }
      audioCtxRef.current = null;
    }
    if (isDuckedRef.current) {
      isDuckedRef.current = false;
      setIsAudioDucked(false);
      setVolumeRef.current(preDuckVolumeRef.current || 100);
    }
  }, []);

  useEffect(() => {
    teardown();
    if (!enabled || typeof window === 'undefined') return;

    const hasAnyAudioTrack =
      Boolean(localStream && localStream.getAudioTracks().length > 0) ||
      Boolean(remoteStream && remoteStream.getAudioTracks().length > 0);
    if (!hasAnyAudioTrack) return;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const analysers: AnalyserNode[] = [];

      const attachStream = (stream: MediaStream | null) => {
        if (!stream || stream.getAudioTracks().length === 0) return;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        analysers.push(analyser);
      };

      attachStream(localStream);
      attachStream(remoteStream);
      if (analysers.length === 0) {
        void ctx.close();
        audioCtxRef.current = null;
        return;
      }

      const dataBuf = new Uint8Array(256);
      pollIntervalRef.current = window.setInterval(() => {
        let peakRms = 0;
        for (const analyser of analysers) {
          analyser.getByteTimeDomainData(dataBuf);
          let sumSq = 0;
          for (let i = 0; i < dataBuf.length; i++) {
            const norm = (dataBuf[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / dataBuf.length);
          if (rms > peakRms) peakRms = rms;
        }

        const now = Date.now();
        if (peakRms >= rmsThreshold) {
          lastSpeechMsRef.current = now;
          if (!isDuckedRef.current) {
            isDuckedRef.current = true;
            setIsAudioDucked(true);
            const cur = getVolumeRef.current();
            preDuckVolumeRef.current = cur > duckVolumePercent ? cur : 100;
            smoothRampVolume(duckVolumePercent, rampDownMs);
          }
        } else if (isDuckedRef.current && now - lastSpeechMsRef.current > holdSilenceMs) {
          isDuckedRef.current = false;
          setIsAudioDucked(false);
          smoothRampVolume(preDuckVolumeRef.current || 100, rampUpMs);
        }
      }, 90);
    } catch {
      // Non-fatal if AudioContext cannot start
    }

    return () => {
      teardown();
    };
  }, [
    duckVolumePercent,
    enabled,
    holdSilenceMs,
    localStream,
    rampDownMs,
    rampUpMs,
    remoteStream,
    rmsThreshold,
    smoothRampVolume,
    teardown,
  ]);

  return { isAudioDucked };
}
