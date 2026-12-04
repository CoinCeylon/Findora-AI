import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { 
  HeartHandshake, 
  Leaf, 
  MapPin, 
  Search, 
  Mic, 
  MicOff, 
  Navigation, 
  ShieldAlert, 
  AlertTriangle, 
  BookOpen, 
  Phone, 
  ExternalLink, 
  ArrowLeft, 
  Clock, 
  Info, 
  Check, 
  ShieldCheck, 
  Sparkles, 
  AlertCircle,
  Globe,
  Trash2,
  RefreshCw,
  FileText,
  Volume2,
  VolumeX,
  Play,
  Pause,
  RotateCcw,
  Square
} from 'lucide-react';
import { AyurvedaDataService, AYURVEDA_DATA_CONFIG } from '../services/ayurvedaDataService';
import { 
  ApprovedResearchRecord, 
  AyurvedaPageSearchResult, 
  VoiceTranscriptionResult,
  HealthConsultResponse,
  TraditionalMedicineKnowledgeRecord,
  HumanDiseaseMasterRecord
} from '../types';
import { RealGoogleMapPinPicker, GoogleMapPinPickerResult } from './RealGoogleMapPinPicker';

function getBestSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/aac',
    'audio/ogg;codecs=opus',
    'audio/wav'
  ];
  for (const m of candidates) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

export const AyurvedaResearchView: React.FC = () => {
  const { 
    location, 
    formatPrice, 
    setActiveView 
  } = useApp();

  // Input Mode Choice: Voice vs Text
  const [inputMode, setInputMode] = useState<'voice' | 'text'>('voice');

  // Query & Transcription State
  const [query, setQuery] = useState('');
  const [transcriptText, setTranscriptText] = useState('');
  const [translatedEnglish, setTranslatedEnglish] = useState<string | null>(null);
  const [detectedLangCode, setDetectedLangCode] = useState<string>('auto');
  const [detectedLangName, setDetectedLangName] = useState<string>('Auto-Detect');
  const [transcriptionConfidence, setTranscriptionConfidence] = useState<number | null>(null);
  const [isLowConfidence, setIsLowConfidence] = useState(false);
  const [whisperEngine, setWhisperEngine] = useState<string | null>(null);

  // Workflow Pipeline State
  const [activeWorkflowStage, setActiveWorkflowStage] = useState<
    'idle' | 'recording' | 'transcribing' | 'review' | 'consulting' | 'completed'
  >('idle');

  // User Explicit Response Language Choice
  const [selectedResponseLanguage, setSelectedResponseLanguage] = useState<'auto' | 'en' | 'si' | 'ta'>('auto');

  // Voice Recording Pipeline
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);

  // Spoken Explanation Audio Playback State
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [isAudioPaused, setIsAudioPaused] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [audioPlaybackNotice, setAudioPlaybackNotice] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const speechUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Privacy & Consent
  const [hasHealthConsent, setHasHealthConsent] = useState<boolean>(() => {
    try {
      return localStorage.getItem('findora_ayurveda_consent') === 'true';
    } catch {
      return false;
    }
  });

  // Location & Distance Radius Filter
  const [selectedAddress, setSelectedAddress] = useState<string>(
    location.formattedAddress || (location.city ? `${location.city}, Sri Lanka` : '')
  );
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number } | null>(
    location.latitude != null && location.longitude != null
      ? { lat: location.latitude, lng: location.longitude }
      : null
  );
  const [distanceRadiusKm, setDistanceRadiusKm] = useState<number>(25);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState<boolean>(false);

  // Health Consultation & Search Results
  const [isConsulting, setIsConsulting] = useState(false);
  const [consultResult, setConsultResult] = useState<HealthConsultResponse | null>(null);
  const [searchResults, setSearchResults] = useState<AyurvedaPageSearchResult | null>(null);
  const [consultError, setConsultError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'consult' | 'database' | 'providers'>('all');

  // MediaRecorder Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.src = '';
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // ----------------------------------------------------------------
  // 1. Location Handling (Explicit On-Demand Action)
  // ----------------------------------------------------------------
  const handleRequestCurrentLocation = () => {
    setLocationNotice(null);

    if (typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      setLocationNotice('Geolocation requires a secure HTTPS connection. Please type an address or pick a pin on the map.');
      return;
    }

    if (!navigator.geolocation) {
      setLocationNotice('Browser geolocation is not available. You can type an address or choose a location on the map.');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setSelectedCoords({ lat, lng });
        setSelectedAddress(`Current GPS Location (${lat.toFixed(4)}°, ${lng.toFixed(4)}°)`);
        setLocationNotice('✓ Device location detected and applied.');
        setTimeout(() => setLocationNotice(null), 4000);

        if ((window as any).google?.maps?.Geocoder) {
          try {
            new (window as any).google.maps.Geocoder().geocode(
              { location: { lat, lng } },
              (results: any[], status: string) => {
                if (status === 'OK' && results?.[0]?.formatted_address) {
                  setSelectedAddress(results[0].formatted_address);
                }
              }
            );
          } catch {}
        }
      },
      (err) => {
        setIsLocating(false);
        let msg = 'Could not get your location. Allow location access or choose a point on the map.';
        if (err.code === err.PERMISSION_DENIED) {
          msg = 'Location permission was denied. You can enter an address manually or select a pin on the map below.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = 'Location services are disabled or unavailable. Please enable device GPS or pick a pin on the map.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'Location request timed out. Please click the GPS button to retry, or pick a pin on the map.';
        }
        setLocationNotice(msg);
      },
      { timeout: 12000, enableHighAccuracy: true, maximumAge: 0 }
    );
  };

  const handleMapPinConfirm = (res: GoogleMapPinPickerResult) => {
    setSelectedCoords({ lat: res.lat, lng: res.lng });
    const formatted = res.formattedAddress || (res.city ? `${res.city}, Sri Lanka` : `Map Pin (${res.lat.toFixed(4)}, ${res.lng.toFixed(4)})`);
    setSelectedAddress(formatted);
    setIsMapPickerOpen(false);
    setLocationNotice('✓ Location updated from map pin.');
    setTimeout(() => setLocationNotice(null), 3000);
  };

  // ----------------------------------------------------------------
  // 2. Multilingual Voice Recording Pipeline
  // Requests microphone ONLY after user clicks start recording
  // ----------------------------------------------------------------
  const handleStartVoiceRecording = async () => {
    setVoiceNotice(null);
    setMicPermissionDenied(false);
    setTranscriptText('');
    setTranslatedEnglish(null);
    audioChunksRef.current = [];

    if (typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      setVoiceNotice('Microphone recording requires a secure HTTPS connection. Please switch to Text Input.');
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceNotice('Microphone recording is not supported in this browser. Please switch to Text Input.');
      return;
    }

    try {
      // Browser requests microphone access strictly here upon explicit user action
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      const chosenMime = getBestSupportedAudioMime();

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
        const actualMime = chosenMime || recorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: actualMime });
        await handleTranscribeVoiceAudio(audioBlob, actualMime);
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds(s => s + 1);
      }, 1000);
    } catch (err: any) {
      setIsRecording(false);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setMicPermissionDenied(true);
        setVoiceNotice('Microphone access was denied in browser settings. You can enable microphone permissions or switch to Text Input below.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setVoiceNotice('No microphone was detected on this device. Please connect an audio input or switch to Text Input.');
      } else if (err.name === 'NotSupportedError') {
        setVoiceNotice('Audio recording format is not supported by your current browser. Please switch to Text Input.');
      } else {
        setVoiceNotice(err.message || 'Unable to access microphone. Please check your device audio input or switch to Text Input.');
      }
    }
  };

  const handleStopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    }
  };

  const handleCancelVoiceRecording = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.ondataavailable = null;
      mediaRecorderRef.current.onstop = () => {
        if (mediaRecorderRef.current?.stream) {
          mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
        }
      };
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    audioChunksRef.current = [];
    setIsRecording(false);
    setRecordingSeconds(0);
    setVoiceNotice('Voice recording cancelled. You can record again or type your inquiry.');
  };

  const handleTranscribeVoiceAudio = async (blob: Blob, mimeType: string) => {
    setIsTranscribing(true);
    setActiveWorkflowStage('transcribing');
    setVoiceNotice(null);
    try {
      const data = await AyurvedaDataService.transcribeVoiceAudio({
        blob,
        mimeType,
        languageHint: selectedResponseLanguage !== 'auto' ? selectedResponseLanguage : 'auto'
      });

      if (data.originalTranscript || data.transcript) {
        const nativeText = data.originalTranscript || data.transcript;
        const searchLanguageText = data.translatedEnglish || data.translatedText || nativeText;
        setTranscriptText(nativeText);
        setTranslatedEnglish(searchLanguageText);
        setQuery(searchLanguageText);
        setDetectedLangCode(data.detectedLanguage || 'en');
        setDetectedLangName(data.languageName || 'English');
        setTranscriptionConfidence(typeof data.confidence === 'number' ? Math.round(data.confidence * 100) : null);
        setIsLowConfidence(Boolean(data.isLowConfidence));
        setWhisperEngine(data.engine || 'whisper-compatible');
        setActiveWorkflowStage('review');
        setVoiceNotice(`✓ Voice captured & transcribed (${data.languageName || 'detected language'}). Please review or adjust your original transcript and translated search text before submitting.`);
      } else {
        setVoiceNotice('No clear speech was detected. Please click Record Again or switch to Text Input.');
        setActiveWorkflowStage('idle');
      }
    } catch (err: any) {
      setVoiceNotice(err.message || 'Speech transcription could not be completed. Please switch to Text Input.');
      setActiveWorkflowStage('idle');
    } finally {
      setIsTranscribing(false);
    }
  };

  // ----------------------------------------------------------------
  // 3. Audio Playback Pipeline (Server WAV + Web Speech Fallback)
  // ----------------------------------------------------------------
  const handleStopAllAudio = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsPlayingAudio(false);
    setIsAudioPaused(false);
  };

  const handleSetPlaybackSpeed = (speed: number) => {
    setPlaybackSpeed(speed);
    if (audioPlayerRef.current) {
      audioPlayerRef.current.playbackRate = speed;
    }
    if (isPlayingAudio && typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.speaking) {
      // For browser speech, restart with new rate
      handlePlayBrowserSpeechFallback(speed);
    }
  };

  const handlePlaySpokenAudio = () => {
    if (!consultResult) return;
    setAudioPlaybackNotice(null);

    // If currently paused, resume playback
    if (isAudioPaused) {
      if (audioPlayerRef.current && audioPlayerRef.current.src) {
        audioPlayerRef.current.playbackRate = playbackSpeed;
        audioPlayerRef.current.play().then(() => {
          setIsPlayingAudio(true);
          setIsAudioPaused(false);
        }).catch(() => {
          handlePlayBrowserSpeechFallback(playbackSpeed);
        });
        return;
      }
      if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setIsPlayingAudio(true);
        setIsAudioPaused(false);
        return;
      }
    }

    // Try server-generated audio first if available
    if (consultResult.audio?.available && consultResult.audio?.audioBase64) {
      try {
        if (!audioPlayerRef.current) {
          audioPlayerRef.current = new Audio();
        }
        audioPlayerRef.current.pause();
        audioPlayerRef.current.src = `data:${consultResult.audio.mimeType || 'audio/wav'};base64,${consultResult.audio.audioBase64}`;
        audioPlayerRef.current.playbackRate = playbackSpeed;

        audioPlayerRef.current.onended = () => {
          setIsPlayingAudio(false);
          setIsAudioPaused(false);
        };

        audioPlayerRef.current.onerror = () => {
          console.warn('HTML5 audio error, falling back to browser speech synthesis');
          handlePlayBrowserSpeechFallback(playbackSpeed);
        };

        audioPlayerRef.current.play().then(() => {
          setIsPlayingAudio(true);
          setIsAudioPaused(false);
          setAudioPlaybackNotice(`Playing natural doctor voice explanation (${consultResult.languageName}) at ${playbackSpeed}x speed.`);
        }).catch((err) => {
          console.warn('Audio play was interrupted, falling back to browser speech:', err);
          handlePlayBrowserSpeechFallback(playbackSpeed);
        });
        return;
      } catch (err) {
        console.warn('Audio playback initialization failed:', err);
      }
    } else {
      // On-demand server TTS generation if audioBase64 not yet cached
      const textToSpeak = consultResult?.synthesis?.spokenExplanation || consultResult?.emergencyNotice || '';
      if (textToSpeak) {
        setAudioPlaybackNotice('Generating spoken explanation with doctor voice...');
        AyurvedaDataService.generateSpeech({
          text: textToSpeak,
          language: consultResult?.detectedLanguage || 'en'
        }).then((speechRes) => {
          if (speechRes.success && speechRes.audioBase64) {
            setConsultResult((prev) => prev ? {
              ...prev,
              audio: {
                available: true,
                audioBase64: speechRes.audioBase64,
                mimeType: speechRes.mimeType || 'audio/wav',
                voiceName: speechRes.voiceName || 'Kore',
                notice: 'Spoken explanation generated with calm, empathetic healthcare voice.',
                fallbackToBrowser: false,
                spokenText: textToSpeak
              }
            } : prev);
            if (!audioPlayerRef.current) {
              audioPlayerRef.current = new Audio();
            }
            audioPlayerRef.current.src = `data:${speechRes.mimeType || 'audio/wav'};base64,${speechRes.audioBase64}`;
            audioPlayerRef.current.playbackRate = playbackSpeed;
            audioPlayerRef.current.onended = () => {
              setIsPlayingAudio(false);
              setIsAudioPaused(false);
            };
            audioPlayerRef.current.play().then(() => {
              setIsPlayingAudio(true);
              setIsAudioPaused(false);
              setAudioPlaybackNotice(`Playing natural doctor voice explanation (${consultResult.languageName}) at ${playbackSpeed}x speed.`);
            }).catch(() => handlePlayBrowserSpeechFallback(playbackSpeed));
            return;
          }
          handlePlayBrowserSpeechFallback(playbackSpeed);
        }).catch(() => {
          handlePlayBrowserSpeechFallback(playbackSpeed);
        });
        return;
      }
    }

    // Fallback: Browser Web Speech API synthesis
    handlePlayBrowserSpeechFallback(playbackSpeed);
  };

  const handlePlayBrowserSpeechFallback = (rate: number = 1.0) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      setAudioPlaybackNotice('Speech audio playback is not supported on this device. Please read the full explanation text below.');
      setIsPlayingAudio(false);
      setIsAudioPaused(false);
      return;
    }

    window.speechSynthesis.cancel();
    const textToSpeak = consultResult?.synthesis?.spokenExplanation || consultResult?.emergencyNotice || consultResult?.synthesis?.empatheticAcknowledgement || '';
    if (!textToSpeak) return;

    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    if (consultResult?.detectedLanguage === 'si') {
      utterance.lang = 'si-LK';
    } else if (consultResult?.detectedLanguage === 'ta') {
      utterance.lang = 'ta-LK';
    } else {
      utterance.lang = 'en-US';
    }

    utterance.rate = rate * 0.95; // Calm, thoughtful pace
    utterance.pitch = 1.0;

    utterance.onstart = () => {
      setIsPlayingAudio(true);
      setIsAudioPaused(false);
      setAudioPlaybackNotice(`Speaking in ${consultResult?.languageName || 'detected language'} via browser speech (${rate}x).`);
    };

    utterance.onend = () => {
      setIsPlayingAudio(false);
      setIsAudioPaused(false);
    };

    utterance.onerror = (e) => {
      console.warn('Speech synthesis error:', e);
      setIsPlayingAudio(false);
      setIsAudioPaused(false);
      setAudioPlaybackNotice('Spoken audio is currently unavailable. The full explanation text is provided below.');
    };

    speechUtteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  };

  const handlePauseSpokenAudio = () => {
    if (audioPlayerRef.current && !audioPlayerRef.current.paused) {
      audioPlayerRef.current.pause();
    }
    if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
    }
    setIsPlayingAudio(false);
    setIsAudioPaused(true);
  };

  const handleReplaySpokenAudio = () => {
    handleStopAllAudio();
    setTimeout(() => {
      handlePlaySpokenAudio();
    }, 150);
  };

  // ----------------------------------------------------------------
  // 4. Grounded Health & Traditional Medicine Consultation
  // Pipeline: Confirmed Translated Text -> Gemini Term Normalization
  //           -> Supabase Verified DB Lookup -> Grounded Advice -> TTS Speech
  // ----------------------------------------------------------------
  const handleExecuteConsultation = async (searchTerm?: string) => {
    // Only send the confirmed translated text and metadata (no audio files)
    const confirmedTranslatedText = (searchTerm || translatedEnglish || query || transcriptText).trim();
    if (!confirmedTranslatedText) {
      setConsultError('Please describe your symptom, health concern, or traditional herb inquiry.');
      return;
    }

    handleStopAllAudio();
    setIsConsulting(true);
    setActiveWorkflowStage('consulting');
    setConsultError(null);

    const languageToUse = selectedResponseLanguage !== 'auto'
      ? selectedResponseLanguage
      : (detectedLangCode !== 'auto' ? detectedLangCode : undefined);

    try {
      // 1. Call secure server-side grounded health consultation endpoint
      // Sends ONLY the translated text and minimum language/context metadata to Gemini
      const consultData = await AyurvedaDataService.consultTraditionalMedicine({
        translatedText: confirmedTranslatedText,
        query: confirmedTranslatedText,
        originalTranscript: transcriptText || undefined,
        language: languageToUse,
        userConfirmed: true,
        latitude: selectedCoords?.lat,
        longitude: selectedCoords?.lng
      });

      setConsultResult(consultData);
      setActiveWorkflowStage('completed');

      // 2. Also run directory search for local verified apothecaries & practitioners
      const directoryData = await AyurvedaDataService.searchAyurveda({
        query: confirmedTranslatedText,
        latitude: selectedCoords?.lat,
        longitude: selectedCoords?.lng,
        maxDistanceKm: distanceRadiusKm
      });
      setSearchResults(directoryData);

    } catch (err: any) {
      console.error('Health consultation failed:', err);
      setConsultError(err.message || 'An error occurred while consulting the traditional medicine database.');
      setActiveWorkflowStage(transcriptText ? 'review' : 'idle');
    } finally {
      setIsConsulting(false);
    }
  };

  const handleConsentToggle = (checked: boolean) => {
    setHasHealthConsent(checked);
    try {
      localStorage.setItem('findora_ayurveda_consent', String(checked));
    } catch {}
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 text-[#31372B] pb-12">
      {/* Top Header & Breadcrumb */}
      <div className="findora-glass flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 sm:p-5 rounded-3xl">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveView('catalog')}
            className="glass-btn-secondary px-3.5 py-2 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
            title="Return to Marketplace Catalog"
          >
            <ArrowLeft className="w-4 h-4 text-[#C93B2B]" />
            <span>Marketplace</span>
          </button>
          <span className="text-[#31372B]/25" aria-hidden="true">/</span>
          <div className="flex items-center gap-2.5">
            <HeartHandshake className="w-4 h-4 text-[#C93B2B] shrink-0" />
            <h1 className="font-editorial font-bold text-lg sm:text-xl text-[#31372B] tracking-tight">
              Traditional Medicine &amp; Ayurveda Inquiry
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-[#5C6355] font-medium whitespace-nowrap shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-[#C93B2B]" />
          <span>Educational Literature &amp; Directory</span>
        </div>
      </div>

      {/* Advisory & Privacy Consent */}
      <div className="findora-glass p-4 sm:p-5 rounded-3xl text-xs text-[#31372B] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-xs text-[#31372B]">
            <Leaf className="w-3.5 h-3.5 text-[#C93B2B]" />
            <span>Educational Literature Reference Only</span>
          </div>
          <p className="text-[#5C6355] text-xs leading-relaxed">
            Not clinical diagnosis or medical prescription. Reference entries are educational (verification pending) and raw audio is discarded after processing.
          </p>
        </div>
        <label className="glass-surface flex items-center gap-2.5 cursor-pointer shrink-0 px-3.5 py-2.5 rounded-xl">
          <input
            type="checkbox"
            checked={hasHealthConsent}
            onChange={(e) => handleConsentToggle(e.target.checked)}
            className="accent-[#F95C4B] w-4 h-4 rounded cursor-pointer"
          />
          <span className="text-xs font-semibold text-[#31372B] whitespace-nowrap">I Understand &amp; Consent</span>
        </label>
      </div>

      {/* URGENT CARE / EMERGENCY WARNING */}
      {(consultResult?.isAcuteEmergency || searchResults?.isUrgentCareNeeded) && (
        <div className="p-4 sm:p-5 bg-red-50/75 backdrop-blur-2xl text-red-950 rounded-3xl space-y-2.5 shadow-[0_14px_34px_-12px_rgba(185,28,28,0.18),inset_0_1px_0_rgba(255,255,255,0.75)]">
          <div className="flex items-center gap-2 font-bold text-sm text-red-800">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
            <span>Urgent Medical Notice</span>
          </div>
          <p className="text-xs leading-relaxed font-medium text-red-900">
            {consultResult?.emergencyNotice || searchResults?.urgentCareNotice || 'Your inquiry describes potential acute emergency symptoms. Traditional remedies are not acute emergency medical treatment.'}
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
            <span className="px-3 py-1.5 bg-red-600 text-white rounded-xl font-bold tabular-nums">
              Emergency Hotline: Call 1990 (Suwa Seriya Ambulance - Sri Lanka)
            </span>
            <span className="text-red-800 font-medium">or visit the nearest hospital emergency department immediately</span>
          </div>
        </div>
      )}

      {/* INPUT ORCHESTRATION CARD: VOICE OR TEXT CHOICE */}
      <div className="findora-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#F95C4B]/12 text-[#C93B2B] rounded-xl flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-editorial text-base font-bold text-[#31372B]">
                Ask About Symptoms or Traditional Herbs
              </h2>
              <p className="text-xs text-[#5C6355]">
                Supports Sinhala, Tamil, and English via voice or text
              </p>
            </div>
          </div>

          {/* Voice vs Text Toggle */}
          <div className="glass-surface flex items-center p-1 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => {
                setInputMode('voice');
                setVoiceNotice(null);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                inputMode === 'voice'
                  ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                  : 'text-[#31372B] hover:bg-[#E8DEC8]/45'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Voice Input</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInputMode('text');
                setVoiceNotice(null);
                if (isRecording) handleStopVoiceRecording();
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                inputMode === 'text'
                  ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                  : 'text-[#31372B] hover:bg-[#E8DEC8]/45'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Text Input</span>
            </button>
          </div>
        </div>

        {/* Multilingual Response Language Selector */}
        <div className="glass-surface flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-[#31372B]">
            <Globe className="w-4 h-4 text-[#C93B2B]" />
            <span>Response Language:</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {([
              { key: 'auto', label: 'Auto (Match Input)' },
              { key: 'en', label: 'English' },
              { key: 'si', label: 'සිංහල (Sinhala)' },
              { key: 'ta', label: 'தமிழ் (Tamil)' },
            ] as const).map(({ key, label }) => {
              const isSelected = selectedResponseLanguage === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSelectedResponseLanguage(key);
                    if (key !== 'auto') {
                      setDetectedLangCode(key);
                      setDetectedLangName(label);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium backdrop-blur-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-[#31372B] text-[#FAF7EE] shadow-[0_8px_18px_-6px_rgba(49,55,43,0.4)]'
                      : 'bg-[#FAF7EE]/58 hover:bg-[#FAF7EE]/85 text-[#31372B] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* VOICE INPUT WORKFLOW */}
        {inputMode === 'voice' && (
          <div className="space-y-3">
            <p className="text-xs text-[#5C6355] leading-relaxed">
              Click <strong className="text-[#31372B]">Start Voice Recording</strong> to speak in Sinhala, Tamil, or English. Microphone permission is requested only when recording starts.
            </p>

            {/* Recording Controls */}
            {!isRecording && !isTranscribing && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleStartVoiceRecording}
                  className="findora-btn-coral px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Mic className="w-4 h-4" />
                  <span>Start Voice Recording</span>
                </button>

                {transcriptText && (
                  <button
                    type="button"
                    onClick={() => {
                      setTranscriptText('');
                      setQuery('');
                      setTranslatedEnglish(null);
                    }}
                    className="glass-btn-secondary px-3 py-2.5 rounded-xl text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[#5C6355]" />
                    <span>Clear Transcript</span>
                  </button>
                )}
              </div>
            )}

            {/* Active Recording State */}
            {isRecording && (
              <div className="findora-glass-dark p-4 text-[#FAF7EE] rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#F95C4B] animate-pulse" />
                    <span className="text-xs font-semibold">Listening... Speak clearly into your microphone</span>
                  </div>
                  <span className="font-mono text-xs font-bold px-2.5 py-0.5 bg-white/10 rounded-lg text-[#FAF7EE] tabular-nums">
                    {formatSeconds(recordingSeconds)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleStopVoiceRecording}
                    className="findora-btn-coral px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <MicOff className="w-4 h-4" />
                    <span>Stop Recording &amp; Transcribe</span>
                  </button>
                </div>
              </div>
            )}

            {/* Transcribing Loader */}
            {isTranscribing && (
              <div className="glass-surface p-3 rounded-xl flex items-center gap-2.5 text-xs text-[#31372B]">
                <RefreshCw className="w-4 h-4 text-[#C93B2B] animate-spin" />
                <span>Transcribing audio &amp; detecting language...</span>
              </div>
            )}

            {/* Microphone Permission Denied Notice */}
            {micPermissionDenied && (
              <div className="p-4 bg-amber-50/75 backdrop-blur-xl rounded-2xl text-xs text-amber-950 space-y-2 shadow-[0_10px_24px_-10px_rgba(180,83,9,0.14),inset_0_1px_0_rgba(255,255,255,0.7)]">
                <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                  <span>Microphone Access Blocked</span>
                </div>
                <p className="text-xs leading-relaxed">
                  Allow microphone access in browser settings or switch to <strong>Text Input</strong> to type directly.
                </p>
                <button
                  type="button"
                  onClick={() => setInputMode('text')}
                  className="findora-btn-obsidian px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Switch to Text Input
                </button>
              </div>
            )}

            {voiceNotice && !micPermissionDenied && (
              <div className="glass-surface p-3 rounded-xl text-xs text-[#31372B] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Info className="w-4 h-4 text-[#C93B2B] shrink-0" />
                  <span className="truncate">{voiceNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setVoiceNotice(null)}
                  className="text-[#5C6355] hover:text-[#31372B] font-bold px-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Editable Transcript & Translation Review */}
            {transcriptText && (
              <div className="glass-surface space-y-3 p-4 rounded-3xl">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="font-semibold text-[#31372B] flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-[#C93B2B]" />
                      Detected: {detectedLangName}
                    </span>
                    {transcriptionConfidence && (
                      <span className="text-[#5C6355] font-mono tabular-nums">
                        · {transcriptionConfidence}% confidence
                      </span>
                    )}
                    {isLowConfidence && (
                      <span className="text-amber-700 font-medium">
                        · Review suggested
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[#C93B2B] font-medium">
                    Review &amp; edit before searching
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#31372B] flex items-center justify-between">
                      <span>Spoken Transcript ({detectedLangName})</span>
                      <span className="text-[11px] text-[#5C6355] font-normal">Editable</span>
                    </label>
                    <textarea
                      rows={3}
                      value={transcriptText}
                      onChange={(e) => {
                        setTranscriptText(e.target.value);
                      }}
                      className="glass-input w-full p-2.5 text-xs rounded-xl resize-none leading-relaxed"
                      placeholder="Transcribed speech..."
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#31372B] flex items-center justify-between">
                      <span>Search Text (English Query)</span>
                      <span className="text-[11px] text-[#C93B2B] font-normal">Used for lookup</span>
                    </label>
                    <textarea
                      rows={3}
                      value={translatedEnglish || transcriptText}
                      onChange={(e) => {
                        setTranslatedEnglish(e.target.value);
                        setQuery(e.target.value);
                      }}
                      className="glass-input w-full p-2.5 text-xs rounded-xl resize-none leading-relaxed"
                      placeholder="English search translation..."
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-[#5C6355]">
                  <span className="font-semibold text-[#31372B]">Reply Language:</span>
                  {(['auto', 'en', 'si', 'ta'] as const).map(lCode => {
                    const lName = lCode === 'auto' ? 'Auto-Detect' : lCode === 'si' ? 'සිංහල (Sinhala)' : lCode === 'ta' ? 'தமிழ் (Tamil)' : 'English';
                    const active = selectedResponseLanguage === lCode;
                    return (
                      <button
                        key={lCode}
                        type="button"
                        onClick={() => {
                          setSelectedResponseLanguage(lCode);
                          if (lCode !== 'auto') {
                            setDetectedLangCode(lCode);
                            setDetectedLangName(lName);
                          }
                        }}
                        className={`px-3 py-1 rounded-full text-[11px] font-medium backdrop-blur-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#31372B] text-[#FAF7EE]'
                            : 'bg-[#FAF7EE]/58 text-[#31372B] hover:bg-[#FAF7EE]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]'
                        }`}
                      >
                        {lName}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleExecuteConsultation(translatedEnglish || transcriptText)}
                    disabled={isConsulting || !((translatedEnglish || transcriptText).trim())}
                    className="findora-btn-coral px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{isConsulting ? 'Searching Literature...' : 'Search Verified Literature'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStartVoiceRecording}
                    className="glass-btn-secondary px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Record Again
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTranscriptText('');
                      setQuery('');
                      setTranslatedEnglish(null);
                      setActiveWorkflowStage('idle');
                      setVoiceNotice('Transcript cleared.');
                    }}
                    className="px-2.5 py-2 text-[#5C6355] hover:text-red-600 text-xs font-medium cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Discard</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TEXT INPUT WORKFLOW */}
        {inputMode === 'text' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#31372B] flex items-center justify-between">
                <span>Symptom, Condition, or Herb Name</span>
                <span className="text-[11px] text-[#5C6355] font-normal">Supports Sinhala, Tamil &amp; English</span>
              </label>

              <textarea
                rows={3}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    handleExecuteConsultation();
                  }
                }}
                placeholder="Describe symptoms or a botanical query (e.g. 'Gotu Kola for gastritis', 'බඩේ දැවිල්ල', 'மூட்டு வலிக்கு மூலிகை')..."
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[#5C6355] text-[11px] font-medium">Common topics:</span>
              {[
                'Gotu Kola (Centella asiatica)',
                'Gastritis & Acid Reflux (බඩේ දැවිල්ල)',
                'Kothalahimbutu (Salacia reticulata)',
                'Neem / Kohomba (කොහොඹ)',
                'Joint Mobility (සන්ධි වේදනා)',
                'Iramusu (Hemidesmus indicus)',
                'Komarika (Aloe Vera)'
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    const clean = chip.split(' (')[0];
                    setQuery(clean);
                    handleExecuteConsultation(clean);
                  }}
                  className="px-3 py-1.5 bg-[#FAF7EE]/58 hover:bg-[#FAF7EE]/85 backdrop-blur-xl text-[#31372B] rounded-full text-[11px] font-medium transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]"
                >
                  {chip}
                </button>
              ))}
            </div>

            <div className="pt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleExecuteConsultation()}
                disabled={isConsulting || !query.trim()}
                className="findora-btn-coral px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{isConsulting ? 'Searching...' : 'Search Literature & Practitioners'}</span>
              </button>
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="glass-btn-secondary px-3.5 py-2.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {/* LOCATION & DISTANCE FILTER */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-3">
          <div className="md:col-span-2 space-y-1.5">
            <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
              <label className="font-semibold text-[#31372B] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#C93B2B]" />
                <span>Find Clinics &amp; Dispensaries Near</span>
              </label>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleRequestCurrentLocation}
                  disabled={isLocating}
                  className="glass-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Navigation className="w-3 h-3 text-[#C93B2B]" />
                  <span>{isLocating ? 'Locating...' : 'Current Location'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsMapPickerOpen(true)}
                  className="glass-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <MapPin className="w-3 h-3 text-[#C93B2B]" />
                  <span>Pick Pin</span>
                </button>
              </div>
            </div>

            <input
              type="text"
              value={selectedAddress}
              onChange={(e) => setSelectedAddress(e.target.value)}
              placeholder="e.g. Kandy, Colombo, Galle, Negombo..."
              className="glass-input w-full px-3.5 py-2 rounded-xl text-xs"
            />

            {locationNotice && (
              <p className="text-xs text-[#5C6355] flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#C93B2B]" />
                <span>{locationNotice}</span>
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#31372B]">
              <span>Search Radius</span>
              <span className="font-mono text-[#C93B2B] tabular-nums">{distanceRadiusKm} km</span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              step={5}
              value={distanceRadiusKm}
              onChange={(e) => setDistanceRadiusKm(Number(e.target.value))}
              className="w-full accent-[#F95C4B] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-[#5C6355] font-mono tabular-nums">
              <span>5 km</span>
              <span>25 km</span>
              <span>50 km</span>
              <span>100 km</span>
            </div>
          </div>
        </div>
      </div>

      {/* ERROR MESSAGE DISPLAY */}
      {consultError && (
        <div className="p-3.5 bg-red-50/75 backdrop-blur-xl rounded-2xl text-xs text-red-700 flex items-center justify-between gap-2 shadow-[0_8px_20px_-8px_rgba(185,28,28,0.14),inset_0_1px_0_rgba(255,255,255,0.7)]">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{consultError}</span>
          </div>
          <button
            type="button"
            onClick={() => handleExecuteConsultation()}
            className="px-3 py-1 bg-[#FAF7EE]/75 hover:bg-red-100/80 text-red-800 rounded-xl font-semibold shrink-0 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
          >
            Retry
          </button>
        </div>
      )}

      {/* CONSULTATION RESULTS DISPLAY */}
      {consultResult && (
        <div className="space-y-6">
          {/* KEY TOPICS EXTRACTED */}
          <div className="findora-glass p-4 sm:p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-[#C93B2B]" />
                <h3 className="font-editorial font-bold text-base text-[#31372B]">
                  Identified Symptoms &amp; Search Terms
                </h3>
              </div>
              <span className="text-xs text-[#5C6355]">Educational Lookup Only</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-[#5C6355] block">
                  Stated Symptoms
                </span>
                <p className="text-xs text-[#31372B] font-medium leading-relaxed">
                  {consultResult.extractedSymptoms && consultResult.extractedSymptoms.length > 0
                    ? consultResult.extractedSymptoms.join(' · ')
                    : consultResult.statedConcern}
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-[#5C6355] block">
                  Mentioned Conditions
                </span>
                <p className="text-xs font-semibold text-[#C93B2B] leading-relaxed">
                  {consultResult.mentionedDiseases && consultResult.mentionedDiseases.length > 0
                    ? consultResult.mentionedDiseases.join(' · ')
                    : <span className="font-normal text-[#5C6355]">None specified</span>}
                </p>
              </div>

              <div className="space-y-1 sm:col-span-2 md:col-span-1">
                <span className="text-[11px] font-semibold text-[#5C6355] block">
                  Matched Keywords
                </span>
                <p className="text-[11px] font-mono text-[#31372B] leading-relaxed">
                  {consultResult.searchKeywords && consultResult.searchKeywords.length > 0
                    ? consultResult.searchKeywords.slice(0, 6).join(' · ')
                    : <span className="font-sans text-xs text-[#5C6355]">N/A</span>}
                </p>
              </div>
            </div>

            {consultResult.uncertaintyNotes && consultResult.uncertaintyNotes.length > 0 && (
              <div className="glass-surface p-3 rounded-xl text-xs text-[#5C6355] flex items-start gap-2">
                <Info className="w-4 h-4 text-[#C93B2B] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#31372B]">Note:</strong> {consultResult.uncertaintyNotes.join(' ')}
                </span>
              </div>
            )}
          </div>

          {/* SPOKEN EXPLANATION & AUDIO PLAYER */}
          <div className={`p-5 sm:p-6 rounded-3xl transition-all ${
            consultResult.isAcuteEmergency
              ? 'bg-red-50/75 backdrop-blur-2xl text-red-950 shadow-[0_14px_34px_-12px_rgba(185,28,28,0.18),inset_0_1px_0_rgba(255,255,255,0.75)]'
              : 'findora-glass text-[#31372B]'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  consultResult.isAcuteEmergency ? 'bg-red-600 text-white' : 'bg-[#F95C4B]/12 text-[#C93B2B]'
                }`}>
                  <Volume2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-editorial font-bold text-base text-[#31372B]">
                      {consultResult.isAcuteEmergency ? 'Urgent Spoken Notice' : 'Spoken Overview'}
                    </h3>
                    <span className="text-xs text-[#5C6355]">
                      · {consultResult.languageName}
                    </span>
                  </div>
                  <p className="text-xs text-[#5C6355] mt-0.5">
                    {consultResult.isAcuteEmergency
                      ? 'Immediate urgent care notice in your language'
                      : 'Audio summary based on matching educational records'}
                  </p>
                </div>
              </div>

              {/* AUDIO CONTROLS */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {!isPlayingAudio ? (
                  <button
                    type="button"
                    onClick={handlePlaySpokenAudio}
                    className="findora-btn-coral px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    title="Play spoken explanation"
                    aria-label="Play spoken explanation"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isAudioPaused ? 'Resume' : 'Play'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handlePauseSpokenAudio}
                    className="glass-btn-secondary px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    title="Pause spoken audio"
                    aria-label="Pause spoken audio"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleStopAllAudio}
                  className="glass-btn-secondary px-2.5 py-2 rounded-xl text-xs font-medium cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
                  title="Stop spoken audio"
                  aria-label="Stop spoken audio"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>

                <button
                  type="button"
                  onClick={handleReplaySpokenAudio}
                  className="glass-btn-secondary px-2.5 py-2 rounded-xl text-xs font-medium cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
                  title="Replay from beginning"
                  aria-label="Replay spoken explanation"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Replay</span>
                </button>

                <div className="glass-surface flex items-center p-0.5 rounded-xl">
                  {[0.8, 1.0, 1.2].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => handleSetPlaybackSpeed(spd)}
                      className={`px-2 py-1 text-[11px] font-mono font-semibold rounded-lg cursor-pointer transition-colors tabular-nums ${
                        playbackSpeed === spd
                          ? 'bg-[#31372B] text-[#FAF7EE]'
                          : 'text-[#5C6355] hover:text-[#31372B]'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {isPlayingAudio && (
              <div className="pt-3 pb-1 flex items-center gap-2.5 text-xs text-[#C93B2B]">
                <div className="flex items-center gap-1 h-3.5">
                  <span className="w-1 bg-[#F95C4B] rounded-full animate-pulse h-3" />
                  <span className="w-1 bg-[#31372B] rounded-full animate-pulse h-3.5" style={{ animationDelay: '150ms' }} />
                  <span className="w-1 bg-[#F95C4B] rounded-full animate-pulse h-2" style={{ animationDelay: '300ms' }} />
                  <span className="w-1 bg-[#31372B] rounded-full animate-pulse h-3.5" style={{ animationDelay: '450ms' }} />
                </div>
                <span className="text-xs font-semibold">
                  Playing in {consultResult.languageName} ({playbackSpeed}x)
                </span>
              </div>
            )}

            <div className="glass-surface mt-3 p-4 rounded-2xl space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#5C6355]">
                <span>Summary Transcript</span>
                <span>
                  {consultResult.audio?.available ? 'Voice Audio Ready' : 'Browser Speech Available'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#31372B] leading-relaxed">
                &ldquo;{consultResult.synthesis.spokenExplanation || consultResult.synthesis.empatheticAcknowledgement}&rdquo;
              </p>
            </div>

            {audioPlaybackNotice && (
              <div className="glass-surface mt-2.5 text-xs text-[#5C6355] flex items-center gap-1.5 p-2.5 rounded-xl">
                <Info className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                <span>{audioPlaybackNotice}</span>
              </div>
            )}
          </div>

          {/* STRUCTURED CONSULTATION SUMMARY */}
          <div className="findora-glass rounded-3xl p-5 sm:p-6 text-[#31372B] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C93B2B]" />
                <h2 className="font-editorial font-bold text-base sm:text-lg text-[#31372B]">
                  Traditional Literature Summary
                </h2>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#5C6355]">
                <Globe className="w-3.5 h-3.5 text-[#C93B2B]" />
                <span className="font-semibold text-[#31372B]">{consultResult.languageName}</span>
                <span>·</span>
                <span>Query: {consultResult.statedConcern}</span>
              </div>
            </div>

            <div className="glass-surface p-3.5 rounded-2xl space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355] block">
                Overview
              </span>
              <p className="text-xs sm:text-sm text-[#31372B] leading-relaxed">
                {consultResult.synthesis.empatheticAcknowledgement}
              </p>
            </div>

            {consultResult.synthesis.diseaseFindingSummary && (
              <div className="glass-surface p-3.5 rounded-2xl space-y-1">
                <span className="text-[11px] font-semibold text-[#5C6355] block">
                  Condition Reference
                </span>
                <p className="text-xs text-[#31372B] leading-relaxed">
                  {consultResult.synthesis.diseaseFindingSummary}
                </p>
              </div>
            )}

            <div className="glass-surface p-3.5 rounded-2xl space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355] block">
                Documented Traditional Uses
              </span>
              <p className="text-xs text-[#31372B] leading-relaxed">
                {consultResult.synthesis.traditionalUseSummary}
              </p>
            </div>

            {consultResult.synthesis.treatmentDetailsOmittedNotice && (
              <div className="p-3.5 bg-amber-50/75 backdrop-blur-xl rounded-2xl text-xs text-amber-950 flex items-start gap-2 shadow-[0_8px_20px_-8px_rgba(180,83,9,0.12),inset_0_1px_0_rgba(255,255,255,0.7)]">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Notice:</strong> {consultResult.synthesis.treatmentDetailsOmittedNotice}
                </span>
              </div>
            )}

            <div className="p-3.5 bg-[#E8DEC8]/42 backdrop-blur-xl rounded-2xl text-xs space-y-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
              <div className="flex items-center gap-1.5 font-semibold text-[#31372B]">
                <ShieldCheck className="w-4 h-4 text-[#C93B2B]" />
                <span>Verification Level (V0)</span>
              </div>
              <p className="text-xs text-[#5C6355] leading-relaxed">
                {consultResult.synthesis.verificationNotice}
              </p>
            </div>

            <div className="p-3.5 bg-amber-50/75 backdrop-blur-xl rounded-2xl text-xs space-y-1 shadow-[0_8px_20px_-8px_rgba(180,83,9,0.12),inset_0_1px_0_rgba(255,255,255,0.7)]">
              <div className="flex items-center gap-1.5 font-semibold text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Safety &amp; Clinical Disclaimer</span>
              </div>
              <p className="text-xs text-amber-900 leading-relaxed">
                {consultResult.synthesis.safetyCautions}
              </p>
            </div>

            <div className="glass-surface p-3.5 rounded-2xl space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355] block">
                Recommended Next Steps
              </span>
              <p className="text-xs font-semibold text-[#31372B] leading-relaxed">
                {consultResult.synthesis.nextStepGuidance}
              </p>
            </div>
          </div>

          {/* MATCHED REFERENCE RECORDS */}
          <div className="findora-glass rounded-3xl p-5 sm:p-6 text-[#31372B] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#C93B2B]" />
                <div>
                  <h3 className="font-editorial font-bold text-base text-[#31372B]">
                    Matched Reference Records
                  </h3>
                  <p className="text-xs text-[#5C6355]">
                    Traditional botany &amp; condition reference entries
                  </p>
                </div>
              </div>

              <span className={`text-xs font-semibold tabular-nums shrink-0 ${
                consultResult.database.recordsCount > 0
                  ? 'text-[#C93B2B]'
                  : 'text-amber-800'
              }`}>
                {consultResult.database.recordsCount > 0
                  ? `${consultResult.database.recordsCount} Record(s) Found`
                  : 'No Matching Records'}
              </span>
            </div>

            {consultResult.database.recordsCount === 0 && (
              <div className="glass-surface p-4 rounded-2xl text-xs space-y-2.5">
                <div className="flex items-center gap-2 font-semibold text-[#31372B]">
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                  <span>No Matching Records Found</span>
                </div>
                <p className="text-[#5C6355] leading-relaxed">
                  No matching reference records were found for this inquiry. Please consult a qualified physician or registered practitioner for medical evaluation.
                </p>
                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExecuteConsultation()}
                    className="glass-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Search</span>
                  </button>
                </div>
              </div>
            )}

            {/* Traditional Medicine Records */}
            {consultResult.database.medicineRecords && consultResult.database.medicineRecords.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 font-semibold text-xs text-[#31372B]">
                  <Leaf className="w-3.5 h-3.5 text-[#C93B2B]" />
                  <span>Botanical &amp; Remedy References ({consultResult.database.medicineRecords.length})</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {consultResult.database.medicineRecords.map((med: TraditionalMedicineKnowledgeRecord) => (
                    <div
                      key={med.id}
                      className="glass-surface p-4 rounded-2xl space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-[#31372B]">
                            {med.title}
                          </div>
                          {med.botanical_name && (
                            <div className="text-xs italic text-[#5C6355]">
                              {med.botanical_name}
                            </div>
                          )}
                        </div>
                        <span className="text-[11px] font-medium text-[#C93B2B] shrink-0">
                          {med.record_type || 'Botanical'}
                        </span>
                      </div>

                      {(med.sinhala_name || med.tamil_name || med.common_names) && (
                        <div className="text-xs text-[#5C6355] flex flex-wrap gap-2 pt-1">
                          {med.sinhala_name && <span>සිංහල: <strong className="text-[#31372B]">{med.sinhala_name}</strong></span>}
                          {med.tamil_name && <span>தமிழ்: <strong className="text-[#31372B]">{med.tamil_name}</strong></span>}
                          {med.common_names && <span>· {med.common_names}</span>}
                        </div>
                      )}

                      {med.traditional_use && (
                        <div className="pt-1 text-xs text-[#31372B] space-y-0.5 leading-relaxed">
                          <strong>Traditional Use:</strong>
                          <p className="text-[#5C6355]">{med.traditional_use}</p>
                        </div>
                      )}

                      {med.caution && (
                        <div className="p-3 bg-amber-50/75 backdrop-blur-xl rounded-2xl text-xs text-amber-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
                          <strong>Caution:</strong> {med.caution}
                        </div>
                      )}

                      <div className="text-[11px] text-[#5C6355] pt-1 flex items-center justify-between">
                        <span>Source: {med.source_reference || med.document_title}</span>
                        <span className="font-mono">{med.verification_level}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Human Disease Records */}
            {consultResult.database.diseaseRecords && consultResult.database.diseaseRecords.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <div className="flex items-center gap-1.5 font-semibold text-xs text-[#31372B]">
                  <BookOpen className="w-3.5 h-3.5 text-[#C93B2B]" />
                  <span>Condition References ({consultResult.database.diseaseRecords.length})</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {consultResult.database.diseaseRecords.map((rec: HumanDiseaseMasterRecord) => (
                    <div
                      key={rec.id}
                      className="glass-surface p-4 rounded-2xl space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-[#31372B]">
                            {rec.disease_name}
                          </div>
                          {rec.scientific_name && (
                            <div className="text-xs italic text-[#5C6355]">
                              {rec.scientific_name}
                            </div>
                          )}
                        </div>
                        <span className={`text-[11px] font-semibold shrink-0 ${
                          rec.is_acute_emergency
                            ? 'text-red-700'
                            : 'text-[#5C6355]'
                        }`}>
                          {rec.is_acute_emergency ? 'Emergency' : rec.verification_status || 'Reference'}
                        </span>
                      </div>

                      {(rec.sinhala_name || rec.tamil_name || (rec.alternate_names && rec.alternate_names.length > 0)) && (
                        <div className="text-xs text-[#5C6355] flex flex-wrap gap-2 pt-1">
                          {rec.sinhala_name && <span>සිංහල: <strong className="text-[#31372B]">{rec.sinhala_name}</strong></span>}
                          {rec.tamil_name && <span>தமிழ்: <strong className="text-[#31372B]">{rec.tamil_name}</strong></span>}
                          {rec.alternate_names && rec.alternate_names.length > 0 && (
                            <span>· {rec.alternate_names.join(', ')}</span>
                          )}
                        </div>
                      )}

                      {rec.symptoms && rec.symptoms.length > 0 && (
                        <div className="space-y-0.5 pt-1">
                          <span className="text-[11px] font-semibold text-[#5C6355] block">
                            Documented Symptoms
                          </span>
                          <p className="text-[11px] text-[#31372B] leading-relaxed">
                            {rec.symptoms.join(' · ')}
                          </p>
                        </div>
                      )}

                      {(rec.symptom_description || rec.treatment_summary) && (
                        <div className="pt-1 text-xs text-[#5C6355] space-y-1 leading-relaxed">
                          {rec.symptom_description && (
                            <div><strong className="text-[#31372B]">Description:</strong> {rec.symptom_description}</div>
                          )}
                          {rec.treatment_summary && (
                            <div><strong className="text-[#31372B]">Reference Summary:</strong> {rec.treatment_summary}</div>
                          )}
                        </div>
                      )}

                      {(rec.safety_cautions || rec.emergency_warning) && (
                        <div className="p-3 bg-amber-50/75 backdrop-blur-xl rounded-2xl text-xs text-amber-950 space-y-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
                          <div className="font-semibold flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>Safety &amp; Caution</span>
                          </div>
                          <p className="text-[11px] leading-relaxed">
                            {rec.emergency_warning || rec.safety_cautions}
                          </p>
                        </div>
                      )}

                      <div className="pt-1 text-[11px] text-[#5C6355] space-y-0.5">
                        <div className="font-semibold flex items-center justify-between text-[#31372B]">
                          <span>Educational Reference Only</span>
                          <span className="text-[#C93B2B]">{rec.medical_advice_allowed ? 'Supervised Info' : 'No Medical Advice'}</span>
                        </div>
                        <p>
                          Educational literature record only. Personalized clinical diagnosis and dosages are not provided.
                        </p>
                      </div>

                      <div className="text-[11px] text-[#5C6355] pt-1 flex flex-wrap items-center justify-between gap-1">
                        <span>Source: {rec.source_citation}</span>
                        <span className="font-mono font-medium">
                          {rec.verification_status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* LOCAL PRACTITIONER & APOTHECARY DIRECTORY LISTINGS */}
          <div className="findora-glass rounded-3xl p-5 sm:p-6 text-[#31372B] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-[#C93B2B]" />
                <h3 className="font-editorial font-bold text-base text-[#31372B]">
                  Local Practitioners &amp; Dispensaries
                </h3>
              </div>
              <span className="text-xs text-[#5C6355] tabular-nums">
                {selectedAddress ? `Near ${selectedAddress} (${distanceRadiusKm} km)` : `Within ${distanceRadiusKm} km`}
              </span>
            </div>

            <p className="text-xs text-[#5C6355] leading-relaxed">
              {consultResult.marketplaceDisclaimer}
            </p>

            {searchResults && (searchResults.practitioners.length > 0 || searchResults.medicineShops.length > 0) ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                {searchResults.practitioners.slice(0, 3).map((p) => (
                  <div key={p.id} className="glass-surface p-3.5 rounded-2xl text-xs space-y-1.5">
                    <div className="font-bold text-[#31372B] flex items-center justify-between gap-2">
                      <span className="truncate">{p.name}</span>
                      <span className="text-[11px] font-medium text-[#C93B2B] shrink-0">Practitioner</span>
                    </div>
                    <p className="text-xs text-[#5C6355]">{p.specialization || p.providerType}</p>
                    <p className="text-xs text-[#5C6355] flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#C93B2B]" />
                      <span>{p.city || p.address}</span>
                      {p.distanceKm != null && <span className="font-mono tabular-nums">({p.distanceKm} km)</span>}
                    </p>
                    {p.phone && (
                      <p className="text-xs font-mono text-[#31372B] flex items-center gap-1 tabular-nums">
                        <Phone className="w-3 h-3 text-[#C93B2B]" />
                        <span>{p.phone}</span>
                      </p>
                    )}
                  </div>
                ))}

                {searchResults.medicineShops.slice(0, 3).map((s) => (
                  <div key={s.id} className="glass-surface p-3.5 rounded-2xl text-xs space-y-1.5">
                    <div className="font-bold text-[#31372B] flex items-center justify-between gap-2">
                      <span className="truncate">{s.name}</span>
                      <span className="text-[11px] font-medium text-[#C93B2B] shrink-0">Dispensary</span>
                    </div>
                    <p className="text-xs text-[#5C6355] flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#C93B2B]" />
                      <span>{s.city || s.address}</span>
                      {s.distanceKm != null && <span className="font-mono tabular-nums">({s.distanceKm} km)</span>}
                    </p>
                    {s.phone && (
                      <p className="text-xs font-mono text-[#31372B] flex items-center gap-1 tabular-nums">
                        <Phone className="w-3 h-3 text-[#C93B2B]" />
                        <span>{s.phone}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#5C6355] py-2">
                No registered practitioners or dispensaries found within {distanceRadiusKm} km{selectedAddress ? ` of ${selectedAddress}` : ''}. Adjust the search radius above to broaden results.
              </p>
            )}
          </div>
        </div>
      )}

      {/* MAP PIN PICKER MODAL */}
      {isMapPickerOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="findora-glass-elevated rounded-3xl max-w-2xl w-full p-4 sm:p-6 relative text-[#31372B] max-h-[92dvh] overflow-y-auto">
            <RealGoogleMapPinPicker
              initialLat={selectedCoords?.lat}
              initialLng={selectedCoords?.lng}
              initialAddress={selectedAddress}
              title="Set Location for Practitioner Discovery"
              subtitle="Search any town in Sri Lanka, or drag the pin on Google Maps."
              confirmButtonText="Set Location"
              onConfirm={handleMapPinConfirm}
              onCancel={() => setIsMapPickerOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
