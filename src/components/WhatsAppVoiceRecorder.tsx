import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Send,
  Trash2,
  Lock,
  Pause,
  Play,
  ChevronLeft,
  ChevronUp,
  Loader2,
  Volume2,
  AlertCircle,
} from 'lucide-react';
import {
  getRecordedVoiceNote,
  toFreshAudioDataUri,
} from '../utils/voiceNotesIndexedDb';

export interface WhatsAppVoiceRecordingPayload {
  audioBlob: Blob;
  audioUrl: string;
  audioBase64: string;
  mimeType: string;
  durationSec: number;
  waveform: number[];
  liveTranscript: string;
}

export interface WhatsAppVoiceRecorderProps {
  mode?: 'chatbar' | 'standalone';
  value?: string;
  onChange?: (val: string) => void;
  onSendText?: (text: string) => void;
  onVoiceSend: (payload: WhatsAppVoiceRecordingPayload) => void;
  onTranscript?: (transcript: string, metadata?: Record<string, unknown>) => void;
  autoTranscribe?: boolean;
  onRecordingStateChange?: (state: {
    isRecording: boolean;
    isLocked: boolean;
    isPaused: boolean;
    durationSec: number;
    liveTranscript: string;
  }) => void;
  disabled?: boolean;
  busy?: boolean;
  placeholder?: string;
  speechLangCode?: string;
  standaloneLabel?: string;
  standaloneHint?: string;
  leftAccessory?: React.ReactNode;
  className?: string;
}

const SLIDE_CANCEL_THRESHOLD_PX = -90;
const SLIDE_LOCK_THRESHOLD_PX = -70;
const QUICK_TAP_LOCK_MS = 280;
const LIVE_BAR_COUNT = 16;
const PLAYBACK_BAR_COUNT = 24;

function pickBestAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/aac',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/wav',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore
    }
  }
  return '';
}

export function formatVoiceDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSec) ? totalSec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function downsampleWaveform(samples: number[], targetCount: number): number[] {
  if (!samples || samples.length === 0) {
    return Array.from({ length: targetCount }, (_, i) => {
      const wave = Math.sin((i / targetCount) * Math.PI * 2.5) * 0.25 + 0.45;
      return Number(Math.max(0.18, Math.min(0.92, wave)).toFixed(2));
    });
  }
  const out: number[] = [];
  const step = samples.length / targetCount;
  for (let i = 0; i < targetCount; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let peak = 0;
    for (let j = start; j < end && j < samples.length; j++) {
      if (samples[j] > peak) peak = samples[j];
    }
    out.push(Number(Math.max(0.16, Math.min(1, peak)).toFixed(2)));
  }
  return out;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read recorded audio'));
    reader.readAsDataURL(blob);
  });
}

export const WhatsAppVoiceRecorder: React.FC<WhatsAppVoiceRecorderProps> = ({
  mode = 'chatbar',
  value = '',
  onChange,
  onSendText,
  onVoiceSend,
  onTranscript,
  autoTranscribe = false,
  onRecordingStateChange,
  disabled = false,
  busy = false,
  placeholder = 'Type a message...',
  speechLangCode = 'en-US',
  standaloneLabel = 'Hold to record voice',
  standaloneHint = 'Slide left to cancel · Slide up or tap to lock',
  leftAccessory,
  className = '',
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [dragY, setDragY] = useState(0);
  const [liveBars, setLiveBars] = useState<number[]>(() => Array(LIVE_BAR_COUNT).fill(0.18));
  const [liveTranscript, setLiveTranscript] = useState('');
  const [discardNotice, setDiscardNotice] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pointerDownAtRef = useRef<number>(0);
  const pointerStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const maxDragDistRef = useRef<number>(0);
  const isPointerStillDownRef = useRef<boolean>(false);
  const pendingActionBeforeReadyRef = useRef<'none' | 'send' | 'cancel' | 'lock'>('none');

  const isRecordingRef = useRef(false);
  const isLockedRef = useRef(false);
  const isPausedRef = useRef(false);
  const discardOnStopRef = useRef(false);
  const durationMsRef = useRef(0);
  const lastTickAtRef = useRef(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number>(0);
  const timerIntervalRef = useRef<number | null>(null);
  const peakSamplesRef = useRef<number[]>([]);
  const discardTimeoutRef = useRef<number | null>(null);

  const speechRecRef = useRef<any>(null);
  const finalizedTranscriptRef = useRef('');
  const latestTranscriptRef = useRef('');

  const hasText = value.trim().length > 0;

  useEffect(() => {
    onRecordingStateChange?.({
      isRecording,
      isLocked,
      isPaused,
      durationSec,
      liveTranscript,
    });
  }, [durationSec, isLocked, isPaused, isRecording, liveTranscript, onRecordingStateChange]);

  // Auto-resize textarea up to 4 lines
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [value]);

  const stopAudioEngineVisuals = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setLiveBars(Array(LIVE_BAR_COUNT).fill(0.18));
  }, []);

  const stopSpeechPreview = useCallback(() => {
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onend = null;
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
  }, []);

  const releaseStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      mediaStreamRef.current = null;
    }
  }, []);

  const resetGestureState = useCallback(() => {
    activePointerIdRef.current = null;
    isPointerStillDownRef.current = false;
    pendingActionBeforeReadyRef.current = 'none';
    setDragX(0);
    setDragY(0);
  }, []);

  const triggerDiscardFeedback = useCallback(() => {
    setDiscardNotice(true);
    if (discardTimeoutRef.current !== null) {
      window.clearTimeout(discardTimeoutRef.current);
    }
    discardTimeoutRef.current = window.setTimeout(() => {
      setDiscardNotice(false);
    }, 950);
  }, []);

  const cancelRecording = useCallback(() => {
    discardOnStopRef.current = true;
    isRecordingRef.current = false;
    isLockedRef.current = false;
    isPausedRef.current = false;

    setIsRecording(false);
    setIsLocked(false);
    setIsPaused(false);
    setDurationSec(0);
    setLiveTranscript('');
    resetGestureState();
    stopSpeechPreview();
    stopAudioEngineVisuals();

    try {
      navigator.vibrate?.([10, 30, 10]);
    } catch {
      // ignore
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        releaseStream();
      }
    } else {
      releaseStream();
    }
    audioChunksRef.current = [];
    triggerDiscardFeedback();
  }, [releaseStream, resetGestureState, stopAudioEngineVisuals, stopSpeechPreview, triggerDiscardFeedback]);

  const finishAndSendRecording = useCallback(() => {
    discardOnStopRef.current = false;
    isRecordingRef.current = false;
    isLockedRef.current = false;
    isPausedRef.current = false;

    setIsRecording(false);
    setIsLocked(false);
    setIsPaused(false);
    resetGestureState();
    stopSpeechPreview();
    stopAudioEngineVisuals();

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        if (recorder.state === 'paused') {
          recorder.resume();
        }
        recorder.stop();
      } catch {
        releaseStream();
      }
    } else {
      releaseStream();
    }
  }, [releaseStream, resetGestureState, stopAudioEngineVisuals, stopSpeechPreview]);

  const togglePauseRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || !isRecordingRef.current) return;

    try {
      if (recorder.state === 'recording') {
        recorder.pause();
        durationMsRef.current += Math.max(0, Date.now() - lastTickAtRef.current);
        isPausedRef.current = true;
        setIsPaused(true);
        stopSpeechPreview();
      } else if (recorder.state === 'paused') {
        recorder.resume();
        lastTickAtRef.current = Date.now();
        isPausedRef.current = false;
        setIsPaused(false);
      }
    } catch {
      // Some browsers don't support pause/resume cleanly — ignore safely
    }
  }, [stopSpeechPreview]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      discardOnStopRef.current = true;
      isRecordingRef.current = false;
      stopSpeechPreview();
      stopAudioEngineVisuals();
      if (discardTimeoutRef.current !== null) {
        window.clearTimeout(discardTimeoutRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      releaseStream();
    };
  }, [releaseStream, stopAudioEngineVisuals, stopSpeechPreview]);

  const startLiveSpeechPreview = useCallback(() => {
    const SpeechRecCtor =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SpeechRecCtor || !isRecordingRef.current) return;

    try {
      const rec = new SpeechRecCtor();
      rec.lang = speechLangCode || 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      speechRecRef.current = rec;

      rec.onresult = (event: any) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = String(event.results[i]?.[0]?.transcript || '').trim();
          if (!piece) continue;
          if (event.results[i].isFinal) {
            finalizedTranscriptRef.current = `${finalizedTranscriptRef.current} ${piece}`.trim();
          } else {
            interim = `${interim} ${piece}`.trim();
          }
        }
        const combined = `${finalizedTranscriptRef.current} ${interim}`.trim();
        if (combined) {
          latestTranscriptRef.current = combined;
          setLiveTranscript(combined);
        }
      };

      rec.onerror = () => {
        // Non-fatal: MediaRecorder audio still records cleanly
      };

      rec.onend = () => {
        speechRecRef.current = null;
      };

      rec.start();
    } catch {
      // ignore if speech recognition is unavailable
    }
  }, [speechLangCode]);

  const startRecordingSession = useCallback(async () => {
    setMicError(null);
    setDiscardNotice(false);
    finalizedTranscriptRef.current = '';
    latestTranscriptRef.current = '';
    setLiveTranscript('');
    peakSamplesRef.current = [];
    audioChunksRef.current = [];
    discardOnStopRef.current = false;
    durationMsRef.current = 0;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone access is unavailable in this browser.');
      resetGestureState();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });

      // Check if user cancelled before microphone stream resolved
      if (pendingActionBeforeReadyRef.current === 'cancel') {
        stream.getTracks().forEach((t) => t.stop());
        resetGestureState();
        triggerDiscardFeedback();
        return;
      }

      mediaStreamRef.current = stream;
      isRecordingRef.current = true;
      isPausedRef.current = false;
      lastTickAtRef.current = Date.now();
      setIsRecording(true);
      setIsPaused(false);
      setDurationSec(0);

      if (pendingActionBeforeReadyRef.current === 'lock' || !isPointerStillDownRef.current) {
        isLockedRef.current = true;
        setIsLocked(true);
      }

      // Start timer
      timerIntervalRef.current = window.setInterval(() => {
        if (!isRecordingRef.current || isPausedRef.current) return;
        const elapsedMs = durationMsRef.current + Math.max(0, Date.now() - lastTickAtRef.current);
        setDurationSec(Math.floor(elapsedMs / 1000));
      }, 200);

      // Setup Web Audio AnalyserNode for live frequency bars & playback waveform peaks
      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtxCtor();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);

        audioCtxRef.current = ctx;
        analyserRef.current = analyser;

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        let sampleFrame = 0;
        const tickWaveform = () => {
          if (!isRecordingRef.current || !analyserRef.current) return;
          if (!isPausedRef.current) {
            analyserRef.current.getByteFrequencyData(freqData);
            const bars: number[] = [];
            let sum = 0;
            const binStep = Math.max(1, Math.floor(freqData.length / (LIVE_BAR_COUNT + 4)));
            for (let i = 0; i < LIVE_BAR_COUNT; i++) {
              const v = freqData[i * binStep] || 0;
              sum += v;
              bars.push(Math.max(0.16, Math.min(1, v / 205)));
            }
            setLiveBars(bars);
            sampleFrame += 1;
            if (sampleFrame % 3 === 0) {
              const avg = Math.max(0.16, Math.min(1, sum / (LIVE_BAR_COUNT * 165)));
              peakSamplesRef.current.push(avg);
              if (peakSamplesRef.current.length > 260) {
                peakSamplesRef.current.shift();
              }
            }
          }
          rafRef.current = requestAnimationFrame(tickWaveform);
        };
        rafRef.current = requestAnimationFrame(tickWaveform);
      } catch {
        // Non-fatal if Web Audio is blocked
      }

      const mimeType = pickBestAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        releaseStream();
        stopAudioEngineVisuals();
        mediaRecorderRef.current = null;

        if (discardOnStopRef.current) {
          audioChunksRef.current = [];
          return;
        }

        const totalMs =
          durationMsRef.current + (isPausedRef.current ? 0 : Math.max(0, Date.now() - lastTickAtRef.current));
        const finalDurationSec = Math.max(1, Math.round(totalMs / 1000));
        const finalMime = mimeType || recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: finalMime });
        audioChunksRef.current = [];

        if (blob.size < 350) {
          setMicError('Recording was too short. Hold the mic button and speak clearly.');
          return;
        }

        try {
          const cleanMime = finalMime.split(';')[0] || 'audio/webm';
          const audioBase64 = await blobToDataUrl(blob);
          const durableDataUri = toFreshAudioDataUri(audioBase64, cleanMime) || audioBase64;
          const waveform = downsampleWaveform(peakSamplesRef.current, PLAYBACK_BAR_COUNT);
          let resolvedTranscript = latestTranscriptRef.current.trim();

          if (autoTranscribe || onTranscript) {
            try {
              const langHint = speechLangCode?.startsWith('ta')
                ? 'ta'
                : speechLangCode?.startsWith('si')
                  ? 'si'
                  : 'auto';
              const controller = new AbortController();
              const timer = window.setTimeout(() => controller.abort(), 25_000);
              const tRes = await fetch('/api/ai/transcribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  audioBase64: durableDataUri,
                  mimeType: cleanMime,
                  languageHint: langHint,
                }),
                signal: controller.signal,
              }).finally(() => window.clearTimeout(timer));
              if (tRes.ok) {
                const tData = await tRes.json();
                if (tData?.success && typeof tData.transcript === 'string' && tData.transcript.trim()) {
                  resolvedTranscript = tData.transcript.trim();
                  onTranscript?.(resolvedTranscript, tData);
                } else if (resolvedTranscript) {
                  onTranscript?.(resolvedTranscript);
                }
              } else if (resolvedTranscript) {
                onTranscript?.(resolvedTranscript);
              }
            } catch {
              if (resolvedTranscript) {
                onTranscript?.(resolvedTranscript);
              }
            }
          }

          onVoiceSend({
            audioBlob: blob,
            audioUrl: durableDataUri,
            audioBase64: durableDataUri,
            mimeType: cleanMime,
            durationSec: finalDurationSec,
            waveform,
            liveTranscript: resolvedTranscript,
          });
        } catch {
          setMicError('Could not prepare voice note. Please try again.');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(180);
      startLiveSpeechPreview();

      if (pendingActionBeforeReadyRef.current === 'send') {
        window.setTimeout(() => {
          finishAndSendRecording();
        }, 250);
      }
      pendingActionBeforeReadyRef.current = 'none';
    } catch (err: any) {
      isRecordingRef.current = false;
      isLockedRef.current = false;
      setIsRecording(false);
      setIsLocked(false);
      resetGestureState();
      stopAudioEngineVisuals();
      releaseStream();
      const errName = String(err?.name || '');
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setMicError('No microphone detected on this device.');
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        setMicError('Microphone is currently in use by another app.');
      } else {
        setMicError('Microphone permission denied. Please allow mic access in your browser.');
      }
    }
  }, [
    autoTranscribe,
    finishAndSendRecording,
    onTranscript,
    onVoiceSend,
    releaseStream,
    resetGestureState,
    speechLangCode,
    startLiveSpeechPreview,
    stopAudioEngineVisuals,
    triggerDiscardFeedback,
  ]);

  const handleMicPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || busy) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    try {
      navigator.vibrate?.(15);
    } catch {
      // ignore
    }

    activePointerIdRef.current = e.pointerId;
    pointerDownAtRef.current = Date.now();
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    maxDragDistRef.current = 0;
    isPointerStillDownRef.current = true;
    pendingActionBeforeReadyRef.current = 'none';
    setDragX(0);
    setDragY(0);

    void startRecordingSession();
  };

  const handleMicPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (isLockedRef.current) return;

    const dx = Math.min(0, e.clientX - pointerStartRef.current.x);
    const dy = Math.min(0, e.clientY - pointerStartRef.current.y);
    maxDragDistRef.current = Math.max(maxDragDistRef.current, Math.hypot(dx, dy));

    // Decide dominant gesture axis cleanly
    if (Math.abs(dy) > Math.abs(dx) + 8) {
      setDragX(0);
      setDragY(Math.max(-96, dy));
    } else {
      setDragY(0);
      setDragX(Math.max(-130, dx));
    }

    // Slide Left -> Immediate Cancel
    if (dx <= SLIDE_CANCEL_THRESHOLD_PX) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      if (isRecordingRef.current) {
        cancelRecording();
      } else {
        pendingActionBeforeReadyRef.current = 'cancel';
      }
      return;
    }

    // Slide Up -> Lock Hands-Free Mode
    if (dy <= SLIDE_LOCK_THRESHOLD_PX) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      try {
        navigator.vibrate?.(20);
      } catch {
        // ignore
      }
      activePointerIdRef.current = null;
      isPointerStillDownRef.current = false;
      setDragX(0);
      setDragY(0);

      if (isRecordingRef.current) {
        isLockedRef.current = true;
        setIsLocked(true);
      } else {
        pendingActionBeforeReadyRef.current = 'lock';
      }
    }
  };

  const handleMicPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    isPointerStillDownRef.current = false;
    activePointerIdRef.current = null;
    setDragX(0);
    setDragY(0);

    if (isLockedRef.current) return;

    const heldMs = Date.now() - pointerDownAtRef.current;
    // Quick tap (< 280ms with minimal drag) seamlessly enters Hands-Free Locked Mode
    // so both mouse clickers and mobile hold-to-record users get effortless recording!
    if (heldMs < QUICK_TAP_LOCK_MS && maxDragDistRef.current < 14) {
      if (isRecordingRef.current) {
        isLockedRef.current = true;
        setIsLocked(true);
      } else {
        pendingActionBeforeReadyRef.current = 'lock';
      }
      return;
    }

    if (isRecordingRef.current) {
      finishAndSendRecording();
    } else {
      pendingActionBeforeReadyRef.current = 'send';
    }
  };

  const handleMicPointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    isPointerStillDownRef.current = false;
    activePointerIdRef.current = null;
    setDragX(0);
    setDragY(0);
    if (isRecordingRef.current && !isLockedRef.current) {
      cancelRecording();
    }
  };

  const handleSendTextClick = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled || busy) return;
    onSendText?.(trimmed);
  };

  const cancelProgress = Math.min(1, Math.abs(dragX) / Math.abs(SLIDE_CANCEL_THRESHOLD_PX));
  const lockProgress = Math.min(1, Math.abs(dragY) / Math.abs(SLIDE_LOCK_THRESHOLD_PX));

  // Locked Hands-Free Recording Toolbar (shared by chatbar & standalone modes)
  if (isRecording && isLocked) {
    return (
      <div className={`w-full space-y-1.5 ${className}`}>
        <div className="w-full rounded-2xl bg-[#31372B] text-[#FAF7EE] shadow-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
          {/* Delete / Discard */}
          <button
            type="button"
            onClick={cancelRecording}
            aria-label="Discard voice recording"
            className="w-10 h-10 rounded-full bg-[#FAF7EE]/10 hover:bg-[#F95C4B]/25 text-[#FAF7EE] hover:text-[#F95C4B] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          {/* Timer + Live Frequency Waveform */}
          <div className="flex-1 min-w-0 flex items-center gap-3">
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`w-2.5 h-2.5 rounded-full bg-[#F95C4B] ${
                  isPaused ? 'opacity-40' : 'animate-pulse'
                }`}
              />
              <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums">
                {formatVoiceDuration(durationSec)}
              </span>
            </div>

            <div className="flex-1 flex items-center justify-center gap-[3px] h-7 overflow-hidden" aria-hidden="true">
              {liveBars.map((bar, idx) => (
                <span
                  key={idx}
                  className="w-[3px] rounded-full bg-[#F95C4B] transition-transform duration-75 origin-center"
                  style={{
                    height: '24px',
                    transform: `scaleY(${(isPaused ? 0.2 : bar).toFixed(2)})`,
                    opacity: isPaused ? 0.45 : 0.92,
                  }}
                />
              ))}
            </div>
          </div>

          {/* Pause / Resume */}
          <button
            type="button"
            onClick={togglePauseRecording}
            aria-label={isPaused ? 'Resume recording' : 'Pause recording'}
            className="w-10 h-10 rounded-full bg-[#FAF7EE]/12 hover:bg-[#FAF7EE]/20 text-[#FAF7EE] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            {isPaused ? (
              <Play className="w-4 h-4 translate-x-[1px] text-[#F95C4B]" />
            ) : (
              <Pause className="w-4 h-4 text-[#F95C4B]" />
            )}
          </button>

          {/* Send Voice Note */}
          <button
            type="button"
            onClick={finishAndSendRecording}
            aria-label="Send voice note"
            className="w-11 h-11 rounded-full bg-[#F95C4B] hover:bg-[#E04C3C] text-[#FAF7EE] shadow-md flex items-center justify-center transition-transform active:scale-95 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4 translate-x-[1px]" />
          </button>
        </div>

        {liveTranscript && (
          <p className="px-3 text-[11px] text-[#5C6355] truncate">
            {liveTranscript}
          </p>
        )}
      </div>
    );
  }

  // Standalone Mode (for UnifiedVoiceModal)
  if (mode === 'standalone') {
    return (
      <div className={`w-full flex flex-col items-center gap-3 select-none ${className}`}>
        <div className="relative w-full flex items-center justify-center min-h-[118px]">
          {/* Floating Lock Pill above the Mic Orb while holding */}
          {isRecording && !isLocked && (
            <div
              className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 px-3 py-1.5 rounded-full bg-[#31372B]/90 backdrop-blur-xl text-[#FAF7EE] shadow-lg transition-transform duration-100"
              style={{
                transform: `translate(-50%, ${Math.round(dragY * 0.35)}px) scale(${(1 + lockProgress * 0.14).toFixed(2)})`,
              }}
            >
              <Lock className={`w-3.5 h-3.5 ${lockProgress > 0.6 ? 'text-[#F95C4B]' : 'text-[#FAF7EE]'}`} />
              <ChevronUp className="w-3 h-3 text-[#FAF7EE]/70 animate-bounce" />
            </div>
          )}

          {/* Live Recording Pill while holding */}
          {isRecording && !isLocked ? (
            <div className="w-full rounded-2xl bg-[#31372B] text-[#FAF7EE] px-4 py-3 flex items-center justify-between gap-3 shadow-lg">
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F95C4B] animate-pulse" />
                <span className="font-mono text-sm font-semibold tabular-nums">
                  {formatVoiceDuration(durationSec)}
                </span>
              </div>

              <div
                className="flex items-center gap-1 text-xs font-medium text-[#FAF7EE]/80 transition-opacity"
                style={{
                  transform: `translateX(${Math.round(dragX * 0.45)}px)`,
                  opacity: Math.max(0.25, 1 - cancelProgress * 0.7),
                }}
              >
                <ChevronLeft className="w-4 h-4 text-[#F95C4B] animate-pulse" />
                <span>{cancelProgress > 0.65 ? 'Release to cancel' : 'Slide to cancel'}</span>
              </div>

              <button
                type="button"
                onPointerDown={handleMicPointerDown}
                onPointerMove={handleMicPointerMove}
                onPointerUp={handleMicPointerUp}
                onPointerCancel={handleMicPointerCancel}
                onContextMenu={(e) => e.preventDefault()}
                aria-label="Recording voice note"
                style={{
                  transform: `translate(${Math.round(dragX)}px, ${Math.round(dragY * 0.5)}px) scale(1.16)`,
                }}
                className="w-12 h-12 rounded-full bg-[#F95C4B] text-[#FAF7EE] shadow-[0_0_0_6px_rgba(249,92,75,0.28),0_12px_28px_rgba(249,92,75,0.45)] flex items-center justify-center touch-none cursor-grabbing shrink-0"
              >
                <Mic className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                disabled={disabled || busy}
                onPointerDown={handleMicPointerDown}
                onPointerMove={handleMicPointerMove}
                onPointerUp={handleMicPointerUp}
                onPointerCancel={handleMicPointerCancel}
                onContextMenu={(e) => e.preventDefault()}
                aria-label={standaloneLabel}
                className="w-20 h-20 rounded-full bg-[#F95C4B] hover:bg-[#E04C3C] text-[#FAF7EE] shadow-[0_0_0_6px_rgba(249,92,75,0.16),0_14px_30px_-8px_rgba(249,92,75,0.55)] flex items-center justify-center touch-none cursor-pointer transition-transform active:scale-95 disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-8 h-8 animate-spin" /> : <Mic className="w-8 h-8" />}
              </button>
              <div className="text-center">
                <p className="text-sm font-semibold text-[#31372B]">{standaloneLabel}</p>
                <p className="text-xs text-[#5C6355] mt-0.5">{standaloneHint}</p>
              </div>
            </div>
          )}
        </div>

        {discardNotice && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#31372B]/8 text-xs font-medium text-[#31372B]">
            <Trash2 className="w-3.5 h-3.5 text-[#F95C4B]" />
            <span>Voice recording cancelled</span>
          </div>
        )}

        {micError && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F95C4B]/10 backdrop-blur-xl text-xs text-[#31372B]">
            <AlertCircle className="w-3.5 h-3.5 text-[#F95C4B] shrink-0" />
            <span>{micError}</span>
          </div>
        )}
      </div>
    );
  }

  // Default Mode: WhatsApp Chatbar (Text Input + Morphing Coral Mic / Send Orb + Hold-to-Record Overlay)
  return (
    <div className={`relative w-full ${className}`}>
      {/* Discard or Mic Error Micro-Feedback */}
      {(discardNotice || micError) && (
        <div className="mb-2 flex items-center justify-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#31372B] text-[#FAF7EE] text-xs font-medium shadow-md">
            {discardNotice ? (
              <>
                <Trash2 className="w-3.5 h-3.5 text-[#F95C4B]" />
                <span>Recording cancelled</span>
              </>
            ) : (
              <>
                <AlertCircle className="w-3.5 h-3.5 text-[#F95C4B]" />
                <span>{micError}</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Floating Upward Lock Pill above Right Mic Orb while Holding */}
      {isRecording && !isLocked && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 right-1 z-30 flex flex-col items-center gap-1 px-2.5 py-2 rounded-full bg-[#31372B]/92 backdrop-blur-xl text-[#FAF7EE] shadow-xl transition-transform duration-75"
          style={{
            transform: `translateY(${Math.round(dragY * 0.4)}px) scale(${(1 + lockProgress * 0.14).toFixed(2)})`,
          }}
        >
          <Lock
            className={`w-4 h-4 transition-colors ${
              lockProgress > 0.55 ? 'text-[#F95C4B]' : 'text-[#FAF7EE]'
            }`}
          />
          <ChevronUp className="w-3.5 h-3.5 text-[#FAF7EE]/75 animate-bounce" />
        </div>
      )}

      <div className="relative flex items-end gap-2.5">
        {/* Left Input Pill OR Live Recording Pill */}
        {isRecording && !isLocked ? (
          <div className="flex-1 min-h-[48px] rounded-full bg-[#FAF7EE]/85 backdrop-blur-2xl shadow-[0_10px_28px_-10px_rgba(249,92,75,0.25),inset_0_1px_0_rgba(255,255,255,0.8)] px-4 py-2.5 flex items-center justify-between gap-3 overflow-hidden select-none">
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F95C4B] animate-pulse" />
              <span className="font-mono text-sm font-bold text-[#31372B] tabular-nums">
                {formatVoiceDuration(durationSec)}
              </span>
            </div>

            <div
              className="flex items-center gap-1 text-xs font-medium text-[#5C6355] truncate transition-opacity"
              style={{
                transform: `translateX(${Math.round(dragX * 0.5)}px)`,
                opacity: Math.max(0.2, 1 - cancelProgress * 0.75),
              }}
            >
              <ChevronLeft className="w-4 h-4 text-[#F95C4B] shrink-0 animate-pulse" />
              <span className="truncate">
                {cancelProgress > 0.65 ? 'Release to cancel' : 'Slide to cancel'}
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-[2px] h-5 shrink-0" aria-hidden="true">
              {liveBars.slice(0, 8).map((bar, i) => (
                <span
                  key={i}
                  className="w-[2.5px] rounded-full bg-[#F95C4B]/80 transition-transform duration-75"
                  style={{ height: '18px', transform: `scaleY(${bar.toFixed(2)})` }}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-[48px] rounded-[24px] bg-[#FAF7EE]/80 backdrop-blur-2xl focus-within:ring-2 focus-within:ring-[#F95C4B]/20 px-3.5 py-2 flex items-center gap-2 shadow-[0_8px_24px_-10px_rgba(49,55,43,0.14),inset_0_1px_0_rgba(255,255,255,0.85)] transition-all">
            {leftAccessory && <div className="shrink-0 flex items-center">{leftAccessory}</div>}
            <textarea
              ref={textareaRef}
              rows={1}
              value={value}
              disabled={disabled || busy}
              onChange={(e) => onChange?.(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendTextClick();
                }
              }}
              placeholder={placeholder}
              maxLength={3500}
              className="flex-1 bg-transparent outline-none resize-none text-sm text-[#31372B] placeholder:text-[#5C6355]/65 leading-6 max-h-28 py-0.5 select-text"
            />
          </div>
        )}

        {/* Right Morphing Circular Action Orb: Mic (Hold-to-Record) <-> Send Arrow */}
        {hasText && !isRecording ? (
          <button
            type="button"
            disabled={disabled || busy}
            onClick={handleSendTextClick}
            aria-label="Send message"
            className="w-12 h-12 rounded-full bg-[#F95C4B] hover:bg-[#E04C3C] text-[#FAF7EE] shadow-[0_8px_22px_-6px_rgba(249,92,75,0.6)] flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer shrink-0 disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5 translate-x-[1px]" />
            )}
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled || busy}
            onPointerDown={handleMicPointerDown}
            onPointerMove={handleMicPointerMove}
            onPointerUp={handleMicPointerUp}
            onPointerCancel={handleMicPointerCancel}
            onContextMenu={(e) => e.preventDefault()}
            aria-label={isRecording ? 'Recording voice note' : 'Hold to record voice note or tap to lock'}
            style={
              isRecording
                ? {
                    transform: `translate(${Math.round(dragX * 0.7)}px, ${Math.round(dragY * 0.45)}px) scale(1.18)`,
                  }
                : undefined
            }
            className={`w-12 h-12 rounded-full text-[#FAF7EE] flex items-center justify-center touch-none select-none shrink-0 transition-shadow disabled:opacity-50 ${
              isRecording
                ? 'bg-[#F95C4B] shadow-[0_0_0_6px_rgba(249,92,75,0.28),0_16px_32px_rgba(249,92,75,0.48)] cursor-grabbing z-30'
                : 'bg-[#F95C4B] hover:bg-[#E04C3C] shadow-[0_8px_22px_-6px_rgba(249,92,75,0.55)] active:scale-95 cursor-pointer'
            }`}
          >
            {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Mic className="w-5 h-5" />}
          </button>
        )}
      </div>
    </div>
  );
};

export interface VoiceNoteStreamingState {
  isPlaying: boolean;
  isLoading: boolean;
  progress: number; // 0..1
  currentTimeSec: number;
  durationSec: number;
  playbackRate: 1 | 1.25;
  onTogglePlay: () => void;
  onToggleSpeed: () => void;
}

export interface VoiceNoteBubbleProps {
  messageId?: string;
  audioUrl?: string;
  audioBase64?: string;
  mimeType?: string;
  durationSec?: number;
  waveform?: number[];
  variant: 'user' | 'companion';
  isGenerating?: boolean;
  onRequestAudio?: () => void;
  label?: string;
  streamingState?: VoiceNoteStreamingState;
}

export const VoiceNoteBubble: React.FC<VoiceNoteBubbleProps> = ({
  messageId,
  audioUrl,
  audioBase64,
  mimeType = 'audio/webm',
  durationSec = 0,
  waveform,
  variant,
  isGenerating = false,
  onRequestAudio,
  label,
  streamingState,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [resolvedDuration, setResolvedDuration] = useState(durationSec);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25>(1);
  const [dbHydratedUri, setDbHydratedUri] = useState<string>('');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!messageId || streamingState) return;
    let active = true;
    void getRecordedVoiceNote(messageId).then((rec) => {
      if (!active || !rec?.audioBase64) return;
      const freshUri = toFreshAudioDataUri(rec.audioBase64, rec.mimeType || mimeType);
      if (freshUri) {
        setDbHydratedUri(freshUri);
        if (rec.durationSec > 0 && resolvedDuration === 0) {
          setResolvedDuration(rec.durationSec);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [messageId, mimeType, resolvedDuration, streamingState]);

  const src = useMemo(() => {
    if (audioBase64) {
      return toFreshAudioDataUri(audioBase64, mimeType);
    }
    if (audioUrl && !audioUrl.startsWith('blob:')) {
      return audioUrl;
    }
    if (dbHydratedUri) {
      return dbHydratedUri;
    }
    if (audioUrl) {
      return audioUrl;
    }
    return '';
  }, [audioUrl, audioBase64, dbHydratedUri, mimeType]);

  const bars = useMemo(
    () =>
      waveform && waveform.length > 0
        ? downsampleWaveform(waveform, PLAYBACK_BAR_COUNT)
        : downsampleWaveform([], PLAYBACK_BAR_COUNT),
    [waveform]
  );

  useEffect(() => {
    setResolvedDuration(durationSec);
  }, [durationSec]);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // Preload metadata when src arrives so accurate 0:14 duration displays even before hitting Play
  useEffect(() => {
    if (!src || streamingState) return;
    const probe = new Audio(src);
    probe.preload = 'metadata';
    const handleMeta = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setResolvedDuration(probe.duration);
      }
    };
    probe.addEventListener('loadedmetadata', handleMeta);
    return () => {
      probe.removeEventListener('loadedmetadata', handleMeta);
      probe.src = '';
    };
  }, [src, streamingState]);

  useEffect(() => {
    return () => {
      stopRaf();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [stopRaf]);

  const ensureAudio = useCallback(() => {
    if (!src) return null;
    if (!audioRef.current || audioRef.current.src !== src) {
      stopRaf();
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(src);
      audio.preload = 'metadata';
      audio.playbackRate = playbackRate;
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setResolvedDuration(audio.duration);
        }
      };
      audio.ontimeupdate = () => {
        setCurrentTime(audio.currentTime);
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setResolvedDuration(audio.duration);
        }
      };
      audio.onended = () => {
        stopRaf();
        setIsPlaying(false);
        setCurrentTime(0);
      };
      audio.onerror = () => {
        stopRaf();
        setIsPlaying(false);
      };
      audioRef.current = audio;
    }
    return audioRef.current;
  }, [playbackRate, src, stopRaf]);

  const startSmoothProgressLoop = useCallback(() => {
    stopRaf();
    const tick = () => {
      const audio = audioRef.current;
      if (!audio || audio.paused || audio.ended) return;
      setCurrentTime(audio.currentTime);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setResolvedDuration(audio.duration);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [stopRaf]);

  const handleTogglePlay = async () => {
    if (streamingState) {
      streamingState.onTogglePlay();
      return;
    }
    if (!src) {
      onRequestAudio?.();
      return;
    }
    const audio = ensureAudio();
    if (!audio) return;
    audio.playbackRate = playbackRate;
    if (isPlaying) {
      audio.pause();
      stopRaf();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
        startSmoothProgressLoop();
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleToggleSpeed = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (streamingState) {
      streamingState.onToggleSpeed();
      return;
    }
    const nextRate: 1 | 1.25 = playbackRate === 1 ? 1.25 : 1;
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const handleSeekBar = (index: number) => {
    if (streamingState) return;
    const audio = ensureAudio();
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const ratio = index / bars.length;
    audio.currentTime = ratio * audio.duration;
    setCurrentTime(audio.currentTime);
  };

  const effectiveIsPlaying = streamingState ? streamingState.isPlaying : isPlaying;
  const effectiveIsLoading = streamingState ? streamingState.isLoading : isGenerating;
  const effectiveSpeed: 1 | 1.25 = streamingState ? streamingState.playbackRate : playbackRate;
  const effectiveCurrentTime = streamingState ? streamingState.currentTimeSec : currentTime;
  const totalDur = streamingState
    ? streamingState.durationSec
    : Math.max(
        resolvedDuration,
        audioRef.current?.duration && Number.isFinite(audioRef.current.duration)
          ? audioRef.current.duration
          : 0
      );
  const progressRatio = streamingState
    ? Math.max(0, Math.min(1, streamingState.progress))
    : totalDur > 0
      ? Math.min(1, effectiveCurrentTime / totalDur)
      : 0;

  const isUser = variant === 'user';
  const hasPlayableSource = Boolean(streamingState || src);
  const activeHeadIndex = effectiveIsPlaying
    ? Math.min(bars.length - 1, Math.floor(progressRatio * bars.length))
    : -1;

  return (
    <div className="flex items-center gap-2.5 min-w-[225px] max-w-[310px] py-0.5 select-none">
      <button
        type="button"
        disabled={effectiveIsLoading}
        onClick={handleTogglePlay}
        aria-label={effectiveIsPlaying ? 'Pause voice note' : 'Play voice note'}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer disabled:opacity-65 shadow-xs ${
          isUser
            ? 'bg-[#F95C4B] text-[#FAF7EE]'
            : effectiveIsPlaying
              ? 'bg-[#F95C4B] text-[#FAF7EE]'
              : 'bg-[#31372B] text-[#FAF7EE] hover:bg-[#F95C4B]'
        }`}
      >
        {effectiveIsLoading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : effectiveIsPlaying ? (
          <Pause className="w-4 h-4" />
        ) : hasPlayableSource ? (
          <Play className="w-4 h-4 translate-x-[1px]" />
        ) : (
          <Volume2 className="w-4 h-4" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-[2.5px] h-7">
          {bars.map((amp, i) => {
            const barRatio = (i + 0.5) / bars.length;
            const played = barRatio <= progressRatio && (effectiveIsPlaying || effectiveCurrentTime > 0);
            const isPlayhead = i === activeHeadIndex;
            const animatedAmp = isPlayhead ? Math.min(1, amp * 1.22 + 0.12) : amp;
            return (
              <button
                key={i}
                type="button"
                onClick={() => handleSeekBar(i)}
                aria-label={`Seek voice note to ${Math.round((i / bars.length) * 100)}%`}
                className={`flex-1 h-full flex items-center justify-center group ${
                  streamingState ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <span
                  className={`w-[2.5px] rounded-full transition-all duration-100 ${
                    isPlayhead
                      ? 'bg-[#F95C4B] scale-y-110'
                      : played
                        ? 'bg-[#F95C4B]'
                        : isUser
                          ? 'bg-[#FAF7EE]/42 group-hover:bg-[#FAF7EE]/75'
                          : 'bg-[#31372B]/26 group-hover:bg-[#31372B]/55'
                  }`}
                  style={{ height: `${Math.max(22, Math.round(animatedAmp * 100))}%` }}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
          <span className={isUser ? 'text-[#FAF7EE]/80' : 'text-[#5C6355]'}>
            {effectiveIsPlaying || effectiveCurrentTime > 0
              ? `${formatVoiceDuration(effectiveCurrentTime)}${totalDur > 0 ? ` / ${formatVoiceDuration(totalDur)}` : ''}`
              : totalDur > 0
                ? formatVoiceDuration(totalDur)
                : label || 'Voice note'}
          </span>

          <div className="flex items-center gap-1.5">
            {effectiveIsLoading && (
              <span className={isUser ? 'text-[#FAF7EE]/70 font-sans' : 'text-[#F95C4B] font-sans font-medium'}>
                Speaking…
              </span>
            )}
            <button
              type="button"
              onClick={handleToggleSpeed}
              aria-label={`Change playback speed, currently ${effectiveSpeed}x`}
              className={`px-1.5 py-[1px] rounded-full text-[9px] font-mono font-bold transition-colors cursor-pointer ${
                effectiveSpeed === 1.25
                  ? 'bg-[#F95C4B] text-[#FAF7EE]'
                  : isUser
                    ? 'bg-[#FAF7EE]/18 hover:bg-[#FAF7EE]/30 text-[#FAF7EE]'
                    : 'bg-[#31372B]/10 hover:bg-[#31372B]/18 text-[#31372B]'
              }`}
            >
              {effectiveSpeed}x
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WhatsAppVoiceRecorder;
