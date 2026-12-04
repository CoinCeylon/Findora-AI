import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Hammer,
  LayoutDashboard,
  Wrench,
  Images,
  FileSpreadsheet,
  CalendarClock,
  Star,
  SlidersHorizontal,
  Plus,
  Search,
  Edit,
  Trash2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Phone,
  Mail,
  Clock,
  Send,
  Save,
  X,
  Loader2,
  ShieldCheck,
  Power,
  MessageSquare,
  Ruler,
  Eye,
  EyeOff,
  Lock,
  Image as ImageIcon,
  Calendar
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import {
  CarpenterEnquiryJob,
  CarpenterJobStatus,
  CarpenterPortfolioItem,
  CarpenterQuoteLineCategory,
  CarpenterQuoteLineItem,
  CarpenterReviewItem,
  CarpenterTradeProfile,
  ServiceListing,
  ServicePriceType,
  ServiceProvider
} from '../types';
import { CarpenterService } from '../services/carpenterService';
import { ImageKitService } from '../services/imageKitService';
import { ServiceImageUpload } from './ServiceImageUpload';
import { GoogleMapPinPicker } from './RealGoogleMapPinPicker';
import { SectionLoadError } from './SectionLoadError';
import { SUPPORTED_CURRENCIES } from '../data/referenceData';
import {
  FRIENDLY_LISTINGS_ERROR,
  PortalSectionErrors,
  sanitizeSectionErrors,
  sanitizeUserErrorMessage
} from '../utils/safeErrorMessages';

type CarpenterTab =
  | 'overview'
  | 'services'
  | 'portfolio'
  | 'enquiries'
  | 'jobs'
  | 'feedback'
  | 'profile';

const CARPENTRY_SUBCATEGORIES = [
  { value: 'custom_furniture', label: 'Custom Furniture' },
  { value: 'cabinetry', label: 'Kitchen & Wardrobe Cabinetry' },
  { value: 'doors_windows', label: 'Doors, Frames & Windows' },
  { value: 'timber_restoration', label: 'Timber Restoration & Polishing' },
  { value: 'repairs', label: 'Woodwork Repairs & Hinges' },
  { value: 'installation', label: 'Site Fitting & Installation' },
  { value: 'decking_outdoor', label: 'Decking, Pergolas & Outdoor Timber' },
  { value: 'architectural_woodwork', label: 'Architectural Joinery & Staircases' }
];

const CARPENTRY_SKILL_OPTIONS = [
  'Custom Furniture Joinery',
  'Kitchen Pantry & Cabinetry',
  'Doors, Frames & Louvers',
  'Antique Timber Restoration',
  'French Polishing & Wood Finishing',
  'Teak & Hardwood Craftsmanship',
  'Built-in Wardrobes & Shelving',
  'Flooring & Staircase Woodwork',
  'Cabinet Hinges & Hardware Repairs',
  'Outdoor Decking & Pergolas'
];

const QUOTE_LINE_CATEGORIES: Array<{ value: CarpenterQuoteLineCategory; label: string }> = [
  { value: 'material', label: 'Timber / Material' },
  { value: 'hardware', label: 'Hardware & Fittings' },
  { value: 'finish', label: 'Polish / Varnish / Finish' },
  { value: 'labour', label: 'Carpentry Labour' },
  { value: 'visit', label: 'Site Visit / Delivery' },
  { value: 'other', label: 'Other Cost' }
];

const JOB_WORKFLOW_OPTIONS: Array<{ value: CarpenterJobStatus; label: string }> = [
  { value: 'requested', label: 'Requested' },
  { value: 'quoted', label: 'Quoted' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' }
];

const JOB_STATUS_BADGE_MAP: Record<string, { label: string; cls: string }> = {
  requested: { label: 'New Enquiry', cls: 'text-[#31372B]' },
  quoted: { label: 'Quoted · Awaiting Customer', cls: 'text-amber-700' },
  accepted: { label: 'Quote Accepted', cls: 'text-emerald-700' },
  scheduled: { label: 'Scheduled', cls: 'text-sky-700' },
  in_progress: { label: 'Work in Progress', cls: 'text-[#C93B2B]' },
  completed: { label: 'Completed', cls: 'text-emerald-700' },
  cancelled: { label: 'Cancelled', cls: 'text-red-700' }
};

const formatMoney = (amount: number, currency = 'LKR') => {
  const num = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `${currency} ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const makeLineItem = (
  category: CarpenterQuoteLineCategory = 'material',
  description = '',
  unit = 'sq.ft'
): CarpenterQuoteLineItem => ({
  id: `li_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  category,
  description,
  specification: '',
  quantity: 1,
  unit,
  unitPrice: 0,
  lineTotal: 0
});

export const CarpenterDashboard: React.FC = () => {
  const { currentUser, setActiveView, signOut } = useApp();
  const { toast, confirmAction } = useFeedback();

  const [activeTab, setActiveTab] = useState<CarpenterTab>('overview');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<PortalSectionErrors>({});

  const [provider, setProvider] = useState<ServiceProvider | null>(null);
  const [tradeDetails, setTradeDetails] = useState<CarpenterTradeProfile | null>(null);
  const [services, setServices] = useState<ServiceListing[]>([]);
  const [portfolio, setPortfolio] = useState<CarpenterPortfolioItem[]>([]);
  const [enquiries, setEnquiries] = useState<CarpenterEnquiryJob[]>([]);
  const [reviews, setReviews] = useState<CarpenterReviewItem[]>([]);
  const [metrics, setMetrics] = useState({
    newEnquiries: 0,
    pendingQuotations: 0,
    confirmedProjects: 0,
    upcomingVisits: 0,
    workInProgress: 0,
    completedJobs: 0,
    activeServices: 0,
    portfolioCount: 0,
    averageRating: null as number | null,
    reviewCount: 0
  });

  // --- Services CRUD state ---
  const [serviceSearch, setServiceSearch] = useState('');
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceListing | null>(null);
  const [serviceForm, setServiceForm] = useState({
    title: '',
    subcategory: 'custom_furniture',
    description: '',
    pricingType: 'quote' as ServicePriceType,
    basePrice: '0',
    currency: 'LKR',
    unit: 'per project',
    estimatedDurationText: '',
    durationMinutes: '',
    serviceArea: '',
    pricingNotes: '',
    isAvailable: true,
    instantBooking: false,
    imageUrl: '',
    imagekitFileId: '',
    imagekitFilePath: ''
  });
  const [sessionServiceUploadedIds, setSessionServiceUploadedIds] = useState<string[]>([]);
  const [isSavingService, setIsSavingService] = useState(false);

  // --- Portfolio CRUD state ---
  const [portfolioServiceFilter, setPortfolioServiceFilter] = useState<string>('all');
  const [isPortfolioModalOpen, setIsPortfolioModalOpen] = useState(false);
  const [editingPortfolioItem, setEditingPortfolioItem] = useState<CarpenterPortfolioItem | null>(null);
  const [portfolioForm, setPortfolioForm] = useState({
    title: '',
    description: '',
    serviceListingId: '',
    woodType: '',
    dimensions: '',
    completionDate: '',
    isPublished: true,
    imageUrl: '',
    imagekitFileId: '',
    imagekitFilePath: ''
  });
  const [sessionPortfolioUploadedIds, setSessionPortfolioUploadedIds] = useState<string[]>([]);
  const [isSavingPortfolio, setIsSavingPortfolio] = useState(false);

  // --- Enquiries & Quotations state ---
  const [enquiryFilter, setEnquiryFilter] = useState<string>('all');
  const [enquirySearch, setEnquirySearch] = useState('');
  const [selectedEnquiryId, setSelectedEnquiryId] = useState<string | null>(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [isSendingMessage, setIsSendingMessage] = useState(false);

  // --- Quote builder form state ---
  const [quoteForm, setQuoteForm] = useState({
    quoteId: '' as string,
    title: '',
    dimensions: '',
    materialsSummary: '',
    estimatedDuration: '',
    validUntil: '',
    quoteNotes: '',
    isFinalPrice: false,
    lineItems: [
      makeLineItem('material', 'Seasoned Timber & Boards', 'sq.ft'),
      makeLineItem('labour', 'Workshop Fabrication & Joinery', 'job')
    ] as CarpenterQuoteLineItem[]
  });
  const [isSavingQuote, setIsSavingQuote] = useState(false);

  // --- Jobs / Scheduling state ---
  const [jobStatusFilter, setJobStatusFilter] = useState<string>('all');
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [jobScheduleForm, setJobScheduleForm] = useState({
    status: 'requested' as CarpenterJobStatus,
    siteVisitDate: '',
    siteVisitTime: '',
    projectStartDate: '',
    projectEndDate: '',
    providerNotes: ''
  });
  const [isSavingJob, setIsSavingJob] = useState(false);

  // --- Profile & Availability form state ---
  const [profileForm, setProfileForm] = useState({
    businessName: '',
    phone: '',
    city: '',
    address: '',
    latitude: null as number | null,
    longitude: null as number | null,
    serviceRadiusKm: '25',
    workingHours: '08:00 - 18:00 (Mon-Sat)',
    serviceAreas: '',
    woodSpecialties: '',
    skills: [] as string[],
    contactPreference: 'phone_and_app' as CarpenterTradeProfile['contactPreference'],
    siteInspectionFee: '',
    teamSize: '1',
    professionalRegistrationNo: '',
    warrantyOffered: '',
    portfolioNotes: '',
    qualifications: '',
    description: '',
    nativeCurrency: 'LKR',
    siteVisitAvailable: true,
    customQuotesEnabled: true,
    isOnline: true
  });
  const [customSkillInput, setCustomSkillInput] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const loadPortal = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setLoadError(null);
    setSectionErrors({});
    const res = await CarpenterService.fetchPortal();
    if (!res.success) {
      setLoadError(sanitizeUserErrorMessage(res.error, FRIENDLY_LISTINGS_ERROR));
      setIsLoading(false);
      return;
    }

    setSectionErrors(sanitizeSectionErrors(res.sectionErrors) || {});

    const p = res.provider || null;
    const td = res.tradeDetails || null;
    const nextEnquiries = Array.isArray(res.enquiries) ? res.enquiries : [];

    setProvider(p);
    setTradeDetails(td);
    setServices(Array.isArray(res.services) ? res.services : []);
    setPortfolio(Array.isArray(res.portfolio) ? res.portfolio : []);
    setEnquiries(nextEnquiries);
    setReviews(Array.isArray(res.reviews) ? res.reviews : []);
    if (res.metrics) {
      setMetrics(res.metrics);
    }

    if (p || td) {
      setProfileForm({
        businessName: p?.businessName || p?.name || '',
        phone: p?.contactPhone || p?.phone || '',
        city: p?.city || '',
        address: p?.physicalAddress || p?.formattedAddress || p?.address || '',
        latitude: p?.latitude ?? null,
        longitude: p?.longitude ?? null,
        serviceRadiusKm: String(p?.serviceRadiusKm ?? 25),
        workingHours: td?.workingHours || p?.operatingHours || '08:00 - 18:00 (Mon-Sat)',
        serviceAreas: td?.serviceAreas || p?.city || '',
        woodSpecialties: td?.woodSpecialties || '',
        skills: Array.isArray(td?.skills) ? td.skills : [],
        contactPreference: td?.contactPreference || 'phone_and_app',
        siteInspectionFee: td?.siteInspectionFee != null ? String(td.siteInspectionFee) : '',
        teamSize: String(td?.teamSize ?? 1),
        professionalRegistrationNo: td?.professionalRegistrationNo || '',
        warrantyOffered: td?.warrantyOffered || '',
        portfolioNotes: td?.portfolioNotes || '',
        qualifications: p?.qualifications || '',
        description: p?.description || '',
        nativeCurrency: td?.nativeCurrency || p?.nativeCurrency || 'LKR',
        siteVisitAvailable: td?.siteVisitAvailable !== false,
        customQuotesEnabled: td?.customQuotesEnabled !== false,
        isOnline: p?.isOnline !== false
      });
    }

    setSelectedEnquiryId((prev) => {
      if (prev && nextEnquiries.some((e) => e.id === prev)) return prev;
      return nextEnquiries[0]?.id || null;
    });

    setIsLoading(false);
  }, []);

  useEffect(() => {
    void loadPortal(false);
  }, [loadPortal]);

  const currency = profileForm.nativeCurrency || provider?.nativeCurrency || 'LKR';

  const selectedEnquiry = useMemo(
    () => enquiries.find((e) => e.id === selectedEnquiryId) || null,
    [enquiries, selectedEnquiryId]
  );

  // Sync quotation builder when switching selected enquiry
  useEffect(() => {
    if (!selectedEnquiry) return;
    const latest = selectedEnquiry.quote;
    if (latest) {
      setQuoteForm({
        quoteId: latest.id,
        title: latest.title || `Quotation for ${selectedEnquiry.customerName}`,
        dimensions: latest.dimensions || selectedEnquiry.dimensions || '',
        materialsSummary: latest.materialsSummary || selectedEnquiry.materialsPreference || '',
        estimatedDuration: latest.estimatedDuration || '',
        validUntil: latest.validUntil ? latest.validUntil.slice(0, 10) : '',
        quoteNotes: latest.quoteNotes || '',
        isFinalPrice: Boolean(latest.isFinalPrice),
        lineItems:
          Array.isArray(latest.lineItems) && latest.lineItems.length > 0
            ? latest.lineItems.map((li) => ({ ...li }))
            : [makeLineItem('material', 'Timber & Materials', 'sq.ft')]
      });
    } else {
      setQuoteForm({
        quoteId: '',
        title: selectedEnquiry.serviceTitle
          ? `${selectedEnquiry.serviceTitle} — ${selectedEnquiry.customerName}`
          : `Carpentry Quotation — ${selectedEnquiry.customerName}`,
        dimensions: selectedEnquiry.dimensions || '',
        materialsSummary: selectedEnquiry.materialsPreference || '',
        estimatedDuration: '',
        validUntil: '',
        quoteNotes: '',
        isFinalPrice: false,
        lineItems: [
          makeLineItem('material', 'Timber & Panel Materials', 'sq.ft'),
          makeLineItem('hardware', 'Hinges, Channels & Fasteners', 'set'),
          makeLineItem('labour', 'Workshop Fabrication & Site Fitting', 'job')
        ]
      });
    }
  }, [selectedEnquiry?.id, selectedEnquiry?.quote?.id, selectedEnquiry?.quote?.updatedAt]);

  // Quote totals calculation
  const quoteTotals = useMemo(() => {
    let materials = 0;
    let labour = 0;
    let other = 0;
    for (const item of quoteForm.lineItems) {
      const qty = Number(item.quantity) || 0;
      const price = Number(item.unitPrice) || 0;
      const total = qty * price;
      if (item.category === 'material' || item.category === 'hardware' || item.category === 'finish') {
        materials += total;
      } else if (item.category === 'labour') {
        labour += total;
      } else {
        other += total;
      }
    }
    return {
      materials,
      labour,
      other,
      total: materials + labour + other
    };
  }, [quoteForm.lineItems]);

  // Quick live accepting enquiries toggle in header
  const handleToggleOnline = async () => {
    const nextOnline = !(provider?.isOnline !== false);
    const res = await CarpenterService.updateProfile({
      ...profileForm,
      providerId: provider?.id,
      serviceRadiusKm: Number(profileForm.serviceRadiusKm) || 25,
      teamSize: Number(profileForm.teamSize) || 1,
      siteInspectionFee: profileForm.siteInspectionFee !== '' ? Number(profileForm.siteInspectionFee) : null,
      isOnline: nextOnline
    });
    if (!res.success) {
      toast.error(res.error || 'Could not update workshop status.', { title: 'Update Failed' });
      return;
    }
    if (res.provider) setProvider(res.provider);
    setProfileForm((prev) => ({ ...prev, isOnline: nextOnline }));
    toast.success(
      nextOnline
        ? 'Your carpentry listings and enquiry form are live.'
        : 'Your workshop is temporarily marked offline for new bookings.',
      { title: nextOnline ? 'Accepting Enquiries' : 'Workshop Paused' }
    );
  };

  // ==============================================================
  // Service Listing Handlers
  // ==============================================================
  const openCreateService = () => {
    setEditingService(null);
    setSessionServiceUploadedIds([]);
    setServiceForm({
      title: '',
      subcategory: 'custom_furniture',
      description: '',
      pricingType: 'quote',
      basePrice: '0',
      currency,
      unit: 'per project',
      estimatedDurationText: '',
      durationMinutes: '',
      serviceArea: profileForm.serviceAreas || provider?.city || '',
      pricingNotes: '',
      isAvailable: true,
      instantBooking: false,
      imageUrl: '',
      imagekitFileId: '',
      imagekitFilePath: ''
    });
    setIsServiceModalOpen(true);
  };

  const openEditService = (svc: ServiceListing) => {
    setEditingService(svc);
    setSessionServiceUploadedIds([]);
    setServiceForm({
      title: svc.title || '',
      subcategory: svc.subcategory || 'custom_furniture',
      description: svc.description || '',
      pricingType: svc.priceType || 'quote',
      basePrice: String(svc.basePrice ?? svc.price ?? 0),
      currency: svc.currency || currency,
      unit: svc.unit || 'per project',
      estimatedDurationText: svc.estimatedDurationText || '',
      durationMinutes: svc.durationMinutes != null ? String(svc.durationMinutes) : '',
      serviceArea: svc.serviceAreaText || svc.service_area || profileForm.serviceAreas || '',
      pricingNotes: svc.pricingNotes || '',
      isAvailable: svc.isAvailable !== false,
      instantBooking: Boolean(svc.instantBooking),
      imageUrl: svc.imageUrl || svc.image_url || '',
      imagekitFileId: svc.imagekitFileId || svc.imagekit_file_id || '',
      imagekitFilePath: svc.imagekitFilePath || svc.imagekit_file_path || ''
    });
    setIsServiceModalOpen(true);
  };

  const closeServiceModal = async () => {
    // Cleanup unsaved session uploads so no orphan images remain in ImageKit
    for (const fid of sessionServiceUploadedIds) {
      if (fid && fid !== editingService?.imagekitFileId) {
        await ImageKitService.deleteImage(fid, { providerId: provider?.id }).catch(() => {});
      }
    }
    setSessionServiceUploadedIds([]);
    setIsServiceModalOpen(false);
    setEditingService(null);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceForm.title.trim()) {
      toast.warning('Please enter a service title.', { title: 'Missing Title' });
      return;
    }
    const numericPrice = Number(serviceForm.basePrice || 0);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      toast.warning('Price must be 0 or greater.', { title: 'Invalid Price' });
      return;
    }

    setIsSavingService(true);
    const payload = {
      providerId: provider?.id,
      title: serviceForm.title.trim(),
      subcategory: serviceForm.subcategory,
      description: serviceForm.description.trim(),
      pricingType: serviceForm.pricingType,
      basePrice: numericPrice,
      currency: serviceForm.currency,
      unit: serviceForm.unit.trim() || null,
      estimatedDurationText: serviceForm.estimatedDurationText.trim() || null,
      durationMinutes: serviceForm.durationMinutes ? Number(serviceForm.durationMinutes) : null,
      serviceArea: serviceForm.serviceArea.trim() || null,
      pricingNotes: serviceForm.pricingNotes.trim() || null,
      isAvailable: serviceForm.isAvailable,
      instantBooking: serviceForm.instantBooking,
      imageUrl: serviceForm.imageUrl || null,
      imagekitFileId: serviceForm.imagekitFileId || null,
      imagekitFilePath: serviceForm.imagekitFilePath || null
    };

    const res = editingService
      ? await CarpenterService.updateService(editingService.id, payload)
      : await CarpenterService.createService(payload);

    setIsSavingService(false);

    if (!res.success || !res.service) {
      toast.error(res.error || 'Could not save carpentry service.', { title: 'Save Failed' });
      return;
    }

    // Delete any intermediate uploads in the modal that were later replaced before clicking Save
    for (const fid of sessionServiceUploadedIds) {
      if (fid && fid !== serviceForm.imagekitFileId && fid !== editingService?.imagekitFileId) {
        await ImageKitService.deleteImage(fid, { providerId: provider?.id }).catch(() => {});
      }
    }
    setSessionServiceUploadedIds([]);
    setIsServiceModalOpen(false);
    setEditingService(null);
    toast.success(`"${res.service.title}" saved to your carpentry listings.`, {
      title: editingService ? 'Service Updated' : 'Service Published'
    });
    await loadPortal(true);
  };

  const handleToggleServiceAvailability = async (svc: ServiceListing) => {
    const nextVal = !(svc.isAvailable !== false);
    const res = await CarpenterService.updateService(svc.id, {
      providerId: provider?.id,
      isAvailable: nextVal
    });
    if (!res.success) {
      toast.error(res.error || 'Could not toggle service visibility.', { title: 'Update Failed' });
      return;
    }
    await loadPortal(true);
  };

  const handleDeleteService = (svc: ServiceListing) => {
    void confirmAction({
      title: 'Delete Carpentry Service?',
      itemName: svc.title,
      itemMeta: svc.priceType === 'quote' ? 'Custom Quote' : formatMoney(svc.basePrice, svc.currency),
      description: 'This removes the carpentry service listing from marketplace discovery. Linked portfolio items remain under your workshop profile.',
      confirmLabel: 'Delete Service',
      cancelLabel: 'Cancel',
      tone: 'danger',
      successTitle: 'Service Deleted',
      successMessage: `"${svc.title}" was removed.`,
      onConfirm: async () => {
        const res = await CarpenterService.deleteService(svc.id, provider?.id);
        if (!res.success) {
          return { success: false, error: res.error || 'Failed to delete service.' };
        }
        await loadPortal(true);
        return { success: true };
      }
    });
  };

  // ==============================================================
  // Portfolio Handlers
  // ==============================================================
  const openCreatePortfolio = () => {
    setEditingPortfolioItem(null);
    setSessionPortfolioUploadedIds([]);
    setPortfolioForm({
      title: '',
      description: '',
      serviceListingId: '',
      woodType: '',
      dimensions: '',
      completionDate: '',
      isPublished: true,
      imageUrl: '',
      imagekitFileId: '',
      imagekitFilePath: ''
    });
    setIsPortfolioModalOpen(true);
  };

  const openEditPortfolio = (item: CarpenterPortfolioItem) => {
    setEditingPortfolioItem(item);
    setSessionPortfolioUploadedIds([]);
    setPortfolioForm({
      title: item.title || '',
      description: item.description || '',
      serviceListingId: item.serviceListingId || '',
      woodType: item.woodType || '',
      dimensions: item.dimensions || '',
      completionDate: item.completionDate ? item.completionDate.slice(0, 10) : '',
      isPublished: item.isPublished !== false,
      imageUrl: item.imageUrl || '',
      imagekitFileId: item.imagekitFileId || '',
      imagekitFilePath: item.imagekitFilePath || ''
    });
    setIsPortfolioModalOpen(true);
  };

  const closePortfolioModal = async () => {
    for (const fid of sessionPortfolioUploadedIds) {
      if (fid && fid !== editingPortfolioItem?.imagekitFileId) {
        await ImageKitService.deleteImage(fid, { providerId: provider?.id }).catch(() => {});
      }
    }
    setSessionPortfolioUploadedIds([]);
    setIsPortfolioModalOpen(false);
    setEditingPortfolioItem(null);
  };

  const handleSavePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portfolioForm.title.trim()) {
      toast.warning('Please enter a title for the completed project.', { title: 'Missing Title' });
      return;
    }
    if (!portfolioForm.imageUrl.trim()) {
      toast.warning('Please upload a real photograph of your carpentry work.', { title: 'Photo Required' });
      return;
    }

    setIsSavingPortfolio(true);
    const payload = {
      providerId: provider?.id,
      title: portfolioForm.title.trim(),
      description: portfolioForm.description.trim(),
      serviceListingId: portfolioForm.serviceListingId || null,
      woodType: portfolioForm.woodType.trim() || null,
      dimensions: portfolioForm.dimensions.trim() || null,
      completionDate: portfolioForm.completionDate || null,
      isPublished: portfolioForm.isPublished,
      imageUrl: portfolioForm.imageUrl.trim(),
      imagekitFileId: portfolioForm.imagekitFileId || null,
      imagekitFilePath: portfolioForm.imagekitFilePath || null
    };

    const res = editingPortfolioItem
      ? await CarpenterService.updatePortfolioItem(editingPortfolioItem.id, payload)
      : await CarpenterService.createPortfolioItem(payload);

    setIsSavingPortfolio(false);

    if (!res.success || !res.item) {
      toast.error(res.error || 'Could not save portfolio project.', { title: 'Save Failed' });
      return;
    }

    for (const fid of sessionPortfolioUploadedIds) {
      if (fid && fid !== portfolioForm.imagekitFileId && fid !== editingPortfolioItem?.imagekitFileId) {
        await ImageKitService.deleteImage(fid, { providerId: provider?.id }).catch(() => {});
      }
    }
    setSessionPortfolioUploadedIds([]);
    setIsPortfolioModalOpen(false);
    setEditingPortfolioItem(null);
    toast.success(`"${res.item.title}" saved to your carpentry portfolio.`, {
      title: editingPortfolioItem ? 'Portfolio Updated' : 'Project Added'
    });
    await loadPortal(true);
  };

  const handleTogglePortfolioPublish = async (item: CarpenterPortfolioItem) => {
    const res = await CarpenterService.updatePortfolioItem(item.id, {
      providerId: provider?.id,
      isPublished: !(item.isPublished !== false)
    });
    if (!res.success) {
      toast.error(res.error || 'Could not change visibility.', { title: 'Update Failed' });
      return;
    }
    await loadPortal(true);
  };

  const handleDeletePortfolioItem = (item: CarpenterPortfolioItem) => {
    void confirmAction({
      title: 'Remove Portfolio Project?',
      itemName: item.title,
      itemMeta: item.woodType || item.serviceTitle || 'Workshop Portfolio',
      description: 'This permanently deletes the project entry and its uploaded photo.',
      confirmLabel: 'Remove Project',
      cancelLabel: 'Cancel',
      tone: 'danger',
      successTitle: 'Portfolio Project Removed',
      successMessage: `"${item.title}" was deleted.`,
      onConfirm: async () => {
        const res = await CarpenterService.deletePortfolioItem(item.id, provider?.id);
        if (!res.success) {
          return { success: false, error: res.error || 'Could not delete portfolio project.' };
        }
        await loadPortal(true);
        return { success: true };
      }
    });
  };

  // ==============================================================
  // Enquiries, Follow-up Messages, & Quotations Handlers
  // ==============================================================
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry || !messageDraft.trim()) return;
    setIsSendingMessage(true);
    const res = await CarpenterService.sendEnquiryMessage(selectedEnquiry.id, messageDraft.trim(), provider?.id);
    setIsSendingMessage(false);
    if (!res.success || !res.message) {
      toast.error(res.error || 'Could not send message.', { title: 'Send Failed' });
      return;
    }
    setMessageDraft('');
    toast.success('Customer will see your message on this service request.', { title: 'Question Sent' });
    await loadPortal(true);
  };

  const updateQuoteLineItem = (index: number, patch: Partial<CarpenterQuoteLineItem>) => {
    setQuoteForm((prev) => {
      const next = prev.lineItems.map((row, idx) => {
        if (idx !== index) return row;
        const merged = { ...row, ...patch };
        const qty = Number(merged.quantity) || 0;
        const unitPrice = Number(merged.unitPrice) || 0;
        merged.lineTotal = Number((qty * unitPrice).toFixed(2));
        return merged;
      });
      return { ...prev, lineItems: next };
    });
  };

  const addQuoteLineRow = () => {
    setQuoteForm((prev) => ({
      ...prev,
      lineItems: [...prev.lineItems, makeLineItem('material', '', 'unit')]
    }));
  };

  const removeQuoteLineRow = (index: number) => {
    setQuoteForm((prev) => ({
      ...prev,
      lineItems: prev.lineItems.filter((_, idx) => idx !== index)
    }));
  };

  const handleSaveOrSendQuote = async (action: 'save_draft' | 'send_to_customer') => {
    if (!selectedEnquiry) return;
    const validItems = quoteForm.lineItems.filter((li) => li.description.trim().length > 0);
    if (validItems.length === 0) {
      toast.warning('Add at least one timber, material, hardware, or labour line item with a description.', {
        title: 'Line Items Required'
      });
      return;
    }

    setIsSavingQuote(true);
    const res = await CarpenterService.saveOrSendQuote(selectedEnquiry.id, {
      providerId: provider?.id,
      quoteId: quoteForm.quoteId || undefined,
      action,
      title: quoteForm.title.trim() || `Carpentry Quotation — ${selectedEnquiry.customerName}`,
      dimensions: quoteForm.dimensions.trim() || null,
      materialsSummary: quoteForm.materialsSummary.trim() || null,
      estimatedDuration: quoteForm.estimatedDuration.trim() || null,
      validUntil: quoteForm.validUntil || null,
      quoteNotes: quoteForm.quoteNotes.trim() || null,
      isFinalPrice: quoteForm.isFinalPrice,
      currency,
      lineItems: validItems.map((li) => ({
        id: li.id,
        category: li.category,
        description: li.description.trim(),
        specification: li.specification?.trim() || '',
        quantity: Number(li.quantity) || 1,
        unit: li.unit?.trim() || 'unit',
        unitPrice: Number(li.unitPrice) || 0
      }))
    });
    setIsSavingQuote(false);

    if (!res.success || !res.quote) {
      toast.error(res.error || 'Could not save quotation.', { title: 'Quotation Error' });
      return;
    }

    toast.success(
      action === 'send_to_customer'
        ? `Quote ${res.quote.quoteNumber} (${formatMoney(res.quote.totalAmount, res.quote.currency)}) sent to customer. Awaiting customer acceptance.`
        : `Draft ${res.quote.quoteNumber} saved.`,
      { title: action === 'send_to_customer' ? 'Quotation Sent for Approval' : 'Draft Quotation Saved' }
    );
    await loadPortal(true);
  };

  // ==============================================================
  // Job Schedule & Status Update Handlers
  // ==============================================================
  const openEditJobSchedule = (job: CarpenterEnquiryJob) => {
    setEditingJobId(job.id);
    setJobScheduleForm({
      status: job.workflowStatus || 'requested',
      siteVisitDate: job.siteVisitDate ? job.siteVisitDate.slice(0, 10) : '',
      siteVisitTime: job.siteVisitTime || '',
      projectStartDate: job.projectStartDate ? job.projectStartDate.slice(0, 10) : '',
      projectEndDate: job.projectEndDate ? job.projectEndDate.slice(0, 10) : '',
      providerNotes: job.providerNotes || ''
    });
  };

  const isJobAwaitingQuoteAcceptance = (job: CarpenterEnquiryJob) => {
    const isQuoteFlow =
      String(job.bookingType || '').toLowerCase() === 'quote_request' || Boolean(job.quote);
    if (!isQuoteFlow) return false;
    return job.quote?.status !== 'accepted';
  };

  const handleSaveJobSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJobId) return;
    setIsSavingJob(true);
    const res = await CarpenterService.updateJobStatusAndSchedule(editingJobId, {
      providerId: provider?.id,
      status: jobScheduleForm.status,
      siteVisitDate: jobScheduleForm.siteVisitDate || null,
      siteVisitTime: jobScheduleForm.siteVisitTime.trim() || null,
      projectStartDate: jobScheduleForm.projectStartDate || null,
      projectEndDate: jobScheduleForm.projectEndDate || null,
      providerNotes: jobScheduleForm.providerNotes.trim() || null
    });
    setIsSavingJob(false);

    if (!res.success) {
      toast.error(res.error || 'Could not update booking schedule or status.', {
        title: res.errorType === 'approval_required' ? 'Customer Approval Required' : 'Update Failed'
      });
      return;
    }

    setEditingJobId(null);
    toast.success('Schedule and workflow status saved.', { title: 'Job Updated' });
    await loadPortal(true);
  };

  // ==============================================================
  // Profile & Availability Handlers
  // ==============================================================
  const handleToggleSkill = (skill: string) => {
    setProfileForm((prev) => {
      const exists = prev.skills.includes(skill);
      return {
        ...prev,
        skills: exists ? prev.skills.filter((s) => s !== skill) : [...prev.skills, skill]
      };
    });
  };

  const handleAddCustomSkill = () => {
    const clean = customSkillInput.trim();
    if (!clean) return;
    if (!profileForm.skills.includes(clean)) {
      setProfileForm((prev) => ({ ...prev, skills: [...prev.skills, clean] }));
    }
    setCustomSkillInput('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    const res = await CarpenterService.updateProfile({
      providerId: provider?.id,
      businessName: profileForm.businessName.trim(),
      phone: profileForm.phone.trim(),
      city: profileForm.city.trim(),
      address: profileForm.address.trim(),
      formattedAddress: profileForm.address.trim(),
      latitude: profileForm.latitude,
      longitude: profileForm.longitude,
      serviceRadiusKm: Number(profileForm.serviceRadiusKm) || 25,
      workingHours: profileForm.workingHours.trim(),
      operatingHours: profileForm.workingHours.trim(),
      serviceAreas: profileForm.serviceAreas.trim(),
      woodSpecialties: profileForm.woodSpecialties.trim(),
      skills: profileForm.skills,
      contactPreference: profileForm.contactPreference,
      siteInspectionFee: profileForm.siteInspectionFee !== '' ? Number(profileForm.siteInspectionFee) : null,
      teamSize: Math.max(1, Number(profileForm.teamSize) || 1),
      professionalRegistrationNo: profileForm.professionalRegistrationNo.trim(),
      warrantyOffered: profileForm.warrantyOffered.trim(),
      portfolioNotes: profileForm.portfolioNotes.trim(),
      qualifications: profileForm.qualifications.trim(),
      description: profileForm.description.trim(),
      nativeCurrency: profileForm.nativeCurrency,
      siteVisitAvailable: profileForm.siteVisitAvailable,
      customQuotesEnabled: profileForm.customQuotesEnabled,
      isOnline: profileForm.isOnline
    });
    setIsSavingProfile(false);

    if (!res.success) {
      toast.error(res.error || 'Could not update workshop profile.', { title: 'Save Failed' });
      return;
    }
    if (res.provider) setProvider(res.provider);
    if (res.tradeDetails) setTradeDetails(res.tradeDetails);
    toast.success('Your carpentry profile and availability settings were updated.', {
      title: 'Workshop Profile Saved'
    });
    await loadPortal(true);
  };

  // Filtered lists
  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    if (!q) return services;
    return services.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        String(s.description || '').toLowerCase().includes(q) ||
        String(s.subcategory || '').toLowerCase().includes(q)
    );
  }, [services, serviceSearch]);

  const filteredPortfolio = useMemo(() => {
    if (portfolioServiceFilter === 'all') return portfolio;
    if (portfolioServiceFilter === 'general') return portfolio.filter((p) => !p.serviceListingId);
    return portfolio.filter((p) => p.serviceListingId === portfolioServiceFilter);
  }, [portfolio, portfolioServiceFilter]);

  const filteredEnquiries = useMemo(() => {
    const q = enquirySearch.trim().toLowerCase();
    return enquiries.filter((item) => {
      if (enquiryFilter !== 'all' && item.workflowStatus !== enquiryFilter) return false;
      if (!q) return true;
      return (
        item.customerName.toLowerCase().includes(q) ||
        String(item.serviceTitle || '').toLowerCase().includes(q) ||
        String(item.notes || '').toLowerCase().includes(q) ||
        String(item.address || '').toLowerCase().includes(q)
      );
    });
  }, [enquiries, enquiryFilter, enquirySearch]);

  const filteredJobs = useMemo(() => {
    if (jobStatusFilter === 'all') return enquiries;
    return enquiries.filter((j) => j.workflowStatus === jobStatusFilter);
  }, [enquiries, jobStatusFilter]);

  const upcomingVisitJobs = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return enquiries.filter(
      (e) =>
        !['completed', 'cancelled'].includes(e.workflowStatus) &&
        ((e.siteVisitDate && e.siteVisitDate.slice(0, 10) >= today) ||
          ['scheduled', 'in_progress', 'accepted'].includes(e.workflowStatus))
    );
  }, [enquiries]);

  // Guard unapproved non-master users just in case
  if (!currentUser) return null;

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto my-8 findora-glass rounded-3xl p-12 text-center space-y-3 text-[#31372B]">
        <Loader2 className="w-7 h-7 animate-spin text-[#F95C4B] mx-auto" />
        <h2 className="text-base font-bold font-editorial">Loading Carpentry &amp; Woodwork Console</h2>
        <p className="text-xs text-[#5C6355]">Fetching your workshop services, portfolio, enquiries, and quotations...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto my-4 sm:my-6 space-y-5 text-[#31372B] animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="findora-glass rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#C93B2B]">
            <Hammer className="w-4 h-4 shrink-0 text-[#F95C4B]" />
            <span>Carpentry &amp; Woodwork Console</span>
            <span className="text-[#31372B]/25" aria-hidden="true">·</span>
            <span className="text-emerald-700 font-semibold">Approved Specialist</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold font-editorial text-[#31372B] truncate">
            {provider?.businessName || provider?.name || currentUser.name || 'Carpentry Workshop'}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5C6355]">
            <span>{provider?.city || 'Local Workshop'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{provider?.serviceRadiusKm || 25} km service radius</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{currency}</span>
            {tradeDetails?.workingHours && (
              <>
                <span aria-hidden="true">·</span>
                <span>{tradeDetails.workingHours}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleToggleOnline()}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              provider?.isOnline !== false
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 hover:bg-emerald-500/15'
                : 'bg-[#FAF7EE]/65 border-[#31372B]/12 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{provider?.isOnline !== false ? 'Accepting Enquiries' : 'Paused / Offline'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadPortal(true)}
            className="glass-btn-secondary min-h-[40px] px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#F95C4B]" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="glass-btn-secondary min-h-[40px] px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Marketplace
          </button>

          <button
            type="button"
            onClick={signOut}
            className="min-h-[40px] px-3.5 py-2 border border-[#31372B]/12 bg-[#FAF7EE]/70 hover:bg-red-50/80 hover:text-red-700 hover:border-red-300 text-[#5C6355] rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* Primary Section Tabs */}
      <div className="findora-glass rounded-2xl px-2 flex overflow-x-auto no-scrollbar text-xs font-semibold">
        {[
          { id: 'overview' as const, label: 'Overview', icon: LayoutDashboard },
          { id: 'services' as const, label: `Service Listings (${services.length})`, icon: Wrench },
          { id: 'portfolio' as const, label: `Project Portfolio (${portfolio.length})`, icon: Images },
          {
            id: 'enquiries' as const,
            label: `Enquiries & Quotes (${enquiries.length})`,
            icon: FileSpreadsheet
          },
          { id: 'jobs' as const, label: 'Bookings & Job Tracking', icon: CalendarClock },
          { id: 'feedback' as const, label: `Customer Feedback (${metrics.reviewCount})`, icon: Star },
          { id: 'profile' as const, label: 'Profile & Availability', icon: SlidersHorizontal }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[46px] px-3.5 py-3 border-b-2 whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#F95C4B] text-[#C93B2B] font-bold'
                  : 'border-transparent text-[#5C6355] hover:text-[#31372B]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {!provider ? (
        <SectionLoadError
          title="Workshop Data Unavailable"
          message={loadError || FRIENDLY_LISTINGS_ERROR}
          onRetry={() => void loadPortal(false)}
          isRetrying={isLoading}
        />
      ) : (
        <>
          {/* ============================================================== */}
          {/* TAB 1: OVERVIEW                                                */}
          {/* ============================================================== */}
          {activeTab === 'overview' && (
        <div className="space-y-5">
          {(sectionErrors.provider || sectionErrors.details) && (
            <div
              role="alert"
              className="glass-surface border border-amber-500/30 bg-amber-50/75 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Some workshop profile details are temporarily unavailable.</span>{' '}
                  <span className="text-amber-800">{sectionErrors.provider || sectionErrors.details}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadPortal(true)}
                className="glass-btn-secondary px-3 py-1 text-[11px] font-semibold text-amber-900 shrink-0 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* KPI Metrics Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <div className="glass-surface rounded-2xl p-4 space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355] block">New Enquiries</span>
              <div className="text-2xl font-bold font-editorial font-mono tabular-nums text-[#31372B]">
                {sectionErrors.enquiries ? '—' : metrics.newEnquiries}
              </div>
              <span className={`text-[11px] ${sectionErrors.enquiries ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {sectionErrors.enquiries ? 'Unavailable' : 'Awaiting quote or reply'}
              </span>
            </div>

            <div className="glass-surface rounded-2xl p-4 space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355] block">Pending Quotations</span>
              <div className="text-2xl font-bold font-editorial font-mono tabular-nums text-[#31372B]">
                {sectionErrors.quotes || sectionErrors.enquiries ? '—' : metrics.pendingQuotations}
              </div>
              <span className={`text-[11px] ${(sectionErrors.quotes || sectionErrors.enquiries) ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {(sectionErrors.quotes || sectionErrors.enquiries) ? 'Unavailable' : 'Sent for customer approval'}
              </span>
            </div>

            <div className="glass-surface rounded-2xl p-4 space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355] block">Confirmed Projects</span>
              <div className="text-2xl font-bold font-editorial font-mono tabular-nums text-[#31372B]">
                {sectionErrors.enquiries ? '—' : metrics.confirmedProjects}
              </div>
              <span className={`text-[11px] ${sectionErrors.enquiries ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {sectionErrors.enquiries ? 'Unavailable' : 'Accepted & scheduled'}
              </span>
            </div>

            <div className="glass-surface rounded-2xl p-4 space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355] block">Upcoming Visits</span>
              <div className="text-2xl font-bold font-editorial font-mono tabular-nums text-[#31372B]">
                {sectionErrors.enquiries ? '—' : metrics.upcomingVisits}
              </div>
              <span className={`text-[11px] ${sectionErrors.enquiries ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {sectionErrors.enquiries ? 'Unavailable' : 'Site measurements'}
              </span>
            </div>

            <div className="glass-surface rounded-2xl p-4 space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355] block">Work in Progress</span>
              <div className="text-2xl font-bold font-editorial font-mono tabular-nums text-[#31372B]">
                {sectionErrors.enquiries ? '—' : metrics.workInProgress}
              </div>
              <span className={`text-[11px] ${sectionErrors.enquiries ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {sectionErrors.enquiries ? 'Unavailable' : `${metrics.completedJobs} completed`}
              </span>
            </div>

            <div className="glass-surface rounded-2xl p-4 space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355] block">Customer Rating</span>
              <div className="text-2xl font-bold font-editorial font-mono tabular-nums text-[#31372B]">
                {sectionErrors.feedback ? '—' : metrics.averageRating != null ? metrics.averageRating.toFixed(1) : '—'}
              </div>
              <span className={`text-[11px] tabular-nums ${sectionErrors.feedback ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {sectionErrors.feedback ? 'Unavailable' : `${metrics.reviewCount} ${metrics.reviewCount === 1 ? 'review' : 'reviews'}`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Active Enquiries Awaiting Action */}
            <div className="findora-glass rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#31372B]/10 pb-3">
                <div>
                  <h2 className="text-sm font-bold font-editorial text-[#31372B]">Recent Enquiries &amp; Quotations</h2>
                  <p className="text-xs text-[#5C6355]">Review customer measurements, send questions, or issue itemized quotes.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('enquiries')}
                  className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Open Workbench &rarr;
                </button>
              </div>

              {sectionErrors.enquiries && enquiries.length === 0 ? (
                <SectionLoadError
                  compact
                  title="Enquiries Unavailable"
                  message={sectionErrors.enquiries}
                  onRetry={() => void loadPortal(true)}
                />
              ) : enquiries.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#5C6355] space-y-2.5">
                  <p>No carpentry enquiries or quote requests have arrived yet.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('services')}
                    className="glass-btn-secondary min-h-[38px] px-4 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Manage Carpentry Services
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#31372B]/10">
                  {enquiries.slice(0, 5).map((item) => {
                    const badge = JOB_STATUS_BADGE_MAP[item.workflowStatus] || JOB_STATUS_BADGE_MAP.requested;
                    return (
                      <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-bold text-[#31372B] truncate">
                            {item.customerName}
                            {item.serviceTitle ? ` · ${item.serviceTitle}` : ''}
                          </div>
                          <div className="text-[11px] text-[#5C6355] flex flex-wrap items-center gap-x-2">
                            <span className="font-mono tabular-nums">{new Date(item.createdAt).toLocaleDateString()}</span>
                            {item.dimensions && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.dimensions}</span>
                              </>
                            )}
                            {item.quote && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-[#31372B]">
                                  {formatMoney(item.quote.totalAmount, item.quote.currency)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className={`text-[11px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEnquiryId(item.id);
                              setActiveTab('enquiries');
                            }}
                            className="glass-btn-secondary min-h-[34px] px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Upcoming Site Visits & Confirmed Work */}
            <div className="findora-glass rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#31372B]/10 pb-3">
                <div>
                  <h2 className="text-sm font-bold font-editorial text-[#31372B]">Upcoming Site Visits &amp; Work Pipeline</h2>
                  <p className="text-xs text-[#5C6355]">Scheduled measurements, approved builds, and active jobs.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('jobs')}
                  className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Job Tracker &rarr;
                </button>
              </div>

              {(sectionErrors.jobs || sectionErrors.enquiries) && enquiries.length === 0 ? (
                <SectionLoadError
                  compact
                  title="Site Visits Unavailable"
                  message={sectionErrors.jobs || sectionErrors.enquiries}
                  onRetry={() => void loadPortal(true)}
                />
              ) : upcomingVisitJobs.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#5C6355]">
                  No site visits or confirmed carpentry projects scheduled right now.
                </div>
              ) : (
                <div className="divide-y divide-[#31372B]/10">
                  {upcomingVisitJobs.slice(0, 5).map((job) => {
                    const badge = JOB_STATUS_BADGE_MAP[job.workflowStatus] || JOB_STATUS_BADGE_MAP.requested;
                    return (
                      <div key={job.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-bold text-[#31372B] truncate">
                            {job.customerName}
                            {job.address ? ` · ${job.address}` : ''}
                          </div>
                          <div className="text-[11px] text-[#5C6355] flex flex-wrap items-center gap-x-2 font-mono tabular-nums">
                            {job.siteVisitDate && (
                              <span>
                                Visit: {job.siteVisitDate.slice(0, 10)}
                                {job.siteVisitTime ? ` ${job.siteVisitTime}` : ''}
                              </span>
                            )}
                            {job.projectStartDate && (
                              <>
                                {job.siteVisitDate && <span aria-hidden="true">·</span>}
                                <span>Start: {job.projectStartDate.slice(0, 10)}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <span className={`text-[11px] font-semibold shrink-0 ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Genuine Feedback Preview (if any reviews exist) */}
          {reviews.length > 0 && (
            <div className="findora-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold font-editorial text-[#31372B]">Latest Customer Reviews</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('feedback')}
                  className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  View All ({reviews.length}) &rarr;
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {reviews.slice(0, 2).map((rev) => (
                  <div key={rev.id} className="glass-surface p-3.5 rounded-xl space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#31372B]">{rev.reviewerName}</span>
                      <span className="font-mono font-bold text-[#C93B2B] tabular-nums">{rev.rating.toFixed(1)} ★</span>
                    </div>
                    <p className="text-[#5C6355] line-clamp-2">{rev.comment}</p>
                    <div className="text-[11px] text-[#5C6355]">{rev.listingTitle}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: SERVICE LISTINGS                                        */}
      {/* ============================================================== */}
      {activeTab === 'services' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={serviceSearch}
                onChange={(e) => setServiceSearch(e.target.value)}
                placeholder="Search cabinetry, doors, timber restoration..."
                className="glass-input w-full min-h-[40px] pl-9 pr-3 py-2 text-xs text-[#31372B] placeholder-[#5C6355]"
              />
            </div>

            <button
              type="button"
              onClick={openCreateService}
              className="findora-btn-coral min-h-[42px] px-4 py-2 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Carpentry Service</span>
            </button>
          </div>

          {sectionErrors.services && services.length === 0 ? (
            <SectionLoadError
              title="Unable to Load Carpentry Services"
              message={sectionErrors.services}
              onRetry={() => void loadPortal(true)}
            />
          ) : filteredServices.length === 0 ? (
            <div className="findora-glass border border-dashed border-[#31372B]/20 rounded-2xl p-10 text-center space-y-3">
              <Hammer className="w-8 h-8 text-[#5C6355] mx-auto opacity-50" />
              <h3 className="text-sm font-bold font-editorial text-[#31372B]">
                {services.length === 0 ? 'No carpentry services published yet' : 'No matching carpentry services'}
              </h3>
              <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                Add bespoke services like custom furniture, kitchen cabinetry, doors &amp; windows, timber restoration, or fitting &amp; repairs with clear pricing and estimated duration.
              </p>
              {services.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateService}
                  className="findora-btn-coral min-h-[40px] px-4 py-2 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Carpentry Service</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredServices.map((svc) => {
                const subLabel =
                  CARPENTRY_SUBCATEGORIES.find((c) => c.value === svc.subcategory)?.label ||
                  String(svc.subcategory || 'Carpentry').replace(/_/g, ' ');
                const priceDisplay =
                  svc.priceType === 'quote'
                    ? svc.basePrice > 0
                      ? `From ${formatMoney(svc.basePrice, svc.currency)} (Quote)`
                      : 'Custom Quote Required'
                    : `${formatMoney(svc.basePrice, svc.currency)}${svc.priceType === 'hourly' ? ' / hr' : ''}`;

                return (
                  <div
                    key={svc.id}
                    className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-16/10 bg-gradient-to-br from-[#FAF7EE] via-[#E8DEC8]/70 to-[#F95C4B]/15 border-b border-[#31372B]/10 relative overflow-hidden">
                        {svc.imageUrl ? (
                          <img
                            src={svc.imageUrl}
                            alt={svc.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#5C6355]">
                            <ImageIcon className="w-6 h-6 opacity-50" />
                            <span className="text-[11px]">{subLabel}</span>
                          </div>
                        )}
                      </div>

                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-[11px] font-semibold text-[#C93B2B] uppercase tracking-wider">
                            {subLabel}
                          </div>
                          <span
                            className={`text-[11px] font-semibold ${
                              svc.isAvailable !== false ? 'text-emerald-700' : 'text-[#5C6355]'
                            }`}
                          >
                            {svc.isAvailable !== false ? 'Active' : 'Hidden'}
                          </span>
                        </div>

                        <h3 className="text-sm font-bold font-editorial text-[#31372B] leading-snug">{svc.title}</h3>

                        <p className="text-xs text-[#5C6355] line-clamp-2 leading-relaxed">
                          {svc.description || 'No description added.'}
                        </p>

                        <div className="pt-1 text-xs font-bold font-mono tabular-nums text-[#31372B]">
                          {priceDisplay}
                        </div>

                        <div className="text-[11px] text-[#5C6355] flex flex-wrap items-center gap-x-1.5">
                          <span>
                            {svc.estimatedDurationText ||
                              (svc.durationMinutes ? `${svc.durationMinutes} mins` : 'Duration on inspection')}
                          </span>
                          {(svc.serviceAreaText || svc.service_area) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{svc.serviceAreaText || svc.service_area}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="px-4 py-3 border-t border-[#31372B]/10 bg-[#FAF7EE]/40 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => void handleToggleServiceAvailability(svc)}
                        className="text-[11px] font-semibold text-[#5C6355] hover:text-[#31372B] cursor-pointer"
                      >
                        {svc.isAvailable !== false ? 'Pause Listing' : 'Publish Listing'}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditService(svc)}
                          className="glass-btn-secondary min-h-[34px] px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteService(svc)}
                          className="min-h-[34px] px-2.5 py-1 border border-[#31372B]/12 bg-[#FAF7EE]/70 hover:bg-red-50 hover:border-red-300 text-[#5C6355] hover:text-red-700 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                          aria-label={`Delete ${svc.title}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: PROJECT PORTFOLIO                                       */}
      {/* ============================================================== */}
      {activeTab === 'portfolio' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <label htmlFor="portfolio-svc-filter" className="text-xs font-semibold text-[#5C6355]">
                Filter by Association:
              </label>
              <select
                id="portfolio-svc-filter"
                value={portfolioServiceFilter}
                onChange={(e) => setPortfolioServiceFilter(e.target.value)}
                className="glass-input min-h-[40px] px-3 py-1.5 text-xs text-[#31372B]"
              >
                <option value="all">All Portfolio Work ({portfolio.length})</option>
                <option value="general">General Workshop Profile</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={openCreatePortfolio}
              className="findora-btn-coral min-h-[42px] px-4 py-2 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Upload Portfolio Project</span>
            </button>
          </div>

          {sectionErrors.portfolio && portfolio.length === 0 ? (
            <SectionLoadError
              title="Unable to Load Portfolio Projects"
              message={sectionErrors.portfolio}
              onRetry={() => void loadPortal(true)}
            />
          ) : filteredPortfolio.length === 0 ? (
            <div className="findora-glass border border-dashed border-[#31372B]/20 rounded-2xl p-10 text-center space-y-3">
              <Images className="w-8 h-8 text-[#5C6355] mx-auto opacity-50" />
              <h3 className="text-sm font-bold font-editorial text-[#31372B]">No completed project photos uploaded yet</h3>
              <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                Showcase real photographs of completed cabinetry, doors, bespoke tables, or timber restoration work, with timber species, dimensions, and service links.
              </p>
              <button
                type="button"
                onClick={openCreatePortfolio}
                className="findora-btn-coral min-h-[40px] px-4 py-2 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Portfolio Photo</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPortfolio.map((item) => (
                <div
                  key={item.id}
                  className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-4/3 bg-gradient-to-br from-[#FAF7EE] via-[#E8DEC8]/70 to-[#F95C4B]/15 border-b border-[#31372B]/10 overflow-hidden">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#C93B2B] truncate">
                          {item.serviceTitle || 'Workshop Profile'}
                        </span>
                        <span className={item.isPublished ? 'text-emerald-700 font-semibold' : 'text-[#5C6355]'}>
                          {item.isPublished ? 'Published' : 'Hidden'}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold font-editorial text-[#31372B] leading-snug">{item.title}</h3>

                      {item.description && (
                        <p className="text-xs text-[#5C6355] line-clamp-2 leading-relaxed">{item.description}</p>
                      )}

                      <div className="text-[11px] text-[#5C6355] flex flex-wrap items-center gap-x-1.5">
                        {item.woodType && <span>Timber: {item.woodType}</span>}
                        {item.dimensions && (
                          <>
                            {item.woodType && <span aria-hidden="true">·</span>}
                            <span>Size: {item.dimensions}</span>
                          </>
                        )}
                        {item.completionDate && (
                          <>
                            {(item.woodType || item.dimensions) && <span aria-hidden="true">·</span>}
                            <span className="font-mono tabular-nums">{item.completionDate.slice(0, 10)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 border-t border-[#31372B]/10 bg-[#FAF7EE]/40 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleTogglePortfolioPublish(item)}
                      className="text-[11px] font-semibold text-[#5C6355] hover:text-[#31372B] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {item.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{item.isPublished ? 'Hide' : 'Publish'}</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditPortfolio(item)}
                        className="glass-btn-secondary min-h-[34px] px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePortfolioItem(item)}
                        className="min-h-[34px] px-2.5 py-1 border border-[#31372B]/12 bg-[#FAF7EE]/70 hover:bg-red-50 hover:border-red-300 text-[#5C6355] hover:text-red-700 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        aria-label={`Remove ${item.title}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: ENQUIRIES, FOLLOW-UP MESSAGES & ITEMIZED QUOTATIONS     */}
      {/* ============================================================== */}
      {activeTab === 'enquiries' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Rail: Enquiry List */}
          <div className="lg:col-span-4 findora-glass rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#31372B]/10 space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={enquirySearch}
                  onChange={(e) => setEnquirySearch(e.target.value)}
                  placeholder="Search customer or job..."
                  className="glass-input w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs text-[#31372B]"
                />
              </div>

              <select
                value={enquiryFilter}
                onChange={(e) => setEnquiryFilter(e.target.value)}
                aria-label="Filter enquiries by status"
                className="glass-input w-full min-h-[38px] px-3 py-1.5 text-xs text-[#31372B]"
              >
                <option value="all">All Statuses ({enquiries.length})</option>
                {JOB_WORKFLOW_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {sectionErrors.enquiries && enquiries.length === 0 ? (
              <div className="p-4">
                <SectionLoadError
                  compact
                  title="Enquiries Unavailable"
                  message={sectionErrors.enquiries}
                  onRetry={() => void loadPortal(true)}
                />
              </div>
            ) : filteredEnquiries.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5C6355]">
                No customer enquiries match this filter.
              </div>
            ) : (
              <div className="divide-y divide-[#31372B]/10 max-h-[680px] overflow-y-auto">
                {filteredEnquiries.map((enq) => {
                  const isSelected = enq.id === selectedEnquiry?.id;
                  const badge = JOB_STATUS_BADGE_MAP[enq.workflowStatus] || JOB_STATUS_BADGE_MAP.requested;
                  return (
                    <button
                      key={enq.id}
                      type="button"
                      onClick={() => setSelectedEnquiryId(enq.id)}
                      className={`w-full text-left p-4 space-y-1.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#E8DEC8]/55 border-l-2 border-l-[#F95C4B]' : 'hover:bg-[#FAF7EE]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#31372B] truncate">{enq.customerName}</span>
                        <span className={`text-[11px] font-semibold shrink-0 ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-[#C93B2B] truncate">
                        {enq.serviceTitle || 'Custom Woodwork Enquiry'}
                      </div>
                      <div className="text-[11px] text-[#5C6355] flex items-center justify-between gap-2">
                        <span className="truncate">{enq.address || enq.customerPhone || 'Location on file'}</span>
                        <span className="shrink-0 font-mono tabular-nums">{new Date(enq.createdAt).toLocaleDateString()}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Workspace: Selected Enquiry Details, Messages, & Quotation Builder */}
          <div className="lg:col-span-8 space-y-5">
            {!selectedEnquiry ? (
              <div className="findora-glass rounded-2xl p-10 text-center space-y-2">
                <FileSpreadsheet className="w-8 h-8 text-[#5C6355] mx-auto opacity-50" />
                <h3 className="text-sm font-bold font-editorial text-[#31372B]">Select an enquiry to prepare a quotation</h3>
                <p className="text-xs text-[#5C6355]">
                  Ask follow-up questions about timber, finishes, or site access, then send an itemized quotation for customer approval.
                </p>
              </div>
            ) : (
              <>
                {/* Customer Enquiry Summary */}
                <div className="findora-glass rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#31372B]/10 pb-3">
                    <div>
                      <div className="text-[11px] font-mono text-[#5C6355]">
                        #{selectedEnquiry.id.slice(0, 8).toUpperCase()} · {new Date(selectedEnquiry.createdAt).toLocaleString()}
                      </div>
                      <h2 className="text-base font-bold font-editorial text-[#31372B] mt-0.5">
                        {selectedEnquiry.customerName} — {selectedEnquiry.serviceTitle || 'Carpentry Enquiry'}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`text-xs font-semibold ${
                          (JOB_STATUS_BADGE_MAP[selectedEnquiry.workflowStatus] || JOB_STATUS_BADGE_MAP.requested).cls
                        }`}
                      >
                        {(JOB_STATUS_BADGE_MAP[selectedEnquiry.workflowStatus] || JOB_STATUS_BADGE_MAP.requested).label}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          openEditJobSchedule(selectedEnquiry);
                          setActiveTab('jobs');
                        }}
                        className="glass-btn-secondary min-h-[34px] px-3 py-1 text-xs font-semibold cursor-pointer"
                      >
                        Schedule &amp; Status
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    {selectedEnquiry.customerPhone && (
                      <div className="glass-surface p-3 rounded-xl">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[#5C6355] block">
                          Phone
                        </span>
                        <span className="font-semibold font-mono tabular-nums text-[#31372B] flex items-center gap-1.5 mt-0.5">
                          <Phone className="w-3.5 h-3.5 text-[#F95C4B]" />
                          {selectedEnquiry.customerPhone}
                        </span>
                      </div>
                    )}

                    {selectedEnquiry.address && (
                      <div className="glass-surface p-3 rounded-xl">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[#5C6355] block">
                          Site Location
                        </span>
                        <span className="font-semibold text-[#31372B] flex items-center gap-1.5 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-[#F95C4B] shrink-0" />
                          <span className="truncate">{selectedEnquiry.address}</span>
                        </span>
                      </div>
                    )}

                    {selectedEnquiry.dimensions && (
                      <div className="glass-surface p-3 rounded-xl">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[#5C6355] block">
                          Requested Dimensions
                        </span>
                        <span className="font-semibold text-[#31372B] flex items-center gap-1.5 mt-0.5">
                          <Ruler className="w-3.5 h-3.5 text-[#F95C4B]" />
                          {selectedEnquiry.dimensions}
                        </span>
                      </div>
                    )}

                    {selectedEnquiry.materialsPreference && (
                      <div className="glass-surface p-3 rounded-xl">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[#5C6355] block">
                          Timber / Finish Preference
                        </span>
                        <span className="font-semibold text-[#31372B] mt-0.5 block">
                          {selectedEnquiry.materialsPreference}
                        </span>
                      </div>
                    )}

                    {selectedEnquiry.siteVisitDate && (
                      <div className="glass-surface p-3 rounded-xl">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[#5C6355] block">
                          Requested Visit Date
                        </span>
                        <span className="font-semibold text-[#31372B] mt-0.5 block font-mono tabular-nums">
                          {selectedEnquiry.siteVisitDate.slice(0, 10)}
                        </span>
                      </div>
                    )}

                    {selectedEnquiry.estimatedBudget != null && (
                      <div className="glass-surface p-3 rounded-xl">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[#5C6355] block">
                          Customer Budget Note
                        </span>
                        <span className="font-bold font-mono tabular-nums text-[#31372B] mt-0.5 block">
                          {formatMoney(selectedEnquiry.estimatedBudget, selectedEnquiry.currency)}
                        </span>
                      </div>
                    )}
                  </div>

                  {selectedEnquiry.notes && (
                    <div className="glass-surface p-3.5 rounded-xl text-xs space-y-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5C6355] block">
                        Customer Scope Notes
                      </span>
                      <p className="text-[#31372B] whitespace-pre-line leading-relaxed">{selectedEnquiry.notes}</p>
                    </div>
                  )}
                </div>

                {/* Follow-up Questions Thread */}
                <div className="findora-glass rounded-2xl p-5 space-y-4">
                  <div className="flex items-center gap-2 border-b border-[#31372B]/10 pb-2.5">
                    <MessageSquare className="w-4 h-4 text-[#F95C4B]" />
                    <h3 className="text-sm font-bold font-editorial text-[#31372B]">Follow-up Questions &amp; Clarifications</h3>
                  </div>

                  {selectedEnquiry.messages.length === 0 ? (
                    <p className="text-xs text-[#5C6355]">
                      No follow-up messages yet. Ask the customer about exact dimensions, timber preference, or site visit access before preparing your quote.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                      {selectedEnquiry.messages.map((msg) => {
                        const isMine = msg.senderRole === 'carpenter';
                        return (
                          <div
                            key={msg.id}
                            className={`p-3 rounded-xl border text-xs space-y-1 ${
                              isMine
                                ? 'bg-[#E8DEC8]/55 border-[#31372B]/15 ml-6'
                                : 'glass-surface border-[#31372B]/10 mr-6'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-[#31372B]">
                                {msg.senderName} ({isMine ? 'Workshop' : 'Customer'})
                              </span>
                              <span className="text-[#5C6355] font-mono tabular-nums">
                                {new Date(msg.createdAt).toLocaleString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                            </div>
                            <p className="text-[#31372B] whitespace-pre-line">{msg.message}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <form onSubmit={handleSendMessage} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={messageDraft}
                      onChange={(e) => setMessageDraft(e.target.value)}
                      placeholder="Ask the customer a follow-up question (measurements, wood finish, timing)..."
                      className="glass-input flex-1 min-h-[40px] px-3 py-2 text-xs text-[#31372B]"
                    />
                    <button
                      type="submit"
                      disabled={isSendingMessage || !messageDraft.trim()}
                      className="findora-btn-obsidian min-h-[40px] px-4 py-2 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isSendingMessage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>Send Question</span>
                    </button>
                  </form>
                </div>

                {/* Itemized Quotation & Materials / Pricing Builder */}
                <div className="findora-glass rounded-2xl p-5 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#31372B]/10 pb-3">
                    <div>
                      <h3 className="text-sm font-bold font-editorial text-[#31372B]">
                        Itemized Quotation, Materials &amp; Labour Breakdown
                      </h3>
                      <p className="text-xs text-[#5C6355]">
                        Clearly separate timber, hardware, finishes, and labour. Mark whether pricing is a preliminary estimate or a confirmed final quote.
                      </p>
                    </div>

                    {selectedEnquiry.quote && (
                      <div className="text-right text-xs">
                        <span className="font-mono font-bold text-[#31372B] block">
                          {selectedEnquiry.quote.quoteNumber}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            selectedEnquiry.quote.status === 'accepted'
                              ? 'text-emerald-700'
                              : selectedEnquiry.quote.status === 'declined'
                              ? 'text-red-700'
                              : 'text-[#C93B2B]'
                          }`}
                        >
                          Quote Status: {selectedEnquiry.quote.status.toUpperCase()}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Customer approval safeguard notice */}
                  <div className="glass-surface p-3 rounded-xl flex items-start gap-2.5 text-xs text-[#31372B]">
                    <Lock className="w-4 h-4 text-[#F95C4B] shrink-0 mt-0.5" />
                    <div>
                      {selectedEnquiry.quote?.status === 'accepted' ? (
                        <span>
                          <strong>Customer accepted this quotation</strong>
                          {selectedEnquiry.quote.customerRespondedAt
                            ? ` on ${new Date(selectedEnquiry.quote.customerRespondedAt).toLocaleDateString()}`
                            : ''}
                          . You can now schedule and begin work in Job Tracking.
                          {selectedEnquiry.quote.customerDecisionNote
                            ? ` Note: "${selectedEnquiry.quote.customerDecisionNote}"`
                            : ''}
                        </span>
                      ) : selectedEnquiry.quote?.status === 'declined' ? (
                        <span className="text-red-700">
                          <strong>Customer declined this quotation.</strong>
                          {selectedEnquiry.quote.customerDecisionNote
                            ? ` Reason: "${selectedEnquiry.quote.customerDecisionNote}".`
                            : ''}{' '}
                          Update the line items or pricing below and send a revised quotation.
                        </span>
                      ) : (
                        <span>
                          Sending a quotation marks the enquiry as <strong>Quoted</strong> and requests explicit customer approval. Work cannot be marked confirmed or started until the customer accepts.
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Pricing certainty selector (Preliminary Estimate vs Confirmed Final Price) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setQuoteForm((prev) => ({ ...prev, isFinalPrice: false }))}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        !quoteForm.isFinalPrice
                          ? 'bg-amber-50/75 border-amber-500/35 text-[#31372B]'
                          : 'bg-[#FAF7EE]/65 border-[#31372B]/12 text-[#5C6355] hover:bg-[#E8DEC8]/45'
                      }`}
                    >
                      <div className="text-xs font-bold flex items-center justify-between">
                        <span>Preliminary Estimate (Not Final)</span>
                        {!quoteForm.isFinalPrice && <CheckCircle2 className="w-4 h-4 text-amber-700" />}
                      </div>
                      <p className="text-[11px] mt-1">
                        Subject to on-site measurement, final timber selection, and hardware inspection.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setQuoteForm((prev) => ({ ...prev, isFinalPrice: true }))}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        quoteForm.isFinalPrice
                          ? 'bg-emerald-50/75 border-emerald-500/35 text-[#31372B]'
                          : 'bg-[#FAF7EE]/65 border-[#31372B]/12 text-[#5C6355] hover:bg-[#E8DEC8]/45'
                      }`}
                    >
                      <div className="text-xs font-bold flex items-center justify-between">
                        <span>Provider-Confirmed Final Quote</span>
                        {quoteForm.isFinalPrice && <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
                      </div>
                      <p className="text-[11px] mt-1">
                        Firm pricing confirmed by your workshop ready for customer project acceptance.
                      </p>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Quotation Title</label>
                      <input
                        type="text"
                        value={quoteForm.title}
                        onChange={(e) => setQuoteForm((prev) => ({ ...prev, title: e.target.value }))}
                        className="glass-input w-full min-h-[40px] px-3 py-2"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Dimensions / Scope</label>
                      <input
                        type="text"
                        value={quoteForm.dimensions}
                        onChange={(e) => setQuoteForm((prev) => ({ ...prev, dimensions: e.target.value }))}
                        placeholder="e.g. 240cm x 210cm x 60cm built-in wardrobe"
                        className="glass-input w-full min-h-[40px] px-3 py-2"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Materials &amp; Timber Summary</label>
                      <input
                        type="text"
                        value={quoteForm.materialsSummary}
                        onChange={(e) => setQuoteForm((prev) => ({ ...prev, materialsSummary: e.target.value }))}
                        placeholder="e.g. Seasoned Burmese Teak frame + marine ply shelves"
                        className="glass-input w-full min-h-[40px] px-3 py-2"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold text-[#31372B] mb-1">Est. Lead Time</label>
                        <input
                          type="text"
                          value={quoteForm.estimatedDuration}
                          onChange={(e) => setQuoteForm((prev) => ({ ...prev, estimatedDuration: e.target.value }))}
                          placeholder="e.g. 10-14 days"
                          className="glass-input w-full min-h-[40px] px-3 py-2"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#31372B] mb-1">Quote Valid Until</label>
                        <input
                          type="date"
                          value={quoteForm.validUntil}
                          onChange={(e) => setQuoteForm((prev) => ({ ...prev, validUntil: e.target.value }))}
                          className="glass-input w-full min-h-[40px] px-3 py-2"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Itemized Line Items */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#31372B]">Itemized Materials &amp; Labour Lines</span>
                      <button
                        type="button"
                        onClick={addQuoteLineRow}
                        className="glass-btn-secondary min-h-[34px] px-3 py-1 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Line Item</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {quoteForm.lineItems.map((li, idx) => (
                        <div
                          key={li.id}
                          className="glass-surface p-3 rounded-xl grid grid-cols-1 md:grid-cols-12 gap-2 items-end text-xs"
                        >
                          <div className="md:col-span-3">
                            <label className="block text-[10px] font-semibold text-[#5C6355] mb-0.5">Category</label>
                            <select
                              value={li.category}
                              onChange={(e) =>
                                updateQuoteLineItem(idx, {
                                  category: e.target.value as CarpenterQuoteLineCategory
                                })
                              }
                              className="glass-input w-full min-h-[36px] px-2.5 py-1.5"
                            >
                              {QUOTE_LINE_CATEGORIES.map((c) => (
                                <option key={c.value} value={c.value}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="md:col-span-4">
                            <label className="block text-[10px] font-semibold text-[#5C6355] mb-0.5">Description</label>
                            <input
                              type="text"
                              value={li.description}
                              onChange={(e) => updateQuoteLineItem(idx, { description: e.target.value })}
                              placeholder="Item or task description"
                              className="glass-input w-full min-h-[36px] px-2.5 py-1.5"
                            />
                          </div>

                          <div className="md:col-span-1">
                            <label className="block text-[10px] font-semibold text-[#5C6355] mb-0.5">Qty</label>
                            <input
                              type="number"
                              min="0.1"
                              step="any"
                              value={li.quantity}
                              onChange={(e) =>
                                updateQuoteLineItem(idx, { quantity: parseFloat(e.target.value) || 0 })
                              }
                              className="glass-input w-full min-h-[36px] px-2 py-1.5 font-mono tabular-nums"
                            />
                          </div>

                          <div className="md:col-span-1">
                            <label className="block text-[10px] font-semibold text-[#5C6355] mb-0.5">Unit</label>
                            <input
                              type="text"
                              value={li.unit || ''}
                              onChange={(e) => updateQuoteLineItem(idx, { unit: e.target.value })}
                              placeholder="sq.ft"
                              className="glass-input w-full min-h-[36px] px-2 py-1.5"
                            />
                          </div>

                          <div className="md:col-span-2">
                            <label className="block text-[10px] font-semibold text-[#5C6355] mb-0.5">
                              Unit Price ({currency})
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={li.unitPrice}
                              onChange={(e) =>
                                updateQuoteLineItem(idx, { unitPrice: parseFloat(e.target.value) || 0 })
                              }
                              className="glass-input w-full min-h-[36px] px-2.5 py-1.5 font-mono tabular-nums"
                            />
                          </div>

                          <div className="md:col-span-1 flex items-center justify-between md:justify-end gap-1.5 min-h-[36px]">
                            <span className="font-mono font-bold text-[#31372B] tabular-nums md:hidden">
                              {formatMoney(li.quantity * li.unitPrice, currency)}
                            </span>
                            {quoteForm.lineItems.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeQuoteLineRow(idx)}
                                className="p-2 text-[#5C6355] hover:text-red-700 cursor-pointer"
                                aria-label="Remove line item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#31372B] mb-1">
                      Terms, Material Notes &amp; Warranty Conditions
                    </label>
                    <textarea
                      rows={2}
                      value={quoteForm.quoteNotes}
                      onChange={(e) => setQuoteForm((prev) => ({ ...prev, quoteNotes: e.target.value }))}
                      placeholder="Specify timber moisture seasoning, polish coats included, delivery/installation scope, or milestone terms..."
                      className="glass-input w-full px-3 py-2 text-xs text-[#31372B]"
                    />
                  </div>

                  {/* Subtotal & Send Controls */}
                  <div className="glass-surface p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                      <div>
                        <span className="text-[#5C6355] block text-[11px]">Materials &amp; Finishes</span>
                        <span className="font-mono font-bold tabular-nums">{formatMoney(quoteTotals.materials, currency)}</span>
                      </div>
                      <div>
                        <span className="text-[#5C6355] block text-[11px]">Labour</span>
                        <span className="font-mono font-bold tabular-nums">{formatMoney(quoteTotals.labour, currency)}</span>
                      </div>
                      <div>
                        <span className="text-[#5C6355] block text-[11px]">Visits &amp; Other</span>
                        <span className="font-mono font-bold tabular-nums">{formatMoney(quoteTotals.other, currency)}</span>
                      </div>
                      <div>
                        <span className="text-[#5C6355] block text-[11px]">
                          {quoteForm.isFinalPrice ? 'Confirmed Total' : 'Estimated Total'}
                        </span>
                        <span className="text-base font-bold font-mono tabular-nums text-[#C93B2B]">
                          {formatMoney(quoteTotals.total, currency)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isSavingQuote}
                        onClick={() => void handleSaveOrSendQuote('save_draft')}
                        className="glass-btn-secondary min-h-[40px] px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Draft</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSavingQuote}
                        onClick={() => void handleSaveOrSendQuote('send_to_customer')}
                        className="findora-btn-coral min-h-[40px] px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {isSavingQuote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>Send Quote for Customer Approval</span>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 5: BOOKINGS & JOB TRACKING                                 */}
      {/* ============================================================== */}
      {activeTab === 'jobs' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold font-editorial text-[#31372B]">Site Visits &amp; Job Workflow Tracking</h2>
              <p className="text-xs text-[#5C6355]">
                Schedule site measurements and update job milestones. Quote-based jobs require explicit customer quote acceptance before moving to Accepted, Scheduled, or In Progress.
              </p>
            </div>

            <select
              value={jobStatusFilter}
              onChange={(e) => setJobStatusFilter(e.target.value)}
              aria-label="Filter jobs by workflow status"
              className="glass-input min-h-[40px] px-3 py-1.5 text-xs font-semibold text-[#31372B]"
            >
              <option value="all">All Jobs ({enquiries.length})</option>
              {JOB_WORKFLOW_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {(sectionErrors.jobs || sectionErrors.enquiries) && enquiries.length === 0 ? (
            <SectionLoadError
              title="Unable to Load Jobs & Visits"
              message={sectionErrors.jobs || sectionErrors.enquiries}
              onRetry={() => void loadPortal(true)}
            />
          ) : filteredJobs.length === 0 ? (
            <div className="findora-glass border border-dashed border-[#31372B]/20 rounded-2xl p-10 text-center text-xs text-[#5C6355]">
              No bookings or jobs match this status filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredJobs.map((job) => {
                const badge = JOB_STATUS_BADGE_MAP[job.workflowStatus] || JOB_STATUS_BADGE_MAP.requested;
                const lockedByCustomerApproval = isJobAwaitingQuoteAcceptance(job);
                const isEditingThis = editingJobId === job.id;

                return (
                  <div key={job.id} className="findora-glass rounded-2xl p-5 space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#31372B]/10">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-[#5C6355]">#{job.id.slice(0, 8).toUpperCase()}</span>
                          <span className="font-bold font-editorial text-sm text-[#31372B]">{job.customerName}</span>
                          {job.serviceTitle && <span className="text-[#C93B2B] font-semibold">· {job.serviceTitle}</span>}
                        </div>
                        <div className="text-[11px] text-[#5C6355] flex flex-wrap items-center gap-x-2">
                          <span>{job.address || 'Address pending'}</span>
                          {job.customerPhone && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{job.customerPhone}</span>
                            </>
                          )}
                          {job.quote && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-bold text-[#31372B] tabular-nums">
                                {formatMoney(job.quote.totalAmount, job.quote.currency)} ({job.quote.status})
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <span className={`text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => (isEditingThis ? setEditingJobId(null) : openEditJobSchedule(job))}
                          className="glass-btn-secondary min-h-[36px] px-3 py-1.5 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {isEditingThis ? 'Close Editor' : 'Manage Schedule & Status'}
                        </button>
                      </div>
                    </div>

                    {/* Schedule summary row */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#5C6355]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#F95C4B]" />
                        Site Visit:{' '}
                        <strong className="text-[#31372B] font-mono tabular-nums">
                          {job.siteVisitDate
                            ? `${job.siteVisitDate.slice(0, 10)}${job.siteVisitTime ? ` (${job.siteVisitTime})` : ''}`
                            : 'Not scheduled'}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Project Dates:{' '}
                        <strong className="text-[#31372B] font-mono tabular-nums">
                          {job.projectStartDate
                            ? `${job.projectStartDate.slice(0, 10)}${job.projectEndDate ? ` to ${job.projectEndDate.slice(0, 10)}` : ''}`
                            : 'Not set'}
                        </strong>
                      </span>
                      {job.providerNotes && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Notes: {job.providerNotes}</span>
                        </>
                      )}
                    </div>

                    {isEditingThis && (
                      <form onSubmit={handleSaveJobSchedule} className="pt-3 border-t border-[#31372B]/10 space-y-3">
                        {lockedByCustomerApproval && (
                          <div className="glass-surface p-3 border border-amber-500/30 bg-amber-50/75 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
                            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                            <span>
                              This quote request cannot move to <strong>Accepted</strong>, <strong>Scheduled</strong>, or{' '}
                              <strong>In Progress</strong> until the customer explicitly accepts a sent quotation. You can still schedule a site visit date below.
                            </span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#31372B] mb-1">Workflow Status</label>
                            <select
                              value={jobScheduleForm.status}
                              onChange={(e) =>
                                setJobScheduleForm((prev) => ({
                                  ...prev,
                                  status: e.target.value as CarpenterJobStatus
                                }))
                              }
                              className="glass-input w-full min-h-[38px] px-2.5 py-1.5"
                            >
                              {JOB_WORKFLOW_OPTIONS.map((opt) => {
                                const blocked =
                                  lockedByCustomerApproval &&
                                  ['accepted', 'scheduled', 'in_progress', 'completed'].includes(opt.value);
                                return (
                                  <option key={opt.value} value={opt.value} disabled={blocked}>
                                    {opt.label}
                                    {blocked ? ' (Needs customer quote acceptance)' : ''}
                                  </option>
                                );
                              })}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#31372B] mb-1">Site Visit Date</label>
                            <input
                              type="date"
                              value={jobScheduleForm.siteVisitDate}
                              onChange={(e) =>
                                setJobScheduleForm((prev) => ({ ...prev, siteVisitDate: e.target.value }))
                              }
                              className="glass-input w-full min-h-[38px] px-2.5 py-1.5"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#31372B] mb-1">Visit Time</label>
                            <input
                              type="text"
                              value={jobScheduleForm.siteVisitTime}
                              onChange={(e) =>
                                setJobScheduleForm((prev) => ({ ...prev, siteVisitTime: e.target.value }))
                              }
                              placeholder="e.g. 10:30 AM"
                              className="glass-input w-full min-h-[38px] px-2.5 py-1.5"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#31372B] mb-1">Work Start Date</label>
                            <input
                              type="date"
                              value={jobScheduleForm.projectStartDate}
                              onChange={(e) =>
                                setJobScheduleForm((prev) => ({ ...prev, projectStartDate: e.target.value }))
                              }
                              className="glass-input w-full min-h-[38px] px-2.5 py-1.5"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#31372B] mb-1">Est. Completion</label>
                            <input
                              type="date"
                              value={jobScheduleForm.projectEndDate}
                              onChange={(e) =>
                                setJobScheduleForm((prev) => ({ ...prev, projectEndDate: e.target.value }))
                              }
                              className="glass-input w-full min-h-[38px] px-2.5 py-1.5"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#31372B] mb-1">
                            Provider Schedule &amp; Site Notes
                          </label>
                          <input
                            type="text"
                            value={jobScheduleForm.providerNotes}
                            onChange={(e) =>
                              setJobScheduleForm((prev) => ({ ...prev, providerNotes: e.target.value }))
                            }
                            placeholder="Timber delivery notes, measurements taken, installation team assigned..."
                            className="glass-input w-full min-h-[38px] px-3 py-1.5"
                          />
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingJobId(null)}
                            className="glass-btn-secondary min-h-[38px] px-3.5 py-1.5 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={isSavingJob}
                            className="findora-btn-coral min-h-[38px] px-4 py-1.5 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            {isSavingJob && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>Save Job Schedule</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 6: CUSTOMER FEEDBACK (GENUINE REVIEWS ONLY)                */}
      {/* ============================================================== */}
      {activeTab === 'feedback' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold font-editorial text-[#31372B]">Verified Customer Feedback &amp; Ratings</h2>
              <p className="text-xs text-[#5C6355]">
                Reviews posted directly on your carpentry service listings. Only genuine marketplace submissions are shown.
              </p>
            </div>
            <div className="glass-surface flex items-center gap-3 px-4 py-2.5 rounded-xl">
              <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
              <div className="text-right">
                <div className="text-lg font-bold font-editorial font-mono tabular-nums text-[#31372B]">
                  {metrics.averageRating != null ? `${metrics.averageRating.toFixed(1)} / 5.0` : 'No ratings'}
                </div>
                <div className="text-[11px] text-[#5C6355] tabular-nums">
                  {metrics.reviewCount} verified {metrics.reviewCount === 1 ? 'review' : 'reviews'}
                </div>
              </div>
            </div>
          </div>

          {sectionErrors.feedback && reviews.length === 0 ? (
            <SectionLoadError
              title="Unable to Load Customer Feedback"
              message={sectionErrors.feedback}
              onRetry={() => void loadPortal(true)}
            />
          ) : reviews.length === 0 ? (
            <div className="findora-glass border border-dashed border-[#31372B]/20 rounded-2xl p-10 text-center space-y-2">
              <Star className="w-8 h-8 text-[#5C6355] mx-auto opacity-40" />
              <h3 className="text-sm font-bold font-editorial text-[#31372B]">No customer reviews recorded yet</h3>
              <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                Once customers rate your completed carpentry services on the marketplace, their real ratings and comments will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div key={rev.id} className="findora-glass rounded-2xl p-5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#31372B]">{rev.reviewerName}</span>
                      {rev.isVerifiedPurchase && (
                        <>
                          <span className="text-[#31372B]/25" aria-hidden="true">·</span>
                          <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Verified Client
                          </span>
                        </>
                      )}
                      <span className="text-[#31372B]/25" aria-hidden="true">·</span>
                      <span className="text-[#C93B2B] font-semibold">{rev.listingTitle}</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span className="font-bold text-[#31372B]">{rev.rating.toFixed(1)} ★</span>
                      <span className="text-[#5C6355]">{new Date(rev.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                  {rev.title && <div className="font-bold text-[#31372B]">{rev.title}</div>}
                  <p className="text-[#5C6355] leading-relaxed whitespace-pre-line">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 7: PROFILE & AVAILABILITY                                  */}
      {/* ============================================================== */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="space-y-5">
          <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#31372B]/10 pb-3">
              <div>
                <h2 className="text-base font-bold font-editorial text-[#31372B]">Workshop Profile, Specialties &amp; Availability</h2>
                <p className="text-xs text-[#5C6355]">
                  Configure your carpentry skills, timber specialties, service areas, hours, and booking availability.
                </p>
              </div>
              <button
                type="submit"
                disabled={isSavingProfile}
                className="findora-btn-coral min-h-[40px] px-5 py-2 text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Workshop Profile</span>
              </button>
            </div>

            {/* Workshop Toggles */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <label className="glass-surface p-3.5 rounded-xl flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profileForm.isOnline}
                  onChange={(e) => setProfileForm((p) => ({ ...p, isOnline: e.target.checked }))}
                  className="mt-0.5 accent-[#F95C4B]"
                />
                <div>
                  <span className="font-bold text-[#31372B] block">Accepting New Enquiries</span>
                  <span className="text-[11px] text-[#5C6355]">Show workshop as open for customer quote requests.</span>
                </div>
              </label>

              <label className="glass-surface p-3.5 rounded-xl flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profileForm.siteVisitAvailable}
                  onChange={(e) => setProfileForm((p) => ({ ...p, siteVisitAvailable: e.target.checked }))}
                  className="mt-0.5 accent-[#F95C4B]"
                />
                <div>
                  <span className="font-bold text-[#31372B] block">Site Measurement Visits</span>
                  <span className="text-[11px] text-[#5C6355]">Offer in-person measurements and site inspections.</span>
                </div>
              </label>

              <label className="glass-surface p-3.5 rounded-xl flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profileForm.customQuotesEnabled}
                  onChange={(e) => setProfileForm((p) => ({ ...p, customQuotesEnabled: e.target.checked }))}
                  className="mt-0.5 accent-[#F95C4B]"
                />
                <div>
                  <span className="font-bold text-[#31372B] block">Custom Itemized Quotes</span>
                  <span className="text-[11px] text-[#5C6355]">Allow customers to send custom dimensions and specs.</span>
                </div>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Workshop / Business Name</label>
                <input
                  type="text"
                  required
                  value={profileForm.businessName}
                  onChange={(e) => setProfileForm((p) => ({ ...p, businessName: e.target.value }))}
                  className="glass-input w-full min-h-[40px] px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Contact Phone / WhatsApp</label>
                <input
                  type="text"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                  className="glass-input w-full min-h-[40px] px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Preferred Contact Method</label>
                <select
                  value={profileForm.contactPreference}
                  onChange={(e) =>
                    setProfileForm((p) => ({
                      ...p,
                      contactPreference: e.target.value as CarpenterTradeProfile['contactPreference']
                    }))
                  }
                  className="glass-input w-full min-h-[40px] px-3 py-2"
                >
                  <option value="phone_and_app">Phone &amp; App Messages</option>
                  <option value="whatsapp">WhatsApp Preferred</option>
                  <option value="phone">Phone Call Only</option>
                  <option value="app_messages">App Enquiries &amp; Quotes Only</option>
                  <option value="email">Email</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Working Hours</label>
                <input
                  type="text"
                  value={profileForm.workingHours}
                  onChange={(e) => setProfileForm((p) => ({ ...p, workingHours: e.target.value }))}
                  placeholder="08:00 - 18:00 (Mon-Sat)"
                  className="glass-input w-full min-h-[40px] px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Service Areas Covered</label>
                <input
                  type="text"
                  value={profileForm.serviceAreas}
                  onChange={(e) => setProfileForm((p) => ({ ...p, serviceAreas: e.target.value }))}
                  placeholder="e.g. Colombo, Maharagama, Nugegoda, Kandy"
                  className="glass-input w-full min-h-[40px] px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Primary Timber Specialties</label>
                <input
                  type="text"
                  value={profileForm.woodSpecialties}
                  onChange={(e) => setProfileForm((p) => ({ ...p, woodSpecialties: e.target.value }))}
                  placeholder="e.g. Teak, Jackwood, Mahogany, Marine Ply"
                  className="glass-input w-full min-h-[40px] px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Site Inspection Fee ({currency})</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={profileForm.siteInspectionFee}
                  onChange={(e) => setProfileForm((p) => ({ ...p, siteInspectionFee: e.target.value }))}
                  placeholder="Optional (0 for free inspection)"
                  className="glass-input w-full min-h-[40px] px-3 py-2 font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Workshop Team Size</label>
                <input
                  type="number"
                  min="1"
                  value={profileForm.teamSize}
                  onChange={(e) => setProfileForm((p) => ({ ...p, teamSize: e.target.value }))}
                  className="glass-input w-full min-h-[40px] px-3 py-2 font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Quote Currency</label>
                <select
                  value={profileForm.nativeCurrency}
                  onChange={(e) => setProfileForm((p) => ({ ...p, nativeCurrency: e.target.value }))}
                  className="glass-input w-full min-h-[40px] px-3 py-2 font-mono"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Craft / Guild Registration ID</label>
                <input
                  type="text"
                  value={profileForm.professionalRegistrationNo}
                  onChange={(e) => setProfileForm((p) => ({ ...p, professionalRegistrationNo: e.target.value }))}
                  placeholder="Optional trade / business reg ID"
                  className="glass-input w-full min-h-[40px] px-3 py-2"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#31372B] mb-1">Workmanship Warranty Offered</label>
                <input
                  type="text"
                  value={profileForm.warrantyOffered}
                  onChange={(e) => setProfileForm((p) => ({ ...p, warrantyOffered: e.target.value }))}
                  placeholder="e.g. 2-year joinery warranty & hardware adjustment"
                  className="glass-input w-full min-h-[40px] px-3 py-2"
                />
              </div>
            </div>

            {/* Carpentry Skills Selector */}
            <div className="space-y-2.5 pt-2 border-t border-[#31372B]/10">
              <label className="block text-xs font-bold text-[#31372B]">Carpentry &amp; Woodwork Skills</label>
              <div className="flex flex-wrap gap-2">
                {Array.from(new Set([...CARPENTRY_SKILL_OPTIONS, ...profileForm.skills])).map((skill) => {
                  const selected = profileForm.skills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => handleToggleSkill(skill)}
                      className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#31372B] border-[#31372B] text-[#FAF7EE] shadow-sm'
                          : 'bg-[#FAF7EE]/65 border-[#31372B]/12 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                      }`}
                    >
                      {skill}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 max-w-md pt-1">
                <input
                  type="text"
                  value={customSkillInput}
                  onChange={(e) => setCustomSkillInput(e.target.value)}
                  placeholder="Add custom woodworking specialty..."
                  className="glass-input flex-1 min-h-[38px] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSkill}
                  className="glass-btn-secondary min-h-[38px] px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Add Skill
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Workshop Introduction &amp; Approach</label>
                <textarea
                  rows={3}
                  value={profileForm.description}
                  onChange={(e) => setProfileForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Describe your workshop equipment, timber sourcing, and craftsmanship standards..."
                  className="glass-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Certifications &amp; Portfolio Notes</label>
                <textarea
                  rows={3}
                  value={profileForm.qualifications}
                  onChange={(e) => setProfileForm((p) => ({ ...p, qualifications: e.target.value }))}
                  placeholder="Trade qualifications, NVQ carpentry credentials, or years of workshop experience..."
                  className="glass-input w-full px-3 py-2"
                />
              </div>
            </div>

            {/* Workshop Location & Radius */}
            <div className="space-y-3 pt-2 border-t border-[#31372B]/10">
              <h3 className="text-xs font-bold text-[#31372B]">Workshop Pin Location &amp; Service Radius</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">City / Town</label>
                  <input
                    type="text"
                    value={profileForm.city}
                    onChange={(e) => setProfileForm((p) => ({ ...p, city: e.target.value }))}
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Workshop Address</label>
                  <input
                    type="text"
                    value={profileForm.address}
                    onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Service Radius (km)</label>
                  <input
                    type="number"
                    min="1"
                    max="250"
                    value={profileForm.serviceRadiusKm}
                    onChange={(e) => setProfileForm((p) => ({ ...p, serviceRadiusKm: e.target.value }))}
                    className="glass-input w-full min-h-[40px] px-3 py-2 font-mono tabular-nums"
                  />
                </div>
              </div>

              <GoogleMapPinPicker
                initialLat={profileForm.latitude ?? undefined}
                initialLng={profileForm.longitude ?? undefined}
                initialAddress={profileForm.address}
                confirmButtonText="Set Workshop Coordinates"
                onConfirm={(pin) => {
                  setProfileForm((p) => ({
                    ...p,
                    latitude: pin.latitude ?? pin.lat,
                    longitude: pin.longitude ?? pin.lng,
                    city: pin.city || p.city,
                    address: pin.formattedAddress || p.address
                  }));
                }}
              />
            </div>
          </div>
        </form>
      )}
        </>
      )}

      {/* ============================================================== */}
      {/* MODAL: CREATE / EDIT CARPENTRY SERVICE                         */}
      {/* ============================================================== */}
      {isServiceModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-[#31372B]/10 flex items-center justify-between sticky top-0 bg-[#FAF7EE]/95 backdrop-blur-md z-10">
              <h3 className="text-base font-bold font-editorial text-[#31372B]">
                {editingService ? 'Edit Carpentry Service' : 'New Carpentry Service Listing'}
              </h3>
              <button
                type="button"
                onClick={() => void closeServiceModal()}
                className="p-2 text-[#5C6355] hover:text-[#31372B] rounded-xl cursor-pointer"
                aria-label="Close service form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#31372B] mb-1">
                    Service Title <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={serviceForm.title}
                    onChange={(e) => setServiceForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. Custom Solid Teak Pantry Cupboards"
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Carpentry Category</label>
                  <select
                    value={serviceForm.subcategory}
                    onChange={(e) => setServiceForm((f) => ({ ...f, subcategory: e.target.value }))}
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  >
                    {CARPENTRY_SUBCATEGORIES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Pricing Model</label>
                  <select
                    value={serviceForm.pricingType}
                    onChange={(e) =>
                      setServiceForm((f) => ({ ...f, pricingType: e.target.value as ServicePriceType }))
                    }
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  >
                    <option value="quote">Quote Required (Custom Dimensions / Materials)</option>
                    <option value="fixed">Fixed Rate</option>
                    <option value="hourly">Hourly Rate</option>
                    <option value="range">Starting From / Price Range</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">
                    {serviceForm.pricingType === 'quote' ? 'Starting Price (Optional)' : 'Rate'} ({serviceForm.currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={serviceForm.basePrice}
                    onChange={(e) => setServiceForm((f) => ({ ...f, basePrice: e.target.value }))}
                    className="glass-input w-full min-h-[40px] px-3 py-2 font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Pricing Unit</label>
                  <input
                    type="text"
                    value={serviceForm.unit}
                    onChange={(e) => setServiceForm((f) => ({ ...f, unit: e.target.value }))}
                    placeholder="per project, per sq.ft, per door"
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Estimated Duration</label>
                  <input
                    type="text"
                    value={serviceForm.estimatedDurationText}
                    onChange={(e) => setServiceForm((f) => ({ ...f, estimatedDurationText: e.target.value }))}
                    placeholder="e.g. 5-10 working days"
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Service Area</label>
                  <input
                    type="text"
                    value={serviceForm.serviceArea}
                    onChange={(e) => setServiceForm((f) => ({ ...f, serviceArea: e.target.value }))}
                    placeholder="e.g. Colombo & Suburbs"
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#31372B] mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={serviceForm.description}
                    onChange={(e) => setServiceForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Describe timber options, joinery methods, hardware included, and fitting workflow..."
                    className="glass-input w-full px-3 py-2"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#31372B] mb-1">Material &amp; Pricing Notes</label>
                  <input
                    type="text"
                    value={serviceForm.pricingNotes}
                    onChange={(e) => setServiceForm((f) => ({ ...f, pricingNotes: e.target.value }))}
                    placeholder="e.g. Final price depends on timber species and soft-close hinge count"
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={serviceForm.isAvailable}
                    onChange={(e) => setServiceForm((f) => ({ ...f, isAvailable: e.target.checked }))}
                    className="accent-[#F95C4B]"
                  />
                  <span>Published on Marketplace</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={serviceForm.instantBooking}
                    onChange={(e) => setServiceForm((f) => ({ ...f, instantBooking: e.target.checked }))}
                    className="accent-[#F95C4B]"
                  />
                  <span>Accept Direct Inspection Bookings</span>
                </label>
              </div>

              <ServiceImageUpload
                uploadType="carpenter_service"
                providerId={provider?.id || ''}
                label="Service Showcase Photo (Optional)"
                value={
                  serviceForm.imageUrl
                    ? {
                        url: serviceForm.imageUrl,
                        fileId: serviceForm.imagekitFileId || undefined,
                        filePath: serviceForm.imagekitFilePath || undefined
                      }
                    : null
                }
                onUploadComplete={(asset) => {
                  if (asset.fileId) {
                    setSessionServiceUploadedIds((prev) => [...prev, asset.fileId!]);
                  }
                  setServiceForm((f) => ({
                    ...f,
                    imageUrl: asset.url,
                    imagekitFileId: asset.fileId || '',
                    imagekitFilePath: asset.filePath || ''
                  }));
                }}
                onRemove={() => {
                  const removedId = serviceForm.imagekitFileId;
                  if (removedId && removedId !== editingService?.imagekitFileId) {
                    void ImageKitService.deleteImage(removedId, { providerId: provider?.id }).catch(() => {});
                  }
                  setServiceForm((f) => ({ ...f, imageUrl: '', imagekitFileId: '', imagekitFilePath: '' }));
                }}
              />

              <div className="pt-3 border-t border-[#31372B]/10 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void closeServiceModal()}
                  className="glass-btn-secondary min-h-[40px] px-4 py-2 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingService}
                  className="findora-btn-coral min-h-[40px] px-5 py-2 font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isSavingService && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingService ? 'Update Service' : 'Publish Service'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: ADD / EDIT PORTFOLIO PROJECT                            */}
      {/* ============================================================== */}
      {isPortfolioModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-xl max-h-[90dvh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-[#31372B]/10 flex items-center justify-between sticky top-0 bg-[#FAF7EE]/95 backdrop-blur-md z-10">
              <h3 className="text-base font-bold font-editorial text-[#31372B]">
                {editingPortfolioItem ? 'Edit Portfolio Project' : 'Upload Completed Woodwork Project'}
              </h3>
              <button
                type="button"
                onClick={() => void closePortfolioModal()}
                className="p-2 text-[#5C6355] hover:text-[#31372B] rounded-xl cursor-pointer"
                aria-label="Close portfolio form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePortfolio} className="p-6 space-y-4 text-xs">
              <ServiceImageUpload
                uploadType="carpenter_portfolio"
                providerId={provider?.id || ''}
                label="Completed Project Photograph *"
                value={
                  portfolioForm.imageUrl
                    ? {
                        url: portfolioForm.imageUrl,
                        fileId: portfolioForm.imagekitFileId || undefined,
                        filePath: portfolioForm.imagekitFilePath || undefined
                      }
                    : null
                }
                onUploadComplete={(asset) => {
                  if (asset.fileId) {
                    setSessionPortfolioUploadedIds((prev) => [...prev, asset.fileId!]);
                  }
                  setPortfolioForm((f) => ({
                    ...f,
                    imageUrl: asset.url,
                    imagekitFileId: asset.fileId || '',
                    imagekitFilePath: asset.filePath || ''
                  }));
                }}
                onRemove={() => {
                  const removedId = portfolioForm.imagekitFileId;
                  if (removedId && removedId !== editingPortfolioItem?.imagekitFileId) {
                    void ImageKitService.deleteImage(removedId, { providerId: provider?.id }).catch(() => {});
                  }
                  setPortfolioForm((f) => ({ ...f, imageUrl: '', imagekitFileId: '', imagekitFilePath: '' }));
                }}
              />

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Project Title <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={portfolioForm.title}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Custom Teak Sliding Wardrobe in Nawala"
                  className="glass-input w-full min-h-[40px] px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Associate With</label>
                <select
                  value={portfolioForm.serviceListingId}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, serviceListingId: e.target.value }))}
                  className="glass-input w-full min-h-[40px] px-3 py-2"
                >
                  <option value="">General Workshop Profile</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      Service: {s.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Timber / Wood Type</label>
                  <input
                    type="text"
                    value={portfolioForm.woodType}
                    onChange={(e) => setPortfolioForm((f) => ({ ...f, woodType: e.target.value }))}
                    placeholder="e.g. Burmese Teak"
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Dimensions</label>
                  <input
                    type="text"
                    value={portfolioForm.dimensions}
                    onChange={(e) => setPortfolioForm((f) => ({ ...f, dimensions: e.target.value }))}
                    placeholder="e.g. 240 x 210 x 60 cm"
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Completed On</label>
                  <input
                    type="date"
                    value={portfolioForm.completionDate}
                    onChange={(e) => setPortfolioForm((f) => ({ ...f, completionDate: e.target.value }))}
                    className="glass-input w-full min-h-[40px] px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Concise Project Description</label>
                <textarea
                  rows={3}
                  value={portfolioForm.description}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Describe the joinery technique, matte lacquer finish, or custom fitting details..."
                  className="glass-input w-full px-3 py-2"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={portfolioForm.isPublished}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, isPublished: e.target.checked }))}
                  className="accent-[#F95C4B]"
                />
                <span>Show publicly on marketplace service &amp; provider pages</span>
              </label>

              <div className="pt-3 border-t border-[#31372B]/10 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void closePortfolioModal()}
                  className="glass-btn-secondary min-h-[40px] px-4 py-2 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPortfolio}
                  className="findora-btn-coral min-h-[40px] px-5 py-2 font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isSavingPortfolio && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingPortfolioItem ? 'Save Changes' : 'Save Portfolio Project'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CarpenterDashboard;
