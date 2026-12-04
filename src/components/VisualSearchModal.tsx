import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Camera, 
  Upload, 
  X, 
  Sparkles, 
  RefreshCw, 
  MapPin, 
  CheckCircle2, 
  AlertCircle, 
  ShoppingBag, 
  Eye, 
  SlidersHorizontal,
  ChevronRight,
  FlipHorizontal,
  Search,
  Mic,
  Loader2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductImage } from './ProductImage';
import { PriceDisplay } from './PriceDisplay';
import { Product, Store } from '../types';
import { UnifiedVoiceModal } from './UnifiedVoiceModal';
import { sanitizeUserErrorMessage } from '../utils/safeErrorMessages';
import { AIOrchestrator } from '../services/aiOrchestrator';

async function compressImageDataUrl(dataUrl: string, maxDim = 1280, quality = 0.85): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        resolve(dataUrl);
        return;
      }
      const scale = Math.min(1, maxDim / Math.max(width, height));
      const targetWidth = Math.max(1, Math.round(width * scale));
      const targetHeight = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      try {
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

interface DetectedItem {
  productName: string;
  brand?: string | null;
  category?: string;
  packaging?: string | null;
  estimatedQuantity?: string | null;
  visualFeatures?: string[];
  keywords?: string[];
  nameSi?: string;
  nameTa?: string;
  description?: string;
}

interface ScoredVisualMatch {
  productId: string;
  storeId: string;
  storeName: string;
  distanceKm: number;
  distanceFormatted: string;
  score: number;
  isExactMatch: boolean;
  matchConfidence: 'high' | 'medium' | 'uncertain';
  matchReason: string;
  product: Product;
}

interface VisualSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCategory?: string;
  categoryLabel?: string;
  categoryGroup?: string;
  categoryType?: string;
  serviceCategoryKey?: string;
  onOpenVoiceSearch?: () => void;
}

export const VisualSearchModal: React.FC<VisualSearchModalProps> = ({ 
  isOpen, 
  onClose,
  selectedCategory,
  categoryLabel,
  categoryGroup,
  categoryType,
  serviceCategoryKey,
  onOpenVoiceSearch
}) => {
  const { 
    location, 
    setIsLocationModalOpen, 
    addToBasket, 
    openProductDetail,
    setSearchQuery,
    formatPrice
  } = useApp();

  const [activeTab, setActiveTab] = useState<'upload' | 'camera'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [base64Data, setBase64Data] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');

  // Camera stream state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);

  // Search execution state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState<string>('');
  const [detectedItem, setDetectedItem] = useState<DetectedItem | null>(null);
  const [matches, setMatches] = useState<ScoredVisualMatch[]>([]);
  const [locationRequired, setLocationRequired] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [relevanceNotice, setRelevanceNotice] = useState<{ reason: string; suggestedAction: string } | null>(null);
  const [addedItemIds, setAddedItemIds] = useState<Record<string, boolean>>({});
  const [spokenContext, setSpokenContext] = useState<string>('');
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const searchAbortControllerRef = useRef<AbortController | null>(null);
  const analysisStageTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Helper to completely stop all camera tracks
  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        try {
          track.stop();
        } catch (e) {
          console.warn('Error stopping camera track:', e);
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  }, []);

  // Cleanup camera stream whenever modal closes or tab changes
  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      resetAll();
    }
    return () => {
      searchAbortControllerRef.current?.abort('Visual search modal unmounted');
      searchAbortControllerRef.current = null;
      analysisStageTimersRef.current.forEach(clearTimeout);
      analysisStageTimersRef.current = [];
      stopCameraStream();
    };
  }, [isOpen, stopCameraStream]);

  // Handle escape key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Check camera device enumeration
  useEffect(() => {
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices.enumerateDevices().then(devices => {
        const videoInputs = devices.filter(d => d.kind === 'videoinput');
        setHasMultipleCameras(videoInputs.length > 1);
      }).catch(() => {
        setHasMultipleCameras(false);
      });
    }
  }, []);

  const resetAll = () => {
    searchAbortControllerRef.current?.abort('Visual search closed or reset');
    searchAbortControllerRef.current = null;
    analysisStageTimersRef.current.forEach(clearTimeout);
    analysisStageTimersRef.current = [];
    stopCameraStream();
    setSelectedFile(null);
    setPreviewUrl(null);
    setBase64Data(null);
    setMimeType('image/jpeg');
    setIsAnalyzing(false);
    setDetectedItem(null);
    setMatches([]);
    setLocationRequired(false);
    setSearchError(null);
    setRelevanceNotice(null);
    setCameraError(null);
  };

  // Start device camera
  const startCamera = async (facing: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    stopCameraStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera capture is not supported in this browser. Please upload an image file instead.');
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play().catch(e => console.warn('Video play interrupted:', e));
        };
      }
      setIsCameraActive(true);
    } catch (err: any) {
      console.info('Camera stream access notice:', err?.name || err?.message);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.message?.toLowerCase().includes('permission denied')) {
        setCameraError('Camera access was denied or is restricted in this window. You can take a photo directly using your device camera or upload an image.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setCameraError('No webcam was detected on this device. You can take a photo using your device camera or upload an image file.');
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        setCameraError('Camera is in use by another application. Please close other camera apps and try again.');
      } else {
        setCameraError(err.message || 'Unable to access live camera stream. You can take a photo using your device camera instead.');
      }
      setIsCameraActive(false);
    }
  };

  // Toggle camera facing mode (front/back)
  const toggleCameraFacing = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    startCamera(nextMode);
  };

  // Capture current frame from camera (auto-scaled to <= 1280px JPEG)
  const capturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const rawWidth = video.videoWidth || 640;
    const rawHeight = video.videoHeight || 480;
    const scale = Math.min(1, 1280 / Math.max(rawWidth, rawHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(rawWidth * scale));
    canvas.height = Math.max(1, Math.round(rawHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);

    stopCameraStream();
    setPreviewUrl(dataUrl);
    setBase64Data(dataUrl);
    setMimeType('image/jpeg');
    setCameraError(null);
  };

  // Handle file selection from local device
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processSelectedFile(file);
  };

  const processSelectedFile = (file: File) => {
    setSearchError(null);

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const normalizedType = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
    if (!validTypes.includes(file.type) && !file.type.startsWith('image/')) {
      setSearchError('Invalid file type. Please upload a JPEG, PNG, or WebP image.');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setSearchError('File is too large. Image size must be less than 15 MB.');
      return;
    }

    setSelectedFile(file);
    setMimeType(normalizedType || 'image/jpeg');

    const reader = new FileReader();
    reader.onload = async () => {
      const rawDataUrl = reader.result as string;
      const compressed = await compressImageDataUrl(rawDataUrl, 1280, 0.85);
      setPreviewUrl(compressed);
      setBase64Data(compressed);
      if (compressed.startsWith('data:image/jpeg')) {
        setMimeType('image/jpeg');
      }
    };
    reader.onerror = () => {
      setSearchError('Failed to read image file from device.');
    };
    reader.readAsDataURL(file);
  };

  // Trigger Visual Search Analysis
  const executeVisualSearch = async () => {
    if (isAnalyzing) return;
    if (!base64Data) {
      setSearchError('Please capture or upload an image first.');
      return;
    }

    setIsAnalyzing(true);
    setSearchError(null);
    setAnalysisStep('Scanning image with Gemini Vision AI...');
    const controller = new AbortController();
    searchAbortControllerRef.current?.abort('Replaced by a new visual search');
    searchAbortControllerRef.current = controller;
    let requestTimedOut = false;
    const requestTimeout = setTimeout(() => {
      requestTimedOut = true;
      controller.abort('Visual search request timed out');
    }, 70_000);

    try {
      analysisStageTimersRef.current = [
        setTimeout(() => {
          if (searchAbortControllerRef.current === controller && !controller.signal.aborted) {
            setAnalysisStep('Extracting product attributes, brands & local synonyms...');
          }
        }, 1200),
        setTimeout(() => {
          if (searchAbortControllerRef.current === controller && !controller.signal.aborted) {
            setAnalysisStep('Checking inventory at verified stores within 3.0 km...');
          }
        }, 2500)
      ];

      const result = await AIOrchestrator.visualSearch<any>(
        {
          imageBase64: base64Data,
          mimeType,
          customerLocation: {
            hasPinLocation: location.hasPinLocation,
            latitude: location.latitude,
            longitude: location.longitude,
            city: location.city,
            formattedAddress: location.formattedAddress,
            postalCode: location.postalCode
          },
          voiceContext: spokenContext.trim() || undefined
        },
        {
          signal: controller.signal,
          timeoutMs: 65_000,
          fallbackError: 'Visual search could not complete right now. Please try again.'
        }
      );

      if (!result.ok || !result.data?.success) {
        if (result.timedOut) {
          requestTimedOut = true;
        }
        throw new Error(
          result.error || 'Visual search could not complete right now. Please try again.'
        );
      }

      setDetectedItem(result.data.detectedItem);
      setMatches(result.data.matches || []);
      setLocationRequired(Boolean(result.data.locationRequired));
    } catch (err: any) {
      if (controller.signal.aborted && searchAbortControllerRef.current !== controller) return;
      if (requestTimedOut) {
        setSearchError('Visual search took too long. Retry with a smaller, clear image.');
      } else if (controller.signal.aborted) {
        setSearchError('Visual search was cancelled. You can retry when ready.');
      } else {
        console.warn('Visual search notice:', err?.message || err);
        setSearchError(sanitizeUserErrorMessage(err?.message, 'Unable to complete visual search. Please try again.'));
      }
    } finally {
      clearTimeout(requestTimeout);
      analysisStageTimersRef.current.forEach(clearTimeout);
      analysisStageTimersRef.current = [];
      if (searchAbortControllerRef.current === controller) {
        searchAbortControllerRef.current = null;
        setIsAnalyzing(false);
      }
    }
  };

  const handleAddToBasket = (product: Product) => {
    addToBasket(product);
    setAddedItemIds(prev => ({ ...prev, [product.id]: true }));
    setTimeout(() => {
      setAddedItemIds(prev => ({ ...prev, [product.id]: false }));
    }, 2000);
  };

  const handleSearchByKeyword = (keyword: string) => {
    setSearchQuery(keyword);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="visual-search-title"
    >
      <div
        className="findora-glass-elevated rounded-3xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden text-[#31372B] relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#FAF7EE]/55 backdrop-blur-2xl flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl glass-surface text-[#C93B2B] flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 id="visual-search-title" className="font-editorial text-lg font-bold tracking-tight text-[#31372B]">
                Visual Product Search
              </h2>
              <p className="text-xs text-[#5C6355]">
                Scan an item to match stock from stores within 3.0 km.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl text-[#5C6355] hover:text-[#31372B] hover:bg-[#31372B]/8 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close visual search modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-4 sm:p-6 space-y-5">
          {!previewUrl && !detectedItem && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 bg-[#31372B]/6 p-1 rounded-2xl text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('upload');
                    stopCameraStream();
                  }}
                  className={`py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[40px] whitespace-nowrap ${
                    activeTab === 'upload'
                      ? 'bg-[#FAF7EE] text-[#31372B] shadow-xs'
                      : 'text-[#5C6355] hover:text-[#31372B]'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('camera');
                    startCamera();
                  }}
                  className={`py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[40px] whitespace-nowrap ${
                    activeTab === 'camera'
                      ? 'bg-[#FAF7EE] text-[#31372B] shadow-xs'
                      : 'text-[#5C6355] hover:text-[#31372B]'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Take a Photo</span>
                </button>
              </div>

              {activeTab === 'upload' && (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) processSelectedFile(file);
                  }}
                  className="glass-surface hover:bg-[#FAF7EE]/75 hover:shadow-[0_14px_34px_-12px_rgba(249,92,75,0.28)] rounded-3xl p-8 sm:p-10 flex flex-col items-center justify-center text-center cursor-pointer transition-all group"
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                  />
                  <input
                    type="file"
                    ref={cameraInputRef}
                    onChange={handleFileChange}
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    aria-label="Device camera photo capture"
                  />
                  <div className="w-14 h-14 rounded-2xl bg-[#E8DEC8]/60 group-hover:bg-[#F95C4B]/12 text-[#C93B2B] flex items-center justify-center mb-3 transition-colors">
                    <Upload className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-bold text-[#31372B] mb-1">
                    Click to select or drag &amp; drop image
                  </h3>
                  <p className="text-xs text-[#5C6355] max-w-sm mb-3">
                    JPEG, PNG, or WebP images up to 10 MB.
                  </p>
                </div>
              )}

              {activeTab === 'camera' && (
                <div className="space-y-3">
                  <input
                    type="file"
                    ref={cameraInputRef}
                    onChange={handleFileChange}
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    aria-label="Device camera photo capture"
                  />

                  {cameraError ? (
                    <div className="glass-surface text-[#31372B] p-4 sm:p-5 rounded-2xl text-xs space-y-3">
                      <div className="flex items-start gap-2.5">
                        <Camera className="w-4 h-4 text-[#C93B2B] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold text-[#31372B]">Camera Access Notice</p>
                          <p className="text-[#5C6355] mt-0.5">
                            Live webcam streaming was restricted or unavailable. Take a photo with your device camera or upload an image file.
                          </p>
                        </div>
                      </div>
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => cameraInputRef.current?.click()}
                          className="px-4 py-2 min-h-[40px] findora-btn-coral rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Take Photo with Device Camera</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('upload');
                            fileInputRef.current?.click();
                          }}
                          className="px-4 py-2 min-h-[40px] glass-btn-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload File Instead</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startCamera()}
                          className="px-2.5 py-2 text-[#5C6355] hover:text-[#31372B] text-xs underline cursor-pointer whitespace-nowrap"
                        >
                          Retry Live Viewfinder
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="relative bg-[#22261E] rounded-3xl overflow-hidden aspect-4/3 flex items-center justify-center shadow-[0_14px_36px_-12px_rgba(0,0,0,0.45)]">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />

                      <div className="absolute inset-8 sm:inset-12 rounded-2xl pointer-events-none flex items-center justify-center">
                        <svg className="absolute inset-0 w-full h-full text-white/85" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" aria-hidden="true">
                          <path d="M2 14V2h12M86 2h12v12M2 86v12h12M86 98h12V86" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                        </svg>
                        <span className="text-[11px] font-medium text-[#FAF7EE] bg-[#22261E]/75 px-3 py-1 rounded-lg backdrop-blur-sm">
                          Align product in frame
                        </span>
                      </div>

                      <div className="absolute bottom-4 inset-x-0 flex items-center justify-center gap-3 px-4">
                        {hasMultipleCameras && (
                          <button
                            type="button"
                            onClick={toggleCameraFacing}
                            className="p-2.5 min-w-[42px] min-h-[42px] rounded-full bg-white/25 hover:bg-white/40 text-white backdrop-blur-md transition-colors cursor-pointer flex items-center justify-center"
                            title="Flip camera front/back"
                          >
                            <FlipHorizontal className="w-4 h-4 text-white" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={capturePhoto}
                          className="px-5 py-2.5 min-h-[42px] findora-btn-coral font-semibold text-xs rounded-xl shadow-lg flex items-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Capture Photo</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {previewUrl && !detectedItem && !isAnalyzing && (
            <div className="space-y-4 animate-in fade-in">
              <div className="glass-surface rounded-2xl p-4 flex flex-col sm:flex-row items-center gap-4">
                <div className="relative w-full sm:w-44 aspect-4/3 sm:aspect-square bg-[#F6F4F1] rounded-xl overflow-hidden shrink-0 shadow-xs">
                  <img
                    src={previewUrl}
                    alt="Product preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 space-y-2 text-left w-full">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#C93B2B] shrink-0" />
                    <span className="text-xs font-bold text-[#31372B]">Image Ready for Search</span>
                  </div>
                  <p className="text-xs text-[#5C6355]">
                    We&apos;ll identify the item and match in-stock products within 3.0 km.
                  </p>
                  {location.hasPinLocation ? (
                    <div className="flex items-center gap-1.5 text-xs text-[#31372B] font-medium">
                      <MapPin className="w-3.5 h-3.5 text-[#C93B2B]" />
                      <span>Within 3.0 km of {location.city || 'pinned location'}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-amber-800 bg-amber-500/10 backdrop-blur-xl px-3 py-2 rounded-xl">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>Set a delivery pin to check nearby store stock.</span>
                    </div>
                  )}

                  {spokenContext ? (
                    <div className="p-2.5 bg-[#FAF7EE]/75 rounded-xl text-xs flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Mic className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                        <span className="truncate text-xs">Note: <strong>&ldquo;{spokenContext}&rdquo;</strong></span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSpokenContext('')}
                        className="text-[#C93B2B] hover:underline text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsVoiceModalOpen(true)}
                      className="text-xs text-[#C93B2B] hover:text-[#31372B] flex items-center gap-1.5 font-semibold transition-colors cursor-pointer pt-1"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>Add spoken note (Sinhala / Tamil / English)</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={resetAll}
                  className="px-4 py-2.5 min-h-[40px] glass-btn-secondary text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Retake / Replace
                </button>
                <button
                  type="button"
                  onClick={executeVisualSearch}
                  className="px-5 py-2.5 min-h-[40px] findora-btn-coral rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Search Nearby Products</span>
                </button>
              </div>
            </div>
          )}

          {isAnalyzing && (
            <div className="py-12 sm:py-16 flex flex-col items-center justify-center text-center space-y-4 animate-in fade-in">
              <div className="relative w-14 h-14 flex items-center justify-center">
                <Loader2 className="w-12 h-12 animate-spin text-[#F95C4B]" />
                <Sparkles className="w-4 h-4 text-[#C93B2B] absolute" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="text-sm font-bold text-[#31372B]">
                  Searching Nearby Products...
                </h3>
                <p className="text-xs text-[#5C6355]">
                  {analysisStep}
                </p>
              </div>
            </div>
          )}

          {searchError && (
            <div className="bg-red-500/10 backdrop-blur-xl text-[#31372B] p-4 rounded-2xl text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold text-red-900">Visual Search Notice</p>
                <p className="mt-0.5 text-red-800">{searchError}</p>
                <button
                  type="button"
                  onClick={() => setSearchError(null)}
                  className="mt-2 text-xs font-semibold underline cursor-pointer text-red-700 hover:text-red-900"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {detectedItem && (
            <div className="space-y-5 animate-in fade-in">
              <div className="glass-surface rounded-2xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C93B2B] mb-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Identified Item</span>
                    </div>
                    <h3 className="font-editorial text-lg font-bold text-[#31372B] leading-tight">
                      {detectedItem.productName}
                    </h3>
                    {detectedItem.brand && (
                      <p className="text-xs text-[#5C6355] font-medium mt-0.5">
                        Brand: <strong className="text-[#31372B]">{detectedItem.brand}</strong>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSearchByKeyword(detectedItem.productName)}
                      className="px-3 py-2 min-h-[38px] text-xs findora-btn-coral font-semibold cursor-pointer flex items-center gap-1.5 rounded-xl whitespace-nowrap"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Search on Page</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetAll}
                      className="px-3 py-2 min-h-[38px] text-xs glass-btn-secondary font-medium cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Scan Again</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#5C6355]">
                  {detectedItem.category && <span>Category: <strong className="text-[#31372B]">{detectedItem.category}</strong></span>}
                  {detectedItem.packaging && <span>· {detectedItem.packaging}</span>}
                  {detectedItem.estimatedQuantity && <span>· {detectedItem.estimatedQuantity}</span>}
                  {detectedItem.nameSi && <span>· සිංහල: <strong className="text-[#31372B]">{detectedItem.nameSi}</strong></span>}
                  {detectedItem.nameTa && <span>· தமிழ்: <strong className="text-[#31372B]">{detectedItem.nameTa}</strong></span>}
                </div>
              </div>

              {locationRequired && (
                <div className="bg-amber-500/10 backdrop-blur-xl rounded-2xl p-4 text-xs space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-[#31372B]">Pin Location to See Nearby Store Stock</p>
                      <p className="text-[#5C6355] mt-0.5">
                        Recognized <strong className="text-[#31372B]">{detectedItem.productName}</strong>. Confirm your delivery location to check stock within 3.0 km.
                      </p>
                    </div>
                  </div>
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsLocationModalOpen(true)}
                      className="px-3.5 py-2 min-h-[38px] findora-btn-coral font-semibold rounded-xl text-xs cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Set Delivery Pin</span>
                    </button>
                    <button
                      type="button"
                      onClick={executeVisualSearch}
                      className="px-3.5 py-2 min-h-[38px] glass-btn-secondary font-semibold rounded-xl text-xs cursor-pointer whitespace-nowrap"
                    >
                      Refresh Results
                    </button>
                  </div>
                </div>
              )}

              {!locationRequired && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-[#31372B]">
                      <ShoppingBag className="w-4 h-4 text-[#C93B2B]" />
                      <span>Nearby Store Matches (3.0 km)</span>
                    </div>
                    <span className="text-xs text-[#5C6355] tabular-nums">
                      {matches.length} {matches.length === 1 ? 'product' : 'products'} found
                    </span>
                  </div>

                  {matches.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {matches.map((match) => {
                        const { product, isExactMatch, matchReason, storeName, distanceFormatted } = match;
                        const isAdded = addedItemIds[product.id];
                        const primaryImg = product.images?.[product.isPrimaryImageIndex || 0]?.url || product.images?.[0]?.url;

                        return (
                          <div
                            key={product.id}
                            className={`glass-card glass-card-hover rounded-2xl overflow-hidden p-3.5 flex flex-col justify-between ${
                              isExactMatch
                                ? 'bg-[#F95C4B]/10 shadow-[0_14px_32px_-12px_rgba(249,92,75,0.28),inset_0_1px_0_rgba(255,255,255,0.8)]'
                                : ''
                            }`}
                          >
                            <div className="flex gap-3">
                              <div
                                onClick={() => { onClose(); openProductDetail(product.id); }}
                                className="w-20 h-20 bg-[#F6F4F1] rounded-xl overflow-hidden shrink-0 cursor-pointer"
                              >
                                <ProductImage
                                  src={primaryImg}
                                  alt={product.title}
                                  hasCustomImages={Boolean(product.hasCustomImages || product.provenance === 'store_entered')}
                                  className="w-full h-full object-cover"
                                />
                              </div>

                              <div className="flex-1 min-w-0 space-y-1">
                                <div className="flex items-center justify-between gap-1 text-[11px]">
                                  <span className={`font-semibold ${isExactMatch ? 'text-[#C93B2B]' : 'text-[#5C6355]'}`}>
                                    {isExactMatch ? 'Exact Match' : 'Similar'}
                                  </span>
                                  <span className="text-[#5C6355] tabular-nums">
                                    {distanceFormatted}
                                  </span>
                                </div>

                                <h4
                                  onClick={() => { onClose(); openProductDetail(product.id); }}
                                  className="text-xs font-bold text-[#31372B] truncate cursor-pointer hover:text-[#C93B2B]"
                                  title={product.title}
                                >
                                  {product.title}
                                </h4>

                                <p className="text-[11px] text-[#5C6355] truncate font-medium">
                                  {storeName}
                                </p>

                                <div className="pt-0.5">
                                  <PriceDisplay
                                    amount={product.basePrice}
                                    currency={product.currency}
                                    className="text-xs font-bold text-[#31372B] tabular-nums"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="mt-2.5 pt-2 flex items-center justify-between text-[11px]">
                              <span className="text-[11px] text-[#5C6355] truncate max-w-[55%]" title={matchReason}>
                                {matchReason}
                              </span>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => { onClose(); openProductDetail(product.id); }}
                                  className="p-2 text-[#5C6355] hover:text-[#31372B] transition-colors cursor-pointer"
                                  title="View product details"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAddToBasket(product)}
                                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                                    isAdded
                                      ? 'bg-emerald-700 text-white'
                                      : 'findora-btn-coral'
                                  }`}
                                >
                                  <ShoppingBag className="w-3 h-3" />
                                  <span>{isAdded ? 'Added' : 'Add'}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="glass-surface rounded-2xl p-6 text-center space-y-3">
                      <div className="w-11 h-11 rounded-2xl bg-[#E8DEC8]/50 text-[#5C6355] flex items-center justify-center mx-auto">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-sm font-bold text-[#31372B]">
                          No Local Stock Found Within 3.0 km
                        </h4>
                        <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                          Identified <strong className="text-[#31372B]">{detectedItem.productName}</strong>{detectedItem.brand ? ` (${detectedItem.brand})` : ''}, but no nearby partner stores currently carry it.
                        </p>
                      </div>

                      <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsLocationModalOpen(true)}
                          className="px-4 py-2 min-h-[40px] findora-btn-coral text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Adjust Delivery Location</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSearchByKeyword(detectedItem.productName)}
                          className="px-4 py-2 min-h-[40px] glass-btn-secondary text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>Search Full Catalog</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#F6F4F1]/55 backdrop-blur-2xl flex items-center justify-between text-xs text-[#5C6355] shrink-0">
          <span>3.0 km local radius matching</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[38px] glass-btn-secondary font-semibold rounded-xl text-xs cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>

      <UnifiedVoiceModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onConfirm={(text) => {
          setSpokenContext(text);
        }}
        title="Spoken Visual Search Context"
        subtitle="Automatic language detection for Sinhala, Tamil, English & local product names"
        actionButtonLabel="Attach Spoken Note"
      />
    </div>
  );
};
