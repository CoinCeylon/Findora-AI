import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Sprout,
  ArrowLeft,
  Camera,
  Upload,
  Mic,
  MicOff,
  Square,
  MapPin,
  Navigation,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  BookOpen,
  ShoppingBag,
  Package,
  Truck,
  Store as StoreIcon,
  CheckCircle2,
  RefreshCw,
  X,
  Info,
  ExternalLink,
  FlipHorizontal,
  Eye,
  FileSearch,
  ChevronDown,
  ChevronUp,
  Languages,
  Volume2,
  Play,
  Pause,
  RotateCcw,
  VolumeX,
  CloudSun,
  CloudRain,
  Droplets,
  Wind,
  Thermometer
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  CropHealthAnalysisResponse,
  CropDiseaseReference,
  CropProductMatch,
  CropHealthLanguageCode,
  CropHealthCapabilitiesResponse,
  CropHealthTranslatedPayload,
  CropHealthSpeechResponse
} from '../types';
import { RealGoogleMapPinPicker, GoogleMapPinPickerResult } from './RealGoogleMapPinPicker';
import { ProductImage } from './ProductImage';
import { getSupabaseClient } from '../utils/supabaseClient';

const CROP_OPTIONS = [
  { value: 'unknown', label: 'Unknown / Let AI Help Identify' },
  { value: 'Rice / Paddy', label: 'Rice / Paddy (වී / நெல்)' },
  { value: 'Tomato', label: 'Tomato (තක්කාලි / தக்காளி)' },
  { value: 'Chili / Pepper', label: 'Chili / Pepper (මිරිස් / மிளகாய்)' },
  { value: 'Potato', label: 'Potato (අල / உருளைக்கிழங்கு)' },
  { value: 'Coconut', label: 'Coconut (පොල් / தென்னை)' },
  { value: 'Banana', label: 'Banana / Plantain (කෙසෙල් / வாழை)' },
  { value: 'Okra / Cucumber / Beans', label: 'Cucurbits, Okra & Beans' },
  { value: 'Eggplant / Brinjal', label: 'Eggplant / Brinjal (වම්බටු / கத்தரிக்காய்)' },
  { value: 'Onion', label: 'Onion / Shallot' },
  { value: 'Tea', label: 'Tea' },
  { value: 'other', label: 'Other Crop (Describe below)' }
];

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

const DEFAULT_CROP_LANGUAGES: Array<{
  code: CropHealthLanguageCode;
  name: string;
  nativeName: string;
  bcp47: string;
}> = [
  { code: 'en', name: 'English', nativeName: 'English', bcp47: 'en-US' },
  { code: 'si', name: 'Sinhala', nativeName: 'සිංහල', bcp47: 'si-LK' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', bcp47: 'ta-LK' }
];

function buildLocalEnglishSpokenScript(analysis: CropHealthAnalysisResponse): string {
  const va = analysis.visualAssessment;
  const refs = analysis.verifiedReferences || [];
  const matches = analysis.productMatches || [];
  const parts: string[] = [];

  if (analysis.isInconclusive) {
    parts.push(
      'Here is a quick screening note on your crop photo. The current image is not clear enough for reliable visual screening, so please do not treat this as a diagnosis.'
    );
    if (va.imageQualitySummary) parts.push(va.imageQualitySummary);
    if (va.photoGuidance?.length) {
      parts.push(`To get a clearer look, try these tips: ${va.photoGuidance.slice(0, 2).join(' ')}`);
    }
  } else {
    const cropLabel = va.likelyCrop || 'an unidentified crop';
    const partLabel = va.affectedPlantPart ? ` affecting the ${va.affectedPlantPart}` : '';
    parts.push(
      `Here is your preliminary crop screening summary. This visual check looks at ${cropLabel}${partLabel}, and is meant to guide your next check rather than serve as a laboratory diagnosis.`
    );
    if (va.observedSymptoms?.length) {
      parts.push(`Visible signs noted include ${va.observedSymptoms.slice(0, 3).join('; ')}.`);
    }
    if (va.possibleConditions?.length) {
      const top = va.possibleConditions
        .slice(0, 2)
        .map(c => `${c.name} (${c.likelihood} likelihood)`)
        .join(' or ');
      parts.push(`Possible causes worth checking are ${top}.`);
    }
  }

  if (refs.length > 0) {
    const firstRef = refs[0];
    parts.push(
      `From verified agricultural extension guidance for ${firstRef.conditionName}, recommended first steps include: ${firstRef.culturalAndIpmPractices.slice(0, 2).join(' ')}`
    );
    parts.push(`For safety, ${firstRef.safetyAndPpeNotes}`);
  } else if (!analysis.isInconclusive) {
    parts.push(
      'No verified agricultural extension guide matched with high enough confidence to recommend specific treatments.'
    );
  }

  if (matches.length > 0) {
    parts.push(
      `We also found ${matches.length} matching agricultural supply listing${matches.length === 1 ? '' : 's'} at nearby approved stores.`
    );
  }

  if (analysis.liveWeather?.available) {
    parts.push(
      `Current field weather in ${analysis.liveWeather.locationName} is ${analysis.liveWeather.weatherCondition}${analysis.liveWeather.temperatureC !== null ? ` at ${analysis.liveWeather.temperatureC} degrees Celsius` : ''}${analysis.liveWeather.humidityPercent !== null ? ` with ${analysis.liveWeather.humidityPercent} percent humidity` : ''}. Spraying guidance: ${analysis.liveWeather.sprayingHeadline}.`
    );
  }

  parts.push(
    'Before applying any spray or chemical treatment, please verify the cause with a local Department of Agriculture Agricultural Instructor or call 1920 Krushi Advisory.'
  );

  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 1380);
}

export const CropHealthView: React.FC = () => {
  const {
    setActiveView,
    location,
    setLocation,
    setIsLocationModalOpen,
    formatDisplayPrice,
    addToBasket,
    openProductDetail,
    currentUser
  } = useApp();

  // Crop & Symptom Inputs
  const [selectedCrop, setSelectedCrop] = useState<string>('unknown');
  const [customCropDescription, setCustomCropDescription] = useState<string>('');
  const [symptomText, setSymptomText] = useState<string>('');
  const [symptomLanguage, setSymptomLanguage] = useState<string>('auto');

  // Image Upload & Live Camera State
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [imageFileName, setImageFileName] = useState<string | null>(null);
  const [imageSizeKb, setImageSizeKb] = useState<number | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState<boolean>(false);

  // Voice Symptom Input State
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceDetectedLang, setVoiceDetectedLang] = useState<string | null>(null);

  // Location Picker State (uses existing Findora Location state + inline RealGoogleMapPinPicker)
  const [isInlineMapOpen, setIsInlineMapOpen] = useState<boolean>(false);
  const [isLocatingGps, setIsLocatingGps] = useState<boolean>(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  // Consent State
  const [consentToAnalyze, setConsentToAnalyze] = useState<boolean>(false);
  const [consentToSaveSummary, setConsentToSaveSummary] = useState<boolean>(false);

  // Analysis Execution & Results
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisStepLabel, setAnalysisStepLabel] = useState<string>('');
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [result, setResult] = useState<CropHealthAnalysisResponse | null>(null);
  const [analysisSessionId, setAnalysisSessionId] = useState<string>('');
  const [addedProductIds, setAddedProductIds] = useState<Record<string, boolean>>({});

  // Results Language, Grounded Translation & Spoken Advisor Audio State
  const [capabilities, setCapabilities] = useState<CropHealthCapabilitiesResponse | null>(null);
  const [resultLanguage, setResultLanguage] = useState<CropHealthLanguageCode>('en');
  const [translatedCache, setTranslatedCache] = useState<Record<string, CropHealthTranslatedPayload>>({});
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [translationError, setTranslationError] = useState<string | null>(null);

  const [audioCache, setAudioCache] = useState<Record<string, CropHealthSpeechResponse>>({});
  const [audioPlaybackState, setAudioPlaybackState] = useState<'idle' | 'loading' | 'playing' | 'paused'>('idle');
  const [audioPlaybackRate, setAudioPlaybackRate] = useState<number>(1.0);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [showSpokenScript, setShowSpokenScript] = useState<boolean>(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);

  // Verified Extension Reference Browser
  const [showRefLibrary, setShowRefLibrary] = useState<boolean>(false);
  const [refLibrary, setRefLibrary] = useState<CropDiseaseReference[]>([]);
  const [isLoadingRefs, setIsLoadingRefs] = useState<boolean>(false);
  const [refError, setRefError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const analysisAbortControllerRef = useRef<AbortController | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const speechUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const activeTranslateKeyRef = useRef<string>('');
  const activeSpeechKeyRef = useRef<string>('');

  const stopCameraStream = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(t => {
        try {
          t.stop();
        } catch (_e) {}
      });
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraOpen(false);
  }, []);

  const stopAllSpokenAudio = useCallback(() => {
    activeSpeechKeyRef.current = '';
    if (audioPlayerRef.current) {
      try {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.currentTime = 0;
        audioPlayerRef.current.onended = null;
        audioPlayerRef.current.onerror = null;
      } catch (_e) {}
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch (_e) {}
    }
    speechUtteranceRef.current = null;
    setAudioPlaybackState('idle');
    setAudioNotice(null);
    setAudioError(null);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      setPrefersReducedMotion(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
      if (mq.addEventListener) {
        mq.addEventListener('change', onChange);
      }
      return () => {
        if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      };
    }
  }, []);

  useEffect(() => {
    fetch('/api/crop-health/capabilities')
      .then(res => res.json())
      .then((data: CropHealthCapabilitiesResponse) => {
        if (data?.success && Array.isArray(data.supportedLanguages)) {
          setCapabilities(data);
        }
      })
      .catch(() => {});

    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then(devices => {
          setHasMultipleCameras(devices.filter(d => d.kind === 'videoinput').length > 1);
        })
        .catch(() => setHasMultipleCameras(false));
    }

    return () => {
      analysisAbortControllerRef.current?.abort('Crop Health page closed');
      analysisAbortControllerRef.current = null;
      stopCameraStream();
      stopAllSpokenAudio();
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        try {
          mediaRecorderRef.current.stop();
        } catch (_e) {}
      }
    };
  }, [stopCameraStream, stopAllSpokenAudio]);

  // ----------------------------------------------------------------
  // Image Upload & Camera Capture
  // ----------------------------------------------------------------
  const handleProcessFile = (file: File) => {
    setAnalysisError(null);
    setCameraError(null);
    const validMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validMimes.includes(file.type)) {
      setAnalysisError('Unsupported image format. Please choose a JPEG, PNG, or WebP photo.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setAnalysisError('Image exceeds the 10 MB limit. Please select or capture a smaller photo.');
      return;
    }

    setImageMimeType(file.type);
    setImageFileName(file.name);
    setImageSizeKb(Math.max(1, Math.round(file.size / 1024)));

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      setImageBase64(dataUrl);
      stopAllSpokenAudio();
      setResult(null);
      setResultLanguage('en');
      setTranslationError(null);
    };
    reader.onerror = () => {
      setAnalysisError('Unable to read the selected image file from your device.');
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleProcessFile(file);
    e.target.value = '';
  };

  const startLiveCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    setAnalysisError(null);
    stopCameraStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera streaming is not supported in this browser. Use "Device Camera / Photo" or file upload.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });
      cameraStreamRef.current = stream;
      setIsCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play().catch(() => {});
          };
        }
      }, 50);
    } catch (err: any) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setCameraError('Camera permission was denied. Allow camera access or upload an existing leaf photo.');
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setCameraError('No camera device found on this device. Please upload an image file.');
      } else {
        setCameraError(err?.message || 'Unable to start camera preview. Please upload a photo instead.');
      }
      setIsCameraOpen(false);
    }
  };

  const captureCameraFrame = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 960;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCameraStream();
    setPreviewUrl(dataUrl);
    setImageBase64(dataUrl);
    setImageMimeType('image/jpeg');
    setImageFileName(`crop-capture-${Date.now()}.jpg`);
    setImageSizeKb(Math.round((dataUrl.length * 0.75) / 1024));
    stopAllSpokenAudio();
    setResult(null);
    setResultLanguage('en');
    setTranslationError(null);
  };

  const clearSelectedPhoto = () => {
    stopCameraStream();
    stopAllSpokenAudio();
    setPreviewUrl(null);
    setImageBase64(null);
    setImageFileName(null);
    setImageSizeKb(null);
    setResult(null);
    setResultLanguage('en');
    setTranslationError(null);
    setAnalysisError(null);
  };

  // ----------------------------------------------------------------
  // Voice Symptom Input (/api/voice/transcribe)
  // ----------------------------------------------------------------
  const startVoiceRecording = async () => {
    setVoiceError(null);

    if (typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      setVoiceError('Microphone recording requires HTTPS. You can type your symptom notes directly below.');
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Audio recording is not supported in this browser. Please type your symptoms below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getBestSupportedAudioMime();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        if (recordingTimerRef.current) {
          clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        setIsRecording(false);

        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType || 'audio/webm' });
        if (audioBlob.size < 400) {
          setVoiceError('Recording was too short or silent. Please speak clearly for at least 1–2 seconds.');
          return;
        }

        setIsTranscribing(true);
        try {
          const formData = new FormData();
          const ext = (mimeType || 'audio/webm').includes('mp4') ? 'm4a' : 'webm';
          formData.append('audio', audioBlob, `crop-symptom.${ext}`);

          const res = await fetch('/api/voice/transcribe', {
            method: 'POST',
            body: formData
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.success) {
            throw new Error(data.error || `Transcription failed (HTTP ${res.status}).`);
          }

          const transcript = String(data.originalTranscript || data.transcript || '').trim();
          const englishSummary = String(data.translatedEnglish || '').trim();
          const combined =
            englishSummary && englishSummary.toLowerCase() !== transcript.toLowerCase()
              ? `${transcript} (${englishSummary})`
              : transcript;

          setSymptomText(prev => (prev.trim() ? `${prev.trim()}\n${combined}` : combined));
          setSymptomLanguage(String(data.detectedLanguage || 'auto'));
          setVoiceDetectedLang(data.languageName || data.detectedLanguage || null);
        } catch (err: any) {
          setVoiceError(err?.message || 'Unable to transcribe audio right now. Please type your symptoms.');
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds(prev => {
          if (prev >= 44) {
            stopVoiceRecording();
            return 45;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err: any) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setVoiceError('Microphone access was denied. Please grant permission or type your symptoms below.');
      } else {
        setVoiceError(err?.message || 'Unable to access microphone.');
      }
      setIsRecording(false);
    }
  };

  const stopVoiceRecording = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  // ----------------------------------------------------------------
  // Location Confirmation (reusing existing Findora Location tools)
  // ----------------------------------------------------------------
  const handleDetectGps = () => {
    setLocationNotice(null);
    if (!navigator.geolocation) {
      setLocationNotice('Browser geolocation is unavailable. Use the map pin picker to confirm your location.');
      return;
    }
    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setIsLocatingGps(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLocation({
          ...location,
          latitude: lat,
          longitude: lng,
          hasPinLocation: true,
          formattedAddress: `GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`
        });
        setLocationNotice('Device GPS coordinates applied.');
      },
      err => {
        setIsLocatingGps(false);
        setLocationNotice(
          err.code === 1
            ? 'Location permission denied. Select your pin on the interactive map instead.'
            : 'Unable to retrieve GPS signal. Select your pin on the map instead.'
        );
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const handleConfirmInlineMapPin = (pin: GoogleMapPinPickerResult) => {
    setLocation({
      ...location,
      country: pin.country || location.country || 'Sri Lanka',
      countryCode: pin.country === 'Sri Lanka' ? 'LK' : location.countryCode,
      province: pin.province || location.province,
      district: pin.district || location.district,
      city: pin.city || location.city,
      postalCode: pin.postalCode || location.postalCode,
      region: pin.formattedAddress || pin.city || location.region,
      latitude: pin.latitude,
      longitude: pin.longitude,
      formattedAddress: pin.formattedAddress,
      placeId: pin.placeId,
      hasPinLocation: true,
      isVerifiedPostal: Boolean(pin.postalCode)
    });
    setIsInlineMapOpen(false);
    setLocationNotice('Map pin location confirmed.');
  };

  // ----------------------------------------------------------------
  // Submit Crop Health Analysis
  // ----------------------------------------------------------------
  const handleAnalyzeSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (analysisAbortControllerRef.current) return;
    setAnalysisError(null);

    if (!imageBase64) {
      setAnalysisError('Please upload a clear photo or take a picture of the affected crop or leaf first.');
      return;
    }
    if (!consentToAnalyze) {
      setAnalysisError('Please confirm consent for transient photo analysis before submitting.');
      return;
    }

    const effectiveCrop =
      selectedCrop === 'other'
        ? customCropDescription.trim() || 'Unknown crop'
        : selectedCrop === 'unknown'
          ? customCropDescription.trim() || 'Unknown crop'
          : selectedCrop;

    setIsAnalyzing(true);
    setAnalysisStepLabel('Fetching live field weather & uploading photo for AI triage...');
    analysisAbortControllerRef.current?.abort('Replaced by a new crop analysis');
    const requestController = new AbortController();
    analysisAbortControllerRef.current = requestController;
    let requestTimedOut = false;
    const requestTimeout = setTimeout(() => {
      requestTimedOut = true;
      requestController.abort('Crop analysis request timed out');
    }, 95_000);

    const stageTimer1 = setTimeout(() => {
      setAnalysisStepLabel('Cross-checking observations & weather risk with verified references...');
    }, 1800);
    const stageTimer2 = setTimeout(() => {
      setAnalysisStepLabel('Searching nearby approved stores for verified supplies...');
    }, 3500);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const client = getSupabaseClient();
      if (client) {
        const { data } = await client.auth.getSession();
        if (data?.session?.access_token) {
          headers.Authorization = `Bearer ${data.session.access_token}`;
        }
      }

      // Resolve active zone GPS or attempt a fast non-blocking browser geolocation lookup if unpinned
      let scanLatitude: number | undefined =
        typeof location.latitude === 'number' && Number.isFinite(location.latitude) ? location.latitude : undefined;
      let scanLongitude: number | undefined =
        typeof location.longitude === 'number' && Number.isFinite(location.longitude) ? location.longitude : undefined;
      const scanLocationName = (location.city || location.country || 'Colombo').trim();

      if (
        (scanLatitude === undefined || scanLongitude === undefined) &&
        typeof navigator !== 'undefined' &&
        navigator.geolocation
      ) {
        try {
          const quickGeo = await new Promise<{ lat: number; lng: number } | null>(resolve => {
            const geoTimer = setTimeout(() => resolve(null), 1800);
            navigator.geolocation.getCurrentPosition(
              pos => {
                clearTimeout(geoTimer);
                resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
              },
              () => {
                clearTimeout(geoTimer);
                resolve(null);
              },
              { enableHighAccuracy: false, timeout: 1700, maximumAge: 300_000 }
            );
          });
          if (quickGeo) {
            scanLatitude = quickGeo.lat;
            scanLongitude = quickGeo.lng;
          }
        } catch (_geoErr) {
          // Non-blocking fallback to selected district/Colombo on server
        }
      }

      const res = await fetch('/api/crop-health/analyze', {
        method: 'POST',
        headers,
        signal: requestController.signal,
        body: JSON.stringify({
          imageBase64,
          mimeType: imageMimeType,
          cropInput: effectiveCrop,
          symptomDescription: symptomText.trim(),
          symptomLanguage,
          latitude: scanLatitude,
          longitude: scanLongitude,
          locationName: scanLocationName,
          consentToAnalyze,
          consentToSaveSummary: Boolean(currentUser && consentToSaveSummary),
          customerLocation: {
            hasPinLocation: Boolean(location.hasPinLocation),
            latitude: scanLatitude ?? location.latitude,
            longitude: scanLongitude ?? location.longitude,
            city: location.city,
            country: location.country
          }
        })
      });

      const data: CropHealthAnalysisResponse = await res.json().catch(() => ({} as any));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Crop health analysis failed (HTTP ${res.status}).`);
      }

      stopAllSpokenAudio();
      const newSessionId = `crop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setAnalysisSessionId(newSessionId);
      setResult(data);
      setResultLanguage('en');
      setTranslatedCache({});
      setAudioCache({});
      setTranslationError(null);
      setShowSpokenScript(false);
      setTimeout(() => {
        resultsRef.current?.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          block: 'start'
        });
      }, 120);
    } catch (err: any) {
      if (requestController.signal.aborted && analysisAbortControllerRef.current !== requestController) return;
      if (requestTimedOut) {
        setAnalysisError('Crop analysis took too long. Check your connection and retry with a smaller, clear photo.');
      } else if (requestController.signal.aborted) {
        setAnalysisError('Crop analysis was cancelled. You can retry when ready.');
      } else {
        setAnalysisError(err?.message || 'Unable to complete crop health analysis. Please check your connection and retry.');
      }
    } finally {
      clearTimeout(requestTimeout);
      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      if (analysisAbortControllerRef.current === requestController) {
        analysisAbortControllerRef.current = null;
        setIsAnalyzing(false);
        setAnalysisStepLabel('');
      }
    }
  };

  // ----------------------------------------------------------------
  // Grounded Results Translation & Spoken Advisor Playback
  // ----------------------------------------------------------------
  const handleSelectResultLanguage = async (targetLang: CropHealthLanguageCode) => {
    if (!result) return;

    // Stop any audio from the previous language immediately
    stopAllSpokenAudio();
    setTranslationError(null);
    setResultLanguage(targetLang);

    if (targetLang === 'en') {
      activeTranslateKeyRef.current = '';
      setIsTranslating(false);
      return;
    }

    const cacheKey = `${analysisSessionId}:${targetLang}`;
    if (translatedCache[cacheKey]) {
      activeTranslateKeyRef.current = cacheKey;
      setIsTranslating(false);
      return;
    }

    activeTranslateKeyRef.current = cacheKey;
    setIsTranslating(true);

    try {
      // Send only non-personal clinical/agricultural analysis data for translation
      const sanitizedForTranslation = {
        isInconclusive: result.isInconclusive,
        visualAssessment: result.visualAssessment,
        verifiedReferences: result.verifiedReferences,
        locationSummary: {
          hasConfirmedLocation: result.locationSummary.hasConfirmedLocation,
          city: result.locationSummary.city,
          nearbyApprovedStoresCount: result.locationSummary.nearbyApprovedStoresCount,
          message: result.locationSummary.message
        },
        productMatches: result.productMatches.map(m => ({
          productId: m.productId,
          storeId: m.storeId,
          matchReason: m.matchReason,
          stockStatus: m.stockStatus
        })),
        disclaimers: result.disclaimers
      };

      const res = await fetch('/api/crop-health/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysis: sanitizedForTranslation,
          targetLanguage: targetLang
        })
      });

      const data = await res.json().catch(() => ({}));
      if (activeTranslateKeyRef.current !== cacheKey) {
        return; // Ignore stale response if user switched language again
      }

      if (!res.ok || !data.success || !data.translation) {
        throw new Error(data.error || `Translation failed (HTTP ${res.status}).`);
      }

      setTranslatedCache(prev => ({
        ...prev,
        [cacheKey]: data.translation as CropHealthTranslatedPayload
      }));
    } catch (err: any) {
      if (activeTranslateKeyRef.current !== cacheKey) return;
      const langMeta = DEFAULT_CROP_LANGUAGES.find(l => l.code === targetLang);
      setTranslationError(
        err?.message ||
          `Unable to translate results into ${langMeta?.name || targetLang}. Showing the original English analysis below.`
      );
    } finally {
      if (activeTranslateKeyRef.current === cacheKey) {
        setIsTranslating(false);
      }
    }
  };

  const getSpokenScriptForLanguage = useCallback(
    (lang: CropHealthLanguageCode): string => {
      if (!result) return '';
      if (lang === 'en') {
        return buildLocalEnglishSpokenScript(result);
      }
      const cacheKey = `${analysisSessionId}:${lang}`;
      const translated = translatedCache[cacheKey];
      if (translated?.spokenScript) {
        return translated.spokenScript;
      }
      return buildLocalEnglishSpokenScript(result);
    },
    [result, analysisSessionId, translatedCache]
  );

  const playBrowserSpeechFallback = useCallback(
    (text: string, lang: CropHealthLanguageCode, rate: number, serverReason?: string) => {
      const langMeta = DEFAULT_CROP_LANGUAGES.find(l => l.code === lang) || DEFAULT_CROP_LANGUAGES[0];
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        setAudioPlaybackState('idle');
        setAudioError(
          `${serverReason ? `${serverReason} ` : ''}Spoken audio is unsupported in this browser. The full text guidance is shown below.`
        );
        return;
      }

      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const prefix = langMeta.code.toLowerCase();
      const matchingVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith(prefix));

      // Do not falsely claim non-English speech if browser has zero voices for Sinhala/Tamil
      if (lang !== 'en' && voices.length > 0 && !matchingVoice) {
        setAudioPlaybackState('idle');
        setAudioError(
          `Spoken audio is currently unavailable for ${langMeta.name} (${langMeta.nativeName}) on this device or server configuration. Full translated text guidance is available below.`
        );
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = langMeta.bcp47;
        if (matchingVoice) utterance.voice = matchingVoice;
        utterance.rate = Math.max(0.75, Math.min(1.3, rate * 0.96));
        utterance.pitch = 1.0;

        utterance.onstart = () => {
          setAudioPlaybackState('playing');
          setAudioError(null);
          setAudioNotice(
            `Speaking agricultural guidance in ${langMeta.nativeName} (${langMeta.name}) via device speech at ${rate}x.`
          );
        };
        utterance.onend = () => {
          setAudioPlaybackState('idle');
        };
        utterance.onerror = () => {
          setAudioPlaybackState('idle');
          setAudioError(
            `Unable to play spoken audio for ${langMeta.name} right now. Complete written guidance is shown below.`
          );
        };

        speechUtteranceRef.current = utterance;
        window.speechSynthesis.speak(utterance);
      } catch {
        setAudioPlaybackState('idle');
        setAudioError('Spoken audio playback is unavailable on this browser. Please read the full guidance below.');
      }
    },
    []
  );

  const playServerAudioData = useCallback(
    (audioBase64: string, mimeType: string, lang: CropHealthLanguageCode, rate: number, spokenText: string) => {
      const langMeta = DEFAULT_CROP_LANGUAGES.find(l => l.code === lang) || DEFAULT_CROP_LANGUAGES[0];
      try {
        if (!audioPlayerRef.current) {
          audioPlayerRef.current = new Audio();
        }
        const player = audioPlayerRef.current;
        player.pause();
        player.src = `data:${mimeType || 'audio/wav'};base64,${audioBase64}`;
        player.playbackRate = rate;

        player.onended = () => {
          setAudioPlaybackState('idle');
          setAudioNotice(`Finished spoken guidance (${langMeta.nativeName}).`);
        };
        player.onerror = () => {
          playBrowserSpeechFallback(spokenText, lang, rate, 'Audio playback format unsupported.');
        };

        player
          .play()
          .then(() => {
            setAudioPlaybackState('playing');
            setAudioError(null);
            setAudioNotice(
              `Playing agricultural advisor voice in ${langMeta.nativeName} (${langMeta.name}) at ${rate}x speed.`
            );
          })
          .catch(() => {
            playBrowserSpeechFallback(spokenText, lang, rate);
          });
      } catch {
        playBrowserSpeechFallback(spokenText, lang, rate);
      }
    },
    [playBrowserSpeechFallback]
  );

  const handleListenOrResume = async (forceReplay = false) => {
    if (!result) return;

    // Resume if currently paused (unless explicit Replay)
    if (!forceReplay && audioPlaybackState === 'paused') {
      if (audioPlayerRef.current && audioPlayerRef.current.src && audioPlayerRef.current.paused) {
        audioPlayerRef.current.playbackRate = audioPlaybackRate;
        audioPlayerRef.current
          .play()
          .then(() => setAudioPlaybackState('playing'))
          .catch(() => {});
        return;
      }
      if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setAudioPlaybackState('playing');
        return;
      }
    }

    const activeKey = `${analysisSessionId}:${resultLanguage}`;
    const langMeta = DEFAULT_CROP_LANGUAGES.find(l => l.code === resultLanguage) || DEFAULT_CROP_LANGUAGES[0];

    // If user selected Sinhala or Tamil and translation failed (only English text is displayed), speak English to match displayed answer
    const hasTranslatedPayload = resultLanguage === 'en' || Boolean(translatedCache[activeKey]);
    const effectiveAudioLang: CropHealthLanguageCode = hasTranslatedPayload ? resultLanguage : 'en';
    const spokenText = getSpokenScriptForLanguage(effectiveAudioLang);

    if (!spokenText) {
      setAudioError('No guidance text is available to read aloud yet.');
      return;
    }

    stopAllSpokenAudio();
    const speechKey = `${analysisSessionId}:${effectiveAudioLang}`;
    activeSpeechKeyRef.current = speechKey;
    setAudioError(null);

    const cachedAudio = audioCache[speechKey];
    if (cachedAudio?.audioAvailable && cachedAudio.audioBase64) {
      playServerAudioData(
        cachedAudio.audioBase64,
        cachedAudio.mimeType || 'audio/wav',
        effectiveAudioLang,
        audioPlaybackRate,
        spokenText
      );
      return;
    }

    setAudioPlaybackState('loading');
    setAudioNotice(`Preparing spoken guidance in ${langMeta.nativeName}...`);

    try {
      const res = await fetch('/api/crop-health/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: spokenText,
          language: effectiveAudioLang
        })
      });
      const data: CropHealthSpeechResponse = await res.json().catch(() => ({} as any));

      if (activeSpeechKeyRef.current !== speechKey) {
        return; // Language changed or user stopped playback while loading
      }

      if (data?.audioAvailable && data.audioBase64) {
        setAudioCache(prev => ({
          ...prev,
          [speechKey]: data
        }));
        playServerAudioData(
          data.audioBase64,
          data.mimeType || 'audio/wav',
          effectiveAudioLang,
          audioPlaybackRate,
          spokenText
        );
        return;
      }

      // Server TTS unavailable -> try browser speech fallback if supported for that language
      playBrowserSpeechFallback(spokenText, effectiveAudioLang, audioPlaybackRate, data?.notice);
    } catch {
      if (activeSpeechKeyRef.current !== speechKey) return;
      playBrowserSpeechFallback(spokenText, effectiveAudioLang, audioPlaybackRate);
    }
  };

  const handlePauseAudio = () => {
    if (audioPlayerRef.current && !audioPlayerRef.current.paused) {
      audioPlayerRef.current.pause();
      setAudioPlaybackState('paused');
      setAudioNotice('Spoken guidance paused.');
      return;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setAudioPlaybackState('paused');
      setAudioNotice('Spoken guidance paused.');
    }
  };

  const handleChangePlaybackRate = (newRate: number) => {
    setAudioPlaybackRate(newRate);
    if (audioPlayerRef.current && audioPlayerRef.current.src) {
      audioPlayerRef.current.playbackRate = newRate;
    }
  };

  const toggleReferenceLibrary = async () => {
    const next = !showRefLibrary;
    setShowRefLibrary(next);
    if (next && refLibrary.length === 0) {
      setIsLoadingRefs(true);
      setRefError(null);
      try {
        const res = await fetch('/api/crop-health/references');
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load references.');
        setRefLibrary(Array.isArray(data.references) ? data.references : []);
      } catch (err: any) {
        setRefError(err?.message || 'Unable to fetch agricultural references.');
      } finally {
        setIsLoadingRefs(false);
      }
    }
  };

  const handleAddMatchedProduct = (match: CropProductMatch) => {
    addToBasket(match.product, 1);
    setAddedProductIds(prev => ({ ...prev, [match.productId]: true }));
    setTimeout(() => {
      setAddedProductIds(prev => ({ ...prev, [match.productId]: false }));
    }, 2000);
  };

  const hasConfirmedCoords = Boolean(
    location.latitude != null &&
      location.longitude != null &&
      Number.isFinite(location.latitude) &&
      Number.isFinite(location.longitude)
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12 text-[#31372B]">
      {/* Top Instrument Navigation Header */}
      <div className="findora-glass rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveView('catalog')}
              className="w-10 h-10 rounded-full bg-[#FAF7EE]/62 hover:bg-[#FAF7EE]/90 backdrop-blur-xl text-[#31372B] flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-[0_6px_18px_-8px_rgba(49,55,43,0.14),inset_0_1px_0_rgba(255,255,255,0.7)]"
              aria-label="Back to Explore"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-10 h-10 rounded-2xl bg-[#F95C4B]/14 backdrop-blur-xl flex items-center justify-center text-[#C93B2B] shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
              <Sprout className="w-4 h-4" />
            </div>
            <h1 className="font-editorial text-xl sm:text-2xl font-bold tracking-tight text-[#31372B] truncate">
              Crop Health
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleReferenceLibrary}
              className="glass-btn-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer min-h-[38px] whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#C93B2B]" />
              <span>Catalog</span>
              {showRefLibrary ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Collapsible Verified Extension Catalog Browser */}
        {showRefLibrary && (
          <div className="mt-5 pt-2 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#31372B]">
                Supported Verified Agricultural Extension References (DOA Sri Lanka, IRRI, CRI, CABI Plantwise, FAO)
              </p>
              <span className="text-xs font-mono text-[#5C6355] tabular-nums">
                {refLibrary.length} verified records
              </span>
            </div>
            {isLoadingRefs && (
              <p className="text-xs text-[#5C6355]">Loading verified extension database...</p>
            )}
            {refError && (
              <p className="text-xs text-red-700">{refError}</p>
            )}
            {!isLoadingRefs && !refError && refLibrary.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
                {refLibrary.map(ref => (
                  <div key={ref.id} className="glass-surface p-3 rounded-2xl text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#31372B]">{ref.conditionName}</span>
                      <span className="text-[11px] font-mono text-[#C93B2B] shrink-0">{ref.conditionType.replace('_', ' ')}</span>
                    </div>
                    <p className="text-[#5C6355] font-medium">Crop: {ref.cropName}</p>
                    <p className="text-[11px] text-[#5C6355] line-clamp-2">{ref.diagnosticIndicators}</p>
                    <p className="text-[11px] text-[#31372B] font-medium">{ref.sourceCitation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Submission Workbench Grid */}
      <form onSubmit={handleAnalyzeSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Photo Capture + Crop & Symptom Intake */}
        <div className="lg:col-span-7 findora-glass rounded-3xl p-4 sm:p-6 space-y-5">
          {/* 1. Crop Selection */}
          <div className="space-y-2">
            <label htmlFor="crop-health-select" className="block text-xs font-bold text-[#31372B]">
              1. Crop Type
            </label>
            <select
              id="crop-health-select"
              value={selectedCrop}
              onChange={e => setSelectedCrop(e.target.value)}
              className="glass-input w-full h-11 px-3 rounded-xl text-sm font-medium"
            >
              {CROP_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {(selectedCrop === 'unknown' || selectedCrop === 'other') && (
              <div className="pt-1">
                <label htmlFor="crop-custom-input" className="sr-only">
                  Describe crop if known
                </label>
                <input
                  id="crop-custom-input"
                  type="text"
                  value={customCropDescription}
                  onChange={e => setCustomCropDescription(e.target.value)}
                  placeholder={
                    selectedCrop === 'unknown'
                      ? 'Optional: describe plant height, leaf shape, or local name if crop is unknown'
                      : 'Enter crop name (e.g., Cinnamon, Papaya, Pumpkin, Cabbage)'
                  }
                  className="glass-input w-full h-10 px-3 rounded-xl text-sm"
                />
              </div>
            )}
          </div>

          {/* 2. Crop / Leaf Image Capture */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#31372B]">
                2. Affected Leaf or Crop Photo (Required)
              </span>
              <span className="text-[11px] font-mono text-[#5C6355] tabular-nums">
                JPEG, PNG, WebP up to 10 MB
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <input
              ref={mobileCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileInputChange}
              className="hidden"
            />

            {!isCameraOpen && !previewUrl && (
              <div className="bg-[#FAF7EE]/42 backdrop-blur-2xl rounded-3xl p-6 text-center space-y-4 shadow-[0_12px_32px_-12px_rgba(49,55,43,0.10),inset_0_1px_0_rgba(255,255,255,0.68)]">
                <div className="w-12 h-12 rounded-2xl bg-[#FAF7EE]/72 backdrop-blur-xl mx-auto flex items-center justify-center text-[#C93B2B] shadow-[0_6px_18px_-6px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.75)]">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <p className="text-sm font-semibold text-[#31372B]">
                    Upload a sharp close-up of the affected leaf, stem, or fruit
                  </p>
                  <p className="text-xs text-[#5C6355]">
                    Use natural daylight, avoid harsh shadows or motion blur, and fill the frame with the visible symptom.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="findora-btn-coral px-4 py-2.5 text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer min-h-[42px] whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Upload Leaf Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startLiveCamera()}
                    className="glass-btn-secondary px-4 py-2.5 text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer min-h-[42px] whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-4 h-4 text-[#C93B2B]" />
                    <span>Use Live Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => mobileCameraInputRef.current?.click()}
                    className="glass-btn-secondary px-4 py-2.5 text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer min-h-[42px] sm:hidden whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-4 h-4 text-[#C93B2B]" />
                    <span>Take Photo</span>
                  </button>
                </div>
              </div>
            )}

            {isCameraOpen && (
              <div className="findora-glass-dark rounded-2xl overflow-hidden space-y-3 p-3">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full max-h-80 object-contain rounded-xl bg-black"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {hasMultipleCameras && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = facingMode === 'environment' ? 'user' : 'environment';
                          setFacingMode(next);
                          startLiveCamera(next);
                        }}
                        className="px-3 py-2 bg-white/10 hover:bg-white/20 text-[#FAF7EE] text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
                      >
                        <FlipHorizontal className="w-4 h-4" />
                        <span>Flip Camera</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={stopCameraStream}
                      className="px-3 py-2 bg-white/10 hover:bg-white/20 text-[#FAF7EE] text-xs font-semibold rounded-lg cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={captureCameraFrame}
                    className="findora-btn-coral px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capture Photo</span>
                  </button>
                </div>
              </div>
            )}

            {cameraError && (
              <div className="p-3.5 bg-amber-50/75 backdrop-blur-xl rounded-2xl text-xs text-amber-950 flex items-start gap-2 shadow-[0_10px_24px_-10px_rgba(180,83,9,0.16),inset_0_1px_0_rgba(255,255,255,0.7)]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div className="space-y-1">
                  <p className="font-semibold">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => mobileCameraInputRef.current?.click()}
                    className="underline font-bold text-[#C93B2B] cursor-pointer"
                  >
                    Open device camera picker instead
                  </button>
                </div>
              </div>
            )}

            {previewUrl && !isCameraOpen && (
              <div className="glass-surface rounded-3xl p-3 space-y-3">
                <div className="relative rounded-2xl overflow-hidden bg-[#FAF7EE]/65 flex items-center justify-center max-h-72">
                  <img
                    src={previewUrl}
                    alt="Uploaded affected crop specimen"
                    referrerPolicy="no-referrer"
                    className="max-h-72 w-auto object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-[#5C6355] font-mono truncate tabular-nums">
                    {imageFileName || 'Captured photo'}
                    {imageSizeKb ? ` · ${imageSizeKb} KB` : ''}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="glass-btn-secondary px-3 py-1.5 font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Replace Photo
                    </button>
                    <button
                      type="button"
                      onClick={clearSelectedPhoto}
                      className="px-3 py-1.5 bg-[#FAF7EE]/68 hover:bg-red-50/85 backdrop-blur-xl text-red-700 font-semibold rounded-xl flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-[0_4px_12px_-6px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.7)]"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 3. Optional Symptoms (Text or Multilingual Voice) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="crop-symptom-notes" className="text-xs font-bold text-[#31372B]">
                3. Symptom Notes (Optional — Text or Voice)
              </label>
              <div className="flex items-center gap-2">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    disabled={isTranscribing}
                    className="glass-btn-secondary px-3 py-1.5 disabled:opacity-60 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Mic className="w-3.5 h-3.5 text-[#C93B2B]" />
                    <span>{isTranscribing ? 'Transcribing...' : 'Describe via Voice (EN / SI / TA)'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop ({recordingSeconds}s)</span>
                  </button>
                )}
              </div>
            </div>

            {voiceDetectedLang && (
              <p className="text-[11px] text-[#C93B2B] font-medium">
                Voice transcribed ({voiceDetectedLang}). You can review and edit the text below before submitting.
              </p>
            )}

            {voiceError && (
              <div className="p-3 bg-amber-50/75 backdrop-blur-xl rounded-2xl text-xs text-amber-950 flex items-center gap-2 shadow-[0_8px_20px_-8px_rgba(180,83,9,0.14),inset_0_1px_0_rgba(255,255,255,0.7)]">
                <MicOff className="w-4 h-4 shrink-0 text-amber-700" />
                <span>{voiceError}</span>
              </div>
            )}

            <textarea
              id="crop-symptom-notes"
              rows={3}
              value={symptomText}
              onChange={e => setSymptomText(e.target.value)}
              placeholder="Optional: e.g., Lower tomato leaves turning yellow with brown concentric rings after recent rain; started 4 days ago."
              className="glass-input w-full p-3 rounded-xl text-sm resize-y"
            />
          </div>
        </div>

        {/* Right Column: Location Confirmation, Privacy Consent & Submit */}
        <div className="lg:col-span-5 space-y-5">
          {/* 4. Location Picker Integration */}
          <div className="findora-glass rounded-3xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#31372B]">
                4. Confirm Farm / Field Location
              </span>
              {hasConfirmedCoords ? (
                <span className="text-[11px] font-semibold text-emerald-700">
                  Coordinates Set
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-amber-700">
                  Pin Recommended
                </span>
              )}
            </div>

            <div className="glass-surface p-3 rounded-2xl space-y-1">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#C93B2B] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#31372B] break-words">
                    {location.formattedAddress || `${location.city || 'Location not pinned'}, ${location.country || 'Sri Lanka'}`}
                  </p>
                  {hasConfirmedCoords ? (
                    <p className="text-[11px] font-mono text-[#5C6355] tabular-nums">
                      {location.latitude?.toFixed(4)}°, {location.longitude?.toFixed(4)}°
                    </p>
                  ) : (
                    <p className="text-[11px] text-[#5C6355]">
                      Pin your location on the map so we can measure real store distances and delivery eligibility.
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setIsInlineMapOpen(prev => !prev)}
                className="glass-btn-secondary flex-1 min-w-[140px] px-3 py-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer min-h-[40px] whitespace-nowrap"
              >
                <MapPin className="w-3.5 h-3.5 text-[#C93B2B]" />
                <span>{isInlineMapOpen ? 'Hide Map Picker' : 'Pick on Map'}</span>
              </button>
              <button
                type="button"
                onClick={handleDetectGps}
                disabled={isLocatingGps}
                className="glass-btn-secondary px-3 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
              >
                <Navigation className="w-3.5 h-3.5 text-[#C93B2B]" />
                <span>{isLocatingGps ? 'Locating...' : 'Use GPS'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(true)}
                className="glass-btn-secondary px-3 py-2 text-xs font-semibold rounded-xl cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
              >
                Saved / Global
              </button>
            </div>

            {locationNotice && (
              <p className="text-xs text-[#C93B2B] font-medium">{locationNotice}</p>
            )}

            {isInlineMapOpen && (
              <div className="pt-3">
                <RealGoogleMapPinPicker
                  initialLat={location.latitude}
                  initialLng={location.longitude}
                  initialAddress={location.formattedAddress || (location.city ? `${location.city}, Sri Lanka` : '')}
                  initialHasSelection={hasConfirmedCoords}
                  title="Confirm Field / Farm Location"
                  subtitle="Search an address or place the pin near your growing area."
                  confirmButtonText="Confirm Crop Location"
                  onConfirm={handleConfirmInlineMapPin}
                  onCancel={() => setIsInlineMapOpen(false)}
                />
              </div>
            )}
          </div>

          {/* 5. Privacy Consent & Submit Box */}
          <div className="findora-glass rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="glass-surface flex items-start gap-2.5 p-3 rounded-2xl">
              <ShieldCheck className="w-4 h-4 text-[#C93B2B] shrink-0 mt-0.5" />
              <div className="text-xs text-[#5C6355] space-y-1">
                <p className="font-semibold text-[#31372B]">Data Privacy & Scientific Grounding</p>
                <p>
                  Crop photos are analyzed securely in memory and discarded immediately after assessment. AI visual observations are separated from verified agricultural extension records.
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#31372B] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={consentToAnalyze}
                onChange={e => setConsentToAnalyze(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#F95C4B] rounded shrink-0 cursor-pointer"
              />
              <span>
                I consent to transient analysis of this crop photo and understand the output is preliminary guidance—not a replacement for a certified agronomist or Department of Agriculture officer.
              </span>
            </label>

            {currentUser && (
              <label className="flex items-start gap-2.5 text-xs text-[#5C6355] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={consentToSaveSummary}
                  onChange={e => setConsentToSaveSummary(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#F95C4B] rounded shrink-0 cursor-pointer"
                />
                <span>
                  Save a text-only diagnostic summary to my account history (no photo is saved).
                </span>
              </label>
            )}

            {analysisError && (
              <div className="p-3.5 bg-red-50/75 backdrop-blur-xl rounded-2xl text-xs text-red-800 flex items-start gap-2 shadow-[0_8px_22px_-8px_rgba(185,28,28,0.16),inset_0_1px_0_rgba(255,255,255,0.7)]" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <div className="space-y-1 flex-1">
                  <p className="font-semibold">{analysisError}</p>
                  {imageBase64 && consentToAnalyze && (
                    <button
                      type="button"
                      onClick={() => handleAnalyzeSubmit()}
                      className="inline-flex items-center gap-1 underline font-bold text-red-900 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry analysis</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isAnalyzing}
              className="findora-btn-coral w-full py-3 px-4 disabled:opacity-60 text-sm font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer min-h-[46px]"
            >
              {isAnalyzing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{analysisStepLabel || 'Analyzing crop photo...'}</span>
                </>
              ) : (
                <>
                  <FileSearch className="w-4 h-4" />
                  <span>Analyze Crop Health</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* ================================================================= */}
      {/* STRUCTURED ASSESSMENT OUTPUT                                      */}
      {/* ================================================================= */}
      {result && (() => {
        const cacheKey = `${analysisSessionId}:${resultLanguage}`;
        const activeTranslation = resultLanguage !== 'en' ? translatedCache[cacheKey] || null : null;
        const isShowingTranslated = Boolean(activeTranslation && resultLanguage !== 'en');
        const displayLangMeta =
          DEFAULT_CROP_LANGUAGES.find(l => l.code === (isShowingTranslated ? resultLanguage : 'en')) ||
          DEFAULT_CROP_LANGUAGES[0];

        const displayVisual = isShowingTranslated && activeTranslation
          ? activeTranslation.visualAssessment
          : {
              imageQualitySummary: result.visualAssessment.imageQualitySummary,
              photoGuidance: result.visualAssessment.photoGuidance,
              likelyCrop: result.visualAssessment.likelyCrop,
              cropConfidenceLabel: result.visualAssessment.cropConfidence,
              affectedPlantPart: result.visualAssessment.affectedPlantPart,
              observedSymptoms: result.visualAssessment.observedSymptoms,
              possibleConditions: result.visualAssessment.possibleConditions.map(c => ({
                name: c.name,
                categoryLabel: c.category.replace('_', ' '),
                likelihoodLabel: c.likelihood,
                visualReasoning: c.visualReasoning
              })),
              additionalQuestions: result.visualAssessment.additionalQuestions,
              assessmentUncertaintyNote: result.visualAssessment.assessmentUncertaintyNote
            };

        const displayDisclaimers = isShowingTranslated && activeTranslation
          ? activeTranslation.disclaimers
          : result.disclaimers;

        const displayLocationMessage = isShowingTranslated && activeTranslation
          ? activeTranslation.locationSummaryMessage
          : result.locationSummary.message;

        const displayInconclusiveHeadline = isShowingTranslated && activeTranslation
          ? activeTranslation.inconclusiveHeadline
          : 'Inconclusive Image — Clearer Photo or Additional Details Needed';

        const activeSpokenScript = getSpokenScriptForLanguage(isShowingTranslated ? resultLanguage : 'en');
        const supportedLangList = capabilities?.supportedLanguages?.length
          ? capabilities.supportedLanguages
          : DEFAULT_CROP_LANGUAGES.map(l => ({
              ...l,
              translationSupported: true,
              speechSupported: true
            }));

        return (
          <div ref={resultsRef} className="space-y-6 pt-2">
            {/* Results Language Selector & Natural Spoken Guidance Bar */}
            <section
              aria-label="Results language and spoken guidance controls"
              className="findora-glass rounded-3xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                {/* Language Selection */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Languages className="w-4 h-4 text-[#C93B2B]" />
                    <span className="text-xs font-bold text-[#31372B]">
                      Results Language
                    </span>
                    <span aria-hidden="true" className="text-[#31372B]/30">·</span>
                    {isShowingTranslated ? (
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Translated ({displayLangMeta.nativeName}) · Original English Preserved
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-[#C93B2B]">
                        Original Source (English)
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Choose results language">
                    {supportedLangList.map(lang => {
                      const isSelected = resultLanguage === lang.code;
                      const isCached = lang.code === 'en' || Boolean(translatedCache[`${analysisSessionId}:${lang.code}`]);
                      const unavailableOnServer =
                        lang.code !== 'en' &&
                        capabilities !== null &&
                        capabilities.translationConfigured === false &&
                        !isCached;

                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => handleSelectResultLanguage(lang.code)}
                          disabled={isTranslating && resultLanguage === lang.code}
                          aria-pressed={isSelected}
                          title={
                            unavailableOnServer
                              ? 'Server translation key is currently unconfigured; selecting will show status'
                              : `Display results in ${lang.name}`
                          }
                          className={`px-3.5 py-2 rounded-full text-xs font-bold backdrop-blur-xl transition-all cursor-pointer min-h-[40px] flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                            isSelected
                              ? 'bg-[#31372B] text-[#FAF7EE] shadow-[0_10px_22px_-8px_rgba(49,55,43,0.45)]'
                              : unavailableOnServer
                                ? 'bg-[#FAF7EE]/42 text-[#5C6355] hover:bg-[#FAF7EE]/68 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]'
                                : 'bg-[#FAF7EE]/58 hover:bg-[#FAF7EE]/85 text-[#31372B] shadow-[0_6px_16px_-8px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.7)]'
                          }`}
                        >
                          <span>{lang.nativeName}</span>
                          {lang.nativeName !== lang.name && (
                            <span className={`text-[11px] font-medium ${isSelected ? 'text-[#FAF7EE]/80' : 'text-[#5C6355]'}`}>
                              ({lang.name})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Listen / Spoken Agricultural Guidance Controls */}
                <div className="space-y-2 lg:text-right">
                  <div className="flex flex-wrap lg:justify-end items-center gap-2">
                    <Volume2 className="w-4 h-4 text-[#C93B2B]" />
                    <span className="text-xs font-bold text-[#31372B]">
                      Spoken Guidance ({displayLangMeta.nativeName})
                    </span>
                    <span className="text-[11px] text-[#5C6355]">
                      Calm agricultural advisor · Not a doctor/agronomist
                    </span>
                  </div>

                  <div className="flex flex-wrap lg:justify-end items-center gap-2">
                    {audioPlaybackState === 'playing' ? (
                      <button
                        type="button"
                        onClick={handlePauseAudio}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
                      >
                        <Pause className="w-4 h-4" />
                        <span>Pause</span>
                      </button>
                    ) : audioPlaybackState === 'paused' ? (
                      <button
                        type="button"
                        onClick={() => handleListenOrResume(false)}
                        className="findora-btn-coral px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
                      >
                        <Play className="w-4 h-4" />
                        <span>Resume</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleListenOrResume(false)}
                        disabled={audioPlaybackState === 'loading' || isTranslating}
                        className="findora-btn-coral px-4 py-2 disabled:opacity-60 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
                      >
                        {audioPlaybackState === 'loading' ? (
                          <RefreshCw className={`w-4 h-4 ${prefersReducedMotion ? '' : 'animate-spin'}`} />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                        <span>
                          {audioPlaybackState === 'loading'
                            ? 'Preparing Voice...'
                            : `Listen (${displayLangMeta.nativeName})`}
                        </span>
                      </button>
                    )}

                    {(audioPlaybackState === 'playing' || audioPlaybackState === 'paused') && (
                      <>
                        <button
                          type="button"
                          onClick={stopAllSpokenAudio}
                          className="px-3 py-2 bg-[#FAF7EE]/65 hover:bg-red-50/85 backdrop-blur-xl text-red-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer min-h-[40px] whitespace-nowrap shrink-0 shadow-[0_6px_16px_-8px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.7)]"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>Stop</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleListenOrResume(true)}
                          className="glass-btn-secondary px-3 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-[#C93B2B]" />
                          <span>Replay</span>
                        </button>
                      </>
                    )}

                    {/* Speed Selector */}
                    <div className="glass-surface inline-flex items-center rounded-xl overflow-hidden">
                      {[0.9, 1.0, 1.15].map(rate => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => handleChangePlaybackRate(rate)}
                          aria-label={`Playback speed ${rate}x`}
                          className={`px-2.5 py-2 text-[11px] font-mono font-semibold cursor-pointer min-h-[38px] tabular-nums ${
                            audioPlaybackRate === rate
                              ? 'bg-[#31372B] text-[#FAF7EE]'
                              : 'text-[#5C6355] hover:text-[#31372B]'
                          }`}
                        >
                          {rate}x
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowSpokenScript(prev => !prev)}
                      className="glass-btn-secondary px-3 py-2 text-xs font-semibold rounded-xl cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
                    >
                      {showSpokenScript ? 'Hide Script' : 'Read Summary'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Translation Loading / Error / Original Fallback States */}
              {isTranslating && (
                <div
                  role="status"
                  className="glass-surface p-3 rounded-xl text-xs text-[#C93B2B] font-semibold flex items-center gap-2"
                >
                  <RefreshCw className={`w-4 h-4 shrink-0 ${prefersReducedMotion ? '' : 'animate-spin'}`} />
                  <span>
                    Translating full analysis and verified guidance into{' '}
                    {DEFAULT_CROP_LANGUAGES.find(l => l.code === resultLanguage)?.nativeName || resultLanguage}...
                  </span>
                </div>
              )}

              {translationError && (
                <div
                  role="alert"
                  className="p-3.5 bg-amber-50/75 backdrop-blur-xl rounded-2xl text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2 shadow-[0_8px_22px_-8px_rgba(180,83,9,0.14),inset_0_1px_0_rgba(255,255,255,0.7)]"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{translationError}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectResultLanguage(resultLanguage)}
                      className="px-3 py-1.5 bg-[#FAF7EE]/75 hover:bg-[#FAF7EE] rounded-xl font-bold text-amber-900 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
                    >
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectResultLanguage('en')}
                      className="px-2.5 py-1 bg-amber-900 text-white rounded-lg font-bold cursor-pointer"
                    >
                      Switch to English
                    </button>
                  </div>
                </div>
              )}

              {/* Spoken Audio Status / Honest Text-Only Fallback Notice */}
              {audioNotice && !audioError && (
                <p role="status" className="text-xs text-[#C93B2B] font-medium flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{audioNotice}</span>
                </p>
              )}

              {audioError && (
                <div
                  role="status"
                  className="glass-surface p-3 rounded-xl text-xs text-[#5C6355] flex items-start gap-2"
                >
                  <VolumeX className="w-4 h-4 text-[#5C6355] shrink-0 mt-0.5" />
                  <span>{audioError}</span>
                </div>
              )}

              {showSpokenScript && activeSpokenScript && (
                <div className="glass-surface p-3.5 rounded-2xl text-xs sm:text-sm text-[#31372B] space-y-1">
                  <span className="text-[11px] font-bold text-[#C93B2B] block">
                    Spoken Agricultural Guidance Script ({displayLangMeta.nativeName})
                  </span>
                  <p className="leading-relaxed">{activeSpokenScript}</p>
                </div>
              )}
            </section>

            {/* Inconclusive / Clearer Photo Guidance Banner */}
            {result.isInconclusive && (
              <div className="bg-amber-50/75 backdrop-blur-2xl rounded-3xl p-4 sm:p-5 space-y-2.5 shadow-[0_14px_34px_-12px_rgba(180,83,9,0.16),inset_0_1px_0_rgba(255,255,255,0.75)]" role="status">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <h2 className="font-editorial text-sm sm:text-base font-bold text-amber-950">
                      {displayInconclusiveHeadline}
                    </h2>
                    <p className="text-xs sm:text-sm text-amber-900">
                      {displayVisual.imageQualitySummary}
                    </p>
                    {displayVisual.photoGuidance.length > 0 && (
                      <ul className="list-disc pl-5 text-xs text-amber-900 space-y-1 pt-1">
                        {displayVisual.photoGuidance.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Live Field Weather Telemetry Card (Open-Meteo Hyperlocal Agri-Weather) */}
            {result.liveWeather && (
              <section
                aria-label="Live Field Weather Telemetry"
                className="findora-glass rounded-3xl p-4 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-1">
                  <div className="flex items-start gap-2.5">
                    {result.liveWeather.sprayingStatus === 'delay' && (result.liveWeather.rainMm ?? 0) >= 0.2 ? (
                      <CloudRain className="w-5 h-5 text-[#F95C4B] shrink-0 mt-0.5" />
                    ) : (
                      <CloudSun className="w-5 h-5 text-[#C93B2B] shrink-0 mt-0.5" />
                    )}
                    <div>
                      <h2 className="font-editorial text-base sm:text-lg font-bold text-[#31372B]">
                        Live Field Weather Telemetry
                      </h2>
                      <p className="text-xs sm:text-sm font-medium text-[#31372B] mt-0.5">
                        {result.liveWeather.locationName}
                        {result.liveWeather.available && result.liveWeather.temperatureC !== null
                          ? ` · ${Math.round(result.liveWeather.temperatureC)}°C`
                          : ''}
                        {` · ${result.liveWeather.weatherCondition}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#5C6355]">
                    <span>{result.liveWeather.available ? 'Open-Meteo Live' : 'Weather Offline'}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        result.liveWeather.fungalRiskLevel === 'high'
                          ? 'text-[#C93B2B]'
                          : result.liveWeather.fungalRiskLevel === 'moderate'
                            ? 'text-amber-800'
                            : 'text-emerald-800'
                      }`}
                    >
                      Fungal Spread Risk: {result.liveWeather.fungalRiskLevel.charAt(0).toUpperCase() + result.liveWeather.fungalRiskLevel.slice(1)}
                    </span>
                  </div>
                </div>

                {result.liveWeather.available && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="glass-surface p-3.5 rounded-2xl">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#5C6355]">
                        <Thermometer className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                        <span>Temperature</span>
                      </div>
                      <p className="text-lg font-mono font-bold tabular-nums text-[#31372B] mt-1">
                        {result.liveWeather.temperatureC !== null ? `${result.liveWeather.temperatureC}` : '--'}
                        <span className="text-xs font-medium text-[#5C6355] ml-1">°C</span>
                      </p>
                    </div>

                    <div className="glass-surface p-3.5 rounded-2xl">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#5C6355]">
                        <Droplets className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                        <span>Humidity</span>
                      </div>
                      <p className="text-lg font-mono font-bold tabular-nums text-[#31372B] mt-1">
                        {result.liveWeather.humidityPercent !== null ? `${result.liveWeather.humidityPercent}` : '--'}
                        <span className="text-xs font-medium text-[#5C6355] ml-1">%</span>
                      </p>
                    </div>

                    <div className="glass-surface p-3.5 rounded-2xl">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#5C6355]">
                        <CloudRain className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                        <span>Rainfall</span>
                      </div>
                      <p className="text-lg font-mono font-bold tabular-nums text-[#31372B] mt-1">
                        {result.liveWeather.rainMm !== null ? `${result.liveWeather.rainMm.toFixed(1)}` : '0.0'}
                        <span className="text-xs font-medium text-[#5C6355] ml-1">mm</span>
                      </p>
                    </div>

                    <div className="glass-surface p-3.5 rounded-2xl">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#5C6355]">
                        <Wind className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                        <span>Wind Speed</span>
                      </div>
                      <p className="text-lg font-mono font-bold tabular-nums text-[#31372B] mt-1">
                        {result.liveWeather.windSpeedKmh !== null ? `${result.liveWeather.windSpeedKmh.toFixed(1)}` : '--'}
                        <span className="text-xs font-medium text-[#5C6355] ml-1">km/h</span>
                      </p>
                      {result.liveWeather.soilMoisture0To1cm !== null && (
                        <p className="text-[10px] font-mono tabular-nums text-[#5C6355] mt-0.5">
                          Soil 0–1cm: {result.liveWeather.soilMoisture0To1cm} m³/m³
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Weather-Adjusted Spraying Advisory */}
                <div
                  className={`p-4 rounded-2xl backdrop-blur-xl space-y-1.5 shadow-[0_10px_24px_-10px_rgba(49,55,43,0.10),inset_0_1px_0_rgba(255,255,255,0.68)] ${
                    result.liveWeather.sprayingStatus === 'optimal'
                      ? 'bg-emerald-50/75 text-emerald-950'
                      : result.liveWeather.sprayingStatus === 'delay'
                        ? 'bg-[#F95C4B]/12 text-[#7F1D14]'
                        : 'bg-amber-50/75 text-amber-950'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {result.liveWeather.sprayingStatus === 'optimal' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : result.liveWeather.sprayingStatus === 'delay' ? (
                      <AlertCircle className="w-4 h-4 text-[#F95C4B] shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    )}
                    <span className="text-xs sm:text-sm font-bold">
                      {result.liveWeather.sprayingHeadline}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed opacity-90">
                    {result.liveWeather.sprayingAdvisory}
                  </p>
                  {result.visualAssessment.weatherImpactNote &&
                    result.visualAssessment.weatherImpactNote !== result.liveWeather.sprayingAdvisory && (
                      <p className="text-xs leading-relaxed pt-2 font-medium">
                        AI Field Note: {result.visualAssessment.weatherImpactNote}
                      </p>
                    )}
                </div>
              </section>
            )}

            {/* Panel A: AI Visual Assessment (Strict Separation from Verified Extension Advice) */}
            <section className="findora-glass rounded-3xl p-4 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2">
                  <Eye className="w-5 h-5 text-[#C93B2B]" />
                  <h2 className="font-editorial text-base sm:text-lg font-bold text-[#31372B]">
                    AI Visual Screening (Possibilities Only)
                  </h2>
                </div>
                <span className="text-[11px] font-semibold text-[#5C6355]">
                  AI-Generated Visual Possibilities · Not a Confirmed Diagnosis
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="glass-surface p-3 rounded-2xl">
                  <span className="text-[#5C6355] block">Likely Crop</span>
                  <span className="text-sm font-bold text-[#31372B] mt-0.5 block">
                    {displayVisual.likelyCrop || 'Uncertain from photo'}
                  </span>
                  <span className="text-[11px] font-mono text-[#C93B2B]">
                    Confidence: {displayVisual.cropConfidenceLabel}
                  </span>
                </div>
                <div className="glass-surface p-3 rounded-2xl">
                  <span className="text-[#5C6355] block">Affected Plant Part</span>
                  <span className="text-sm font-bold text-[#31372B] mt-0.5 block">
                    {displayVisual.affectedPlantPart || 'Not clearly isolated'}
                  </span>
                </div>
                <div className="glass-surface p-3 rounded-2xl">
                  <span className="text-[#5C6355] block">Image Assessment</span>
                  <span className="text-xs font-medium text-[#31372B] mt-0.5 block">
                    {displayVisual.imageQualitySummary}
                  </span>
                </div>
              </div>

              {displayVisual.observedSymptoms.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold text-[#5C6355]">
                    Visually Observed Symptoms
                  </h3>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[#31372B]">
                    {displayVisual.observedSymptoms.map((sym, idx) => (
                      <li key={idx} className="glass-surface flex items-start gap-2 p-2.5 rounded-xl">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#C93B2B] shrink-0 mt-0.5" />
                        <span>{sym}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {displayVisual.possibleConditions.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[#5C6355]">
                    Possible Causes to Investigate
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {displayVisual.possibleConditions.map((cond, idx) => {
                      const origCond = result.visualAssessment.possibleConditions[idx];
                      const likelihoodKey = origCond?.likelihood || 'low';
                      return (
                        <div key={idx} className="glass-surface p-3.5 rounded-2xl space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#31372B]">{cond.name}</span>
                            <span
                              className={`text-[11px] font-mono font-semibold shrink-0 ${
                                likelihoodKey === 'high'
                                  ? 'text-amber-800'
                                  : likelihoodKey === 'moderate'
                                    ? 'text-[#C93B2B]'
                                    : 'text-[#5C6355]'
                              }`}
                            >
                              {cond.likelihoodLabel} · {cond.categoryLabel}
                            </span>
                          </div>
                          <p className="text-xs text-[#5C6355]">{cond.visualReasoning}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {displayVisual.additionalQuestions.length > 0 && (
                <div className="glass-surface p-3 rounded-2xl text-xs text-[#5C6355] space-y-1">
                  <p className="font-bold text-[#31372B]">Helpful Questions to Narrow Down the Cause:</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {displayVisual.additionalQuestions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}

              {displayVisual.assessmentUncertaintyNote && (
                <p className="glass-surface text-xs text-[#5C6355] rounded-xl p-2.5">
                  {displayVisual.assessmentUncertaintyNote}
                </p>
              )}

              <p className="text-[11px] text-[#5C6355] flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#C93B2B]" />
                <span>{displayDisclaimers.aiVsVerifiedNotice}</span>
              </p>
            </section>

            {/* Panel B: Verified Agricultural Reference Guidance */}
            <section className="findora-glass rounded-3xl p-4 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-emerald-700" />
                  <h2 className="font-editorial text-base sm:text-lg font-bold text-[#31372B]">
                    Verified Agricultural Reference Guidance
                  </h2>
                </div>
                <span className="text-[11px] font-semibold text-emerald-700">
                  Verified Extension Sources Only (DOA / IRRI / CRI / CABI / FAO)
                </span>
              </div>

              {result.verifiedReferences.length === 0 ? (
                <div className="glass-surface p-4 rounded-2xl text-xs sm:text-sm text-[#5C6355] space-y-1.5">
                  <p className="font-bold text-[#31372B]">
                    No Verified Agricultural Reference Matched Reliably
                  </p>
                  <p>{displayDisclaimers.extensionAdviceNotice}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {result.verifiedReferences.map((ref, refIdx) => {
                    const tRef = isShowingTranslated && activeTranslation
                      ? activeTranslation.verifiedReferences.find(r => r.id === ref.id) ||
                        activeTranslation.verifiedReferences[refIdx]
                      : null;

                    const cropName = tRef?.cropName || ref.cropName;
                    const conditionTypeLabel = tRef?.conditionTypeLabel || ref.conditionType.replace('_', ' ');
                    const conditionName = tRef?.conditionName || ref.conditionName;
                    const diagnosticIndicators = tRef?.diagnosticIndicators || ref.diagnosticIndicators;
                    const culturalSteps = tRef?.culturalAndIpmPractices?.length
                      ? tRef.culturalAndIpmPractices
                      : ref.culturalAndIpmPractices;
                    const safetyAndPpeNotes = tRef?.safetyAndPpeNotes || ref.safetyAndPpeNotes;
                    const extensionReferralNote = tRef?.extensionReferralNote || ref.extensionReferralNote;

                    return (
                      <div key={ref.id} className="glass-surface rounded-2xl p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span className="text-[11px] font-mono text-[#C93B2B] font-semibold">
                              {cropName} · {conditionTypeLabel}
                            </span>
                            <h3 className="text-base font-bold text-[#31372B]">{conditionName}</h3>
                            {ref.scientificOrCausalAgent && (
                              <p className="text-xs italic text-[#5C6355]">{ref.scientificOrCausalAgent}</p>
                            )}
                          </div>
                          {ref.sourceUrl ? (
                            <a
                              href={ref.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#C93B2B] hover:underline"
                            >
                              <span>{ref.sourceCitation}</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span className="text-xs font-semibold text-[#5C6355]">{ref.sourceCitation}</span>
                          )}
                        </div>

                        <div className="text-xs text-[#31372B] space-y-1">
                          <span className="font-bold text-[#5C6355] text-[11px] block">
                            Diagnostic Verification Signs
                          </span>
                          <p>{diagnosticIndicators}</p>
                        </div>

                        {culturalSteps.length > 0 && (
                          <div className="space-y-1.5">
                            <span className="font-bold text-[#5C6355] text-[11px] block">
                              Recommended Cultural &amp; Integrated Pest Management (IPM) Steps
                            </span>
                            <ul className="list-disc pl-5 text-xs text-[#31372B] space-y-1">
                              {culturalSteps.map((practice, idx) => (
                                <li key={idx}>{practice}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {ref.verifiedActiveIngredients.length > 0 && (
                          <div className="space-y-1">
                            <span className="font-bold text-[#5C6355] text-[11px] block">
                              Verified Active Ingredients / Agricultural Inputs Referenced in Extension Guides
                            </span>
                            <p className="text-xs font-medium text-[#31372B] leading-relaxed">
                              {ref.verifiedActiveIngredients.join(' · ')}
                            </p>
                          </div>
                        )}

                        {/* PPE, Label & Extension Safety Box */}
                        <div className="p-3.5 bg-amber-50/75 backdrop-blur-xl rounded-2xl text-xs text-amber-950 space-y-1.5 shadow-[0_8px_20px_-8px_rgba(180,83,9,0.12),inset_0_1px_0_rgba(255,255,255,0.7)]">
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold block">Label Compliance, PPE &amp; Safety Notice</span>
                              <p>{safetyAndPpeNotes}</p>
                            </div>
                          </div>
                          <p className="pl-6 text-amber-900 font-medium">
                            <strong>Extension Verification:</strong> {extensionReferralNote}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Panel C: Real Agricultural Products Near the User */}
            <section className="findora-glass rounded-3xl p-4 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-[#C93B2B]" />
                  <h2 className="font-editorial text-base sm:text-lg font-bold text-[#31372B]">
                    Verified Agricultural Supplies Near Your Location
                  </h2>
                </div>
                {!result.locationSummary.hasConfirmedLocation && (
                  <button
                    type="button"
                    onClick={() => setIsInlineMapOpen(true)}
                    className="findora-btn-coral px-3 py-1.5 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Confirm Map Location
                  </button>
                )}
              </div>

              <p className="text-xs sm:text-sm text-[#5C6355]">
                {displayLocationMessage}
              </p>

              {result.productMatches.length === 0 ? (
                <div className="glass-surface p-4 rounded-2xl text-xs text-[#5C6355] space-y-1">
                  <p className="font-semibold text-[#31372B]">
                    No Matching Real Store Inventory Available Nearby
                  </p>
                  <p>
                    Only published products from approved stores within their configured service radius whose listings match verified active ingredients or extension supply types are displayed.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {result.productMatches.map(match => {
                    const displayPrice =
                      match.price !== null
                        ? formatDisplayPrice(match.price, match.currency)
                        : null;
                    const isOutOfStock = match.stockStatus === 'out_of_stock';
                    const isAdded = Boolean(addedProductIds[match.productId]);
                    const translatedMatchReason =
                      isShowingTranslated && activeTranslation?.productMatchReasons?.[`${match.storeId}:${match.productId}`]
                        ? activeTranslation.productMatchReasons[`${match.storeId}:${match.productId}`]
                        : match.matchReason;

                    return (
                      <div
                        key={`${match.storeId}-${match.productId}`}
                        className="glass-surface rounded-3xl p-4 flex flex-col justify-between gap-3 hover:bg-[#FAF7EE]/78 transition-all"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start gap-3">
                            <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#FAF7EE]/70 shrink-0 shadow-[0_6px_16px_-8px_rgba(49,55,43,0.12)]">
                              <ProductImage
                                src={match.product.image || match.product.images?.[0]?.url}
                                alt={match.product.title}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h3 className="text-sm font-bold text-[#31372B] line-clamp-2">
                                {match.product.title}
                              </h3>
                              {match.product.brand && (
                                <p className="text-xs text-[#5C6355]">{match.product.brand}</p>
                              )}
                              {match.product.unitSpec && (
                                <p className="text-[11px] font-mono text-[#5C6355]">{match.product.unitSpec}</p>
                              )}
                            </div>
                          </div>

                          <div className="pt-1.5 text-xs space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#31372B] truncate flex items-center gap-1">
                                <StoreIcon className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                                {match.storeName}
                              </span>
                              {match.distanceFormatted && (
                                <span className="font-mono text-[#C93B2B] font-semibold tabular-nums shrink-0">
                                  {match.distanceFormatted}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#5C6355]">{translatedMatchReason}</p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="font-mono font-bold text-base text-[#31372B] tabular-nums">
                              {displayPrice ? displayPrice.formatted : 'Price unlisted'}
                            </div>
                            <span
                              className={`text-[11px] font-semibold tabular-nums ${
                                match.stockStatus === 'in_stock'
                                  ? 'text-emerald-700'
                                  : match.stockStatus === 'low_stock'
                                    ? 'text-amber-700'
                                    : 'text-red-700'
                              }`}
                            >
                              {match.stockStatus === 'in_stock'
                                ? `In Stock${match.quantityAvailable != null ? ` (${match.quantityAvailable})` : ''}`
                                : match.stockStatus === 'low_stock'
                                  ? `Low Stock${match.quantityAvailable != null ? ` (${match.quantityAvailable})` : ''}`
                                  : 'Out of Stock'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-[11px] text-[#5C6355]">
                            {match.deliveryAvailable ? (
                              <span className="inline-flex items-center gap-1">
                                <Truck className="w-3.5 h-3.5 text-[#C93B2B]" />
                                Delivery Eligible
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <Package className="w-3.5 h-3.5 text-[#5C6355]" />
                                {match.pickupEnabled ? 'Pickup Only' : 'Store Check Required'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1.5">
                          <button
                            type="button"
                            onClick={() => openProductDetail(match.productId)}
                            className="glass-btn-secondary flex-1 py-2 px-3 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                          >
                            View Details
                          </button>
                          <button
                            type="button"
                            disabled={isOutOfStock}
                            onClick={() => handleAddMatchedProduct(match)}
                            className={`flex-1 py-2 px-3 text-xs font-bold rounded-xl cursor-pointer transition-colors whitespace-nowrap ${
                              isOutOfStock
                                ? 'bg-[#31372B]/10 text-[#5C6355] cursor-not-allowed'
                                : isAdded
                                  ? 'bg-emerald-600 text-white'
                                  : 'findora-btn-coral'
                            }`}
                          >
                            {isOutOfStock ? 'Out of Stock' : isAdded ? 'Added' : 'Add to Cart'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Safety & Privacy Summary Footer */}
            <div className="glass-surface p-4 rounded-2xl text-xs text-[#5C6355] space-y-1.5">
              <p className="font-semibold text-[#31372B]">{displayDisclaimers.extensionAdviceNotice}</p>
              <p>{displayDisclaimers.privacyNotice}</p>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
