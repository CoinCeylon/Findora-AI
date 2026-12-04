import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  X, 
  Mic, 
  Square, 
  RotateCcw, 
  Search, 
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
  RefreshCw
} from 'lucide-react';
import { MarketplaceService } from '../services/marketplaceService';
import { VoiceSearchResult, VoiceTranscriptionResult } from '../types';
import { useApp } from '../context/AppContext';
import {
  WhatsAppVoiceRecorder,
  type WhatsAppVoiceRecordingPayload,
} from './WhatsAppVoiceRecorder';

interface VoiceSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectResult?: (query: string) => void;
  onApplySearchQuery?: (query: string) => void;
  customerLocation?: { latitude?: number; longitude?: number; city?: string };
  selectedCategory?: string;
  categoryLabel?: string;
  categoryGroup?: string;
  categoryType?: string;
  serviceCategoryKey?: string;
}

type ModalStage = 'idle' | 'recording' | 'transcribing' | 'review' | 'searching' | 'results';

export const VoiceSearchModal: React.FC<VoiceSearchModalProps> = ({
  isOpen,
  onClose,
  onSelectResult,
  onApplySearchQuery,
  customerLocation,
  selectedCategory,
  categoryLabel,
  categoryGroup,
  categoryType,
  serviceCategoryKey
}) => {
  const { openProductDetail, openServiceDetail } = useApp();
  const [stage, setStage] = useState<ModalStage>('idle');
  const [selectedLanguage, setSelectedLanguage] = useState<'auto' | 'en' | 'si' | 'ta'>('auto');
  
  // Audio state
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  
  // Transcription & Edit state
  const [transcription, setTranscription] = useState<VoiceTranscriptionResult | null>(null);
  const [editableTranscript, setEditableTranscript] = useState('');
  const [liveTranscriptPreview, setLiveTranscriptPreview] = useState('');
  const [error, setError] = useState<string | null>(null);
  
  // Search results
  const [searchResults, setSearchResults] = useState<VoiceSearchResult | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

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
    setSearchResults(null);
    setError(null);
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
        // Silent fallback — MediaRecorder remains active
      };

      recognition.start();
      recognitionRef.current = recognition;
    } catch {
      // SpeechRecognition unsupported or blocked in iframe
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
    setSearchResults(null);
    audioChunksRef.current = [];

    // Verify browser media devices support
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Microphone recording is unavailable in this browser. Type your search query below.');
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
          setError('No audio data recorded. Speak clearly or type your search phrase below.');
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
            // Auto-stop at 60s
            handleStopRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);

    } catch (err: any) {
      const msg = err.message || '';
      const name = err.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || msg.includes('denied')) {
        setError('Microphone access was denied. Allow permission in your browser bar or type your search below.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('No microphone device detected. You can type your search phrase below.');
      } else if (window.isSecureContext === false) {
        setError('Microphone access requires a secure HTTPS connection. You can type your search phrase below.');
      } else {
        setError(`Unable to access microphone: ${msg || 'Unknown device error'}. You can type your search below.`);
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
   * 4. Transcribe recorded audio with Gemini (+ Web Speech fallback)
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
        setError(err.message || 'Speech transcription could not be completed. Edit or type your query below.');
      }
      setStage('review');
    }
  };

  const handleLanguageCorrectionRetry = async (newLang: 'auto' | 'en' | 'si' | 'ta') => {
    setSelectedLanguage(newLang);
    if (audioBlob) {
      await handleTranscribeBlob(audioBlob, newLang === 'auto' ? undefined : newLang);
    } else {
      handleStartRecording();
    }
  };

  /**
   * 5. Execute search with user-confirmed transcript text
   */
  const handleExecuteSearch = async (transcriptToSearch: string) => {
    const query = transcriptToSearch.trim();
    if (!query) {
      setError('Please provide or confirm your search phrase before searching.');
      return;
    }

    onApplySearchQuery?.(query);
    setStage('searching');
    setError(null);

    try {
      const lang = transcription?.detectedLanguage || (selectedLanguage === 'auto' ? 'en' : selectedLanguage);
      const res = await MarketplaceService.executeVoiceSearchWithTranscript(query, {
        language: lang,
        location: customerLocation,
        radiusKm: 25,
        categoryContext: {
          selectedCategory,
          categoryGroup,
          categoryLabel,
          serviceCategoryKey
        }
      });

      setSearchResults(res);
      setStage('results');
    } catch (err: any) {
      console.error('Search execution error:', err);
      setError(err.message || 'Marketplace search failed.');
      setStage('review');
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

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-search-title"
    >
      <div className="findora-glass-elevated rounded-3xl max-w-xl w-full p-5 sm:p-7 relative text-[#31372B] my-auto max-h-[92dvh] overflow-y-auto animate-in fade-in zoom-in-95">

        <div className="flex items-start justify-between gap-3 mb-4 pb-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 glass-surface text-[#C93B2B] rounded-2xl flex items-center justify-center shrink-0">
              <Volume2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="voice-search-title" className="font-editorial text-lg sm:text-xl font-bold text-[#31372B] tracking-tight">
                  Voice Search
                </h2>
                {categoryLabel && (
                  <span className="text-xs font-semibold text-[#C93B2B] truncate max-w-[200px]">
                    · {categoryLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#5C6355]">
                Speak in Sinhala, Tamil, or English to find matching verified listings.
              </p>
            </div>
          </div>
          <button
            onClick={handleCloseModal}
            className="min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] p-1.5 text-[#5C6355] hover:text-[#31372B] hover:bg-[#31372B]/8 rounded-xl transition-colors cursor-pointer flex items-center justify-center shrink-0"
            aria-label="Close voice search modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3.5 mb-4 bg-red-500/10 backdrop-blur-xl text-red-900 rounded-2xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="grow min-w-0 break-words">
                <span className="font-semibold">Voice Notice:</span> {error}
              </div>
            </div>
            {editableTranscript.trim() && stage !== 'searching' && (
              <button
                type="button"
                onClick={() => handleExecuteSearch(editableTranscript)}
                className="min-h-[36px] px-3 py-1.5 bg-red-700 hover:bg-red-800 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 self-end sm:self-center whitespace-nowrap"
              >
                Retry Search
              </button>
            )}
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
            <div className="p-4 glass-surface rounded-2xl">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-[#31372B] flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#C93B2B]" />
                  Automatic Language Detection
                </span>
              </div>
              <p className="text-xs text-[#5C6355] mb-2.5">
                Speak naturally in Sinhala, Tamil, English, or mixed speech.
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-2">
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

            <div className="flex flex-col items-center justify-center py-6 px-4 glass-surface rounded-2xl text-center space-y-4">
              <WhatsAppVoiceRecorder
                mode="standalone"
                speechLangCode={
                  selectedLanguage === 'si'
                    ? 'si-LK'
                    : selectedLanguage === 'ta'
                      ? 'ta-LK'
                      : 'en-US'
                }
                standaloneLabel="Hold Mic to Speak"
                standaloneHint="Slide left to cancel · Slide up to lock"
                onVoiceSend={(payload: WhatsAppVoiceRecordingPayload) => {
                  setError(null);
                  setAudioBlob(payload.audioBlob);
                  setAudioUrl(payload.audioUrl);
                  liveSpeechTranscriptRef.current = payload.liveTranscript || '';
                  void handleTranscribeBlob(payload.audioBlob);
                }}
              />
              <div>
                <p className="text-xs text-[#5C6355] max-w-sm mt-1">
                  {categoryGroup === 'education'
                    ? 'Try "My two sons need classes. One is studying for O/L and the other for A/L. They need Mathematics and Science in Kandy."'
                    : serviceCategoryKey === 'mechanic'
                    ? 'Try "Motorcycle engine repair and roadside breakdown service in Kandy."'
                    : serviceCategoryKey === 'delivery'
                    ? 'Try "Same-day express parcel courier delivery from Kandy to Colombo."'
                    : serviceCategoryKey === 'ayurvedic'
                    ? 'Try "Traditional Ayurvedic doctor and herbal remedies for joint pain."'
                    : 'Try "Pure Ceylon cinnamon sticks 100g", "නැවුම් පොල්තෙල්", or "மின் பழுதுபார்ப்பவர்".'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStage('review');
                  }}
                  className="mt-3 text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  Or type query manually
                </button>
              </div>
            </div>

            <p className="text-[11px] text-[#5C6355] text-center">
              Audio is transcribed on demand and discarded immediately.
            </p>
          </div>
        )}

        {stage === 'recording' && (
          <div className="flex flex-col items-center justify-center py-8 px-4 bg-[#F95C4B]/8 backdrop-blur-xl shadow-[0_14px_32px_-12px_rgba(249,92,75,0.28),inset_0_1px_0_rgba(255,255,255,0.75)] rounded-2xl space-y-6">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#C93B2B] tabular-nums">
              <Mic className="w-4 h-4 text-[#F95C4B]" />
              <span>Recording · {formatSeconds(recordingSeconds)}</span>
            </div>

            <div className="flex items-center justify-center gap-1.5 h-12">
              {[40, 65, 85, 45, 95, 75, 55, 90, 60, 80, 45, 70].map((h, i) => (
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
                  : `Speak clearly in ${selectedLanguage === 'si' ? 'Sinhala' : selectedLanguage === 'ta' ? 'Tamil' : selectedLanguage === 'en' ? 'English' : 'your language'}`}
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
              <h3 className="text-sm font-bold text-[#31372B]">Transcribing Audio...</h3>
              <p className="text-xs text-[#5C6355] mt-1">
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
                    <span>{isPlayingAudio ? 'Pause Audio' : 'Replay'}</span>
                  </button>
                )}
                {transcription && (
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#31372B]">
                    <Globe className="w-3.5 h-3.5 text-[#C93B2B]" />
                    <span>{transcription.languageName || transcription.detectedLanguage}</span>
                    {transcription.confidence != null && (
                      <span className={`text-[11px] font-semibold tabular-nums ${
                        transcription.confidence >= 0.8 ? 'text-emerald-700' : 'text-amber-700'
                      }`}>
                        · {Math.round(transcription.confidence * 100)}%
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

            {(transcription?.isLowConfidence || (transcription?.confidence != null && transcription.confidence < 0.75)) && (
              <div className="p-3.5 bg-amber-500/10 backdrop-blur-xl rounded-2xl text-xs space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-amber-900">
                      Low confidence ({Math.round((transcription?.confidence || 0.6) * 100)}%).
                    </span>
                    <p className="text-amber-800 text-[11px] mt-0.5">
                      Confirm language, edit the text below, or retry:
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1 pl-6">
                  {[
                    { id: 'en', label: 'English' },
                    { id: 'si', label: 'සිංහල' },
                    { id: 'ta', label: 'தமிழ்' }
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
                <label htmlFor="transcript-editor" className="text-xs font-bold text-[#31372B]">
                  Recognized Speech
                </label>
                <span className="text-[11px] text-[#5C6355]">Review or edit before searching</span>
              </div>
              <textarea
                id="transcript-editor"
                rows={3}
                value={editableTranscript}
                onChange={(e) => setEditableTranscript(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (editableTranscript.trim()) {
                      void handleExecuteSearch(editableTranscript);
                    }
                  }
                }}
                placeholder="Spoken transcript will appear here. You can edit or type words directly."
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={handleCancelRecording}
                className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-xs font-semibold text-[#5C6355] hover:text-red-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Discard</span>
              </button>

              <div className="flex items-center gap-2">
                {onSelectResult && (
                  <button
                    type="button"
                    onClick={() => {
                      const q = editableTranscript.trim();
                      if (!q) return;
                      onSelectResult(q);
                      handleCloseModal();
                    }}
                    disabled={!editableTranscript.trim()}
                    className="min-h-[44px] sm:min-h-[40px] px-4 py-2 glass-btn-secondary disabled:opacity-50 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Filter Page
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleExecuteSearch(editableTranscript)}
                  disabled={!editableTranscript.trim()}
                  className="min-h-[44px] sm:min-h-[40px] px-5 py-2.5 findora-btn-coral disabled:opacity-50 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <span>Search Marketplace</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {stage === 'searching' && (
          <div className="flex flex-col items-center justify-center py-12 px-4 glass-surface rounded-2xl text-center space-y-3">
            <RefreshCw className="w-7 h-7 text-[#C93B2B] animate-spin" />
            <div>
              <h3 className="text-sm font-bold text-[#31372B]">Searching Local Stores...</h3>
              <p className="text-xs text-[#5C6355] mt-1">
                Matching products and local services
              </p>
            </div>
          </div>
        )}

        {stage === 'results' && searchResults && (
          <div className="space-y-4">
            <div className="p-3.5 glass-surface rounded-2xl text-xs space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-[#31372B] tabular-nums">
                    {searchResults.matchedItems.length} Match{searchResults.matchedItems.length === 1 ? '' : 'es'} Found
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setStage('review')}
                  className="text-xs text-[#C93B2B] hover:underline font-semibold cursor-pointer whitespace-nowrap"
                >
                  Edit Query
                </button>
              </div>

              {(searchResults.extractedKeywords.length > 0 || searchResults.detectedCategory) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 text-[11px] text-[#5C6355]">
                  {searchResults.detectedCategory && (
                    <span className="font-semibold text-[#31372B]">
                      {searchResults.detectedCategory}
                    </span>
                  )}
                  {searchResults.extractedKeywords.slice(0, 5).map((kw, i) => (
                    <span key={i}>· {kw}</span>
                  ))}
                </div>
              )}
            </div>

            {searchResults.matchedItems.length === 0 ? (
              <div className="p-8 text-center glass-surface rounded-2xl space-y-2.5">
                <Search className="w-8 h-8 text-[#5C6355]/50 mx-auto mb-1" />
                <p className="text-xs font-bold text-[#31372B]">No matching products or services found.</p>
                <p className="text-xs text-[#5C6355] max-w-sm mx-auto">
                  Try editing your transcript or broadening your search terms.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setStage('review')}
                    className="px-4 py-2 min-h-[40px] findora-btn-coral rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Adjust Transcript
                  </button>
                </div>
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
                {searchResults.matchedItems.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (item.type === 'product') {
                        const rawProdId = item.product?.id || (item.id.startsWith('prod_') ? item.id.slice(5) : item.id);
                        handleCloseModal();
                        openProductDetail(rawProdId);
                        return;
                      }
                      if (item.type === 'service') {
                        const rawSrvId = item.service?.id || (item.id.startsWith('srv_') ? item.id.slice(4) : item.id);
                        handleCloseModal();
                        openServiceDetail(item.service || rawSrvId);
                        return;
                      }
                      if (onSelectResult) onSelectResult(item.title);
                      handleCloseModal();
                    }}
                    className="p-3.5 glass-card glass-card-hover rounded-2xl cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 group min-w-0"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 object-cover rounded-xl shrink-0 bg-[#F6F4F1]"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl shrink-0 bg-[#E8DEC8]/50 flex items-center justify-center text-[11px] font-bold text-[#5C6355]">
                          {item.type === 'education' ? 'EDU' : item.type === 'service' ? 'SRV' : 'PROD'}
                        </div>
                      )}

                      <div className="grow min-w-0">
                        <div className="text-xs font-bold text-[#31372B] group-hover:text-[#C93B2B] transition-colors line-clamp-2 sm:truncate break-words">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[#5C6355] mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span className="font-semibold text-[#C93B2B]">
                            {item.type === 'education' ? 'Education' : item.type === 'service' ? 'Service' : 'Product'}
                          </span>
                          <span>· {item.category}</span>
                          <span className="truncate max-w-[180px]">· {item.providerName || item.storeName || 'Verified Merchant'}</span>
                          {item.distanceFormatted && <span className="tabular-nums">· {item.distanceFormatted}</span>}
                        </div>
                        {item.education?.schedule && (
                          <div className="text-[11px] text-[#C93B2B] font-medium truncate mt-0.5">
                            {item.education.schedule} · {item.education.format}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="w-full sm:w-auto flex items-center justify-between sm:block sm:text-right pt-1.5 sm:pt-0 shrink-0">
                      <div className="text-xs font-bold text-[#31372B] font-mono tabular-nums">
                        {item.priceFormatted || `${item.currency} ${item.price.toLocaleString()}`}
                      </div>
                      <span className="text-[11px] text-[#C93B2B] font-semibold inline-flex items-center gap-0.5 sm:justify-end mt-0.5 whitespace-nowrap">
                        View <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
              <button
                type="button"
                onClick={handleStartRecording}
                className="min-h-[44px] sm:min-h-[40px] px-4 py-2 glass-btn-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Search Something Else</span>
              </button>

              <div className="flex items-center gap-2">
                {onSelectResult && editableTranscript.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectResult(editableTranscript.trim());
                      handleCloseModal();
                    }}
                    className="min-h-[44px] sm:min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Show All on Page</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="min-h-[44px] sm:min-h-[40px] px-5 py-2 findora-btn-obsidian rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
