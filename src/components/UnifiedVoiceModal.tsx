import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  X, 
  Mic, 
  Square, 
  RotateCcw, 
  Volume2, 
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Globe,
  Trash2,
  Play,
  Pause,
  ArrowRight,
  Sparkles,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import { MarketplaceService } from '../services/marketplaceService';
import { VoiceTranscriptionResult } from '../types';
import {
  WhatsAppVoiceRecorder,
  type WhatsAppVoiceRecordingPayload,
} from './WhatsAppVoiceRecorder';

export interface UnifiedVoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  purposeBadge?: string;
  placeholderText?: string;
  actionButtonLabel?: string;
  initialLanguage?: 'auto' | 'en' | 'si' | 'ta' | 'mixed';
  onConfirm: (
    confirmedTranscript: string, 
    transcriptionResult: VoiceTranscriptionResult
  ) => void | Promise<void>;
}

type ModalStage = 'idle' | 'recording' | 'transcribing' | 'review';

export const UnifiedVoiceModal: React.FC<UnifiedVoiceModalProps> = ({
  isOpen,
  onClose,
  title = 'Voice Input & Multilingual Recognition',
  subtitle = 'Automatic language detection for Sinhala, Tamil, English & mixed speech',
  purposeBadge = 'Gemini Multilingual Audio Engine',
  placeholderText = 'Recognized words will appear here. You can freely review, edit, or adjust before confirming.',
  actionButtonLabel = 'Use This Transcript',
  initialLanguage = 'auto',
  onConfirm
}) => {
  const [stage, setStage] = useState<ModalStage>('idle');
  const [selectedLanguage, setSelectedLanguage] = useState<'auto' | 'en' | 'si' | 'ta' | 'mixed'>(initialLanguage);
  
  // Audio state
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  
  // Transcription & Edit state
  const [transcription, setTranscription] = useState<VoiceTranscriptionResult | null>(null);
  const [editableTranscript, setEditableTranscript] = useState('');
  const [liveTranscriptPreview, setLiveTranscriptPreview] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<any>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<any>(null);
  const liveSpeechTranscriptRef = useRef<string>('');

  const stopSpeechRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch (_e) {}
      recognitionRef.current = null;
    }
  }, []);

  // Clean up resources on unmount or close
  const cleanupAudio = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    stopSpeechRecognition();
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => {
        try {
          track.stop();
        } catch (_e) {}
      });
      mediaStreamRef.current = null;
    }
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
  }, [audioUrl, stopSpeechRecognition]);

  useEffect(() => {
    return () => {
      cleanupAudio();
    };
  }, [cleanupAudio]);

  // Handle keyboard ESC to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCloseModal = () => {
    if (stage === 'recording') {
      stopRecordingStream();
    }
    cleanupAudio();
    setStage('idle');
    setAudioBlob(null);
    setTranscription(null);
    setEditableTranscript('');
    setError(null);
    setIsSubmitting(false);
    onClose();
  };

  const stopRecordingStream = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    stopSpeechRecognition();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch (_e) {}
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => {
        try {
          track.stop();
        } catch (_e) {}
      });
      mediaStreamRef.current = null;
    }
  };

  const startBrowserSpeechRecognition = () => {
    try {
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRec) return;

      const recognition = new SpeechRec();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang =
        selectedLanguage === 'si'
          ? 'si-LK'
          : selectedLanguage === 'ta'
            ? 'ta-LK'
            : 'en-US';

      recognition.onresult = (event: any) => {
        let finalSeg = '';
        let interimSeg = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = event.results[i]?.[0]?.transcript || '';
          if (event.results[i]?.isFinal) {
            finalSeg += piece + ' ';
          } else {
            interimSeg += piece + ' ';
          }
        }
        const combined = `${finalSeg}${interimSeg}`.trim();
        if (combined) {
          liveSpeechTranscriptRef.current = combined;
          setLiveTranscriptPreview(combined);
        }
      };

      recognition.onerror = () => {
        // Silent — MediaRecorder + Gemini transcription remains primary
      };

      recognition.start();
      recognitionRef.current = recognition;
    } catch {
      // Ignore if SpeechRecognition cannot initialize in iframe
    }
  };

  /**
   * 1. Start Voice Recording
   * Only requested upon explicit user click
   */
  const handleStartRecording = async () => {
    setError(null);
    setRecordingSeconds(0);
    setAudioBlob(null);
    setTranscription(null);
    setEditableTranscript('');
    setLiveTranscriptPreview('');
    liveSpeechTranscriptRef.current = '';
    audioChunksRef.current = [];

    // Verify browser media devices support
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Microphone audio recording is not supported in this browser. You can enter your text directly below.');
      setStage('review');
      return;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      setError('Microphone access requires HTTPS. You can type your text directly below.');
      setStage('review');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        } 
      });
      mediaStreamRef.current = stream;
      startBrowserSpeechRecognition();

      // Select supported audio MIME type
      const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/wav'];
      let selectedMime = '';
      if (typeof MediaRecorder !== 'undefined') {
        for (const mime of mimeTypes) {
          if (MediaRecorder.isTypeSupported(mime)) {
            selectedMime = mime;
            break;
          }
        }
      }

      const recorder = selectedMime 
        ? new MediaRecorder(stream, { mimeType: selectedMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const liveFallback = liveSpeechTranscriptRef.current.trim();
        if (audioChunksRef.current.length === 0) {
          if (liveFallback) {
            setEditableTranscript(liveFallback);
            setStage('review');
            return;
          }
          setError('No audio data was captured. Speak clearly or type your text below.');
          setStage('review');
          return;
        }

        const blobType = selectedMime || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: blobType });
        setAudioBlob(blob);
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);

        // Transition to transcribing
        await handleTranscribeBlob(blob);
      };

      recorder.start(250);
      setStage('recording');

      // Start elapsed timer
      timerIntervalRef.current = setInterval(() => {
        setRecordingSeconds(prev => {
          if (prev >= 60) {
            handleStopRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);

    } catch (err: any) {
      const msg = err.message || '';
      const name = err.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || msg.includes('denied') || msg.includes('Permission')) {
        setError('Microphone permission was denied. Allow microphone access in your browser or enter text below.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('No microphone detected. You can enter your text directly below.');
      } else {
        setError(`Unable to access microphone: ${msg || 'Device permission issue'}. You can type text below.`);
      }
      setStage('idle');
    }
  };

  /**
   * 2. Stop Recording
   */
  const handleStopRecording = () => {
    stopRecordingStream();
  };

  /**
   * 3. Cancel Recording
   */
  const handleCancelRecording = () => {
    stopRecordingStream();
    cleanupAudio();
    setStage('idle');
    setRecordingSeconds(0);
    setLiveTranscriptPreview('');
    liveSpeechTranscriptRef.current = '';
    setError(null);
  };

  /**
   * 4. Transcribe recorded audio with Gemini (Pure Automatic Language Detection + Web Speech fallback)
   */
  const handleTranscribeBlob = async (blob: Blob, overrideLanguage?: string) => {
    setStage('transcribing');
    setError(null);

    const liveFallback = liveSpeechTranscriptRef.current.trim();
    try {
      const langHint = overrideLanguage || (selectedLanguage === 'auto' ? undefined : selectedLanguage);
      const result = await MarketplaceService.transcribeAudio(blob, langHint);
      const finalTranscript = (result.transcript || liveFallback).trim();

      setTranscription(result);
      setEditableTranscript(finalTranscript);
      setStage('review');
    } catch (err: any) {
      console.warn('Transcription error:', err);
      if (liveFallback) {
        setTranscription({
          success: true,
          transcript: liveFallback,
          detectedLanguage: selectedLanguage === 'auto' ? 'en' : selectedLanguage,
          languageName: selectedLanguage === 'si' ? 'Sinhala (සිංහල)' : selectedLanguage === 'ta' ? 'Tamil (தமிழ்)' : 'Browser Speech Recognition',
          translatedEnglish: liveFallback,
          confidence: 0.78,
          costTier: 'browser-speech-fallback'
        });
        setEditableTranscript(liveFallback);
        setError(null);
      } else {
        setError(err.message || 'Speech transcription could not be completed. You can edit or type your text below.');
      }
      setStage('review');
    }
  };

  /**
   * 4b. Receive audio captured via WhatsApp-style Hold-to-Record / Slide-to-Lock recorder
   */
  const handleWhatsAppVoiceCaptured = async (payload: WhatsAppVoiceRecordingPayload) => {
    cleanupAudio();
    setAudioBlob(payload.audioBlob);
    setAudioUrl(payload.audioUrl);
    liveSpeechTranscriptRef.current = payload.liveTranscript || '';
    setLiveTranscriptPreview(payload.liveTranscript || '');
    await handleTranscribeBlob(payload.audioBlob);
  };

  /**
   * Manual language correction retry
   */
  const handleLanguageCorrectionRetry = async (newLang: 'auto' | 'en' | 'si' | 'ta' | 'mixed') => {
    setSelectedLanguage(newLang);
    if (audioBlob) {
      await handleTranscribeBlob(audioBlob, newLang === 'auto' ? undefined : newLang);
    } else {
      handleStartRecording();
    }
  };

  /**
   * Audio replay toggler
   */
  const togglePlayAudio = () => {
    if (!audioPlayerRef.current || !audioUrl) return;
    if (isPlayingAudio) {
      audioPlayerRef.current.pause();
      setIsPlayingAudio(false);
    } else {
      audioPlayerRef.current.play().then(() => {
        setIsPlayingAudio(true);
      }).catch(() => {
        setIsPlayingAudio(false);
      });
    }
  };

  /**
   * 5. User Confirm & Handoff to parent workflow
   */
  const handleConfirmTranscript = async () => {
    const text = editableTranscript.trim();
    if (!text) {
      setError('Please review or enter speech transcript before continuing.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const fallbackResult: VoiceTranscriptionResult = transcription || {
        success: true,
        transcript: text,
        detectedLanguage: selectedLanguage === 'auto' ? 'en' : selectedLanguage,
        languageName: selectedLanguage === 'si' ? 'Sinhala (සිංහල)' : selectedLanguage === 'ta' ? 'Tamil (தமிழ்)' : selectedLanguage === 'mixed' ? 'Mixed' : 'English',
        translatedEnglish: text,
        costTier: 'user_edited'
      };

      // Ensure updated user edits are reflected in the payload
      const updatedResult: VoiceTranscriptionResult = {
        ...fallbackResult,
        transcript: text
      };

      await onConfirm(text, updatedResult);
      handleCloseModal();
    } catch (err: any) {
      setError(err.message || 'Error passing voice transcription to workflow.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const confidenceScore = transcription?.confidence != null ? Math.round(transcription.confidence * 100) : null;
  const isLowConfidence = Boolean(transcription?.isLowConfidence || (confidenceScore != null && confidenceScore < 75));

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unified-voice-title"
    >
      <div className="findora-glass-elevated rounded-3xl max-w-xl w-full p-5 sm:p-7 relative text-[#31372B] my-8 animate-in fade-in zoom-in-95">

        <div className="flex items-start justify-between mb-4 pb-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 glass-surface text-[#C93B2B] rounded-2xl flex items-center justify-center shrink-0">
              <Volume2 className="w-5 h-5" />
            </div>
            <div>
              <h2 id="unified-voice-title" className="font-editorial text-lg sm:text-xl font-bold text-[#31372B] tracking-tight">
                {title}
              </h2>
              <p className="text-xs text-[#5C6355] mt-0.5">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            onClick={handleCloseModal}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#5C6355] hover:text-[#31372B] hover:bg-[#31372B]/8 rounded-xl transition-colors cursor-pointer"
            aria-label="Close voice modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3.5 mb-4 bg-red-500/10 backdrop-blur-xl text-red-900 rounded-2xl text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="grow">
              <span className="font-semibold">Voice Notice:</span> {error}
            </div>
          </div>
        )}

        {audioUrl && (
          <audio
            ref={audioPlayerRef}
            src={audioUrl}
            onEnded={() => setIsPlayingAudio(false)}
            className="hidden"
          />
        )}

        {stage === 'idle' && (
          <div className="space-y-4">
            <div className="p-4 glass-surface rounded-2xl text-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#31372B] flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#C93B2B]" />
                  Automatic Language Detection
                </span>
              </div>
              <p className="text-xs text-[#5C6355] leading-relaxed">
                Speak naturally in Sinhala, Tamil, English, or mixed colloquial speech.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#5C6355] mr-1">Language:</span>
                {[
                  { id: 'auto', label: 'Auto' },
                  { id: 'en', label: 'English' },
                  { id: 'si', label: 'සිංහල' },
                  { id: 'ta', label: 'தமிழ்' }
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedLanguage(item.id as any)}
                    className={`px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      selectedLanguage === item.id
                        ? 'findora-btn-obsidian text-[#FAF7EE]'
                        : 'glass-btn-secondary'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col items-center justify-center py-6 px-4 glass-surface rounded-2xl text-center space-y-3">
              <WhatsAppVoiceRecorder
                mode="standalone"
                speechLangCode={
                  selectedLanguage === 'si'
                    ? 'si-LK'
                    : selectedLanguage === 'ta'
                      ? 'ta-LK'
                      : 'en-US'
                }
                onVoiceSend={handleWhatsAppVoiceCaptured}
                standaloneLabel="Hold Mic to Speak"
                standaloneHint="Slide left to cancel · Slide up or tap to lock"
              />
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStage('review');
                }}
                className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer"
              >
                Or type text manually
              </button>
            </div>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#5C6355] text-center">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
              <span>Audio is transcribed on demand and discarded immediately.</span>
            </div>
          </div>
        )}

        {stage === 'recording' && (
          <div className="flex flex-col items-center justify-center py-8 px-4 bg-[#F95C4B]/8 backdrop-blur-xl shadow-[0_14px_32px_-12px_rgba(249,92,75,0.28),inset_0_1px_0_rgba(255,255,255,0.75)] rounded-2xl space-y-6">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#C93B2B] tabular-nums">
              <Mic className="w-4 h-4 text-[#F95C4B]" />
              <span>Recording · {formatSeconds(recordingSeconds)}</span>
            </div>

            <div className="flex items-center justify-center gap-1.5 h-12">
              {[35, 60, 90, 45, 100, 75, 55, 95, 65, 80, 40, 70].map((h, i) => (
                <div
                  key={i}
                  className="w-1.5 bg-[#F95C4B] rounded-full transition-opacity duration-300"
                  style={{
                    height: `${h}%`,
                    opacity: 0.45 + ((i % 4) * 0.15)
                  }}
                />
              ))}
            </div>

            <div className="text-center max-w-md px-2">
              <p className="text-sm font-bold text-[#31372B]">Listening...</p>
              <p className="text-xs text-[#5C6355] mt-1">
                {liveTranscriptPreview
                  ? `"${liveTranscriptPreview}"`
                  : 'Speak in Sinhala, Tamil, English, or mixed language'}
              </p>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleStopRecording}
                className="px-5 py-2.5 min-h-[42px] findora-btn-coral rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>Done Speaking</span>
              </button>
              <button
                type="button"
                onClick={handleCancelRecording}
                className="px-4 py-2.5 min-h-[42px] glass-btn-secondary text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {stage === 'transcribing' && (
          <div className="flex flex-col items-center justify-center py-12 px-4 glass-surface rounded-2xl text-center space-y-3">
            <RefreshCw className="w-7 h-7 text-[#C93B2B] animate-spin" />
            <div>
              <h3 className="text-sm font-bold text-[#31372B]">Transcribing Speech...</h3>
              <p className="text-xs text-[#5C6355] mt-1 max-w-sm">
                Detecting language and converting speech to text
              </p>
            </div>
          </div>
        )}

        {stage === 'review' && (
          <div className="space-y-4">
            <div className="p-3.5 glass-surface rounded-2xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                {audioUrl && (
                  <button
                    type="button"
                    onClick={togglePlayAudio}
                    className="px-3.5 py-2 min-h-[38px] findora-btn-obsidian rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {isPlayingAudio ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    <span>{isPlayingAudio ? 'Pause' : 'Replay'}</span>
                  </button>
                )}

                {transcription && (
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#31372B]">
                    <Globe className="w-3.5 h-3.5 text-[#C93B2B]" />
                    <span>{transcription.languageName || transcription.detectedLanguage}</span>
                    {confidenceScore != null && (
                      <span className={`text-[11px] font-semibold tabular-nums ${
                        confidenceScore >= 80 ? 'text-emerald-700' : 'text-amber-700'
                      }`}>
                        · {confidenceScore}%
                      </span>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleStartRecording}
                className="text-xs font-semibold text-[#5C6355] hover:text-[#C93B2B] flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Re-record</span>
              </button>
            </div>

            {isLowConfidence && (
              <div className="p-3.5 bg-amber-500/10 backdrop-blur-xl rounded-2xl text-xs space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-amber-900">Low confidence ({confidenceScore}%).</span>
                    <p className="text-amber-800 text-[11px] mt-0.5">
                      Confirm the language below, edit the transcript, or re-record:
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1 pl-6">
                  {[
                    { id: 'en', label: 'English' },
                    { id: 'si', label: 'සිංහල' },
                    { id: 'ta', label: 'தமிழ்' },
                    { id: 'mixed', label: 'Mixed' }
                  ].map((langOpt) => (
                    <button
                      key={langOpt.id}
                      type="button"
                      onClick={() => handleLanguageCorrectionRetry(langOpt.id as any)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        transcription?.detectedLanguage === langOpt.id
                          ? 'findora-btn-obsidian text-[#FAF7EE]'
                          : 'glass-btn-secondary'
                      }`}
                    >
                      {langOpt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleStartRecording}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold findora-btn-coral cursor-pointer ml-auto whitespace-nowrap"
                  >
                    Retry Recording
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="unified-transcript-editor" className="text-xs font-bold text-[#31372B]">
                  Recognized Speech
                </label>
                <span className="text-[11px] text-[#5C6355]">Edit before confirming</span>
              </div>
              <textarea
                id="unified-transcript-editor"
                rows={3}
                value={editableTranscript}
                onChange={(e) => setEditableTranscript(e.target.value)}
                placeholder={placeholderText}
                className="w-full p-3.5 glass-input text-xs placeholder-[#5C6355]/70 leading-relaxed resize-none font-medium"
              />
            </div>

            {transcription?.alternatives && transcription.alternatives.length > 0 && (
              <div className="p-3 glass-surface rounded-2xl text-xs">
                <span className="text-[11px] font-semibold text-[#5C6355] mr-2">Suggestions:</span>
                <div className="inline-flex flex-wrap gap-1.5 mt-1">
                  {transcription.alternatives.map((alt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setEditableTranscript(alt)}
                      className="px-2.5 py-1 glass-btn-secondary rounded-lg text-[11px] cursor-pointer"
                    >
                      &ldquo;{alt}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            )}

            {transcription?.translatedEnglish && transcription.detectedLanguage !== 'en' && (
              <div className="p-3.5 glass-surface rounded-2xl text-xs">
                <div className="text-[11px] font-semibold text-[#5C6355] mb-0.5">
                  English Translation
                </div>
                <div className="text-xs text-[#31372B] font-medium">
                  &ldquo;{transcription.translatedEnglish}&rdquo;
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleCancelRecording}
                className="px-3.5 py-2 min-h-[40px] text-xs font-semibold text-[#5C6355] hover:text-red-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Discard</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmTranscript}
                disabled={!editableTranscript.trim() || isSubmitting}
                className="px-5 py-2.5 min-h-[42px] findora-btn-coral disabled:opacity-50 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>{isSubmitting ? 'Confirming...' : actionButtonLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
