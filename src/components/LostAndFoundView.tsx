import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Mic,
  Plus,
  QrCode,
  Radar,
  RefreshCw,
  Route as RouteIcon,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GEO_DISTRICTS } from '../data/sriLankaLocations';
import { ImageKitService } from '../services/imageKitService';
import {
  LOST_FOUND_CATEGORIES,
  LostAndFoundService,
  type LostFoundAiMatch,
  type LostFoundCategory,
  type LostFoundClaimResult,
  type LostFoundItem,
  type LostFoundItemType,
  type LostFoundQrTag,
  type PublicQrScanInfo,
  type RouteLatLngPoint,
} from '../services/lostAndFoundService';
import { RealGoogleMapPinPicker, type GoogleMapPinPickerResult } from './RealGoogleMapPinPicker';
import { SriLankaCascadingSelector, type SriLankaLocationSelection } from './SriLankaCascadingSelector';
import { LostAndFoundRadarMap } from './LostAndFoundRadarMap';
import { UnifiedVoiceModal } from './UnifiedVoiceModal';

type WorkspaceTab = 'radar' | 'report' | 'qr_tags';

const formatLkr = (amount: number) =>
  `LKR ${Math.round(amount).toLocaleString('en-LK')}`;

const formatRelativeTime = (iso: string) => {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'Recently';
  const diffMin = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay}d ago`;
};

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

export const LostAndFoundView: React.FC = () => {
  const { currentUser, setActiveView } = useApp();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('radar');

  // Radar feed state
  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [tablesReady, setTablesReady] = useState<boolean>(true);
  const [migrationFile, setMigrationFile] = useState<string>('');
  const [isLoadingItems, setIsLoadingItems] = useState<boolean>(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Filters
  const [filterType, setFilterType] = useState<'all' | LostFoundItemType>('all');
  const [filterDistrict, setFilterDistrict] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterHighMatchOnly, setFilterHighMatchOnly] = useState<boolean>(false);
  const [filterRewardOnly, setFilterRewardOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isVoiceSearchOpen, setIsVoiceSearchOpen] = useState<boolean>(false);

  // Report wizard state
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [reportType, setReportType] = useState<LostFoundItemType>('lost');
  const [reportTitle, setReportTitle] = useState('');
  const [reportCategory, setReportCategory] = useState<LostFoundCategory>('Electronics');
  const [reportDescription, setReportDescription] = useState('');
  const [reportImages, setReportImages] = useState<string[]>([]);
  const [pendingPreviewBase64, setPendingPreviewBase64] = useState<string>('');
  const [reportVisualTags, setReportVisualTags] = useState<string[]>([]);
  const [tagDraftInput, setTagDraftInput] = useState('');
  const [reportEmbeddingSummary, setReportEmbeddingSummary] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<string | null>(null);

  // Step 2: Location & Transit Route
  const [locationMode, setLocationMode] = useState<'pin' | 'route'>('pin');
  const [showCascadingSelector, setShowCascadingSelector] = useState(false);
  const [reportDistrict, setReportDistrict] = useState('Colombo');
  const [reportCity, setReportCity] = useState('');
  const [reportLat, setReportLat] = useState<number | null>(6.9271);
  const [reportLng, setReportLng] = useState<number | null>(79.8612);
  const [reportRadiusMeters, setReportRadiusMeters] = useState<number>(1000);
  const [reportRoutePolyline, setReportRoutePolyline] = useState<RouteLatLngPoint[]>([]);

  // Step 3: Proof, Privacy & Bounty
  const [reportBlurSensitive, setReportBlurSensitive] = useState(true);
  const [reportSecretQuestion, setReportSecretQuestion] = useState('');
  const [reportSecretAnswer, setReportSecretAnswer] = useState('');
  const [reportContactHandle, setReportContactHandle] = useState('');
  const [reportRewardLkr, setReportRewardLkr] = useState<string>('0');
  const [reportIsUrgent, setReportIsUrgent] = useState(false);
  const [reportIncidentTime, setReportIncidentTime] = useState<string>(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportSubmitError, setReportSubmitError] = useState<string | null>(null);

  // AI Match comparison drawer
  const [matchDrawerData, setMatchDrawerData] = useState<{
    sourceItem: LostFoundItem;
    matches: LostFoundAiMatch[];
    notificationsQueued: number;
  } | null>(null);
  const [isLoadingMatches, setIsLoadingMatches] = useState(false);

  // Claim & Secret-Proof Verification Modal
  const [claimModalItem, setClaimModalItem] = useState<LostFoundItem | null>(null);
  const [claimAnswerInput, setClaimAnswerInput] = useState('');
  const [isVerifyingClaim, setIsVerifyingClaim] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimResult, setClaimResult] = useState<LostFoundClaimResult | null>(null);
  const [checkedHandoverSteps, setCheckedHandoverSteps] = useState<Record<number, boolean>>({});
  const [isRecordingHandover, setIsRecordingHandover] = useState(false);
  const [handoverProofResult, setHandoverProofResult] = useState<{
    heroXpAwarded: number;
    handoverTxHash: string;
    network: string;
  } | null>(null);

  // QR Protect Tags state
  const [qrTags, setQrTags] = useState<LostFoundQrTag[]>([]);
  const [isLoadingTags, setIsLoadingTags] = useState(false);
  const [tagsError, setTagsError] = useState<string | null>(null);
  const [newTagLabel, setNewTagLabel] = useState('');
  const [newTagNote, setNewTagNote] = useState('');
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [selectedQrTagId, setSelectedQrTagId] = useState<string | null>(null);
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});

  // Public QR Finder Scan Modal / Simulator
  const [scanModalTagCode, setScanModalTagCode] = useState<string | null>(null);
  const [publicScanInfo, setPublicScanInfo] = useState<PublicQrScanInfo | null>(null);
  const [isLoadingPublicScan, setIsLoadingPublicScan] = useState(false);
  const [scanFinderNote, setScanFinderNote] = useState('');
  const [scanGpsCoords, setScanGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isFetchingScanGps, setIsFetchingScanGps] = useState(false);
  const [isSendingScanAlert, setIsSendingScanAlert] = useState(false);
  const [scanAlertConfirmation, setScanAlertConfirmation] = useState<string | null>(null);
  const [scanModalError, setScanModalError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadItems = useCallback(async () => {
    setIsLoadingItems(true);
    setFeedError(null);
    try {
      const res = await LostAndFoundService.fetchItems();
      setItems(res.items);
      setTablesReady(res.tablesReady);
      setMigrationFile(res.migrationFile || '');
      if (res.items.length > 0 && !selectedItemId) {
        setSelectedItemId(res.items[0].id);
      }
    } catch (err: any) {
      setFeedError(err?.message || 'Unable to load Lost & Found items.');
    } finally {
      setIsLoadingItems(false);
    }
  }, [selectedItemId]);

  const loadTags = useCallback(async () => {
    if (!currentUser) {
      setQrTags([]);
      return;
    }
    setIsLoadingTags(true);
    setTagsError(null);
    try {
      const res = await LostAndFoundService.fetchTags();
      setQrTags(res.tags);
      if (res.tablesReady === false) {
        setTablesReady(false);
        setMigrationFile(res.migrationFile || '');
      }
      if (res.tags.length > 0 && !selectedQrTagId) {
        setSelectedQrTagId(res.tags[0].id);
      }
    } catch (err: any) {
      setTagsError(err?.message || 'Unable to load QR Protect Tags.');
    } finally {
      setIsLoadingTags(false);
    }
  }, [currentUser, selectedQrTagId]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  useEffect(() => {
    if (activeTab === 'qr_tags') {
      loadTags();
    }
  }, [activeTab, loadTags]);

  // Support deep link hash `#qr-tag/FND-XXXX-XXXX`
  useEffect(() => {
    const checkQrHash = () => {
      try {
        const rawHash = window.location.hash.replace(/^#/, '');
        if (rawHash.toLowerCase().startsWith('qr-tag/')) {
          const code = decodeURIComponent(rawHash.slice('qr-tag/'.length)).trim().toUpperCase();
          if (code) {
            setActiveTab('qr_tags');
            openPublicScanModal(code);
          }
        }
      } catch {}
    };
    checkQrHash();
    window.addEventListener('hashchange', checkQrHash);
    return () => window.removeEventListener('hashchange', checkQrHash);
  }, []);

  // Generate QR code data URLs whenever tags list updates
  useEffect(() => {
    let cancelled = false;
    const generateAll = async () => {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://findora.ai';
      const next: Record<string, string> = {};
      for (const tag of qrTags) {
        try {
          const scanUrl = `${origin}/#qr-tag/${encodeURIComponent(tag.tagCode)}`;
          next[tag.tagCode] = await QRCode.toDataURL(scanUrl, {
            width: 360,
            margin: 2,
            color: {
              dark: '#31372B',
              light: '#FAF7EE',
            },
          });
        } catch {}
      }
      if (!cancelled) {
        setQrDataUrls((prev) => ({ ...prev, ...next }));
      }
    };
    if (qrTags.length > 0) generateAll();
    return () => {
      cancelled = true;
    };
  }, [qrTags]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (filterDistrict !== 'all' && item.district.toLowerCase() !== filterDistrict.toLowerCase()) return false;
      if (filterCategory !== 'all' && item.category !== filterCategory) return false;
      if (filterHighMatchOnly && item.bestMatchScore < 75) return false;
      if (filterRewardOnly && item.rewardLkr <= 0) return false;
      if (q) {
        const hay = [
          item.title,
          item.description,
          item.category,
          item.district,
          item.city,
          ...item.aiVisualTags,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, filterType, filterDistrict, filterCategory, filterHighMatchOnly, filterRewardOnly, searchQuery]);

  const selectedItem = useMemo(
    () => filteredItems.find((i) => i.id === selectedItemId) || filteredItems[0] || null,
    [filteredItems, selectedItemId]
  );

  const selectedQrTag = useMemo(
    () => qrTags.find((t) => t.id === selectedQrTagId) || qrTags[0] || null,
    [qrTags, selectedQrTagId]
  );

  // Photo upload + optional AI Auto-Detect
  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFeedback(null);
    setReportSubmitError(null);
    setIsUploadingPhoto(true);
    try {
      const localDataUrl = await readFileAsDataUrl(file);
      setPendingPreviewBase64(localDataUrl);
      try {
        const uploaded = await ImageKitService.uploadImage(file, {
          uploadType: 'lost_found',
          folder: '/findora/lost-found',
          tags: ['lost_found', reportType],
        });
        setReportImages((prev) => [uploaded.url, ...prev].slice(0, 4));
        setPhotoFeedback('Photo uploaded to Findora CDN. Click "AI Auto-Detect Details" to auto-fill.');
      } catch {
        setPhotoFeedback('Photo preview ready for AI Auto-Detect (CDN upload unavailable right now).');
      }
    } catch (err: any) {
      setPhotoFeedback(err?.message || 'Could not read image file.');
    } finally {
      setIsUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRunAiAutoDetect = async () => {
    if (!currentUser) {
      setActiveView('sign_in');
      return;
    }
    const imageUrl = reportImages[0];
    if (!imageUrl && !pendingPreviewBase64) {
      setPhotoFeedback('Upload an item photo first so AI Vision can extract details.');
      return;
    }
    setIsAnalyzingPhoto(true);
    setPhotoFeedback(null);
    try {
      const analysis = await LostAndFoundService.analyzeImage({
        imageUrl: imageUrl || undefined,
        imageBase64: !imageUrl ? pendingPreviewBase64 : undefined,
        type: reportType,
      });
      if (analysis.title) setReportTitle(analysis.title);
      if (analysis.category) setReportCategory(analysis.category);
      if (analysis.description) setReportDescription(analysis.description);
      if (analysis.aiVisualTags.length > 0) setReportVisualTags(analysis.aiVisualTags);
      if (analysis.aiEmbeddingSummary) setReportEmbeddingSummary(analysis.aiEmbeddingSummary);
      if (reportType === 'found' && analysis.suggestedSecretQuestion && !reportSecretQuestion) {
        setReportSecretQuestion(analysis.suggestedSecretQuestion);
      }
      setPhotoFeedback(`AI detected ${analysis.category} with ${analysis.aiVisualTags.length} visual tags.`);
    } catch (err: any) {
      setPhotoFeedback(err?.message || 'AI visual detection unavailable right now.');
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  const handleAddManualTag = () => {
    const cleaned = tagDraftInput.trim().toLowerCase().slice(0, 40);
    if (!cleaned) return;
    if (!reportVisualTags.includes(cleaned)) {
      setReportVisualTags((prev) => [...prev, cleaned].slice(0, 14));
    }
    setTagDraftInput('');
  };

  const handleConfirmPinPicker = (result: GoogleMapPinPickerResult) => {
    setReportLat(result.latitude);
    setReportLng(result.longitude);
    if (result.district) setReportDistrict(result.district);
    if (result.city) setReportCity(result.city);
    if (result.radiusKm) {
      setReportRadiusMeters(Math.max(200, Math.min(25000, Math.round(result.radiusKm * 1000))));
    }
  };

  const handleSelectSriLankaLocation = (loc: SriLankaLocationSelection) => {
    if (loc.district) setReportDistrict(loc.district);
    if (loc.city || loc.gnDivision || loc.dsDivision) {
      setReportCity(loc.city || loc.gnDivision || loc.dsDivision);
    }
    setShowCascadingSelector(false);
  };

  const handleSubmitReport = async () => {
    if (!currentUser) {
      setActiveView('sign_in');
      return;
    }
    setReportSubmitError(null);
    if (reportTitle.trim().length < 2) {
      setReportSubmitError('Please provide an item title in Step 1.');
      setWizardStep(1);
      return;
    }
    if (reportType === 'found' && (!reportSecretQuestion.trim() || reportSecretAnswer.trim().length < 2)) {
      setReportSubmitError('Found items require a Secret Proof Question and Answer to prevent false claims.');
      setWizardStep(3);
      return;
    }

    const effectiveLat =
      locationMode === 'route' && reportRoutePolyline.length > 0
        ? reportRoutePolyline[0].lat
        : reportLat;
    const effectiveLng =
      locationMode === 'route' && reportRoutePolyline.length > 0
        ? reportRoutePolyline[0].lng
        : reportLng;

    setIsSubmittingReport(true);
    try {
      const result = await LostAndFoundService.createItem({
        type: reportType,
        title: reportTitle.trim(),
        category: reportCategory,
        description: reportDescription.trim(),
        images: reportImages,
        aiVisualTags: reportVisualTags,
        aiEmbeddingSummary: reportEmbeddingSummary.trim(),
        district: reportDistrict,
        city: reportCity.trim(),
        latitude: effectiveLat,
        longitude: effectiveLng,
        radiusMeters: reportRadiusMeters,
        routePolyline: locationMode === 'route' ? reportRoutePolyline : [],
        incidentTime: reportIncidentTime ? new Date(reportIncidentTime).toISOString() : undefined,
        rewardLkr: reportType === 'lost' ? Math.max(0, Number(reportRewardLkr) || 0) : 0,
        isUrgent: reportIsUrgent,
        secretQuestion: reportType === 'found' ? reportSecretQuestion.trim() : undefined,
        secretAnswer: reportType === 'found' ? reportSecretAnswer.trim() : undefined,
        blurSensitivePreview: reportType === 'found' ? reportBlurSensitive : false,
        contactHandle: reportContactHandle.trim() || undefined,
      });

      setItems((prev) => [result.item, ...prev]);
      setSelectedItemId(result.item.id);

      // Reset form cleanly
      setWizardStep(1);
      setReportTitle('');
      setReportDescription('');
      setReportImages([]);
      setPendingPreviewBase64('');
      setReportVisualTags([]);
      setReportEmbeddingSummary('');
      setReportRoutePolyline([]);
      setReportSecretQuestion('');
      setReportSecretAnswer('');
      setReportContactHandle('');
      setReportRewardLkr('0');
      setReportIsUrgent(false);
      setPhotoFeedback(null);

      setActiveTab('radar');

      if (result.aiMatches.length > 0) {
        setMatchDrawerData({
          sourceItem: result.item,
          matches: result.aiMatches,
          notificationsQueued: result.notificationsQueued,
        });
      }
    } catch (err: any) {
      setReportSubmitError(err?.message || 'Could not publish report.');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const handleInspectMatches = async (item: LostFoundItem) => {
    setIsLoadingMatches(true);
    try {
      const matches = await LostAndFoundService.fetchItemMatches(item.id);
      setMatchDrawerData({
        sourceItem: item,
        matches,
        notificationsQueued: 0,
      });
    } catch (err: any) {
      setFeedError(err?.message || 'Could not load AI matches.');
    } finally {
      setIsLoadingMatches(false);
    }
  };

  // Claim & Secret Proof Verification
  const openClaimModal = (item: LostFoundItem) => {
    if (!currentUser) {
      setActiveView('sign_in');
      return;
    }
    setClaimModalItem(item);
    setClaimAnswerInput('');
    setClaimError(null);
    setClaimResult(null);
    setCheckedHandoverSteps({});
    setHandoverProofResult(null);
  };

  const handleVerifyClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimModalItem || !claimAnswerInput.trim()) return;
    setIsVerifyingClaim(true);
    setClaimError(null);
    try {
      const res = await LostAndFoundService.submitClaim(claimModalItem.id, claimAnswerInput.trim());
      setClaimResult(res);
      if (res.unlocked) {
        setItems((prev) =>
          prev.map((i) => (i.id === claimModalItem.id ? { ...i, status: 'verifying' } : i))
        );
      }
    } catch (err: any) {
      setClaimError(err?.message || 'Verification failed.');
    } finally {
      setIsVerifyingClaim(false);
    }
  };

  const handleRecordBlockchainHandover = async () => {
    if (!claimResult?.claim?.id) return;
    setIsRecordingHandover(true);
    setClaimError(null);
    try {
      const proof = await LostAndFoundService.recordHandover(claimResult.claim.id);
      setHandoverProofResult(proof);
      if (claimModalItem) {
        setItems((prev) =>
          prev.map((i) => (i.id === claimModalItem.id ? { ...i, status: 'recovered' } : i))
        );
      }
    } catch (err: any) {
      setClaimError(err?.message || 'Could not record handover proof.');
    } finally {
      setIsRecordingHandover(false);
    }
  };

  // QR Protect Tags actions
  const handleCreateQrTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setActiveView('sign_in');
      return;
    }
    if (!newTagLabel.trim()) return;
    setIsCreatingTag(true);
    setTagsError(null);
    try {
      const created = await LostAndFoundService.createTag({
        itemLabel: newTagLabel.trim(),
        emergencyNote: newTagNote.trim(),
      });
      setQrTags((prev) => [created, ...prev]);
      setSelectedQrTagId(created.id);
      setNewTagLabel('');
      setNewTagNote('');
    } catch (err: any) {
      setTagsError(err?.message || 'Could not create QR Protect Tag.');
    } finally {
      setIsCreatingTag(false);
    }
  };

  const handleToggleTagActive = async (tag: LostFoundQrTag) => {
    try {
      const updated = await LostAndFoundService.updateTag(tag.id, { isActive: !tag.isActive });
      setQrTags((prev) => prev.map((t) => (t.id === tag.id ? updated : t)));
    } catch (err: any) {
      setTagsError(err?.message || 'Could not update tag status.');
    }
  };

  const handleDeleteQrTag = async (tagId: string) => {
    try {
      await LostAndFoundService.deleteTag(tagId);
      setQrTags((prev) => prev.filter((t) => t.id !== tagId));
      if (selectedQrTagId === tagId) setSelectedQrTagId(null);
    } catch (err: any) {
      setTagsError(err?.message || 'Could not delete QR tag.');
    }
  };

  const handleDownloadPrintableTagCard = async (tag: LostFoundQrTag) => {
    const qrSrc = qrDataUrls[tag.tagCode];
    if (!qrSrc) return;
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background Paper (#FAF7EE)
    ctx.fillStyle = '#FAF7EE';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(49,55,43,0.06)';
    ctx.lineWidth = 1;
    for (let x = 30; x < canvas.width; x += 30) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 30; y < canvas.height; y += 30) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Outer frame border (#31372B)
    ctx.strokeStyle = '#31372B';
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

    // Top Coral Header Bar (#F95C4B)
    ctx.fillStyle = '#F95C4B';
    ctx.fillRect(23, 23, canvas.width - 46, 76);

    ctx.fillStyle = '#FAF7EE';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('FINDORA AI · QR PROTECT TAG', 52, 70);

    ctx.font = 'bold 20px monospace';
    ctx.fillText('SCAN IF FOUND', 690, 70);

    // Draw QR Code on right
    const qrImg = new Image();
    await new Promise<void>((resolve) => {
      qrImg.onload = () => resolve();
      qrImg.onerror = () => resolve();
      qrImg.src = qrSrc;
    });
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(555, 130, 290, 290);
    ctx.strokeStyle = '#31372B';
    ctx.lineWidth = 3;
    ctx.strokeRect(555, 130, 290, 290);
    ctx.drawImage(qrImg, 565, 140, 270, 270);

    // Left Typography
    ctx.fillStyle = '#31372B';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('PROTECTED ITEM', 52, 165);

    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(tag.itemLabel.slice(0, 26), 52, 210);

    ctx.fillStyle = '#5C6355';
    ctx.font = '18px sans-serif';
    const note = tag.emergencyNote || 'Scan the QR code to alert the owner privately without exposing personal contact info.';
    const words = note.split(/\s+/);
    let line = '';
    let yPos = 260;
    for (const w of words) {
      const candidate = line ? `${line} ${w}` : w;
      if (candidate.length > 42) {
        ctx.fillText(line, 52, yPos);
        line = w;
        yPos += 28;
        if (yPos > 380) break;
      } else {
        line = candidate;
      }
    }
    if (line && yPos <= 385) ctx.fillText(line, 52, yPos);

    // Tag Code Footer Strip
    ctx.fillStyle = '#31372B';
    ctx.fillRect(52, 430, 460, 56);
    ctx.fillStyle = '#FAF7EE';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(`TAG ID: ${tag.tagCode}`, 74, 467);

    ctx.fillStyle = '#5C6355';
    ctx.font = '14px monospace';
    ctx.fillText('PRIVACY-FIRST · INSTANT GPS PUSH ALERT', 555, 455);

    const link = document.createElement('a');
    link.download = `findora-qr-tag-${tag.tagCode}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  // Public Finder Scan Simulator
  const openPublicScanModal = async (tagCode: string) => {
    setScanModalTagCode(tagCode);
    setPublicScanInfo(null);
    setScanFinderNote('');
    setScanGpsCoords(null);
    setScanAlertConfirmation(null);
    setScanModalError(null);
    setIsLoadingPublicScan(true);
    try {
      const info = await LostAndFoundService.lookupPublicQrTag(tagCode);
      setPublicScanInfo(info);
    } catch (err: any) {
      setScanModalError(err?.message || 'Unable to load QR tag.');
    } finally {
      setIsLoadingPublicScan(false);
    }
  };

  const handleCaptureScanGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setScanModalError('Browser geolocation is unavailable on this device.');
      return;
    }
    setIsFetchingScanGps(true);
    setScanModalError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setScanGpsCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setIsFetchingScanGps(false);
      },
      () => {
        setScanModalError('Location permission denied. You can still send an alert without GPS.');
        setIsFetchingScanGps(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSendQrScanAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanModalTagCode) return;
    setIsSendingScanAlert(true);
    setScanModalError(null);
    try {
      const res = await LostAndFoundService.submitQrScanAlert(scanModalTagCode, {
        latitude: scanGpsCoords?.lat ?? null,
        longitude: scanGpsCoords?.lng ?? null,
        finderNote: scanFinderNote.trim() || undefined,
      });
      setScanAlertConfirmation(
        res.gpsRecorded
          ? 'Owner alerted privately with your verified GPS pin.'
          : 'Owner alerted privately. Thank you for helping recover this item.'
      );
      if (currentUser) {
        loadTags();
      }
    } catch (err: any) {
      setScanModalError(err?.message || 'Could not alert the owner.');
    } finally {
      setIsSendingScanAlert(false);
    }
  };

  const stats = useMemo(() => {
    const lostCount = items.filter((i) => i.type === 'lost' && i.status !== 'recovered').length;
    const foundCount = items.filter((i) => i.type === 'found' && i.status !== 'recovered').length;
    const recoveredCount = items.filter((i) => i.status === 'recovered').length;
    const highMatchCount = items.filter((i) => i.bestMatchScore >= 75).length;
    return { lostCount, foundCount, recoveredCount, highMatchCount };
  }, [items]);

  return (
    <div className="w-full max-w-[1440px] mx-auto findora-glass rounded-3xl text-[#31372B] overflow-hidden">
      {/* Editorial Top Header Bar */}
      <div className="findora-blueprint-grid px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <button
            type="button"
            onClick={() => setActiveView('catalog')}
            className="glass-btn-secondary inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5 text-[#F95C4B]" />
            <span>Back to Shelves</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF7EE]/55 hover:bg-[#FAF7EE]/85 text-[#5C6355] hover:text-[#31372B] text-xs font-medium transition-colors shadow-[0_6px_16px_-8px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.65)] cursor-pointer"
          >
            <span>Home</span>
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-[#31372B]">
            Lost &amp; Found
          </h1>

          {/* Compact Tabular KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
            <div className="glass-surface rounded-2xl px-3.5 py-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#5C6355]">Active Lost</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#F95C4B]">{stats.lostCount}</div>
            </div>
            <div className="glass-surface rounded-2xl px-3.5 py-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#5C6355]">Found Held</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#059669]">{stats.foundCount}</div>
            </div>
            <div className="glass-surface rounded-2xl px-3.5 py-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#5C6355]">AI Matches</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#31372B]">{stats.highMatchCount}</div>
            </div>
            <div className="glass-surface rounded-2xl px-3.5 py-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#5C6355]">Recovered</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#31372B]">{stats.recoveredCount}</div>
            </div>
          </div>
        </div>

        {/* Workspace Navigation Tabs */}
        <div className="mt-5 flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('radar')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'radar'
                ? 'findora-btn-obsidian'
                : 'glass-btn-secondary'
            }`}
          >
            <Radar className="w-4 h-4" />
            <span>Live Radar</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('report')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'report'
                ? 'findora-btn-coral'
                : 'glass-btn-secondary'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Report Lost / Found</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('qr_tags')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'qr_tags'
                ? 'findora-btn-obsidian'
                : 'glass-btn-secondary'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>QR Protect Tags</span>
          </button>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={loadItems}
              disabled={isLoadingItems}
              className="glass-btn-secondary px-3 py-2 rounded-xl text-xs font-mono flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingItems ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Migration Notice Banner when Supabase tables are not yet created */}
      {!tablesReady && (
        <div className="bg-[#FAF7EE]/55 backdrop-blur-xl px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#F95C4B] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[#31372B]">
              <p className="font-semibold">Database migration required for Lost &amp; Found persistence</p>
              <p className="text-[#5C6355] mt-0.5">
                Apply <code className="font-mono bg-[#FAF7EE]/75 rounded-lg px-1.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">{migrationFile || 'supabase/migrations/20261205000000_interactive_lost_and_found.sql'}</code> in your Supabase project to enable live reports, secret-proof claims, and QR tags.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadItems}
            className="findora-btn-obsidian px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
          >
            Re-check Database
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: LIVE RADAR (Split Explorer: Feed + Interactive Map)             */}
      {/* ===================================================================== */}
      {activeTab === 'radar' && (
        <div className="p-4 sm:p-6 lg:p-8 space-y-5">
          {/* Filter Bar */}
          <div className="findora-glass rounded-2xl p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            {/* Segmented Type Filter */}
            <div className="md:col-span-3 flex rounded-xl glass-surface p-1 gap-1">
              {(['all', 'lost', 'found'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterType(t)}
                  className={`flex-1 py-2 rounded-lg text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer ${
                    filterType === t
                      ? t === 'lost'
                        ? 'bg-[#F95C4B] text-[#FAF7EE] font-bold shadow-xs'
                        : t === 'found'
                          ? 'bg-[#059669] text-[#FAF7EE] font-bold shadow-xs'
                          : 'bg-[#31372B] text-[#FAF7EE] font-bold shadow-xs'
                      : 'text-[#5C6355] hover:text-[#31372B]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Search Input + WhatsApp Voice Search */}
            <div className="md:col-span-3 relative">
              <Search className="w-4 h-4 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item, tag, city..."
                className="glass-input w-full pl-9 pr-10 py-2 text-xs sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setIsVoiceSearchOpen(true)}
                aria-label="Voice search lost and found items"
                className="w-7 h-7 rounded-full bg-[#F95C4B]/12 hover:bg-[#F95C4B] text-[#C93B2B] hover:text-[#FAF7EE] flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 transition-colors cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Sri Lanka District Selector */}
            <div className="md:col-span-2">
              <select
                value={filterDistrict}
                onChange={(e) => setFilterDistrict(e.target.value)}
                aria-label="Filter by Sri Lanka District"
                className="glass-input w-full px-2.5 py-2 text-xs sm:text-sm"
              >
                <option value="all">All 25 Districts</option>
                {GEO_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Category Selector */}
            <div className="md:col-span-2">
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                aria-label="Filter by Item Category"
                className="glass-input w-full px-2.5 py-2 text-xs sm:text-sm"
              >
                <option value="all">All Categories</option>
                {LOST_FOUND_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick Toggles */}
            <div className="md:col-span-2 flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => setFilterHighMatchOnly((v) => !v)}
                className={`px-2.5 py-2 rounded-xl text-[11px] font-mono cursor-pointer transition-colors ${
                  filterHighMatchOnly ? 'findora-btn-obsidian' : 'glass-btn-secondary'
                }`}
                title="Show items with >= 75% AI match score"
              >
                AI 75%+
              </button>
              <button
                type="button"
                onClick={() => setFilterRewardOnly((v) => !v)}
                className={`px-2.5 py-2 rounded-xl text-[11px] font-mono cursor-pointer transition-colors ${
                  filterRewardOnly ? 'findora-btn-coral' : 'glass-btn-secondary'
                }`}
                title="Show listings offering an LKR reward bounty"
              >
                Bounty
              </button>
            </div>
          </div>

          {feedError && (
            <div className="rounded-2xl bg-[#F95C4B]/12 backdrop-blur-xl px-4 py-3 text-xs sm:text-sm text-[#31372B] shadow-[0_10px_24px_-10px_rgba(249,92,75,0.25),inset_0_1px_0_rgba(255,255,255,0.65)] flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#F95C4B] shrink-0" />
                {feedError}
              </span>
              <button
                type="button"
                onClick={loadItems}
                className="text-xs font-semibold underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Split-Screen Feed & Interactive Map */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Feed Column */}
            <div className="lg:col-span-5 space-y-3 max-h-[620px] overflow-y-auto pr-1">
              {isLoadingItems ? (
                <div className="findora-glass rounded-2xl p-10 text-center space-y-2">
                  <Loader2 className="w-6 h-6 animate-spin text-[#F95C4B] mx-auto" />
                  <p className="text-xs font-mono text-[#5C6355]">Scanning island-wide radar feed...</p>
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="findora-glass rounded-2xl p-8 text-center space-y-3">
                  <Radar className="w-8 h-8 text-[#5C6355] mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-[#31372B]">No matching reports on radar</h3>
                    <p className="text-xs text-[#5C6355]">
                      Adjust your district/category filters or publish a Lost or Found report to activate AI cross-matching.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('report')}
                    className="findora-btn-coral px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Publish Lost / Found Report
                  </button>
                </div>
              ) : (
                filteredItems.map((item) => {
                  const isSelected = selectedItem?.id === item.id;
                  const isLost = item.type === 'lost';
                  const isMine = Boolean(currentUser && currentUser.id === item.reporterId);
                  const shouldBlur = item.type === 'found' && item.blurSensitivePreview && !isMine && item.status !== 'recovered';

                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedItemId(item.id)}
                      className={`glass-card glass-card-hover rounded-2xl cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-[#F95C4B]/12 shadow-[0_14px_32px_-12px_rgba(249,92,75,0.32),inset_0_1px_0_rgba(255,255,255,0.75)]'
                          : ''
                      }`}
                    >
                      <div className="flex items-stretch">
                        <div className="flex-1 p-4 space-y-2.5 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider">
                                <span className={`font-bold ${isLost ? 'text-[#C93B2B]' : 'text-[#059669]'}`}>
                                  {isLost ? 'LOST' : 'FOUND'}
                                </span>
                                <span className="text-[#5C6355]">·</span>
                                <span className="text-[#5C6355]">{item.category}</span>
                                {item.isUrgent && (
                                  <>
                                    <span className="text-[#5C6355]">·</span>
                                    <span className="text-[#F95C4B] font-bold">URGENT</span>
                                  </>
                                )}
                                {item.status === 'recovered' && (
                                  <>
                                    <span className="text-[#5C6355]">·</span>
                                    <span className="text-[#059669] font-bold">RECOVERED</span>
                                  </>
                                )}
                              </div>
                              <h3 className="text-sm font-bold text-[#31372B] mt-0.5 truncate">
                                {item.title}
                              </h3>
                            </div>

                            {item.images[0] && (
                              <div className="relative w-16 h-16 shrink-0 rounded-xl overflow-hidden bg-[#FAF7EE]/65 shadow-[0_6px_16px_-6px_rgba(49,55,43,0.16)]">
                                <img
                                  src={item.images[0]}
                                  alt={item.title}
                                  className={`w-full h-full object-cover ${shouldBlur ? 'blur-md scale-110' : ''}`}
                                />
                                {shouldBlur && (
                                  <div className="absolute inset-0 bg-[#31372B]/35 flex items-center justify-center" title="Sensitive photo blurred until secret proof is verified">
                                    <Lock className="w-4 h-4 text-[#FAF7EE]" />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {item.description && (
                            <p className="text-xs text-[#5C6355] line-clamp-2 leading-relaxed">
                              {item.description}
                            </p>
                          )}

                          {/* Metadata Row */}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-[#5C6355]">
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#31372B]" />
                              {[item.city, item.district].filter(Boolean).join(', ') || 'Sri Lanka'}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatRelativeTime(item.incidentTime || item.createdAt)}
                            </span>
                            {item.routePolyline.length >= 2 && (
                              <span className="flex items-center gap-1 text-[#31372B] font-semibold">
                                <RouteIcon className="w-3 h-3 text-[#F95C4B]" />
                                Transit Route ({item.routePolyline.length} pts)
                              </span>
                            )}
                          </div>

                          {/* Visual Tags (flat monospace tokens) */}
                          {item.aiVisualTags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 text-[10px] font-mono text-[#5C6355]">
                              {item.aiVisualTags.slice(0, 5).map((tag) => (
                                <span
                                  key={tag}
                                  className="px-2 py-0.5 rounded-md bg-[#FAF7EE]/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Bottom Action Row */}
                          <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-mono">
                              {item.rewardLkr > 0 && (
                                <span className="font-bold text-[#31372B] bg-[#F95C4B]/14 rounded-lg px-2 py-0.5 tabular-nums">
                                  Reward {formatLkr(item.rewardLkr)}
                                </span>
                              )}
                              {item.bestMatchScore >= 75 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleInspectMatches(item);
                                  }}
                                  className="font-bold text-[#FAF7EE] bg-[#31372B] rounded-lg px-2 py-0.5 hover:bg-[#F95C4B] transition-colors cursor-pointer tabular-nums flex items-center gap-1"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  {item.bestMatchScore}% AI Match
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              {item.type === 'found' && item.status !== 'recovered' && !isMine && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openClaimModal(item);
                                  }}
                                  className="findora-btn-coral px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>Claim This Item</span>
                                </button>
                              )}

                              {item.bestMatchScore >= 45 && item.bestMatchScore < 75 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleInspectMatches(item);
                                  }}
                                  className="glass-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-mono text-[#31372B] cursor-pointer"
                                >
                                  Check Matches
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Right Interactive Map Column */}
            <div className="lg:col-span-7 space-y-3 lg:sticky lg:top-20">
              <LostAndFoundRadarMap
                items={filteredItems}
                selectedItemId={selectedItem?.id || null}
                onSelectItem={(item) => setSelectedItemId(item.id)}
              />

              {/* Selected Item Geo-Fence Detail Strip */}
              {selectedItem && (
                <div className="findora-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-mono uppercase text-[#5C6355]">
                      <Compass className="w-3.5 h-3.5 text-[#F95C4B]" />
                      <span>
                        Focused Geo-Fence: {(selectedItem.radiusMeters / 1000).toFixed(1)} km radius
                        {selectedItem.routePolyline.length >= 2 ? ` · ${selectedItem.routePolyline.length}-stop transit trace` : ''}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-[#31372B] truncate">{selectedItem.title}</h4>
                    <p className="text-xs text-[#5C6355]">
                      {[selectedItem.city, selectedItem.district].filter(Boolean).join(', ')}
                      {selectedItem.latitude !== null && selectedItem.longitude !== null
                        ? ` · ${selectedItem.latitude.toFixed(4)}, ${selectedItem.longitude.toFixed(4)}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleInspectMatches(selectedItem)}
                      disabled={isLoadingMatches}
                      className="glass-btn-secondary px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                    >
                      {isLoadingMatches ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[#F95C4B]" />}
                      <span>Inspect AI Matches</span>
                    </button>
                    {selectedItem.type === 'found' && selectedItem.status !== 'recovered' && currentUser?.id !== selectedItem.reporterId && (
                      <button
                        type="button"
                        onClick={() => openClaimModal(selectedItem)}
                        className="findora-btn-coral px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        Claim Item
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: REPORT LOST / FOUND (3-Step Interactive Wizard)                 */}
      {/* ===================================================================== */}
      {activeTab === 'report' && (
        <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
          {!currentUser && (
            <div className="findora-glass rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-[#31372B]">Sign in required to publish reports</h3>
                <p className="text-xs text-[#5C6355] mt-0.5">
                  We link Lost &amp; Found reports to your Findora account for instant Web Push AI Match alerts and verified handover protection.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('sign_in')}
                className="findora-btn-coral px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
              >
                Sign In to Continue
              </button>
            </div>
          )}

          {/* Stepper Header */}
          <div className="grid grid-cols-3 gap-1.5 p-1.5 findora-glass rounded-2xl overflow-hidden">
            {[
              { step: 1 as const, label: '01 · Item & AI Vision' },
              { step: 2 as const, label: '02 · Location & Route' },
              { step: 3 as const, label: '03 · Proof & Bounty' },
            ].map((s) => (
              <button
                key={s.step}
                type="button"
                onClick={() => setWizardStep(s.step)}
                className={`py-2.5 px-3 rounded-xl text-left text-xs font-mono transition-colors cursor-pointer ${
                  wizardStep === s.step
                    ? 'bg-[#31372B] text-[#FAF7EE] font-bold shadow-[0_8px_20px_-8px_rgba(49,55,43,0.4)]'
                    : wizardStep > s.step
                      ? 'bg-[#FAF7EE]/70 text-[#31372B]'
                      : 'text-[#5C6355] hover:bg-[#FAF7EE]/55'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {reportSubmitError && (
            <div className="rounded-2xl bg-[#F95C4B]/12 backdrop-blur-xl p-3.5 text-xs sm:text-sm text-[#31372B] shadow-[0_10px_24px_-10px_rgba(249,92,75,0.25),inset_0_1px_0_rgba(255,255,255,0.65)] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#F95C4B] shrink-0" />
              <span>{reportSubmitError}</span>
            </div>
          )}

          {/* STEP 1: Type + Photo + AI Vision Auto-Detect */}
          {wizardStep === 1 && (
            <div className="space-y-5 findora-glass rounded-2xl p-5 sm:p-6">
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-2">
                  What happened?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setReportType('lost')}
                    className={`p-4 rounded-2xl text-left transition-all cursor-pointer ${
                      reportType === 'lost'
                        ? 'findora-btn-coral text-[#FAF7EE]'
                        : 'glass-card glass-card-hover text-[#31372B]'
                    }`}
                  >
                    <div className="text-sm font-bold">I Lost Something</div>
                    <div className={`text-xs mt-1 ${reportType === 'lost' ? 'text-[#FAF7EE]/90' : 'text-[#5C6355]'}`}>
                      Pin last seen geo-fence or bus/train corridor, optional LKR reward bounty, and instant AI match alerts.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReportType('found')}
                    className={`p-4 rounded-2xl text-left transition-all cursor-pointer ${
                      reportType === 'found'
                        ? 'bg-[#10B981] text-[#FAF7EE] shadow-[0_12px_28px_-10px_rgba(16,185,129,0.45),inset_0_1px_0_rgba(255,255,255,0.3)]'
                        : 'glass-card glass-card-hover text-[#31372B]'
                    }`}
                  >
                    <div className="text-sm font-bold">I Found Something</div>
                    <div className={`text-xs mt-1 ${reportType === 'found' ? 'text-[#FAF7EE]/90' : 'text-[#5C6355]'}`}>
                      Blur sensitive photos automatically and lock contact details behind a Zero-Knowledge Secret Proof question.
                    </div>
                  </button>
                </div>
              </div>

              {/* Photo Upload + AI Vision Auto-Detect */}
              <div className="glass-surface rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-mono uppercase tracking-wider font-bold text-[#31372B]">
                      Item Photo &amp; Gemini Vision Auto-Detect
                    </h4>
                    <p className="text-xs text-[#5C6355] mt-0.5">
                      Upload a photo and let Findora AI auto-fill the category, title, and forensic visual tags.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handlePhotoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploadingPhoto}
                      className="glass-btn-secondary min-h-[38px] px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isUploadingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                      <span>Upload Photo</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRunAiAutoDetect}
                      disabled={isAnalyzingPhoto || (!reportImages[0] && !pendingPreviewBase64)}
                      className="findora-btn-coral min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isAnalyzingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>AI Auto-Detect Details</span>
                    </button>
                  </div>
                </div>

                {(reportImages.length > 0 || pendingPreviewBase64) && (
                  <div className="flex items-center gap-3 flex-wrap pt-1">
                    {reportImages.map((url, idx) => (
                      <div key={url} className="relative w-20 h-20 rounded-xl overflow-hidden bg-[#FAF7EE]/75 shadow-[0_8px_20px_-8px_rgba(49,55,43,0.2)]">
                        <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setReportImages((prev) => prev.filter((u) => u !== url))}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#31372B]/90 text-[#FAF7EE] flex items-center justify-center cursor-pointer"
                          aria-label="Remove image"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    {reportImages.length === 0 && pendingPreviewBase64 && (
                      <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-[#FAF7EE]/75 shadow-[0_8px_20px_-8px_rgba(49,55,43,0.2)]">
                        <img src={pendingPreviewBase64} alt="Preview" className="w-full h-full object-cover" />
                      </div>
                    )}
                  </div>
                )}

                {photoFeedback && (
                  <p className="text-xs font-mono text-[#31372B] glass-card rounded-xl px-3.5 py-2">
                    {photoFeedback}
                  </p>
                )}
              </div>

              {/* Title & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1.5">
                    Item Title *
                  </label>
                  <input
                    type="text"
                    value={reportTitle}
                    onChange={(e) => setReportTitle(e.target.value)}
                    placeholder={reportType === 'lost' ? 'e.g., Black Leather Bifold Wallet with Silver Clasp' : 'e.g., Found Blue Backpack near Fort Station'}
                    className="glass-input w-full px-3.5 py-2.5 text-sm text-[#31372B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1.5">
                    Category *
                  </label>
                  <select
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value as LostFoundCategory)}
                    className="glass-input w-full px-3.5 py-2.5 text-sm text-[#31372B]"
                  >
                    {LOST_FOUND_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1.5">
                  Description &amp; Context
                </label>
                <textarea
                  rows={3}
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  placeholder="Describe visible traits, brand, scuffs, or circumstances. Avoid posting full NIC or bank card numbers."
                  className="glass-input w-full px-3.5 py-2.5 text-sm text-[#31372B]"
                />
              </div>

              {/* AI Visual Tags */}
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1.5">
                  AI Visual Tags (used for cross-matching)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tagDraftInput}
                    onChange={(e) => setTagDraftInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddManualTag();
                      }
                    }}
                    placeholder="Add tag (e.g., matte-black, dell, scratched-corner)"
                    className="glass-input flex-1 px-3.5 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleAddManualTag}
                    className="glass-btn-secondary px-3.5 py-2 text-xs font-mono font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    + Tag
                  </button>
                </div>
                {reportVisualTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {reportVisualTags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono glass-surface"
                      >
                        #{t}
                        <button
                          type="button"
                          onClick={() => setReportVisualTags((prev) => prev.filter((x) => x !== t))}
                          className="hover:text-[#F95C4B] cursor-pointer"
                          aria-label={`Remove tag ${t}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setWizardStep(2)}
                  className="findora-btn-obsidian min-h-[42px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <span>Next: Location &amp; Transit Route</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Location Pin / Transit Route Trace + Sri Lanka District */}
          {wizardStep === 2 && (
            <div className="space-y-5 findora-glass rounded-2xl p-5 sm:p-6">
              {/* Sri Lanka District & City */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1.5">
                    Sri Lanka District
                  </label>
                  <select
                    value={reportDistrict}
                    onChange={(e) => setReportDistrict(e.target.value)}
                    className="glass-input w-full px-3.5 py-2.5 text-sm"
                  >
                    {GEO_DISTRICTS.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1.5">
                    City / Town / Landmark
                  </label>
                  <input
                    type="text"
                    value={reportCity}
                    onChange={(e) => setReportCity(e.target.value)}
                    placeholder="e.g., Pettah, Bambalapitiya, Kandy Lake"
                    className="glass-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => setShowCascadingSelector((v) => !v)}
                    className="glass-btn-secondary w-full min-h-[42px] px-3.5 py-2.5 text-xs font-mono font-semibold cursor-pointer"
                  >
                    {showCascadingSelector ? 'Hide GN / DS Picker' : 'Browse Province / DS / GN'}
                  </button>
                </div>
              </div>

              {showCascadingSelector && (
                <div className="glass-surface rounded-2xl p-3">
                  <SriLankaCascadingSelector
                    onSelectLocation={handleSelectSriLankaLocation}
                    onCancel={() => setShowCascadingSelector(false)}
                  />
                </div>
              )}

              {/* Location Mode Toggle: Geo-Fence Pin vs Transit Route Trace */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex p-1 glass-surface rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => setLocationMode('pin')}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      locationMode === 'pin' ? 'bg-[#31372B] text-[#FAF7EE] shadow-sm' : 'text-[#5C6355] hover:text-[#31372B]'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Single Geo-Fence Pin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocationMode('route')}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      locationMode === 'route' ? 'bg-[#31372B] text-[#FAF7EE] shadow-sm' : 'text-[#5C6355] hover:text-[#31372B]'
                    }`}
                  >
                    <RouteIcon className="w-3.5 h-3.5" />
                    <span>Transit Route Trace</span>
                  </button>
                </div>

                <div className="text-xs font-mono text-[#5C6355]">
                  {locationMode === 'pin'
                    ? `Radius: ${(reportRadiusMeters / 1000).toFixed(1)} km`
                    : `${reportRoutePolyline.length} corridor waypoints`}
                </div>
              </div>

              {locationMode === 'pin' ? (
                <div className="space-y-3">
                  <div className="rounded-2xl glass-surface overflow-hidden">
                    <RealGoogleMapPinPicker
                      initialLat={reportLat ?? 6.9271}
                      initialLng={reportLng ?? 79.8612}
                      initialRadiusKm={reportRadiusMeters / 1000}
                      showRadiusSlider={true}
                      onRadiusChange={(rKm) => setReportRadiusMeters(Math.round(rKm * 1000))}
                      title="Pin Incident Location"
                      subtitle="Confirm the approximate point where the item was lost or found."
                      confirmButtonText="Confirm Geo-Fence Pin"
                      onConfirm={handleConfirmPinPicker}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono glass-surface rounded-xl px-3.5 py-2.5">
                    <span>
                      Pinned: {reportLat !== null && reportLng !== null ? `${reportLat.toFixed(5)}, ${reportLng.toFixed(5)}` : 'Not pinned'}
                    </span>
                    <label className="flex items-center gap-2">
                      <span>Geo-Fence Radius:</span>
                      <input
                        type="range"
                        min={200}
                        max={10000}
                        step={200}
                        value={reportRadiusMeters}
                        onChange={(e) => setReportRadiusMeters(Number(e.target.value))}
                        className="accent-[#F95C4B]"
                      />
                      <span className="tabular-nums font-bold">{(reportRadiusMeters / 1000).toFixed(1)} km</span>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <LostAndFoundRadarMap
                    items={[]}
                    selectedItemId={null}
                    onSelectItem={() => {}}
                    routeDrawMode={true}
                    draftRoutePoints={reportRoutePolyline}
                    onAddRoutePoint={(pt) => {
                      setReportRoutePolyline((prev) => [...prev, pt].slice(0, 40));
                      if (reportRoutePolyline.length === 0) {
                        setReportLat(pt.lat);
                        setReportLng(pt.lng);
                      }
                    }}
                    focusCenter={reportLat && reportLng ? { lat: reportLat, lng: reportLng } : null}
                    heightClassName="h-[380px]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono glass-surface rounded-xl px-3.5 py-2.5">
                    <span>Click consecutive stops along your bus, train, or tuk-tuk corridor.</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setReportRoutePolyline((prev) => prev.slice(0, -1))}
                        disabled={reportRoutePolyline.length === 0}
                        className="glass-btn-secondary px-2.5 py-1 disabled:opacity-40 cursor-pointer"
                      >
                        Undo Point
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportRoutePolyline([])}
                        disabled={reportRoutePolyline.length === 0}
                        className="glass-btn-secondary px-2.5 py-1 disabled:opacity-40 cursor-pointer"
                      >
                        Clear Route
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setWizardStep(1)}
                  className="glass-btn-secondary min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWizardStep(3)}
                  className="findora-btn-obsidian min-h-[42px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <span>Next: Proof, Privacy &amp; Bounty</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Zero-Knowledge Secret Proof (Found) OR Reward Bounty (Lost) */}
          {wizardStep === 3 && (
            <div className="space-y-5 findora-glass rounded-2xl p-5 sm:p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1.5">
                    Approximate Incident Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    value={reportIncidentTime}
                    onChange={(e) => setReportIncidentTime(e.target.value)}
                    className="glass-input w-full px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
                <div className="flex items-end">
                  <label className="w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl glass-surface cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-[#31372B]">Mark Urgent Priority</div>
                      <div className="text-[11px] text-[#5C6355]">Pin at top of radar (IDs, medical, pets)</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={reportIsUrgent}
                      onChange={(e) => setReportIsUrgent(e.target.checked)}
                      className="w-4 h-4 accent-[#F95C4B]"
                    />
                  </label>
                </div>
              </div>

              {reportType === 'found' ? (
                <div className="space-y-4 glass-surface rounded-2xl p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-[#31372B] flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                        <span>Zero-Knowledge Secret Ownership Proof</span>
                      </h4>
                      <p className="text-xs text-[#5C6355] mt-1">
                        Ask a question only the real owner can answer. Your answer is salted, hashed, and encrypted server-side — never shown publicly. Claimants must score 80%+ to unlock handover contact.
                      </p>
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl glass-card cursor-pointer">
                    <div className="flex items-center gap-2.5">
                      {reportBlurSensitive ? <EyeOff className="w-4 h-4 text-[#F95C4B]" /> : <Eye className="w-4 h-4 text-[#5C6355]" />}
                      <div>
                        <div className="text-xs font-semibold text-[#31372B]">Privacy Blur on Public Preview</div>
                        <div className="text-[11px] text-[#5C6355]">Hides sensitive IDs, cards, or serial stickers from strangers on the public radar.</div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={reportBlurSensitive}
                      onChange={(e) => setReportBlurSensitive(e.target.checked)}
                      className="w-4 h-4 accent-[#10B981]"
                    />
                  </label>

                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1.5">
                      Secret Verification Question *
                    </label>
                    <input
                      type="text"
                      value={reportSecretQuestion}
                      onChange={(e) => setReportSecretQuestion(e.target.value)}
                      placeholder="e.g., What photo or membership card is tucked inside the inner sleeve?"
                      className="glass-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1.5">
                      Secret Truth Answer * (Never Exposed Publicly)
                    </label>
                    <input
                      type="text"
                      value={reportSecretAnswer}
                      onChange={(e) => setReportSecretAnswer(e.target.value)}
                      placeholder="e.g., A University of Moratuwa library card & red guitar pick"
                      className="glass-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1.5">
                      Unlocked Handover Contact Note (Optional — revealed ONLY after 80%+ verification)
                    </label>
                    <input
                      type="text"
                      value={reportContactHandle}
                      onChange={(e) => setReportContactHandle(e.target.value)}
                      placeholder="e.g., Call 077-XXX-XXXX or meet at Kollupitiya Police Post desk"
                      className="glass-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4 glass-surface rounded-2xl p-4 sm:p-5">
                  <h4 className="text-sm font-bold text-[#31372B]">Optional Recovery Bounty (LKR)</h4>
                  <p className="text-xs text-[#5C6355]">
                    Offer an optional thank-you reward in Sri Lankan Rupees. Never pay rewards in advance before inspecting the item in person.
                  </p>
                  <div className="max-w-xs">
                    <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1.5">
                      Reward Amount (LKR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50000000}
                      step={500}
                      value={reportRewardLkr}
                      onChange={(e) => setReportRewardLkr(e.target.value)}
                      className="glass-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3">
                <button
                  type="button"
                  onClick={() => setWizardStep(2)}
                  className="glass-btn-secondary min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  onClick={handleSubmitReport}
                  disabled={isSubmittingReport || !currentUser}
                  className="findora-btn-coral min-h-[44px] px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  {isSubmittingReport ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Publishing &amp; Running AI Cross-Match...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Publish &amp; Scan for AI Matches</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: QR PROTECT TAGS (Printable QR Cards + Test Scan View)          */}
      {/* ===================================================================== */}
      {activeTab === 'qr_tags' && (
        <div className="p-4 sm:p-6 lg:p-8 space-y-6">
          {!currentUser ? (
            <div className="findora-glass rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#31372B]">Protect your keys, laptops, bags &amp; pets with QR Tags</h3>
                <p className="text-xs sm:text-sm text-[#5C6355]">
                  Sign in to generate printable Findora QR Protect Tags. When scanned, finders never see your phone number or email — you get an instant Web Push alert with their GPS pin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('sign_in')}
                className="findora-btn-coral min-h-[42px] px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
              >
                Sign In to Create Tags
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Create & Manage Tags */}
              <div className="lg:col-span-6 space-y-5">
                <form
                  onSubmit={handleCreateQrTag}
                  className="findora-glass rounded-2xl p-5 space-y-3.5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#31372B] flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-[#F95C4B]" />
                      <span>Mint New Smart QR Protect Tag</span>
                    </h3>
                    <span className="text-[10px] font-mono uppercase text-[#5C6355]">Zero PII Exposed</span>
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1">
                      Item Label *
                    </label>
                    <input
                      type="text"
                      required
                      value={newTagLabel}
                      onChange={(e) => setNewTagLabel(e.target.value)}
                      placeholder="e.g., Silver MacBook Air, Honda Vezel Keys, Milo the Dog"
                      className="glass-input w-full px-3.5 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-[#5C6355] mb-1">
                      Public Finder Instructions (No phone/email needed)
                    </label>
                    <textarea
                      rows={2}
                      value={newTagNote}
                      onChange={(e) => setNewTagNote(e.target.value)}
                      placeholder="e.g., Thank you for finding my backpack! Please tap Alert Owner below and drop at the nearest security desk."
                      className="glass-input w-full px-3.5 py-2 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isCreatingTag || !newTagLabel.trim()}
                    className="findora-btn-coral w-full min-h-[42px] py-2.5 rounded-xl text-xs sm:text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isCreatingTag ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    <span>Generate QR Protect Tag</span>
                  </button>
                </form>

                {tagsError && (
                  <div className="rounded-xl bg-[#F95C4B]/12 backdrop-blur-xl p-3 text-xs text-[#31372B] shadow-[0_8px_20px_-8px_rgba(249,92,75,0.22),inset_0_1px_0_rgba(255,255,255,0.65)]">
                    {tagsError}
                  </div>
                )}

                {/* User's Saved Tags List */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-mono uppercase text-[#5C6355]">
                    <span>Your Active Tags ({qrTags.length})</span>
                    {isLoadingTags && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  </div>

                  {qrTags.length === 0 && !isLoadingTags ? (
                    <div className="glass-surface rounded-2xl p-6 text-center text-xs text-[#5C6355]">
                      No QR Protect Tags created yet. Generate your first tag above to print and attach to valuables.
                    </div>
                  ) : (
                    qrTags.map((tag) => {
                      const isSelected = selectedQrTag?.id === tag.id;
                      return (
                        <div
                          key={tag.id}
                          onClick={() => setSelectedQrTagId(tag.id)}
                          className={`p-4 rounded-2xl transition-all cursor-pointer glass-card ${
                            isSelected
                              ? 'bg-[#F95C4B]/12 shadow-[0_14px_32px_-12px_rgba(249,92,75,0.32),inset_0_1px_0_rgba(255,255,255,0.75)]'
                              : 'glass-card-hover'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm text-[#31372B]">{tag.itemLabel}</span>
                                <span
                                  className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded-md ${
                                    tag.isActive
                                      ? 'text-[#059669] bg-[#10B981]/12'
                                      : 'text-[#5C6355] bg-[#FAF7EE]/60'
                                  }`}
                                >
                                  {tag.isActive ? 'Active' : 'Paused'}
                                </span>
                              </div>
                              <div className="text-xs font-mono text-[#5C6355] mt-0.5">
                                {tag.tagCode} · Scans: <span className="tabular-nums font-bold text-[#31372B]">{tag.scanCount}</span>
                              </div>
                              {tag.lastScannedAt && (
                                <div className="text-[11px] font-mono text-[#059669] mt-1">
                                  Last scanned {formatRelativeTime(tag.lastScannedAt)}
                                  {tag.lastScannedLat !== null && tag.lastScannedLng !== null
                                    ? ` · GPS ${tag.lastScannedLat.toFixed(4)}, ${tag.lastScannedLng.toFixed(4)}`
                                    : ''}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleTagActive(tag);
                                }}
                                className="glass-btn-secondary px-2.5 py-1 text-[11px] font-mono cursor-pointer"
                              >
                                {tag.isActive ? 'Pause' : 'Resume'}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteQrTag(tag.id);
                                }}
                                className="glass-btn-secondary p-1.5 text-[#5C6355] hover:text-[#C93B2B] cursor-pointer"
                                aria-label="Delete tag"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right: High-Contrast Printable Card Preview & Test Scan Simulator */}
              <div className="lg:col-span-6 space-y-4">
                {selectedQrTag ? (
                  <div className="findora-glass-elevated rounded-3xl overflow-hidden">
                    <div className="bg-gradient-to-r from-[#F95C4B] to-[#EC4B3B] text-[#FAF7EE] px-5 py-3.5 flex items-center justify-between">
                      <span className="font-mono font-bold text-xs sm:text-sm tracking-wider">
                        FINDORA AI · QR PROTECT TAG
                      </span>
                      <span className="font-mono text-[11px] font-bold">SCAN IF FOUND</span>
                    </div>

                    <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                      <div className="sm:col-span-7 space-y-3">
                        <div>
                          <div className="text-[10px] font-mono uppercase tracking-widest text-[#5C6355]">
                            Protected Item
                          </div>
                          <h3 className="font-editorial text-xl font-bold text-[#31372B] mt-0.5">
                            {selectedQrTag.itemLabel}
                          </h3>
                        </div>
                        <p className="text-xs text-[#5C6355] leading-relaxed">
                          {selectedQrTag.emergencyNote ||
                            'Scan the QR code to alert the owner privately with your GPS location. No personal phone number exposed.'}
                        </p>
                        <div className="inline-block rounded-xl bg-[#31372B] text-[#FAF7EE] px-3 py-1.5 font-mono text-xs font-bold tracking-wider">
                          TAG ID: {selectedQrTag.tagCode}
                        </div>
                      </div>

                      <div className="sm:col-span-5 flex flex-col items-center">
                        <div className="p-2.5 rounded-2xl bg-white/90 shadow-[0_10px_24px_-10px_rgba(49,55,43,0.16)]">
                          {qrDataUrls[selectedQrTag.tagCode] ? (
                            <img
                              src={qrDataUrls[selectedQrTag.tagCode]}
                              alt={`QR Code for ${selectedQrTag.tagCode}`}
                              className="w-40 h-40 object-contain"
                            />
                          ) : (
                            <div className="w-40 h-40 flex items-center justify-center">
                              <Loader2 className="w-6 h-6 animate-spin text-[#31372B]" />
                            </div>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-[#5C6355] mt-2 text-center">
                          INSTANT GPS PUSH ALERT
                        </span>
                      </div>
                    </div>

                    <div className="bg-[#FAF7EE]/45 backdrop-blur-xl px-5 py-3.5 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleDownloadPrintableTagCard(selectedQrTag)}
                        className="findora-btn-obsidian min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Printable Card (PNG)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openPublicScanModal(selectedQrTag.tagCode)}
                        className="glass-btn-secondary min-h-[38px] px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ScanLine className="w-3.5 h-3.5" />
                        <span>Test Scan View</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="glass-surface rounded-2xl p-10 text-center space-y-2">
                    <QrCode className="w-10 h-10 text-[#5C6355] mx-auto" />
                    <p className="text-sm font-bold text-[#31372B]">Printable Card Preview</p>
                    <p className="text-xs text-[#5C6355]">
                      Select or mint a QR Protect Tag to preview and download a high-contrast printable card.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* AI VISUAL MATCHES COMPARISON DRAWER                                    */}
      {/* ===================================================================== */}
      {matchDrawerData && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-end p-0 sm:p-4">
          <div className="w-full max-w-xl h-full sm:h-auto sm:max-h-[90dvh] findora-glass-elevated sm:rounded-3xl flex flex-col overflow-hidden">
            <div className="findora-glass-dark text-[#FAF7EE] px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#F95C4B]">
                  Findora AI Cross-Match Engine
                </div>
                <h3 className="font-editorial text-lg font-bold">
                  {matchDrawerData.matches.length > 0
                    ? `AI Found ${matchDrawerData.matches[0].matchScore}% Visual Matches!`
                    : 'AI Cross-Match Results'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMatchDrawerData(null)}
                className="p-1.5 rounded-xl hover:bg-white/10 cursor-pointer"
                aria-label="Close AI Matches drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="glass-surface rounded-2xl p-3.5 text-xs">
                <div className="font-mono uppercase text-[10px] text-[#5C6355]">Comparing Against Your Report</div>
                <div className="font-bold text-sm text-[#31372B] mt-0.5">{matchDrawerData.sourceItem.title}</div>
                {matchDrawerData.notificationsQueued > 0 && (
                  <div className="text-[#059669] font-mono text-[11px] mt-1">
                    Web Push alert dispatched to matched parties.
                  </div>
                )}
              </div>

              {matchDrawerData.matches.length === 0 ? (
                <div className="glass-surface rounded-2xl p-6 text-center text-xs text-[#5C6355]">
                  No high-confidence opposite-type matches yet within 25 km. Findora AI will send you a Web Push notification the moment a matching item is reported.
                </div>
              ) : (
                matchDrawerData.matches.map((m) => (
                  <div key={m.item.id} className="glass-card rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[10px] font-mono uppercase">
                          <span className={m.item.type === 'lost' ? 'text-[#C93B2B] font-bold' : 'text-[#059669] font-bold'}>
                            {m.item.type}
                          </span>
                          <span>·</span>
                          <span>{m.item.category}</span>
                          {m.distanceKm !== null && (
                            <>
                              <span>·</span>
                              <span className="tabular-nums">{m.distanceKm} km away</span>
                            </>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-[#31372B] mt-0.5">{m.item.title}</h4>
                      </div>
                      <div className="px-2.5 py-1 rounded-lg bg-[#F95C4B] text-[#FAF7EE] font-mono text-xs font-bold tabular-nums shrink-0">
                        {m.matchScore}% Match
                      </div>
                    </div>

                    <p className="text-xs text-[#5C6355]">{m.reason}</p>

                    {m.sharedTags.length > 0 && (
                      <div className="flex flex-wrap gap-1 text-[10px] font-mono">
                        {m.sharedTags.map((t) => (
                          <span key={t} className="px-2 py-0.5 rounded-md bg-[#FAF7EE]/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedItemId(m.item.id);
                          setMatchDrawerData(null);
                          setActiveTab('radar');
                        }}
                        className="text-xs font-mono underline text-[#31372B] cursor-pointer"
                      >
                        Focus on Radar Map
                      </button>

                      {m.item.type === 'found' && m.item.status !== 'recovered' && currentUser?.id !== m.item.reporterId && (
                        <button
                          type="button"
                          onClick={() => {
                            setMatchDrawerData(null);
                            openClaimModal(m.item);
                          }}
                          className="findora-btn-coral px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                        >
                          Verify &amp; Claim
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ZERO-KNOWLEDGE SECRET PROOF CLAIM & HANDOVER MODAL                     */}
      {/* ===================================================================== */}
      {claimModalItem && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg findora-glass-elevated rounded-3xl max-h-[92dvh] overflow-y-auto">
            <div className="findora-glass-dark text-[#FAF7EE] px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#F95C4B]" />
                <h3 className="font-editorial text-base font-bold">Zero-Knowledge Ownership Verification</h3>
              </div>
              <button
                type="button"
                onClick={() => setClaimModalItem(null)}
                className="p-1.5 rounded-xl hover:bg-white/10 cursor-pointer"
                aria-label="Close claim dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="glass-surface rounded-2xl p-3.5">
                <div className="text-[10px] font-mono uppercase text-[#5C6355]">Found Item</div>
                <div className="font-bold text-sm text-[#31372B] mt-0.5">{claimModalItem.title}</div>
                <div className="text-xs text-[#5C6355] mt-0.5">
                  {[claimModalItem.city, claimModalItem.district].filter(Boolean).join(', ')}
                </div>
              </div>

              {claimError && (
                <div className="rounded-xl bg-[#F95C4B]/12 backdrop-blur-xl p-3 text-xs text-[#31372B] shadow-[0_8px_20px_-8px_rgba(249,92,75,0.22),inset_0_1px_0_rgba(255,255,255,0.65)]">
                  {claimError}
                </div>
              )}

              {!claimResult?.unlocked ? (
                <form onSubmit={handleVerifyClaim} className="space-y-4">
                  <div className="rounded-2xl glass-surface p-4 space-y-2">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#C93B2B] font-bold">
                      Finder&apos;s Secret Challenge Question
                    </div>
                    <p className="text-sm font-semibold text-[#31372B]">
                      {claimModalItem.secretQuestion || 'Describe a unique hidden detail inside or on this item.'}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase text-[#5C6355] mb-1.5">
                      Your Proof Answer *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={claimAnswerInput}
                      onChange={(e) => setClaimAnswerInput(e.target.value)}
                      placeholder="Enter the exact hidden detail only the real owner would know..."
                      className="glass-input w-full px-3 py-2.5 text-sm"
                    />
                  </div>

                  {claimResult && !claimResult.unlocked && (
                    <div className="rounded-xl bg-[#F95C4B]/12 backdrop-blur-xl p-3.5 space-y-1 text-xs shadow-[0_8px_20px_-8px_rgba(249,92,75,0.22),inset_0_1px_0_rgba(255,255,255,0.65)]">
                      <div className="font-mono font-bold text-[#C93B2B] tabular-nums">
                        Verification Score: {claimResult.verificationScore}% (80% required)
                      </div>
                      <p className="text-[#31372B]">{claimResult.verificationNotes}</p>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setClaimModalItem(null)}
                      className="glass-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isVerifyingClaim || !claimAnswerInput.trim()}
                      className="findora-btn-coral px-5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                    >
                      {isVerifyingClaim ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                      <span>Verify Secret Proof</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#10B981]/12 backdrop-blur-xl p-4 space-y-1.5 shadow-[0_8px_22px_-8px_rgba(16,185,129,0.22),inset_0_1px_0_rgba(255,255,255,0.7)]">
                    <div className="flex items-center gap-2 text-[#059669] font-bold text-sm">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Ownership Verified ({claimResult.verificationScore}%) — Handover Unlocked</span>
                    </div>
                    <p className="text-xs text-[#31372B]">{claimResult.verificationNotes}</p>
                  </div>

                  {claimResult.handoverCoordination && (
                    <div className="rounded-2xl glass-surface p-4 space-y-2 text-xs">
                      <div className="font-mono uppercase text-[10px] text-[#5C6355]">Unlocked Contact Coordination</div>
                      <div>
                        <span className="font-semibold text-[#31372B]">Finder:</span>{' '}
                        {claimResult.handoverCoordination.finderName}
                      </div>
                      <div>
                        <span className="font-semibold text-[#31372B]">Contact:</span>{' '}
                        <span className="font-mono">{claimResult.handoverCoordination.contactNote}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-[#31372B]">Safe Meetup Area:</span>{' '}
                        {claimResult.handoverCoordination.meetingArea}
                      </div>
                    </div>
                  )}

                  {/* Safe Handover Checklist */}
                  {claimResult.handoverCoordination?.checklist && (
                    <div className="space-y-2">
                      <div className="text-xs font-mono uppercase text-[#5C6355]">Safe Handover Checklist</div>
                      {claimResult.handoverCoordination.checklist.map((stepText, idx) => (
                        <label
                          key={idx}
                          className="flex items-start gap-2.5 p-2.5 rounded-xl glass-surface text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(checkedHandoverSteps[idx])}
                            onChange={(e) =>
                              setCheckedHandoverSteps((prev) => ({ ...prev, [idx]: e.target.checked }))
                            }
                            className="mt-0.5 accent-[#059669]"
                          />
                          <span className="text-[#31372B]">{stepText}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {handoverProofResult ? (
                    <div className="findora-glass-dark rounded-2xl text-[#FAF7EE] p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-bold text-sm text-[#10B981]">
                          <Award className="w-5 h-5" />
                          <span>+{handoverProofResult.heroXpAwarded} Findora Hero XP Awarded!</span>
                        </span>
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#10B981] text-[#22261E] font-bold">
                          Recovered
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[#FAF7EE]/85 break-all">
                        Immutable Handover Proof ({handoverProofResult.network}): {handoverProofResult.handoverTxHash}
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setClaimModalItem(null)}
                        className="glass-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        onClick={handleRecordBlockchainHandover}
                        disabled={isRecordingHandover}
                        className="findora-btn-obsidian px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer"
                      >
                        {isRecordingHandover ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Link2 className="w-3.5 h-3.5" />
                        )}
                        <span>Record Handover on Blockchain (+150 XP)</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PUBLIC QR FINDER SCAN VIEW MODAL (Privacy-Preserving)                  */}
      {/* ===================================================================== */}
      {scanModalTagCode && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md findora-glass-elevated rounded-3xl overflow-hidden">
            <div className="bg-[#F95C4B] text-[#FAF7EE] px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ScanLine className="w-4 h-4" />
                <span className="font-mono text-xs font-bold uppercase tracking-wider">
                  Finder Scan View · {scanModalTagCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setScanModalTagCode(null)}
                className="p-1.5 rounded-xl hover:bg-black/15 cursor-pointer"
                aria-label="Close scan view"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {isLoadingPublicScan ? (
                <div className="py-8 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[#F95C4B] mx-auto" />
                </div>
              ) : scanModalError && !publicScanInfo ? (
                <div className="rounded-xl bg-[#F95C4B]/12 backdrop-blur-xl p-3.5 text-xs text-[#31372B] shadow-[0_8px_20px_-8px_rgba(249,92,75,0.22),inset_0_1px_0_rgba(255,255,255,0.65)]">
                  {scanModalError}
                </div>
              ) : publicScanInfo ? (
                <form onSubmit={handleSendQrScanAlert} className="space-y-4">
                  <div className="glass-surface rounded-2xl p-4 space-y-1.5">
                    <div className="text-[10px] font-mono uppercase text-[#5C6355]">
                      Findora Protected Item (Owner Identity Hidden)
                    </div>
                    <h4 className="text-base font-bold text-[#31372B]">{publicScanInfo.itemLabel}</h4>
                    <p className="text-xs text-[#5C6355] leading-relaxed">
                      {publicScanInfo.emergencyNote}
                    </p>
                  </div>

                  {!publicScanInfo.isActive ? (
                    <div className="rounded-xl glass-surface p-3 text-xs text-[#5C6355]">
                      This QR Protect Tag is currently paused by its owner.
                    </div>
                  ) : scanAlertConfirmation ? (
                    <div className="rounded-2xl bg-[#10B981]/12 backdrop-blur-xl p-4 space-y-1.5 text-xs shadow-[0_8px_22px_-8px_rgba(16,185,129,0.22),inset_0_1px_0_rgba(255,255,255,0.7)]">
                      <div className="flex items-center gap-2 font-bold text-[#059669]">
                        <Check className="w-4 h-4" />
                        <span>Instant Alert Dispatched</span>
                      </div>
                      <p className="text-[#31372B]">{scanAlertConfirmation}</p>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 glass-surface rounded-xl px-3 py-2.5">
                        <div className="text-xs">
                          <div className="font-semibold text-[#31372B]">Share GPS Pin (Optional)</div>
                          <div className="text-[11px] font-mono text-[#5C6355]">
                            {scanGpsCoords
                              ? `${scanGpsCoords.lat.toFixed(4)}, ${scanGpsCoords.lng.toFixed(4)}`
                              : 'Helps owner locate their item faster'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleCaptureScanGps}
                          disabled={isFetchingScanGps}
                          className="glass-btn-secondary px-3 py-1.5 rounded-xl text-xs font-mono cursor-pointer shrink-0"
                        >
                          {isFetchingScanGps ? 'Locating...' : scanGpsCoords ? 'Update GPS' : 'Use My GPS'}
                        </button>
                      </div>

                      <div>
                        <label className="block text-xs font-mono uppercase text-[#5C6355] mb-1">
                          Message for Owner (Where did you leave it?)
                        </label>
                        <textarea
                          rows={2}
                          value={scanFinderNote}
                          onChange={(e) => setScanFinderNote(e.target.value)}
                          placeholder="e.g., Left safely at One Galle Face information counter."
                          className="glass-input w-full px-3 py-2 text-xs"
                        />
                      </div>

                      {scanModalError && (
                        <div className="text-xs text-[#C93B2B] font-medium">{scanModalError}</div>
                      )}

                      <button
                        type="submit"
                        disabled={isSendingScanAlert}
                        className="findora-btn-coral w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {isSendingScanAlert ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>Send Private Push Alert to Owner</span>
                      </button>
                    </>
                  )}
                </form>
              ) : null}
            </div>
          </div>
        </div>
      )}

      <UnifiedVoiceModal
        isOpen={isVoiceSearchOpen}
        onClose={() => setIsVoiceSearchOpen(false)}
        title="Voice Search Lost & Found"
        subtitle="Speak in English, Tamil, or Sinhala to filter lost & found listings"
        actionButtonLabel="Search Items"
        onConfirm={(transcript) => {
          setSearchQuery(transcript);
          setIsVoiceSearchOpen(false);
        }}
      />
    </div>
  );
};

export default LostAndFoundView;
