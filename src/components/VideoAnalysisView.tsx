import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { 
  Video, 
  Upload, 
  Link as LinkIcon, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  AlertTriangle,
  Edit3, 
  ShoppingBag, 
  Check, 
  Trash2, 
  ShieldCheck, 
  Info,
  MapPin,
  ArrowRight,
  Plus,
  Minus,
  Search,
  CheckSquare,
  Square,
  Truck,
  Store as StoreIcon,
  ChevronDown,
  Globe,
  Coins,
  ExternalLink,
  SlidersHorizontal,
  X,
  Sparkles,
  Eye,
  Mic,
  RefreshCw,
  Play
} from 'lucide-react';
import { 
  ConfidenceTier, 
  Product, 
  ProductCategory, 
  VideoDetectionMatch 
} from '../types';
import { UnifiedVoiceModal } from './UnifiedVoiceModal';
import { 
  SUPPORTED_COUNTRIES, 
  SUPPORTED_CURRENCIES, 
  PRESET_LOCATIONS 
} from '../data/referenceData';
import { getApprovedStoresWithin3km } from '../utils/productMatching';
import { RunningShopperAnimation } from './RunningShopperAnimation';
import { sanitizeUserErrorMessage } from '../utils/safeErrorMessages';
import { FindoraYouTubePlayer, FindoraYouTubePlayerHandle } from './FindoraYouTubePlayer';

interface YouTubeSearchVideo {
  videoId: string;
  title: string;
  thumbnail: string;
  duration: string;
  author: string;
  views: number;
  ago?: string;
  url?: string;
}

const VALID_YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const YOUTUBE_SUGGESTED_QUERIES = [
  'Homemade pasta recipe',
  'DIY floating wood shelf',
  'Home espresso bar setup',
  'Small balcony garden makeover'
];

const YouTubeBrandIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33Z"
      fill="currentColor"
    />
    <path d="M9.75 15.02V8.48l5.75 3.27-5.75 3.27Z" fill="#FAF7EE" />
  </svg>
);

function formatCompactViews(views?: number): string {
  if (!Number.isFinite(views) || !views || views <= 0) return '';
  if (views >= 1_000_000_000) return `${(views / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B views`;
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, '')}M views`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1).replace(/\.0$/, '')}K views`;
  return `${Math.round(views).toLocaleString()} views`;
}

export const VideoAnalysisView: React.FC = () => {
  const { 
    location, 
    setLocation,
    videoJobs, 
    activeVideoJob, 
    activeVideoJobEstimateSummary,
    setActiveVideoJobId,
    startVideoAnalysis,
    cancelVideoAnalysis,
    retryVideoAnalysis,
    confirmDetectionMatch,
    refineDetectionQuery,
    deleteVideoJob,
    updateDetectionQuantity,
    updateDetectionDetails,
    toggleDetectionAlreadyOwned,
    updateDetectionMatchProduct,
    addCustomDetectionItem,
    removeDetectionItem,
    addEstimateToBasket,
    products,
    stores,
    formatPrice,
    getConvertedEstimate,
    customerPreferences,
    setCustomerPreferences,
    setIsLocationModalOpen,
    setActiveView
  } = useApp();
  const { confirmAction } = useFeedback();

  // Submission tab & form state
  const [activeTab, setActiveTab] = useState<'upload' | 'url'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [consentGiven, setConsentGiven] = useState(true);
  const [retentionHours, setRetentionHours] = useState(24);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedFrameIndex, setSelectedFrameIndex] = useState(0);

  // Embedded In-App YouTube Explorer state
  const [isYouTubeExplorerOpen, setIsYouTubeExplorerOpen] = useState(false);
  const [ytSearchQuery, setYtSearchQuery] = useState('');
  const [ytResults, setYtResults] = useState<YouTubeSearchVideo[]>([]);
  const [isYtSearching, setIsYtSearching] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [hasYtSearched, setHasYtSearched] = useState(false);
  const [selectedYtVideo, setSelectedYtVideo] = useState<YouTubeSearchVideo | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
  const [isTakingYtVideo, setIsTakingYtVideo] = useState(false);
  const ytSearchInputRef = useRef<HTMLInputElement | null>(null);
  const ytAbortControllerRef = useRef<AbortController | null>(null);
  const ytPreviewRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<FindoraYouTubePlayerHandle | null>(null);

  // Search & Filter state inside Video Analysis Top Bar
  const [countryFilter, setCountryFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('');
  const [isInlineLocationOpen, setIsInlineLocationOpen] = useState(false);

  // Manual search match modal state
  const [manualMatchDetectionId, setManualMatchDetectionId] = useState<string | null>(null);
  const [manualMatchSearch, setManualMatchSearch] = useState('');
  const [manualMatchFilterOnlyLocal, setManualMatchFilterOnlyLocal] = useState(true);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  // Add custom item modal state
  const [isAddItemOpen, setIsAddItemOpen] = useState(false);
  const [customItemLabel, setCustomItemLabel] = useState('');
  const [customItemCategory, setCustomItemCategory] = useState<ProductCategory>('hardware_tools');
  const [customItemQty, setCustomItemQty] = useState(1);
  const [customItemUnit, setCustomItemUnit] = useState('units');

  // Edit identified item modal state
  const [editingDetection, setEditingDetection] = useState<VideoDetectionMatch | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editQty, setEditQty] = useState(1);
  const [editUnit, setEditUnit] = useState('');
  const [editCategory, setEditCategory] = useState<ProductCategory>('hardware_tools');
  const [editNotes, setEditNotes] = useState('');

  const currentCountryObj = SUPPORTED_COUNTRIES.find(
    c => c.name.toLowerCase() === location.country.toLowerCase() || c.code.toLowerCase() === location.countryCode.toLowerCase()
  ) || SUPPORTED_COUNTRIES[0];

  const executeYouTubeSearch = useCallback(async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      if (ytAbortControllerRef.current) {
        ytAbortControllerRef.current.abort();
      }
      setYtResults([]);
      setYtError(null);
      setIsYtSearching(false);
      setHasYtSearched(false);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setYtError('Internet connection is unavailable. Connect to the internet to search YouTube videos.');
      setIsYtSearching(false);
      setHasYtSearched(true);
      return;
    }

    if (ytAbortControllerRef.current) {
      ytAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    ytAbortControllerRef.current = controller;

    setIsYtSearching(true);
    setYtError(null);

    try {
      const response = await fetch(
        `/api/youtube/search?q=${encodeURIComponent(trimmed)}&maxResults=12`,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal
        }
      );

      let payload: any = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const message = sanitizeUserErrorMessage(
          payload?.error || 'Could not load YouTube search results right now.',
          'Could not load YouTube search results right now. Please try again or paste a YouTube link directly.'
        );
        setYtResults([]);
        setYtError(message);
        setHasYtSearched(true);
        return;
      }

      const rawList = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.items)
          ? payload.items
          : [];

      const validItems: YouTubeSearchVideo[] = rawList
        .filter(
          (item: any) =>
            item &&
            typeof item.videoId === 'string' &&
            VALID_YOUTUBE_ID_REGEX.test(item.videoId)
        )
        .map((item: any) => ({
          videoId: item.videoId,
          title: String(item.title || 'Untitled YouTube Video'),
          thumbnail: String(item.thumbnail || item.thumbnailUrl || `https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`),
          duration: String(item.duration || ''),
          author: String(item.author || item.channelTitle || 'YouTube Creator'),
          views: Number.isFinite(Number(item.views)) ? Number(item.views) : 0,
          ago: typeof item.ago === 'string' ? item.ago : '',
          url: typeof item.url === 'string' ? item.url : `https://www.youtube.com/watch?v=${item.videoId}`
        }));

      setYtResults(validItems);
      setHasYtSearched(true);
      setYtError(null);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setYtResults([]);
      setHasYtSearched(true);
      setYtError(
        sanitizeUserErrorMessage(
          err?.message,
          'YouTube search failed due to a network error. Please try again or paste a YouTube link directly.'
        )
      );
    } finally {
      if (ytAbortControllerRef.current === controller) {
        setIsYtSearching(false);
      }
    }
  }, []);

  // Debounced YouTube search when Explorer is open
  useEffect(() => {
    if (!isYouTubeExplorerOpen) return;
    const trimmed = ytSearchQuery.trim();
    if (!trimmed) {
      setYtResults([]);
      setYtError(null);
      setIsYtSearching(false);
      setHasYtSearched(false);
      return;
    }

    const timer = window.setTimeout(() => {
      void executeYouTubeSearch(trimmed);
    }, 400);

    return () => {
      window.clearTimeout(timer);
    };
  }, [ytSearchQuery, isYouTubeExplorerOpen, executeYouTubeSearch]);

  // Abort in-flight YouTube search on unmount
  useEffect(() => {
    return () => {
      if (ytAbortControllerRef.current) {
        ytAbortControllerRef.current.abort();
      }
    };
  }, []);

  // Focus YouTube Explorer search field when opened
  useEffect(() => {
    if (isYouTubeExplorerOpen) {
      const focusTimer = window.setTimeout(() => {
        ytSearchInputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(focusTimer);
    }
  }, [isYouTubeExplorerOpen]);

  const handleToggleYouTubeExplorer = () => {
    setErrorMessage(null);
    setActiveTab('url');
    setIsYouTubeExplorerOpen(prev => !prev);
  };

  const handleSelectYouTubeVideo = (video: YouTubeSearchVideo) => {
    if (!VALID_YOUTUBE_ID_REGEX.test(video.videoId)) return;
    setSelectedYtVideo(video);
    window.setTimeout(() => {
      ytPreviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 40);
  };

  const handleSelectNextYouTubeVideo = useCallback(() => {
    if (ytResults.length <= 1) return;
    const currentIdx = selectedYtVideo
      ? ytResults.findIndex((item) => item.videoId === selectedYtVideo.videoId)
      : -1;
    const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % ytResults.length : 0;
    const nextVideo = ytResults[nextIdx];
    if (nextVideo && VALID_YOUTUBE_ID_REGEX.test(nextVideo.videoId)) {
      setSelectedYtVideo(nextVideo);
    }
  }, [ytResults, selectedYtVideo]);

  const handleTakeYouTubeVideo = async (video: YouTubeSearchVideo) => {
    if (!VALID_YOUTUBE_ID_REGEX.test(video.videoId) || isTakingYtVideo) return;

    const watchUrl = `https://www.youtube.com/watch?v=${video.videoId}`;
    ytPlayerRef.current?.stopAndDestroy();
    setErrorMessage(null);
    setActiveTab('url');
    setUrlInput(watchUrl);
    setIsYouTubeExplorerOpen(false);
    setSelectedYtVideo(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMessage('Internet connection is currently unavailable. Video analysis requires an active network connection.');
      return;
    }

    if (!consentGiven) {
      setErrorMessage('Explicit video processing consent is mandatory before ingestion. Check the consent box below and click Analyze.');
      return;
    }

    setIsTakingYtVideo(true);
    try {
      await startVideoAnalysis({
        videoUrl: watchUrl,
        videoTitle: video.title,
        sourceType: 'public_url',
        retentionHours,
        consentGiven
      });
    } catch (err: any) {
      setErrorMessage(
        sanitizeUserErrorMessage(
          err?.message,
          'Video analysis request failed. Please check the selected video and try again.'
        )
      );
    } finally {
      setIsTakingYtVideo(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 2 * 1024 * 1024 * 1024) {
        setErrorMessage('File exceeds Google Gemini File API limit (2GB). Please provide a video under 2GB.');
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleSubmitAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMessage('Internet connection is currently unavailable. Google Gemini AI video analysis requires an active network connection.');
      return;
    }

    if (!consentGiven) {
      setErrorMessage('Explicit video processing consent is mandatory before ingestion.');
      return;
    }

    if (activeTab === 'upload' && !selectedFile) {
      setErrorMessage('Please choose a video file (MP4, WebM, MOV) to upload.');
      return;
    }

    try {
      if (activeTab === 'url') {
        if (!urlInput.trim()) {
          setErrorMessage('Please enter a valid video link.');
          return;
        }
        if (urlInput.includes('restricted') || urlInput.includes('private')) {
          setErrorMessage('Private or authenticated streams cannot be analyzed.');
          return;
        }
        setIsYouTubeExplorerOpen(false);
        await startVideoAnalysis({
          videoUrl: urlInput.trim(),
          sourceType: 'public_url',
          retentionHours,
          consentGiven
        });
        return;
      }

      if (selectedFile) {
        await startVideoAnalysis({
          videoFile: selectedFile,
          sourceType: 'file_upload',
          retentionHours,
          consentGiven
        });
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Video analysis request failed. Please check the video and try again.');
    }
  };

  const openEditModal = (detection: VideoDetectionMatch) => {
    setEditingDetection(detection);
    setEditLabel(detection.label);
    setEditQty(detection.requiredQuantity);
    setEditUnit(detection.requiredUnit);
    setEditCategory(detection.category);
    setEditNotes(detection.notes || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVideoJob || !editingDetection) return;

    updateDetectionDetails(activeVideoJob.id, editingDetection.id, {
      label: editLabel.trim(),
      requiredQuantity: Number(editQty),
      requiredUnit: editUnit.trim(),
      category: editCategory,
      notes: editNotes.trim()
    });

    setEditingDetection(null);
  };

  const handleAddCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVideoJob || !customItemLabel.trim()) return;

    addCustomDetectionItem(activeVideoJob.id, {
      label: customItemLabel.trim(),
      category: customItemCategory,
      requiredQuantity: Number(customItemQty),
      requiredUnit: customItemUnit.trim()
    });

    setIsAddItemOpen(false);
    setCustomItemLabel('');
    setCustomItemQty(1);
    setCustomItemUnit('units');
  };

  const summary = activeVideoJobEstimateSummary;
  const isDisplayDiff = summary && customerPreferences.displayCurrency !== summary.primaryCurrency;
  
  const convertedCheckout = summary && isDisplayDiff
    ? getConvertedEstimate(summary.grandCheckoutTotalWithDelivery, summary.primaryCurrency, customerPreferences.displayCurrency)
    : null;

  const convertedUsed = summary && isDisplayDiff
    ? getConvertedEstimate(summary.estimatedUsedPortionTotal, summary.primaryCurrency, customerPreferences.displayCurrency)
    : null;

  // Filtered countries and currencies for searchable selectors
  const filteredCountries = SUPPORTED_COUNTRIES.filter(c => 
    c.name.toLowerCase().includes(countryFilter.toLowerCase()) ||
    c.code.toLowerCase().includes(countryFilter.toLowerCase())
  );

  const filteredCurrencies = SUPPORTED_CURRENCIES.filter(c => 
    c.name.toLowerCase().includes(currencyFilter.toLowerCase()) ||
    c.code.toLowerCase().includes(currencyFilter.toLowerCase())
  );

  // Active verified stores strictly within 3 km of customer's Google Maps location
  const approvedStoresWithin3km = getApprovedStoresWithin3km(location, stores);
  const servingStores = approvedStoresWithin3km.map(i => i.store);

  return (
    <div className="space-y-5 text-[#31372B]">
      {/* 1. TOP LOCATION & 3KM COVERAGE STATUS */}
      <div className="findora-glass rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 bg-[#F95C4B]/12 text-[#F95C4B] rounded-xl flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="font-bold text-[#31372B]">
                  {location.city} ({location.postalCode})
                </span>
                <span className="text-[#31372B]/25">·</span>
                <span className="text-[#5C6355]">
                  {servingStores.length > 0
                    ? `${servingStores.length} store${servingStores.length > 1 ? 's' : ''} within 3 km`
                    : 'No stores within 3 km'}
                </span>
                <span className="text-[#31372B]/25 hidden sm:inline">·</span>
                <span className="font-mono text-xs text-[#5C6355] hidden sm:inline">
                  {location.currency}
                </span>
              </div>
              {location.formattedAddress && (
                <p className="text-xs text-[#5C6355] truncate max-w-lg mt-0.5">
                  {location.formattedAddress}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              className="glass-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              aria-label="Change location"
              title="Change location"
            >
              <MapPin className="w-3.5 h-3.5 text-[#F95C4B]" />
              <span>Change Location</span>
            </button>
          </div>
        </div>

        {/* Expandable Searchable Country & Currency Selector Bar */}
        {isInlineLocationOpen && (
          <div className="pt-3 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Country Selector with Search */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#31372B]">
                  <span className="flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5 text-[#F95C4B]" />
                    Supported Country
                  </span>
                  <span className="text-[11px] text-[#5C6355] font-mono">{filteredCountries.length} available</span>
                </div>
                <input
                  type="text"
                  placeholder="Filter countries..."
                  value={countryFilter}
                  onChange={(e) => setCountryFilter(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-xs"
                />
                <select
                  value={location.country}
                  onChange={(e) => {
                    const found = SUPPORTED_COUNTRIES.find(c => c.name === e.target.value);
                    if (found) {
                      const firstReg = found.regions[0];
                      setLocation({
                        country: found.name,
                        countryCode: found.code,
                        region: firstReg ? firstReg.regionName : 'Main',
                        city: firstReg ? firstReg.city : 'City',
                        postalCode: firstReg ? firstReg.postal : '',
                        currency: found.defaultCurrency,
                        isVerifiedPostal: found.hasStores
                      });
                      setCustomerPreferences(prev => ({
                        ...prev,
                        displayCurrency: found.defaultCurrency
                      }));
                    }
                  }}
                  className="glass-input w-full px-3 py-2 text-xs font-medium"
                >
                  {filteredCountries.map(c => (
                    <option key={c.code} value={c.name}>
                      {c.name} ({c.code}) — {c.hasStores ? `${c.storeCount} Store${c.storeCount > 1 ? 's' : ''}` : 'No Local Stores'}
                    </option>
                  ))}
                </select>
              </div>

              {/* City / Region Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#31372B]">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#F95C4B]" />
                    Municipality &amp; Postal Code
                  </span>
                  <span className="text-[11px] text-[#5C6355]">Postal Zone</span>
                </div>
                <select
                  value={`${location.city}|${location.postalCode}`}
                  onChange={(e) => {
                    const [cCity, cPostal] = e.target.value.split('|');
                    const reg = currentCountryObj.regions.find(r => r.postal === cPostal);
                    setLocation({
                      ...location,
                      city: cCity,
                      postalCode: cPostal,
                      region: reg ? reg.regionName : location.region,
                      isVerifiedPostal: true
                    });
                  }}
                  className="glass-input w-full px-3 py-2 text-xs font-medium"
                >
                  {currentCountryObj.regions.map(r => (
                    <option key={r.postal} value={`${r.city}|${r.postal}`}>
                      {r.city} ({r.postal}) — {r.regionName} {r.hasActiveStores ? '· Active Stores' : '· No Stores'}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={location.postalCode}
                    onChange={(e) => setLocation({ ...location, postalCode: e.target.value.toUpperCase() })}
                    placeholder="Postal Code"
                    className="glass-input flex-1 px-3 py-1.5 text-xs font-mono uppercase"
                  />
                  <input
                    type="text"
                    value={location.city}
                    onChange={(e) => setLocation({ ...location, city: e.target.value })}
                    placeholder="City"
                    className="glass-input flex-1 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              {/* Currency Selector with Search */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#31372B]">
                  <span className="flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5 text-[#F95C4B]" />
                    Display Currency
                  </span>
                  <span className="text-[11px] text-[#5C6355]">Live Rates</span>
                </div>
                <input
                  type="text"
                  placeholder="Filter currencies..."
                  value={currencyFilter}
                  onChange={(e) => setCurrencyFilter(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-xs"
                />
                <select
                  value={customerPreferences.displayCurrency}
                  onChange={(e) => {
                    const cur = e.target.value;
                    setCustomerPreferences(prev => ({ ...prev, displayCurrency: cur }));
                    setLocation({ ...location, currency: cur });
                  }}
                  className="glass-input w-full px-3 py-2 text-xs font-medium font-mono"
                >
                  {filteredCurrencies.map(cur => (
                    <option key={cur.code} value={cur.code}>
                      {cur.code} ({cur.symbol}) — {cur.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Presets row */}
            <div className="pt-2 flex items-center gap-2 flex-wrap text-xs">
              <span className="text-[#5C6355] font-medium">Quick Locations:</span>
              {PRESET_LOCATIONS.map(p => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setLocation({
                      country: p.country,
                      countryCode: p.countryCode,
                      region: p.region,
                      city: p.city,
                      postalCode: p.postalCode,
                      currency: p.currency,
                      isVerifiedPostal: p.hasStores
                    });
                    setCustomerPreferences(prev => ({ ...prev, displayCurrency: p.currency }));
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    location.city === p.city && location.postalCode === p.postalCode
                      ? 'findora-btn-obsidian'
                      : 'glass-btn-secondary'
                  }`}
                >
                  {p.city} ({p.currency})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Store Coverage Notice */}
        {!location.hasPinLocation || !location.latitude || !location.longitude ? (
          <div className="p-3 rounded-xl text-xs bg-amber-500/12 backdrop-blur-xl text-amber-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-amber-700 shrink-0" />
            <span>Set your location above to match items with stores within 3 km.</span>
          </div>
        ) : (
          <div className={`p-3 rounded-xl text-xs flex items-center justify-between gap-3 ${
            servingStores.length > 0
              ? 'glass-surface text-[#31372B]'
              : 'bg-amber-500/12 backdrop-blur-xl text-amber-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]'
          }`}>
            <div className="flex items-center gap-2">
              {servingStores.length > 0 ? (
                <CheckCircle2 className="w-4 h-4 text-[#F95C4B] shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              )}
              <span>
                {servingStores.length > 0
                  ? `${servingStores.length} store${servingStores.length > 1 ? 's' : ''} available within 3 km of ${location.city}.`
                  : `No stores found within 3 km of ${location.city}. Detections will display without local stock.`}
              </span>
            </div>
            {servingStores.length > 0 && (
              <span className="text-xs font-medium text-[#5C6355] whitespace-nowrap font-mono">3 km radius</span>
            )}
          </div>
        )}
      </div>

      {/* 2. HEADER & SCENARIO BAR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] font-semibold text-[#C93B2B] mb-1">
            <Video className="w-3.5 h-3.5" />
            <span>Video Product Discovery</span>
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-[#31372B]">
            Video Analysis Studio
          </h1>
          <p className="text-sm text-[#5C6355] mt-1 max-w-2xl">
            Analyze recipe or DIY videos to identify ingredients and match products within 3 km of {location.city}.
          </p>
        </div>

        {/* Video Preset Switcher */}
        {videoJobs.length > 0 && (
          <div className="flex items-center gap-2 self-start md:self-center">
            <span className="text-xs text-[#5C6355] whitespace-nowrap font-medium">Job:</span>
            <select
              value={activeVideoJob?.id || ''}
              onChange={(e) => setActiveVideoJobId(e.target.value)}
              className="glass-input px-3 py-2 text-xs font-semibold"
            >
              {videoJobs.map(j => (
                <option key={j.id} value={j.id}>
                  {j.videoTitle || j.videoFileName} (#{j.id})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 3. MAIN GRID: LEFT SUBMISSION / RIGHT ESTIMATE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Media Submission (expands to full width while In-App YouTube Explorer is open) */}
        <div
          className={`${
            isYouTubeExplorerOpen ? 'lg:col-span-12' : 'lg:col-span-4'
          } findora-glass rounded-2xl p-5 space-y-5`}
        >
          <div className="flex items-center justify-between gap-3 pb-1">
            <span className="text-xs font-bold text-[#31372B]">
              Submit Video
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleYouTubeExplorer}
                aria-expanded={isYouTubeExplorerOpen}
                aria-controls="findora-youtube-explorer"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isYouTubeExplorerOpen
                    ? 'findora-btn-obsidian'
                    : 'glass-btn-secondary'
                }`}
              >
                <YouTubeBrandIcon className="w-3.5 h-3.5 text-[#F95C4B]" />
                <span>{isYouTubeExplorerOpen ? 'Close YouTube' : 'Browse YouTube'}</span>
              </button>
              <span className="hidden sm:inline text-xs text-[#5C6355] whitespace-nowrap font-mono">
                Up to 2GB
              </span>
            </div>
          </div>

          {/* Upload vs URL Tabs */}
          <div className="flex rounded-xl glass-surface p-1 gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('upload');
                setIsYouTubeExplorerOpen(false);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'upload' ? 'bg-[#FAF7EE]/90 text-[#31372B] shadow-[0_6px_16px_-6px_rgba(49,55,43,0.16)]' : 'text-[#5C6355] hover:text-[#31372B]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Video
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('url')}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'url' ? 'bg-[#FAF7EE]/90 text-[#31372B] shadow-[0_6px_16px_-6px_rgba(49,55,43,0.16)]' : 'text-[#5C6355] hover:text-[#31372B]'
              }`}
            >
              <LinkIcon className="w-3.5 h-3.5" />
              Video Link
            </button>
          </div>

          <form onSubmit={handleSubmitAnalysis} className="space-y-4">
            {activeTab === 'upload' ? (
              <div className="rounded-2xl p-5 text-center bg-[#FAF7EE]/45 hover:bg-[#FAF7EE]/65 backdrop-blur-xl shadow-[0_10px_28px_-12px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.65)] transition-all">
                <input
                  type="file"
                  id="videoUploadInput"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <label htmlFor="videoUploadInput" className="cursor-pointer block">
                  <Video className="w-8 h-8 text-[#F95C4B] mx-auto mb-2" />
                  <span className="text-xs font-semibold text-[#31372B] block">
                    {selectedFile ? selectedFile.name : 'Select MP4, WebM, or QuickTime'}
                  </span>
                  <span className="text-[11px] text-[#5C6355] mt-1 block font-mono">
                    {selectedFile ? `${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB` : 'Up to 2GB'}
                  </span>
                </label>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="videoUrlInput"
                    className="block text-xs font-semibold text-[#31372B] mb-1.5"
                  >
                    YouTube or Direct Video URL
                  </label>
                  <div className="flex items-stretch gap-2">
                    <div className="relative flex-1 min-w-0">
                      <input
                        id="videoUrlInput"
                        type="url"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=... or MP4 URL"
                        className="glass-input w-full min-h-[44px] px-3.5 py-2.5 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleYouTubeExplorer}
                      aria-label={isYouTubeExplorerOpen ? 'Close in-app YouTube Explorer' : 'Open in-app YouTube Explorer'}
                      aria-expanded={isYouTubeExplorerOpen}
                      aria-controls="findora-youtube-explorer"
                      title={isYouTubeExplorerOpen ? 'Close YouTube Explorer' : 'Search & select from YouTube in-app'}
                      className={`min-h-[44px] min-w-[44px] px-3.5 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F95C4B] ${
                        isYouTubeExplorerOpen
                          ? 'findora-btn-obsidian'
                          : 'glass-btn-secondary'
                      }`}
                    >
                      <YouTubeBrandIcon className="w-5 h-5 text-[#F95C4B] shrink-0" />
                      <span className="hidden sm:inline text-xs font-semibold">
                        {isYouTubeExplorerOpen ? 'Hide' : 'YouTube'}
                      </span>
                    </button>
                  </div>
                  <p className="text-xs text-[#5C6355] mt-1.5 leading-normal">
                    Paste a public YouTube or direct MP4/WebM/MOV link, or tap the YouTube button to browse and preview videos in-app.
                  </p>
                </div>

                {/* Embedded Retro-Editorial In-App YouTube Explorer Panel */}
                {isYouTubeExplorerOpen && (
                  <section
                    id="findora-youtube-explorer"
                    aria-label="In-App YouTube Explorer"
                    className="rounded-2xl findora-glass-elevated text-[#31372B] overflow-hidden"
                  >
                    {/* Explorer Header */}
                    <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-[#FAF7EE]/55 backdrop-blur-xl">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg glass-surface flex items-center justify-center shrink-0">
                          <YouTubeBrandIcon className="w-4 h-4 text-[#F95C4B]" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#31372B] tracking-tight truncate">
                            YouTube Explorer
                          </h3>
                          <p className="text-xs text-[#31372B]/70 truncate">
                            Search, preview inside Findora, then select Take to analyze automatically
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsYouTubeExplorerOpen(false)}
                        aria-label="Close YouTube Explorer"
                        className="min-h-[40px] min-w-[40px] rounded-xl glass-btn-secondary hover:bg-[#31372B] hover:text-[#FAF7EE] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="p-4 sm:p-5 space-y-5">
                      {/* Search Bar */}
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <div className="relative flex-1 min-w-0">
                          <Search className="w-4 h-4 text-[#31372B]/55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            ref={ytSearchInputRef}
                            type="text"
                            value={ytSearchQuery}
                            onChange={(e) => setYtSearchQuery(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void executeYouTubeSearch(ytSearchQuery);
                              }
                            }}
                            maxLength={120}
                            placeholder="Search YouTube recipes, DIY builds, home setups, gear reviews..."
                            aria-label="Search YouTube videos"
                            className="glass-input w-full min-h-[44px] pl-10 pr-10 py-2.5 text-sm text-[#31372B] placeholder:text-[#31372B]/45 focus:outline-none transition-colors"
                          />
                          {ytSearchQuery && (
                            <button
                              type="button"
                              onClick={() => {
                                setYtSearchQuery('');
                                setSelectedYtVideo(null);
                                ytSearchInputRef.current?.focus();
                              }}
                              aria-label="Clear YouTube search"
                              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-[#31372B]/60 hover:text-[#31372B] hover:bg-[#31372B]/5 flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void executeYouTubeSearch(ytSearchQuery)}
                          disabled={!ytSearchQuery.trim() || isYtSearching}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#31372B] hover:bg-[#23281F] disabled:opacity-45 text-[#FAF7EE] text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>{isYtSearching ? 'Searching...' : 'Search'}</span>
                        </button>
                      </div>

                      {/* Quick Editorial Topic Starters (shown before typing) */}
                      {!ytSearchQuery.trim() && !hasYtSearched && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-[#31372B]/60 font-medium mr-1">
                            Try searching:
                          </span>
                          {YOUTUBE_SUGGESTED_QUERIES.map((topic) => (
                            <button
                              key={topic}
                              type="button"
                              onClick={() => setYtSearchQuery(topic)}
                              className="glass-btn-secondary min-h-[36px] px-3 py-1.5 rounded-lg text-xs text-[#31372B] cursor-pointer whitespace-nowrap"
                            >
                              {topic}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Embedded YouTube IFrame Preview Player for Selected Video */}
                      {selectedYtVideo && VALID_YOUTUBE_ID_REGEX.test(selectedYtVideo.videoId) && (
                        <div
                          ref={ytPreviewRef}
                          className="rounded-2xl glass-surface overflow-hidden shadow-[0_14px_34px_-12px_rgba(249,92,75,0.28)]"
                        >
                          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                            <div className="lg:col-span-7 bg-[#31372B] p-1.5 sm:p-2 flex items-center">
                              <FindoraYouTubePlayer
                                ref={ytPlayerRef}
                                videoId={selectedYtVideo.videoId}
                                title={selectedYtVideo.title}
                                hasNextVideo={ytResults.length > 1}
                                onNextVideo={handleSelectNextYouTubeVideo}
                              />
                            </div>
                            <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col justify-between gap-4 bg-[#FAF7EE]/65 backdrop-blur-xl">
                              <div className="space-y-2">
                                <div className="text-xs font-medium text-[#F95C4B]">
                                  Selected for preview
                                </div>
                                <h4 className="text-base font-semibold text-[#31372B] leading-snug">
                                  {selectedYtVideo.title}
                                </h4>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#31372B]/70">
                                  <span className="font-medium text-[#31372B]/85">
                                    {selectedYtVideo.author}
                                  </span>
                                  {selectedYtVideo.duration && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">{selectedYtVideo.duration}</span>
                                    </>
                                  )}
                                  {selectedYtVideo.views > 0 && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="tabular-nums">{formatCompactViews(selectedYtVideo.views)}</span>
                                    </>
                                  )}
                                  {selectedYtVideo.ago && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{selectedYtVideo.ago}</span>
                                    </>
                                  )}
                                </div>
                                <p className="text-xs text-[#31372B]/65 pt-1 leading-relaxed">
                                  Watch or verify this video here. Selecting Take fills the URL automatically and starts product analysis immediately.
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                                <button
                                  type="button"
                                  disabled={isTakingYtVideo}
                                  onClick={() => void handleTakeYouTubeVideo(selectedYtVideo)}
                                  className="flex-1 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#F95C4B] hover:bg-[#E14A39] disabled:opacity-60 text-[#FAF7EE] text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#31372B]"
                                >
                                  <span>{isTakingYtVideo ? 'Starting...' : 'Take'}</span>
                                  <ArrowRight className="w-4 h-4 shrink-0" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    ytPlayerRef.current?.stopAndDestroy();
                                    setSelectedYtVideo(null);
                                  }}
                                  className="glass-btn-secondary min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#31372B] cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  Dismiss
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Error State */}
                      {ytError && (
                        <div className="p-4 rounded-xl bg-[#F95C4B]/12 backdrop-blur-xl shadow-[0_8px_22px_-8px_rgba(249,92,75,0.22),inset_0_1px_0_rgba(255,255,255,0.65)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <AlertCircle className="w-4 h-4 text-[#F95C4B] shrink-0 mt-0.5" />
                            <div className="text-xs text-[#31372B] space-y-1">
                              <p className="font-medium leading-snug">{ytError}</p>
                              <p className="text-[#31372B]/65">
                                You can also paste any public YouTube URL directly in the input field above.
                              </p>
                            </div>
                          </div>
                          {ytSearchQuery.trim() && (
                            <button
                              type="button"
                              onClick={() => void executeYouTubeSearch(ytSearchQuery)}
                              className="glass-btn-secondary min-h-[40px] px-3.5 py-2 rounded-xl hover:bg-[#31372B] hover:text-[#FAF7EE] text-xs font-semibold text-[#31372B] transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Retry</span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* Skeleton Loading Cards */}
                      {isYtSearching && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true" aria-label="Loading YouTube search results">
                          {Array.from({ length: 6 }).map((_, idx) => (
                            <div
                              key={idx}
                              className="rounded-xl glass-surface overflow-hidden animate-pulse"
                            >
                              <div className="aspect-video w-full bg-[#31372B]/10" />
                              <div className="p-3.5 space-y-2.5">
                                <div className="h-3.5 bg-[#31372B]/12 rounded w-11/12" />
                                <div className="h-3.5 bg-[#31372B]/10 rounded w-3/4" />
                                <div className="h-3 bg-[#31372B]/8 rounded w-1/2 mt-1" />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Search Results Grid */}
                      {!isYtSearching && ytResults.length > 0 && (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between text-xs text-[#31372B]/65">
                            <span className="tabular-nums">
                              {ytResults.length} videos found · Tap a video to preview
                            </span>
                            {selectedYtVideo && (
                              <span className="text-[#F95C4B] font-medium truncate max-w-[55%]">
                                Previewing: {selectedYtVideo.title}
                              </span>
                            )}
                          </div>

                          <div className="max-h-[460px] overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {ytResults.map((video) => {
                              const isSelected = selectedYtVideo?.videoId === video.videoId;
                              const thumbFailed = Boolean(failedThumbIds[video.videoId]);
                              const viewsLabel = formatCompactViews(video.views);

                              return (
                                <div
                                  key={video.videoId}
                                  className={`rounded-xl overflow-hidden flex flex-col justify-between transition-all ${
                                    isSelected
                                      ? 'bg-[#F95C4B]/12 shadow-[0_12px_28px_-10px_rgba(249,92,75,0.3),inset_0_1px_0_rgba(255,255,255,0.75)]'
                                      : 'glass-card glass-card-hover'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleSelectYouTubeVideo(video)}
                                    className="text-left w-full flex-1 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F95C4B]"
                                  >
                                    <div className="relative aspect-video w-full bg-[#31372B]/10 overflow-hidden">
                                      {!thumbFailed && video.thumbnail ? (
                                        <img
                                          src={video.thumbnail}
                                          alt={video.title}
                                          referrerPolicy="no-referrer"
                                          loading="lazy"
                                          onError={() =>
                                            setFailedThumbIds((prev) => ({
                                              ...prev,
                                              [video.videoId]: true
                                            }))
                                          }
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-[#31372B]/10 text-[#31372B]/65 p-3 text-center">
                                          <Play className="w-6 h-6" />
                                          <span className="text-[11px] line-clamp-1">{video.author}</span>
                                        </div>
                                      )}
                                      {video.duration && (
                                        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-[#31372B]/85 text-[#FAF7EE] text-[11px] font-mono tabular-nums">
                                          {video.duration}
                                        </span>
                                      )}
                                    </div>

                                    <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between">
                                      <h4 className="text-xs sm:text-sm font-semibold text-[#31372B] line-clamp-2 leading-snug">
                                        {video.title}
                                      </h4>
                                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#31372B]/65 pt-1">
                                        <span className="truncate max-w-[150px] font-medium text-[#31372B]/80">
                                          {video.author}
                                        </span>
                                        {viewsLabel && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span className="whitespace-nowrap tabular-nums">{viewsLabel}</span>
                                          </>
                                        )}
                                        {video.ago && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span className="whitespace-nowrap">{video.ago}</span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </button>

                                  {isSelected && (
                                    <div className="px-3.5 pb-3.5 pt-2 flex items-center justify-between gap-2 bg-[#FAF7EE]/65 backdrop-blur-md">
                                      <span className="text-[11px] font-medium text-[#31372B]/70 truncate">
                                        Ready to analyze
                                      </span>
                                      <button
                                        type="button"
                                        disabled={isTakingYtVideo}
                                        onClick={() => void handleTakeYouTubeVideo(video)}
                                        className="min-h-[36px] px-4 py-1.5 rounded-lg bg-[#F95C4B] hover:bg-[#E14A39] disabled:opacity-60 text-[#FAF7EE] text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                                      >
                                        <span>{isTakingYtVideo ? 'Starting...' : 'Take'}</span>
                                        <ArrowRight className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Empty State after Search */}
                      {!isYtSearching && !ytError && hasYtSearched && ytResults.length === 0 && (
                        <div className="py-8 px-4 text-center rounded-xl glass-surface space-y-1.5">
                          <p className="text-sm font-semibold text-[#31372B]">
                            No embeddable YouTube videos matched &ldquo;{ytSearchQuery.trim()}&rdquo;
                          </p>
                          <p className="text-xs text-[#31372B]/65">
                            Try broader keywords, or paste a direct public YouTube URL above.
                          </p>
                        </div>
                      )}

                      {/* Initial Idle State */}
                      {!isYtSearching && !ytError && !hasYtSearched && (
                        <div className="py-6 px-4 text-center rounded-xl glass-surface space-y-1">
                          <p className="text-xs font-semibold text-[#31372B]">
                            Search YouTube without leaving Findora
                          </p>
                          <p className="text-xs text-[#31372B]/65">
                            Select any result to preview it here, then click Take to start extracting products and local store prices.
                          </p>
                        </div>
                      )}
                    </div>
                  </section>
                )}
              </div>
            )}

            {errorMessage && (
              <div className="p-3 bg-red-500/12 backdrop-blur-xl rounded-xl text-xs text-red-800 shadow-[0_8px_20px_-8px_rgba(220,38,38,0.2),inset_0_1px_0_rgba(255,255,255,0.65)] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Consent & Retention */}
            <div className="p-3.5 glass-surface rounded-xl space-y-3 text-xs">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  className="mt-0.5 rounded accent-[#F95C4B] cursor-pointer"
                  required
                />
                <span className="text-[#5C6355] leading-snug">
                  <strong className="text-[#31372B]">Consent:</strong> Process this video to identify products and match local inventory.
                </span>
              </label>

              <div className="flex items-center justify-between pt-1.5 text-xs">
                <span className="text-[#5C6355] font-medium">Retention:</span>
                <select
                  value={retentionHours}
                  onChange={(e) => setRetentionHours(Number(e.target.value))}
                  className="glass-input px-2.5 py-1 text-xs"
                >
                  <option value={24}>Delete after 24 hours</option>
                  <option value={1}>Delete after analysis</option>
                  <option value={72}>Keep for 3 days</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="findora-btn-coral w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Video className="w-4 h-4" />
              <span>Analyze &amp; Estimate Cost</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* User's Analyzed Videos */}
          {videoJobs.length > 0 && (
            <div className="pt-2 space-y-2">
              <span className="text-xs font-semibold text-[#5C6355] block">
                Analyzed Videos ({videoJobs.length})
              </span>
              {videoJobs.map(job => (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => setActiveVideoJobId(job.id)}
                  className={`w-full p-3 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                    activeVideoJob?.id === job.id
                      ? 'findora-btn-obsidian font-semibold'
                      : 'glass-card glass-card-hover text-[#31372B]'
                  }`}
                >
                  <div className="font-semibold truncate">{job.videoTitle || job.videoFileName}</div>
                  <div className={`text-[11px] mt-0.5 ${activeVideoJob?.id === job.id ? 'text-[#FAF7EE]/80' : 'text-[#5C6355]'}`}>
                    {job.detections.length} items · {job.status}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Execution Telemetry, Cost Breakdown, Keyframes & Items */}
        <div className={`${isYouTubeExplorerOpen ? 'lg:col-span-12' : 'lg:col-span-8'} space-y-6`}>
          {activeVideoJob ? (
            <div className="space-y-6">
              {/* Job Execution Status */}
              <div className="findora-glass rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#31372B]">
                        #{activeVideoJob.id}
                      </span>
                      <span className="text-[#31372B]/25">·</span>
                      <span className="text-xs font-bold text-[#31372B]">
                        {activeVideoJob.videoTitle || activeVideoJob.videoFileName}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C6355] mt-0.5">
                      {location.city} ({location.postalCode}) · Status: <span className="font-mono font-medium text-[#31372B]">{activeVideoJob.status}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {activeVideoJob.status === 'completed' && (
                      <span className="text-xs font-semibold px-2.5 py-1 bg-[#31372B]/8 text-[#31372B] rounded-lg">
                        Complete
                      </span>
                    )}
                    {activeVideoJob.status === 'failed' && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold px-2.5 py-1 bg-red-500/12 text-red-700 rounded-lg">
                          Failed
                        </span>
                        <button
                          type="button"
                          onClick={() => retryVideoAnalysis(activeVideoJob.id)}
                          className="findora-btn-coral text-xs font-semibold px-3 py-1 rounded-lg cursor-pointer"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                    {['queued', 'extracting_frames', 'detecting_objects', 'matching_catalog'].includes(activeVideoJob.status) && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold px-2.5 py-1 bg-[#F95C4B]/12 text-[#C93B2B] rounded-lg flex items-center gap-1.5">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          Analyzing
                        </span>
                        <button
                          type="button"
                          onClick={() => cancelVideoAnalysis(activeVideoJob.id)}
                          className="glass-btn-secondary text-xs font-medium px-2.5 py-1 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void confirmAction({
                          title: 'Delete video analysis?',
                          itemName: activeVideoJob.videoTitle || activeVideoJob.id,
                          itemMeta: `${activeVideoJob.detections.length} detected items`,
                          description: 'Deleting this video analysis removes its detected item matches from your session history.',
                          confirmLabel: 'Delete',
                          cancelLabel: 'Cancel',
                          tone: 'danger',
                          successTitle: 'Analysis Deleted',
                          successMessage: `"${activeVideoJob.videoTitle || 'Video analysis'}" was deleted.`,
                          onConfirm: async () => {
                            deleteVideoJob(activeVideoJob.id);
                          }
                        });
                      }}
                      className="p-1.5 text-[#5C6355] hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                      title="Delete Video Job"
                      aria-label={`Delete video job ${activeVideoJob.videoTitle || activeVideoJob.id}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Status Message / Pipeline Progress */}
                {activeVideoJob.statusMessage && (
                  <div className={`p-3 rounded-xl text-xs font-medium ${
                    activeVideoJob.status === 'failed'
                      ? 'bg-red-500/12 backdrop-blur-xl text-red-800 shadow-[0_8px_20px_-8px_rgba(220,38,38,0.18),inset_0_1px_0_rgba(255,255,255,0.65)] space-y-2'
                      : 'glass-surface text-[#31372B] flex items-center gap-2'
                  }`}>
                    <div className="flex items-start gap-2">
                      {activeVideoJob.status === 'failed' ? (
                        activeVideoJob.errorCategory === 'quota_exhausted' || activeVideoJob.statusMessage.toLowerCase().includes('quota') ? (
                          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        )
                      ) : (
                        <Clock className="w-4 h-4 text-[#F95C4B] shrink-0" />
                      )}
                      <div className="flex-1">
                        <span className="leading-relaxed">{activeVideoJob.statusMessage}</span>
                      </div>
                    </div>

                    {activeVideoJob.status === 'failed' && (activeVideoJob.errorCategory === 'quota_exhausted' || activeVideoJob.statusMessage.toLowerCase().includes('quota')) && (
                      <div className="pt-2 text-xs text-red-800 space-y-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <a
                            href="https://aistudio.google.com/app/plan_information"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-red-900 underline hover:text-red-700 transition-colors"
                          >
                            <span>Plan &amp; Billing</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <a
                            href="https://ai.google.dev/gemini-api/docs/rate-limits"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-red-900 underline hover:text-red-700 transition-colors"
                          >
                            <span>Rate Limits Docs</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <p className="text-[11px] text-red-700">
                          Your video link/source is preserved for the selected retention window. Click &ldquo;Retry&rdquo; above when ready.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Progress bar */}
                <div className="w-full bg-[#31372B]/10 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${activeVideoJob.status === 'failed' ? 'bg-red-600' : 'bg-[#F95C4B]'}`}
                    style={{ width: `${activeVideoJob.progressPercentage || (activeVideoJob.status === 'completed' ? 100 : 15)}%` }}
                  />
                </div>

                {/* 4 Pipeline Stages */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className={`p-2.5 rounded-xl flex items-center gap-1.5 ${
                    (activeVideoJob.progressPercentage || 0) >= 15 ? 'glass-surface text-[#31372B]' : 'bg-[#FAF7EE]/35 text-[#5C6355]'
                  }`}>
                    <Check className="w-3.5 h-3.5 text-[#F95C4B]" />
                    <span>1. Validated</span>
                  </div>
                  <div className={`p-2.5 rounded-xl flex items-center gap-1.5 ${
                    (activeVideoJob.progressPercentage || 0) >= 35 ? 'glass-surface text-[#31372B]' : 'bg-[#FAF7EE]/35 text-[#5C6355]'
                  }`}>
                    <Check className="w-3.5 h-3.5 text-[#F95C4B]" />
                    <span>2. Keyframes ({activeVideoJob.frameCount})</span>
                  </div>
                  <div className={`p-2.5 rounded-xl flex items-center gap-1.5 ${
                    (activeVideoJob.progressPercentage || 0) >= 60 ? 'glass-surface text-[#31372B]' : 'bg-[#FAF7EE]/35 text-[#5C6355]'
                  }`}>
                    <Check className="w-3.5 h-3.5 text-[#F95C4B]" />
                    <span>3. Vision Analysis</span>
                  </div>
                  <div className={`p-2.5 rounded-xl flex items-center gap-1.5 ${
                    activeVideoJob.status === 'completed' ? 'glass-surface text-[#31372B]' : 'bg-[#FAF7EE]/35 text-[#5C6355]'
                  }`}>
                    <Check className="w-3.5 h-3.5 text-[#F95C4B]" />
                    <span>4. Store Matching</span>
                  </div>
                </div>

                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5C6355]">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#31372B]">Sampling:</span>
                    <span className="font-mono">
                      {activeVideoJob.samplingRate || '1 FPS'}
                    </span>
                    {activeVideoJob.durationSeconds ? (
                      <span className="font-mono">
                        · {activeVideoJob.durationSeconds}s
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[11px]">
                    {activeVideoJob.coverageNotice || 'Frames sampled at 1 FPS for object identification.'}
                  </div>
                </div>
              </div>

              {/* RUNNING ANIMATION */}
              {['queued', 'processing', 'extracting_frames', 'detecting_objects', 'matching_catalog', 'calculating_estimate'].includes(activeVideoJob.status) ? (
                <RunningShopperAnimation
                  job={activeVideoJob}
                  onCancel={() => cancelVideoAnalysis(activeVideoJob.id)}
                />
              ) : activeVideoJob.status === 'completed' ? (
                <>
                  {/* DUAL COST COMPARISON CARDS */}
                  {summary && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Card 1: Quantity Used */}
                    <div className="findora-glass rounded-2xl p-5 space-y-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#5C6355]">
                        <span>Quantity Used Estimate</span>
                        <span className="text-[#C93B2B]">Pro-Rata Portion</span>
                      </div>

                      <div className="text-3xl font-bold font-mono text-[#31372B] tabular-nums">
                        {formatPrice(summary.estimatedUsedPortionTotal, summary.primaryCurrency)}
                      </div>

                      {convertedUsed && (
                        <div className="text-xs text-[#5C6355] font-mono glass-surface p-2.5 rounded-xl space-y-0.5">
                          <div>
                            ~<strong className="text-[#31372B]">{convertedUsed.formatted}</strong> ({customerPreferences.displayCurrency})
                          </div>
                          <div className="text-[11px] text-[#5C6355]">
                            Rate: {convertedUsed.rate} · {convertedUsed.updatedAt}
                          </div>
                        </div>
                      )}

                      <p className="text-xs text-[#5C6355] pt-1 leading-relaxed">
                        Reflects the portion actually consumed in the video.
                      </p>
                    </div>

                    {/* Card 2: Full Checkout Cost */}
                    <div className="findora-glass-dark text-[#FAF7EE] rounded-2xl p-5 space-y-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#FAF7EE]/75">
                        <span>Full Checkout Total</span>
                        <span className="px-2 py-0.5 bg-[#FAF7EE]/10 text-[#FAF7EE] rounded-lg">
                          Full Packs + Delivery
                        </span>
                      </div>

                      <div className="text-3xl font-bold font-mono text-[#FAF7EE] tabular-nums">
                        {formatPrice(summary.grandCheckoutTotalWithDelivery, summary.primaryCurrency)}
                      </div>

                      {convertedCheckout && (
                        <div className="text-xs text-[#FAF7EE]/90 font-mono bg-[#FAF7EE]/10 p-2.5 rounded-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] space-y-0.5">
                          <div>
                            ~<strong className="text-[#FAF7EE]">{convertedCheckout.formatted}</strong> ({customerPreferences.displayCurrency})
                          </div>
                          <div className="text-[11px] text-[#FAF7EE]/70">
                            Rate: {convertedCheckout.rate} · {convertedCheckout.updatedAt}
                          </div>
                        </div>
                      )}

                      <div className="text-xs text-[#FAF7EE]/90 pt-1 flex flex-col gap-1">
                        <div className="flex justify-between items-center">
                          <span>Delivery to {location.postalCode}:</span>
                          <span className="font-mono font-bold text-[#FAF7EE] tabular-nums">
                            {!summary.isDeliveryFeeKnown
                              ? 'Fee Unknown'
                              : summary.knownDeliveryFee === 0
                                ? 'Free'
                                : formatPrice(summary.knownDeliveryFee, summary.primaryCurrency)
                            }
                          </span>
                        </div>
                        <span className="text-[11px] text-[#FAF7EE]/70">
                          {summary.deliveryFeeExplanation}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Distinction Note */}
                  <div className="findora-glass p-3.5 rounded-xl text-xs text-[#5C6355] flex items-start gap-2">
                    <Info className="w-4 h-4 text-[#F95C4B] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-[#31372B]">Quantity vs. Checkout Cost:</strong> <em>Quantity Used</em> ({formatPrice(summary.estimatedUsedPortionTotal, summary.primaryCurrency)}) estimates only the amount used; <em>Full Checkout Total</em> ({formatPrice(summary.grandCheckoutTotalWithDelivery, summary.primaryCurrency)}) covers full store packs and delivery.
                    </div>
                  </div>
                </div>
              )}

              {/* Keyframe Scrubber View */}
              {activeVideoJob.extractedFrames.length > 0 && (
                <div className="findora-glass rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#31372B]">
                      Keyframe Detections
                    </span>
                    <div className="flex gap-1.5">
                      {activeVideoJob.extractedFrames.map((frame, idx) => (
                        <button
                          key={frame.timestamp}
                          onClick={() => setSelectedFrameIndex(idx)}
                          className={`px-2.5 py-1 rounded-lg font-mono text-xs transition-colors cursor-pointer ${
                            selectedFrameIndex === idx
                              ? 'findora-btn-coral font-semibold'
                              : 'glass-btn-secondary'
                          }`}
                        >
                          {frame.timestamp}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative rounded-xl overflow-hidden glass-surface max-h-56 flex items-center justify-center">
                    <img
                      src={activeVideoJob.extractedFrames[selectedFrameIndex]?.svgPreview}
                      alt="Keyframe preview"
                      className="w-full h-auto object-cover max-h-56"
                    />
                    {activeVideoJob.detections
                      .filter(d => d.frameTimestamp === activeVideoJob.extractedFrames[selectedFrameIndex]?.timestamp && d.bbox)
                      .map((d) => (
                        <div
                          key={d.id}
                          style={{
                            left: `${d.bbox!.x}%`,
                            top: `${d.bbox!.y}%`,
                            width: `${d.bbox!.width}%`,
                            height: `${d.bbox!.height}%`
                          }}
                          className="absolute bg-[#F95C4B]/12 rounded-lg pointer-events-none p-1 flex flex-col justify-between shadow-[0_0_0_2px_rgba(249,92,75,0.85),inset_0_0_16px_rgba(249,92,75,0.2)]"
                        >
                          <span className="text-[10px] font-bold text-[#FAF7EE] bg-[#31372B] px-1.5 py-0.5 rounded self-start font-mono shadow-xs">
                            {d.label} ({d.requiredQuantity} {d.requiredUnit})
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* ITEM-BY-ITEM SHOPPING ESTIMATE BREAKDOWN CARDS */}
              <div className="findora-glass rounded-2xl p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
                  <div>
                    <h2 className="font-editorial text-lg font-bold text-[#31372B]">
                      Identified Products &amp; Ingredients ({activeVideoJob.detections.length})
                    </h2>
                    <p className="text-xs text-[#5C6355]">
                      Review quantities, select store matches serving {location.postalCode}, or mark items you already have.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setIsAddItemOpen(true)}
                      className="glass-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#F95C4B]" />
                      <span>Add Item</span>
                    </button>
                  </div>
                </div>

                {/* Items List */}
                <div className="space-y-4">
                  {activeVideoJob.detections.length === 0 ? (
                    <div className="p-8 text-center rounded-2xl glass-surface space-y-2">
                      <AlertCircle className="w-8 h-8 text-[#5C6355] mx-auto" />
                      <h4 className="text-sm font-bold text-[#31372B]">No Products or Ingredients Detected</h4>
                      <p className="text-xs text-[#5C6355] max-w-sm mx-auto leading-relaxed">
                        The video was processed, but no retail products were identified. Try a clip with clearer visibility or add items manually.
                      </p>
                    </div>
                  ) : (
                    activeVideoJob.detections.map((detection) => {
                    const isUnmatched = !detection.matchedProductId;
                    const isUncertain = detection.confidenceTier === 'uncertain';
                    const hasMultiMatches = detection.availableStoreMatches && detection.availableStoreMatches.length > 1;

                    const convertedLine = detection.matchedUnitPrice && isDisplayDiff
                      ? getConvertedEstimate(detection.lineCheckoutCost, detection.matchedCurrency || summary?.primaryCurrency || location.currency, customerPreferences.displayCurrency)
                      : null;

                    return (
                      <div
                        key={detection.id}
                        className={`p-4 rounded-2xl transition-all space-y-3 ${
                          detection.alreadyOwned
                            ? 'bg-[#FAF7EE]/35 backdrop-blur-xl opacity-75'
                            : isUnmatched
                              ? 'bg-amber-500/10 backdrop-blur-xl shadow-[0_8px_24px_-10px_rgba(217,119,6,0.16),inset_0_1px_0_rgba(255,255,255,0.65)]'
                              : isUncertain
                                ? 'bg-amber-500/8 backdrop-blur-xl shadow-[0_8px_24px_-10px_rgba(217,119,6,0.12),inset_0_1px_0_rgba(255,255,255,0.65)]'
                                : 'glass-surface'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className={`text-sm font-bold ${detection.alreadyOwned ? 'line-through text-[#5C6355]' : 'text-[#31372B]'}`}>
                                {detection.label}
                              </h3>

                              {detection.canonicalName && detection.canonicalName.toLowerCase() !== detection.label.toLowerCase() && (
                                <span className="text-xs text-[#5C6355]">
                                  ({detection.canonicalName})
                                </span>
                              )}

                              {(detection.nameSi || detection.nameTa) && (
                                <span className="text-xs text-[#5C6355]">
                                  {[detection.nameSi && `සිංහල: ${detection.nameSi}`, detection.nameTa && `தமிழ்: ${detection.nameTa}`].filter(Boolean).join(' · ')}
                                </span>
                              )}

                              {isUncertain ? (
                                <span className="text-xs font-medium text-amber-700 flex items-center gap-1">
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                  {Math.round(detection.confidenceScore * 100)}% confidence — verify
                                </span>
                              ) : (
                                <span className="text-xs font-mono text-[#5C6355]">
                                  · {Math.round(detection.confidenceScore * 100)}% match
                                </span>
                              )}

                              {detection.alreadyOwned && (
                                <span className="text-xs font-medium text-[#5C6355]">
                                  · Already owned
                                </span>
                              )}
                            </div>

                            {detection.alternateNames && detection.alternateNames.length > 0 && (
                              <div className="text-xs text-[#5C6355]">
                                <span className="font-medium text-[#31372B]">Also matched as:</span> {detection.alternateNames.join(', ')}
                              </div>
                            )}

                            {detection.visualEvidence && (
                              <div className="text-xs text-[#5C6355] flex items-center gap-1.5 glass-card px-3 py-1.5 rounded-xl">
                                <Eye className="w-3.5 h-3.5 text-[#F95C4B] shrink-0" />
                                <span><strong className="text-[#31372B]">Visual Note:</strong> {detection.visualEvidence}</span>
                              </div>
                            )}

                            {detection.notes && (
                              <p className="text-xs text-[#5C6355] italic">&ldquo;{detection.notes}&rdquo;</p>
                            )}
                          </div>

                          {/* Quick Action Controls */}
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleDetectionAlreadyOwned(activeVideoJob.id, detection.id)}
                              className="text-xs text-[#31372B] hover:text-[#F95C4B] flex items-center gap-1.5 font-medium transition-colors cursor-pointer"
                            >
                              {detection.alreadyOwned ? (
                                <CheckSquare className="w-4 h-4 text-[#F95C4B]" />
                              ) : (
                                <Square className="w-4 h-4 text-[#5C6355]" />
                              )}
                              <span>I already have this</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditModal(detection)}
                              className="text-[#5C6355] hover:text-[#31372B] p-1.5 rounded-lg hover:bg-[#31372B]/8 flex items-center gap-1 text-xs font-semibold cursor-pointer"
                              title="Edit item"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => removeDetectionItem(activeVideoJob.id, detection.id)}
                              className="text-[#5C6355] hover:text-red-600 p-1.5 rounded-lg transition-colors cursor-pointer"
                              title="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Middle Row: Required Quantity */}
                        <div className="p-3 glass-card rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-3 flex-wrap">
                            <span className="font-semibold text-[#31372B]">Required Quantity:</span>
                            <div className="flex items-center rounded-lg bg-[#FAF7EE]/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                              <button
                                type="button"
                                onClick={() => updateDetectionQuantity(
                                  activeVideoJob.id,
                                  detection.id,
                                  Math.max(0.5, detection.requiredQuantity - (detection.requiredQuantity > 10 ? 5 : 1))
                                )}
                                className="px-2.5 py-1.5 text-[#31372B] hover:text-[#F95C4B] font-bold cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-3 font-mono font-bold text-[#31372B] tabular-nums">
                                {detection.requiredQuantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateDetectionQuantity(
                                  activeVideoJob.id,
                                  detection.id,
                                  detection.requiredQuantity + (detection.requiredQuantity >= 10 ? 5 : 1)
                                )}
                                className="px-2.5 py-1.5 text-[#31372B] hover:text-[#F95C4B] font-bold cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            <span className="font-semibold text-[#31372B]">{detection.requiredUnit}</span>
                            {detection.isQuantityEstimated && (
                              <span className="text-[11px] font-medium text-amber-700">
                                · Visually estimated
                              </span>
                            )}
                          </div>

                          <div className="text-[#5C6355] font-mono text-xs tabular-nums">
                            Portion cost: <strong className="text-[#31372B]">{formatPrice(detection.estimatedUsedCost, detection.matchedCurrency || summary?.primaryCurrency || location.currency)}</strong>
                          </div>
                        </div>

                        {/* Bottom Row: Local Store Match */}
                        {detection.matchedProductId && detection.matchedStoreName ? (
                          <div className="p-4 glass-card rounded-xl space-y-3 text-xs">
                            {((detection.needsUserConfirmation || detection.matchConfidence === 'uncertain') && !detection.userConfirmed) && (
                              <div className="p-3 bg-amber-500/12 backdrop-blur-xl rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                                <div className="flex items-start gap-2">
                                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                  <div>
                                    <span className="font-bold block">Suggested Match — Please Confirm:</span>
                                    <span className="text-xs block mt-0.5">
                                      {detection.matchReason || `Store lists "${detection.matchedProductTitle}".`}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => confirmDetectionMatch(activeVideoJob.id, detection.id)}
                                    className="findora-btn-coral px-3 py-1.5 font-semibold rounded-lg text-xs cursor-pointer"
                                  >
                                    Confirm Match
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setManualMatchDetectionId(detection.id);
                                      setManualMatchSearch('');
                                    }}
                                    className="glass-btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                                  >
                                    Change Match
                                  </button>
                                </div>
                              </div>
                            )}

                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                              <div className="space-y-1.5 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <StoreIcon className="w-3.5 h-3.5 text-[#F95C4B]" />
                                  <span className="font-bold text-[#31372B]">{detection.matchedStoreName}</span>
                                  <span className="text-[#31372B]/25">·</span>
                                  <span className="text-[#31372B] font-medium">{detection.matchedProductTitle}</span>
                                  <span className="text-[#5C6355] font-mono text-xs">
                                    · {detection.distanceFormatted || 'within 3 km'}
                                  </span>
                                  <span className="text-emerald-700 font-medium text-xs">
                                    · {detection.matchedAvailability?.replace('_', ' ') || 'In Stock'}
                                  </span>
                                  {detection.userConfirmed && (
                                    <span className="text-[#C93B2B] font-semibold text-xs">
                                      · Confirmed
                                    </span>
                                  )}
                                </div>

                                <div className="text-[#5C6355] text-xs flex flex-wrap gap-x-4 gap-y-1">
                                  <span>Pack: <strong className="text-[#31372B]">{detection.matchedPackSize}</strong></span>
                                  <span>Unit Price: <strong className="text-[#31372B] font-mono tabular-nums">{formatPrice(detection.matchedUnitPrice || 0, detection.matchedCurrency || location.currency)}</strong></span>
                                </div>

                                {detection.isDuplicateMatch && (
                                  <div className="p-2.5 glass-surface rounded-xl text-xs text-[#31372B] flex items-center gap-2">
                                    <Sparkles className="w-3.5 h-3.5 text-[#F95C4B] shrink-0" />
                                    <span>
                                      <strong>Combined Item:</strong> Merged with matching detections from {detection.matchedStoreName}.
                                    </span>
                                  </div>
                                )}

                                {detection.matchReason && (
                                  <div className="text-xs text-[#5C6355] glass-surface p-2.5 rounded-xl">
                                    <strong className="text-[#31372B]">Match Note:</strong> {detection.matchReason}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center justify-between md:justify-end gap-5 pt-2 md:pt-0 shrink-0">
                                <div className="text-right">
                                  <span className="text-[#5C6355] block text-[11px]">Packs</span>
                                  <span className="font-bold text-[#31372B] text-sm font-mono tabular-nums">
                                    {detection.alreadyOwned ? 0 : detection.packsToBuy} pack{detection.packsToBuy > 1 ? 's' : ''}
                                  </span>
                                </div>

                                <div className="text-right min-w-[90px]">
                                  <span className="text-[#5C6355] block text-[11px]">Line Total</span>
                                  <span className={`font-bold font-mono text-sm tabular-nums ${detection.alreadyOwned ? 'line-through text-[#5C6355]' : 'text-[#31372B]'}`}>
                                    {formatPrice(detection.lineCheckoutCost, detection.matchedCurrency || location.currency)}
                                  </span>
                                  {convertedLine && !detection.alreadyOwned && (
                                    <span className="block text-[11px] text-[#5C6355] font-mono tabular-nums">
                                      ~{convertedLine.formatted}
                                    </span>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setManualMatchDetectionId(detection.id);
                                    setManualMatchSearch('');
                                  }}
                                  className="text-xs text-[#C93B2B] hover:underline font-semibold whitespace-nowrap cursor-pointer"
                                >
                                  Change
                                </button>
                              </div>
                            </div>

                            {hasMultiMatches && (
                              <div className="pt-2 space-y-2">
                                <span className="text-xs font-semibold text-[#5C6355] block">
                                  Other Stores within 3 km ({detection.availableStoreMatches!.length - 1}):
                                </span>
                                <div className="flex gap-2 flex-wrap">
                                  {detection.availableStoreMatches!
                                    .filter(m => m.productId !== detection.matchedProductId)
                                    .map(alt => (
                                      <button
                                        key={alt.productId}
                                        type="button"
                                        onClick={() => updateDetectionMatchProduct(activeVideoJob.id, detection.id, alt.productId)}
                                        className="px-3 py-1.5 glass-surface hover:bg-[#FAF7EE]/85 rounded-xl text-left text-xs transition-colors flex items-center gap-2 cursor-pointer"
                                      >
                                        <div>
                                          <span className="font-semibold text-[#31372B] block">{alt.storeName}</span>
                                          <span className="text-[11px] text-[#5C6355] font-mono tabular-nums">
                                            {alt.distanceFormatted ? `${alt.distanceFormatted} · ` : ''}{alt.packSize} · {formatPrice(alt.unitPrice, alt.currency)}
                                          </span>
                                        </div>
                                        <span className="text-xs font-semibold text-[#C93B2B] ml-1">
                                          Switch
                                        </span>
                                      </button>
                                    ))}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          /* Unmatched State */
                          <div className="p-3.5 bg-amber-500/10 backdrop-blur-xl rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#31372B] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                            <div>
                              <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                                <span>No match found within 3 km</span>
                              </div>
                              <span className="text-xs text-[#5C6355] block mt-0.5 leading-relaxed">
                                {detection.matchReason || `No active store within 3 km of "${location.formattedAddress || location.city}" currently lists "${detection.canonicalName || detection.label}".`}
                              </span>
                              {detection.nextStep && (
                                <span className="text-xs text-[#31372B] font-medium block mt-1">
                                  <strong>Next step:</strong> {detection.nextStep}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setManualMatchDetectionId(detection.id);
                                  setManualMatchSearch('');
                                  setManualMatchFilterOnlyLocal(false);
                                }}
                                className="findora-btn-obsidian px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                              >
                                Search Stores
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleDetectionAlreadyOwned(activeVideoJob.id, detection.id)}
                                className="glass-btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                              >
                                I Have This
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                </div>

                {/* Estimate Summary Action Footer */}
                {summary && (
                  <div className="pt-3 space-y-4">
                    {summary.participatingStores.length > 0 && (
                      <div className="p-4 glass-surface rounded-xl space-y-2 text-xs">
                        <span className="font-semibold text-[#31372B] text-xs block">
                          Stores Serving {location.postalCode} ({summary.participatingStores.length})
                        </span>
                        <div className="space-y-2">
                          {summary.participatingStores.map(pStore => (
                            <div key={pStore.storeId} className="glass-card rounded-xl px-3 py-2 flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <StoreIcon className="w-3.5 h-3.5 text-[#F95C4B]" />
                                <span className="font-semibold text-[#31372B]">{pStore.storeName}</span>
                              </div>
                              <div className="font-mono text-[#5C6355] flex items-center gap-3 tabular-nums">
                                <span>Items: <strong className="text-[#31372B]">{formatPrice(pStore.subtotal, pStore.currency)}</strong></span>
                                <span className="text-[#31372B]/25">·</span>
                                <span>
                                  Delivery: <strong className="text-[#31372B]">
                                    {!pStore.isDeliveryKnown
                                      ? 'Unknown'
                                      : pStore.deliveryFee === 0
                                        ? 'Free'
                                        : formatPrice(pStore.deliveryFee, pStore.currency)
                                    }
                                  </strong>
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="text-xs text-[#5C6355]">
                        <strong className="text-[#31372B]">{summary.matchedItemsCount} of {summary.totalItemsCount}</strong> items matched from stores serving {location.postalCode}.
                        {summary.unmatchedItemsCount > 0 && (
                          <span className="text-amber-700 ml-1">
                            ({summary.unmatchedItemsCount} unmatched).
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 w-full sm:w-auto">
                        <button
                          onClick={() => addEstimateToBasket(activeVideoJob.id, true)}
                          disabled={summary.matchedItemsCount === 0}
                          className="findora-btn-coral flex-1 sm:flex-initial px-6 py-3 disabled:opacity-50 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ShoppingBag className="w-4 h-4" />
                          <span>
                            Add Unowned Items to Basket ({formatPrice(summary.grandCheckoutTotalWithDelivery, summary.primaryCurrency)})
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      ) : (
            <div className="findora-glass rounded-2xl p-12 text-center text-[#5C6355]">
              <Video className="w-12 h-12 text-[#31372B]/25 mx-auto mb-3" />
              <h2 className="font-editorial text-lg font-bold text-[#31372B] mb-1">No Video Analysis Active</h2>
              <p className="text-xs text-[#5C6355] max-w-sm mx-auto">
                Upload a video or paste a video link on the left to extract items and match local store inventory.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 4. MODAL: EDIT IDENTIFIED ITEM */}
      {editingDetection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm">
          <div className="findora-glass-elevated rounded-3xl max-w-lg w-full p-6 space-y-4 text-[#31372B]">
            <div className="flex items-center justify-between pb-1">
              <div>
                <h3 className="font-editorial text-base font-bold text-[#31372B]">Edit Item or Ingredient</h3>
                <span className="text-xs text-[#5C6355]">Update name, quantity, or unit</span>
              </div>
              <button
                onClick={() => setEditingDetection(null)}
                className="text-[#5C6355] hover:text-[#31372B] p-1.5 rounded-xl hover:bg-[#31372B]/8 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1.5">Product / Ingredient Name</label>
                <input
                  type="text"
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  required
                  className="glass-input w-full px-3.5 py-2.5 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1.5">Required Quantity</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={editQty}
                    onChange={(e) => setEditQty(Number(e.target.value))}
                    required
                    className="glass-input w-full px-3.5 py-2.5 font-mono font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1.5">Unit of Measure</label>
                  <input
                    type="text"
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    placeholder="e.g. ml, g, units, screws"
                    required
                    className="glass-input w-full px-3.5 py-2.5"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1.5">Category</label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as any)}
                  className="glass-input w-full px-3.5 py-2.5 font-medium"
                >
                  <option value="hardware_tools">Hardware &amp; Tools</option>
                  <option value="furniture">Furniture &amp; Decor</option>
                  <option value="groceries">Groceries &amp; Pantry</option>
                  <option value="home_kitchen">Home Goods &amp; Kitchen</option>
                  <option value="electronics">Consumer Electronics</option>
                  <option value="clothing">Clothing &amp; Apparel</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1.5">Notes</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional notes"
                  className="glass-input w-full px-3.5 py-2.5"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingDetection(null)}
                  className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="findora-btn-coral px-5 py-2 rounded-xl font-semibold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. MODAL: MANUAL PRODUCT SEARCH & MATCH */}
      {manualMatchDetectionId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm">
          <div className="findora-glass-elevated rounded-3xl max-w-xl w-full p-6 space-y-4 text-[#31372B]">
            <div className="flex items-center justify-between pb-1">
              <div>
                <h3 className="font-editorial text-base font-bold text-[#31372B]">Match Store Product</h3>
                <span className="text-xs text-[#5C6355]">
                  Near <strong>{location.city} ({location.postalCode})</strong>
                </span>
              </div>
              <button onClick={() => setManualMatchDetectionId(null)} className="text-[#5C6355] hover:text-[#31372B] p-1.5 rounded-xl hover:bg-[#31372B]/8 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex rounded-xl glass-surface p-1 gap-1 text-xs">
              <button
                type="button"
                onClick={() => setManualMatchFilterOnlyLocal(true)}
                className={`flex-1 py-1.5 font-semibold rounded-lg transition-colors cursor-pointer ${
                  manualMatchFilterOnlyLocal ? 'bg-[#FAF7EE]/90 text-[#31372B] shadow-[0_6px_16px_-6px_rgba(49,55,43,0.16)]' : 'text-[#5C6355] hover:text-[#31372B]'
                }`}
              >
                Within 3 km ({approvedStoresWithin3km.length})
              </button>
              <button
                type="button"
                onClick={() => setManualMatchFilterOnlyLocal(false)}
                className={`flex-1 py-1.5 font-semibold rounded-lg transition-colors cursor-pointer ${
                  !manualMatchFilterOnlyLocal ? 'bg-[#FAF7EE]/90 text-[#31372B] shadow-[0_6px_16px_-6px_rgba(49,55,43,0.16)]' : 'text-[#5C6355] hover:text-[#31372B]'
                }`}
              >
                All Network Stores ({stores.length})
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative grow">
                <Search className="w-4 h-4 text-[#5C6355] absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  value={manualMatchSearch}
                  onChange={(e) => setManualMatchSearch(e.target.value)}
                  placeholder="Search products by title or brand..."
                  className="glass-input w-full pl-9 pr-3 py-2 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setIsVoiceModalOpen(true)}
                className="glass-btn-secondary p-2.5 hover:bg-[#F95C4B] hover:text-[#FAF7EE] rounded-xl text-[#F95C4B] transition-colors cursor-pointer shrink-0"
                title="Voice Search"
              >
                <Mic className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {(() => {
                const nearbyStoreMap = new Map(approvedStoresWithin3km.map(i => [i.store.id, i]));
                const matchedList = products
                  .filter(p => !p.isArchived && p.isPublished !== false)
                  .filter(p => {
                    if (manualMatchFilterOnlyLocal) {
                      return nearbyStoreMap.has(p.storeId);
                    }
                    return true;
                  })
                  .filter(p => {
                    if (!manualMatchSearch.trim()) return true;
                    const q = manualMatchSearch.toLowerCase();
                    return p.title.toLowerCase().includes(q) ||
                      p.brand.toLowerCase().includes(q) ||
                      p.aliases.some(a => a.toLowerCase().includes(q));
                  });

                if (matchedList.length === 0) {
                  return (
                    <div className="py-8 text-center text-xs text-[#5C6355] space-y-2">
                      <StoreIcon className="w-8 h-8 text-[#31372B]/25 mx-auto" />
                      {products.length === 0 ? (
                        <>
                          <p className="font-semibold text-[#31372B]">No products available</p>
                          <p className="text-xs text-[#5C6355] max-w-xs mx-auto">
                            No products are currently listed by active partner stores.
                          </p>
                        </>
                      ) : manualMatchFilterOnlyLocal ? (
                        <>
                          <p className="font-semibold text-[#31372B]">No products within 3 km</p>
                          <p className="text-xs text-[#5C6355] max-w-xs mx-auto">
                            Switch to &ldquo;All Network Stores&rdquo; or adjust your location pin.
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-semibold text-[#31372B]">No matching products</p>
                          <p className="text-xs text-[#5C6355] max-w-xs mx-auto">
                            No products match &ldquo;{manualMatchSearch}&rdquo;.
                          </p>
                        </>
                      )}
                    </div>
                  );
                }

                return matchedList.map(prod => {
                  const s = stores.find(st => st.id === prod.storeId);
                  const nearbyInfo = nearbyStoreMap.get(prod.storeId);
                  const servesLocal = Boolean(nearbyInfo);

                  return (
                    <div key={prod.id} className="glass-surface rounded-xl px-3 py-2.5 flex items-center justify-between text-xs">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#31372B]">{prod.title}</span>
                          {servesLocal ? (
                            <span className="text-[11px] font-medium text-emerald-700">
                              · {nearbyInfo?.distanceFormatted || '< 3 km'}
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium text-amber-700">
                              · Outside 3 km
                            </span>
                          )}
                        </div>
                        <span className="text-[#5C6355] text-[11px] block">
                          {s?.name} ({s?.location.city}) · {prod.unitSpec}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-[#31372B] tabular-nums">
                          {formatPrice(prod.basePrice, prod.currency)}
                        </span>
                        <button
                          onClick={() => {
                            if (activeVideoJob) {
                              updateDetectionMatchProduct(activeVideoJob.id, manualMatchDetectionId, prod.id);
                            }
                            setManualMatchDetectionId(null);
                          }}
                          className="findora-btn-coral px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                        >
                          Select
                        </button>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setManualMatchDetectionId(null)}
                className="glass-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL: ADD CUSTOM ITEM */}
      {isAddItemOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm">
          <div className="findora-glass-elevated rounded-3xl max-w-md w-full p-6 space-y-4 text-[#31372B]">
            <div className="flex items-center justify-between pb-1">
              <h3 className="font-editorial text-base font-bold text-[#31372B]">
                Add Extra Item to Estimate
              </h3>
              <button onClick={() => setIsAddItemOpen(false)} className="text-[#5C6355] hover:text-[#31372B] p-1.5 rounded-xl hover:bg-[#31372B]/8 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCustomSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Item / Ingredient Name</label>
                <input
                  type="text"
                  value={customItemLabel}
                  onChange={(e) => setCustomItemLabel(e.target.value)}
                  placeholder="e.g. 5mm Masonry Drill Bit or Fresh Rosemary"
                  required
                  className="glass-input w-full px-3.5 py-2.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Required Quantity</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    value={customItemQty}
                    onChange={(e) => setCustomItemQty(Number(e.target.value))}
                    required
                    className="glass-input w-full px-3.5 py-2.5 font-mono font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Unit of Measure</label>
                  <input
                    type="text"
                    value={customItemUnit}
                    onChange={(e) => setCustomItemUnit(e.target.value)}
                    placeholder="e.g. ml, g, units"
                    required
                    className="glass-input w-full px-3.5 py-2.5"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Category</label>
                <select
                  value={customItemCategory}
                  onChange={(e) => setCustomItemCategory(e.target.value as any)}
                  className="glass-input w-full px-3.5 py-2.5"
                >
                  <option value="hardware_tools">Hardware &amp; Tools</option>
                  <option value="furniture">Furniture &amp; Decor</option>
                  <option value="groceries">Groceries &amp; Pantry</option>
                  <option value="home_kitchen">Home Goods &amp; Kitchen</option>
                  <option value="electronics">Consumer Electronics</option>
                  <option value="clothing">Clothing &amp; Apparel</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddItemOpen(false)}
                  className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="findora-btn-coral px-4 py-2 rounded-xl font-semibold cursor-pointer"
                >
                  Add to Estimate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UNIFIED VOICE MODAL */}
      <UnifiedVoiceModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onConfirm={(text) => {
          setManualMatchSearch(text);
        }}
        title="Spoken Inventory Search"
        subtitle="Automatic language detection for Sinhala, Tamil, and English"
        actionButtonLabel="Search Matching Products"
      />
    </div>
  );
};
