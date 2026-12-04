import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  MessageSquare,
  PauseCircle,
  Phone,
  PlayCircle,
  Plus,
  RefreshCw,
  Send,
  Star,
  Trash2,
  UserCheck,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  OtherServiceEnquiryJob,
  OtherServiceJobStatus,
  OtherServicePortalData,
  OtherServicePortfolioItem,
  OtherServiceProfile,
  OtherServiceQuoteLineItem,
  OtherServiceWeeklySlot,
  ServiceListing
} from '../types';
import { OtherServicesService, OtherServicePortalResponse } from '../services/otherServicesService';
import { ServiceImageUpload, UploadedOfferingImage } from './ServiceImageUpload';
import GoogleMapPinPicker, { GoogleMapPinPickerResult } from './RealGoogleMapPinPicker';
import { ImageKitService } from '../services/imageKitService';
import { SectionLoadError } from './SectionLoadError';
import {
  FRIENDLY_LISTINGS_ERROR,
  PortalSectionErrors,
  sanitizeSectionErrors,
  sanitizeUserErrorMessage
} from '../utils/safeErrorMessages';

type DashboardTab =
  | 'overview'
  | 'enquiries'
  | 'bookings'
  | 'services'
  | 'portfolio'
  | 'feedback'
  | 'profile';

const DEFAULT_WEEKLY_SCHEDULE: OtherServiceWeeklySlot[] = [
  { day: 'Monday', enabled: true, startTime: '08:30', endTime: '17:30' },
  { day: 'Tuesday', enabled: true, startTime: '08:30', endTime: '17:30' },
  { day: 'Wednesday', enabled: true, startTime: '08:30', endTime: '17:30' },
  { day: 'Thursday', enabled: true, startTime: '08:30', endTime: '17:30' },
  { day: 'Friday', enabled: true, startTime: '08:30', endTime: '17:30' },
  { day: 'Saturday', enabled: true, startTime: '09:00', endTime: '14:00' },
  { day: 'Sunday', enabled: false, startTime: '09:00', endTime: '13:00' }
];

const JOB_STATUS_LABELS: Record<string, string> = {
  requested: 'Requested',
  quoted: 'Quote Sent',
  accepted: 'Quote Accepted',
  confirmed: 'Confirmed',
  scheduled: 'Scheduled',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled'
};

const QUOTE_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  sent: 'Pending Customer',
  revised: 'Revised Quote Sent',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'Expired'
};

function getJobStatusStyle(status: string): string {
  switch (status) {
    case 'completed':
      return 'text-emerald-700';
    case 'confirmed':
    case 'accepted':
    case 'scheduled':
    case 'in_progress':
      return 'text-[#C93B2B]';
    case 'quoted':
      return 'text-amber-700';
    case 'cancelled':
      return 'text-red-700';
    default:
      return 'text-[#5C6355]';
  }
}

function getQuoteStatusStyle(status: string): string {
  switch (status) {
    case 'accepted':
      return 'text-emerald-700';
    case 'declined':
    case 'expired':
      return 'text-red-700';
    case 'sent':
    case 'revised':
      return 'text-amber-700';
    default:
      return 'text-[#5C6355]';
  }
}

function formatMoney(currency: string, amount: number): string {
  const safeCurrency = (currency || 'LKR').toUpperCase();
  const safeNum = Number.isFinite(amount) ? amount : 0;
  return `${safeCurrency} ${safeNum.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const OtherServicesDashboard: React.FC = () => {
  const { currentUser } = useApp();

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [portal, setPortal] = useState<OtherServicePortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<PortalSectionErrors>({});
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Enquiries & Quotations state
  const [enquiryFilter, setEnquiryFilter] = useState<'all' | 'open' | 'quoted' | 'accepted' | 'closed'>('all');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  // Quote editor state
  const [quoteTitle, setQuoteTitle] = useState('');
  const [quoteScope, setQuoteScope] = useState('');
  const [quoteValidUntil, setQuoteValidUntil] = useState('');
  const [quoteEstDuration, setQuoteEstDuration] = useState('');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteIsFinal, setQuoteIsFinal] = useState(false);
  const [quoteLines, setQuoteLines] = useState<OtherServiceQuoteLineItem[]>([]);
  const [quoteFlatAmount, setQuoteFlatAmount] = useState('');
  const [savingQuote, setSavingQuote] = useState(false);

  // Bookings & Schedule state
  const [bookingFilter, setBookingFilter] = useState<'all' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled'>('all');
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [schedDate, setSchedDate] = useState('');
  const [schedTime, setSchedTime] = useState('');
  const [schedSiteVisitDate, setSchedSiteVisitDate] = useState('');
  const [schedSiteVisitTime, setSchedSiteVisitTime] = useState('');
  const [schedStartDate, setSchedStartDate] = useState('');
  const [schedEndDate, setSchedEndDate] = useState('');
  const [schedNotes, setSchedNotes] = useState('');
  const [updatingJobId, setUpdatingJobId] = useState<string | null>(null);

  // Service Listings state
  const [serviceStatusFilter, setServiceStatusFilter] = useState<'active' | 'paused' | 'archived' | 'all'>('active');
  const [serviceFormOpen, setServiceFormOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceListing | null>(null);
  const [svcTitle, setSvcTitle] = useState('');
  const [svcSubcategory, setSvcSubcategory] = useState('');
  const [svcDescription, setSvcDescription] = useState('');
  const [svcPriceType, setSvcPriceType] = useState<'fixed' | 'hourly' | 'quote'>('fixed');
  const [svcBasePrice, setSvcBasePrice] = useState('');
  const [svcUnit, setSvcUnit] = useState('');
  const [svcDurationText, setSvcDurationText] = useState('');
  const [svcAreaText, setSvcAreaText] = useState('');
  const [svcPricingNotes, setSvcPricingNotes] = useState('');
  const [svcPublishNow, setSvcPublishNow] = useState(true);
  const [svcImage, setSvcImage] = useState<UploadedOfferingImage | null>(null);
  const [svcSessionFileId, setSvcSessionFileId] = useState<string | null>(null);
  const [savingService, setSavingService] = useState(false);
  const [confirmDeleteServiceId, setConfirmDeleteServiceId] = useState<string | null>(null);
  const [busyServiceId, setBusyServiceId] = useState<string | null>(null);

  // Portfolio state
  const [portfolioFormOpen, setPortfolioFormOpen] = useState(false);
  const [editingPortfolio, setEditingPortfolio] = useState<OtherServicePortfolioItem | null>(null);
  const [portTitle, setPortTitle] = useState('');
  const [portCategoryLabel, setPortCategoryLabel] = useState('');
  const [portDescription, setPortDescription] = useState('');
  const [portTags, setPortTags] = useState('');
  const [portCompletionDate, setPortCompletionDate] = useState('');
  const [portLocationLabel, setPortLocationLabel] = useState('');
  const [portLinkedServiceId, setPortLinkedServiceId] = useState('');
  const [portIsPublished, setPortIsPublished] = useState(true);
  const [portImage, setPortImage] = useState<UploadedOfferingImage | null>(null);
  const [portSessionFileId, setPortSessionFileId] = useState<string | null>(null);
  const [savingPortfolio, setSavingPortfolio] = useState(false);
  const [confirmDeletePortfolioId, setConfirmDeletePortfolioId] = useState<string | null>(null);
  const [busyPortfolioId, setBusyPortfolioId] = useState<string | null>(null);

  // Provider Profile & Availability state
  const [profBusinessName, setProfBusinessName] = useState('');
  const [profTitle, setProfTitle] = useState('');
  const [profDescription, setProfDescription] = useState('');
  const [profCategories, setProfCategories] = useState('');
  const [profSkills, setProfSkills] = useState('');
  const [profQualifications, setProfQualifications] = useState('');
  const [profCredentialRef, setProfCredentialRef] = useState('');
  const [profLanguages, setProfLanguages] = useState('');
  const [profServiceAreas, setProfServiceAreas] = useState('');
  const [profCity, setProfCity] = useState('');
  const [profAddress, setProfAddress] = useState('');
  const [profLat, setProfLat] = useState<number | undefined>(undefined);
  const [profLng, setProfLng] = useState<number | undefined>(undefined);
  const [profRadiusKm, setProfRadiusKm] = useState<number>(15);
  const [profWorkingHours, setProfWorkingHours] = useState('');
  const [profWeeklySchedule, setProfWeeklySchedule] = useState<OtherServiceWeeklySlot[]>(DEFAULT_WEEKLY_SCHEDULE);
  const [profAvailabilityNotes, setProfAvailabilityNotes] = useState('');
  const [profContactPreference, setProfContactPreference] = useState<OtherServiceProfile['contactPreference']>('phone_and_app');
  const [profPhone, setProfPhone] = useState('');
  const [profWhatsapp, setProfWhatsapp] = useState('');
  const [profCurrency, setProfCurrency] = useState('LKR');
  const [profSiteVisit, setProfSiteVisit] = useState(true);
  const [profRemoteConsult, setProfRemoteConsult] = useState(false);
  const [profQuoteTurnaround, setProfQuoteTurnaround] = useState('');
  const [profIsOnline, setProfIsOnline] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);

  const hydrateProfileForm = useCallback((data: OtherServicePortalData) => {
    const p = data.provider;
    const d = data.otherDetails;
    setProfBusinessName(p.businessName || p.name || '');
    setProfTitle(d.professionTitle || '');
    setProfDescription(p.description || '');
    setProfCategories((d.serviceCategories || []).join(', '));
    setProfSkills((d.skills || []).join(', '));
    setProfQualifications(d.qualificationsSummary || p.qualifications || '');
    setProfCredentialRef(d.credentialReference || '');
    setProfLanguages((d.languagesSpoken || []).join(', '));
    setProfServiceAreas(d.serviceAreas || p.city || '');
    setProfCity(p.city || '');
    setProfAddress(p.physicalAddress || '');
    setProfLat(p.latitude ?? undefined);
    setProfLng(p.longitude ?? undefined);
    setProfRadiusKm(p.serviceRadiusKm ?? 15);
    setProfWorkingHours(d.workingHours || p.operatingHours || '');
    setProfWeeklySchedule(
      Array.isArray(d.weeklySchedule) && d.weeklySchedule.length > 0
        ? d.weeklySchedule
        : DEFAULT_WEEKLY_SCHEDULE
    );
    setProfAvailabilityNotes(d.availabilityNotes || '');
    setProfContactPreference(d.contactPreference || 'phone_and_app');
    setProfPhone(p.contactPhone || '');
    setProfWhatsapp(d.whatsappNumber || (p as any).whatsappNumber || (p as any).whatsapp_number || '');
    setProfCurrency(d.nativeCurrency || p.nativeCurrency || 'LKR');
    setProfSiteVisit(d.siteVisitAvailable !== false);
    setProfRemoteConsult(Boolean(d.remoteConsultationAvailable));
    setProfQuoteTurnaround(d.quoteTurnaroundNote || '');
    setProfIsOnline(p.isOnline !== false);
  }, []);

  const loadPortal = useCallback(async (isSilent = false) => {
    if (isSilent) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    setSectionErrors({});
    try {
      const res: OtherServicePortalResponse = await OtherServicesService.fetchPortal(currentUser?.providerId);
      if (!res.success || !res.provider || !res.otherDetails || !res.metrics) {
        setLoadError(sanitizeUserErrorMessage(res.error, FRIENDLY_LISTINGS_ERROR));
        return;
      }
      setSectionErrors(sanitizeSectionErrors(res.sectionErrors) || {});
      const hydrated: OtherServicePortalData = {
        provider: res.provider,
        otherDetails: res.otherDetails,
        services: res.services || [],
        portfolio: res.portfolio || [],
        enquiries: res.enquiries || [],
        reviews: res.reviews || [],
        metrics: res.metrics
      };
      setPortal(hydrated);
      hydrateProfileForm(hydrated);
      if (hydrated.enquiries.length > 0 && !selectedJobId) {
        setSelectedJobId(hydrated.enquiries[0].id);
      }
    } catch (err: any) {
      setLoadError(sanitizeUserErrorMessage(err?.message, FRIENDLY_LISTINGS_ERROR));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [currentUser?.providerId, hydrateProfileForm, selectedJobId]);

  useEffect(() => {
    void loadPortal(false);
  }, [currentUser?.providerId]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedbackBanner({ type, text });
  };

  const selectedJob: OtherServiceEnquiryJob | null = useMemo(() => {
    if (!portal || portal.enquiries.length === 0) return null;
    return portal.enquiries.find((e) => e.id === selectedJobId) || portal.enquiries[0];
  }, [portal, selectedJobId]);

  useEffect(() => {
    if (!selectedJob) {
      setQuoteTitle('');
      setQuoteScope('');
      setQuoteValidUntil('');
      setQuoteEstDuration('');
      setQuoteNotes('');
      setQuoteIsFinal(false);
      setQuoteLines([]);
      setQuoteFlatAmount('');
      return;
    }
    const q = selectedJob.quote;
    if (q) {
      setQuoteTitle(q.title || `${selectedJob.serviceTitle || 'Service'} Quotation`);
      setQuoteScope(q.scopeSummary || '');
      setQuoteValidUntil(q.validUntil || '');
      setQuoteEstDuration(q.estimatedDuration || '');
      setQuoteNotes(q.quoteNotes || '');
      setQuoteIsFinal(Boolean(q.isFinalPrice));
      setQuoteLines(
        Array.isArray(q.lineItems) && q.lineItems.length > 0
          ? q.lineItems
          : []
      );
      setQuoteFlatAmount(q.lineItems?.length ? '' : String(q.totalAmount || ''));
    } else {
      setQuoteTitle(`${selectedJob.serviceTitle || 'Service'} Quotation`);
      setQuoteScope('');
      const twoWeeks = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
      setQuoteValidUntil(twoWeeks);
      setQuoteEstDuration('');
      setQuoteNotes('');
      setQuoteIsFinal(false);
      setQuoteLines([
        {
          id: `li_${Date.now()}`,
          description: selectedJob.serviceTitle || 'Service fee & labour',
          category: 'labor',
          unit: 'job',
          quantity: 1,
          unitPrice: selectedJob.estimatedBudget || 0,
          lineTotal: selectedJob.estimatedBudget || 0
        }
      ]);
      setQuoteFlatAmount('');
    }
  }, [selectedJob?.id, selectedJob?.quote?.updatedAt]);

  const filteredEnquiries = useMemo(() => {
    if (!portal) return [];
    return portal.enquiries.filter((e) => {
      if (enquiryFilter === 'all') return true;
      if (enquiryFilter === 'open') return e.workflowStatus === 'requested';
      if (enquiryFilter === 'quoted') return e.workflowStatus === 'quoted';
      if (enquiryFilter === 'accepted') return ['accepted', 'confirmed', 'scheduled', 'in_progress'].includes(e.workflowStatus);
      if (enquiryFilter === 'closed') return ['completed', 'cancelled'].includes(e.workflowStatus);
      return true;
    });
  }, [portal, enquiryFilter]);

  const filteredBookings = useMemo(() => {
    if (!portal) return [];
    return portal.enquiries.filter((e) => {
      if (bookingFilter === 'all') return e.workflowStatus !== 'cancelled';
      if (bookingFilter === 'confirmed') return ['accepted', 'confirmed', 'scheduled'].includes(e.workflowStatus);
      if (bookingFilter === 'in_progress') return e.workflowStatus === 'in_progress';
      if (bookingFilter === 'completed') return e.workflowStatus === 'completed';
      if (bookingFilter === 'cancelled') return e.workflowStatus === 'cancelled';
      return true;
    });
  }, [portal, bookingFilter]);

  const filteredServices = useMemo(() => {
    if (!portal) return [];
    return portal.services.filter((s) => {
      const archived = Boolean(s.isArchived);
      const published = !archived && s.isPublished !== false && s.isAvailable !== false;
      const paused = !archived && !published;
      if (serviceStatusFilter === 'active') return published;
      if (serviceStatusFilter === 'paused') return paused;
      if (serviceStatusFilter === 'archived') return archived;
      return true;
    });
  }, [portal, serviceStatusFilter]);

  const liveQuoteTotal = useMemo(() => {
    if (quoteLines.length > 0) {
      return quoteLines.reduce((sum, li) => sum + Number(li.quantity || 0) * Number(li.unitPrice || 0), 0);
    }
    const flat = Number(quoteFlatAmount);
    return Number.isFinite(flat) ? flat : 0;
  }, [quoteLines, quoteFlatAmount]);

  // Handlers
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portal || !selectedJob || !messageDraft.trim()) return;
    setSendingMessage(true);
    try {
      const res = await OtherServicesService.sendEnquiryMessage(selectedJob.id, messageDraft.trim(), portal.provider.id);
      if (!res.success) {
        showNotice('error', res.error || 'Failed to send message.');
        return;
      }
      setMessageDraft('');
      await loadPortal(true);
      showNotice('success', 'Follow-up message sent to customer.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to send message.');
    } finally {
      setSendingMessage(false);
    }
  };

  const handleSaveOrSendQuote = async (action: 'save_draft' | 'send_to_customer' | 'mark_expired') => {
    if (!portal || !selectedJob) return;
    setSavingQuote(true);
    try {
      const cleanedLines = quoteLines
        .filter((li) => li.description.trim() && Number(li.quantity) > 0 && Number(li.unitPrice) >= 0)
        .map((li) => ({
          ...li,
          lineTotal: Number((Number(li.quantity) * Number(li.unitPrice)).toFixed(2))
        }));
      const res = await OtherServicesService.saveOrSendQuote(selectedJob.id, {
        providerId: portal.provider.id,
        quoteId: selectedJob.quote?.status !== 'accepted' ? selectedJob.quote?.id : undefined,
        title: quoteTitle.trim() || 'Service Quotation',
        scopeSummary: quoteScope.trim() || undefined,
        lineItems: cleanedLines,
        totalAmount: cleanedLines.length > 0 ? undefined : Number(quoteFlatAmount || 0),
        currency: portal.otherDetails.nativeCurrency || portal.provider.nativeCurrency || 'LKR',
        isFinalPrice: quoteIsFinal,
        validUntil: quoteValidUntil || undefined,
        estimatedDuration: quoteEstDuration.trim() || undefined,
        quoteNotes: quoteNotes.trim() || undefined,
        action
      });
      if (!res.success) {
        showNotice('error', res.error || 'Failed to save quotation.');
        return;
      }
      await loadPortal(true);
      showNotice(
        'success',
        action === 'save_draft'
          ? 'Draft quotation saved.'
          : action === 'mark_expired'
            ? 'Quotation marked as expired.'
            : 'Quotation sent to customer.'
      );
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save quotation.');
    } finally {
      setSavingQuote(false);
    }
  };

  const handleUpdateJobStatus = async (job: OtherServiceEnquiryJob, nextStatus: OtherServiceJobStatus) => {
    if (!portal) return;
    setUpdatingJobId(job.id);
    try {
      const res = await OtherServicesService.updateJobStatusAndSchedule(job.id, {
        providerId: portal.provider.id,
        status: nextStatus
      });
      if (!res.success) {
        showNotice('error', res.error || 'Could not update booking status.');
        return;
      }
      await loadPortal(true);
      showNotice('success', `Job status updated to ${JOB_STATUS_LABELS[nextStatus] || nextStatus}.`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Could not update booking status.');
    } finally {
      setUpdatingJobId(null);
    }
  };

  const openScheduleEditor = (job: OtherServiceEnquiryJob) => {
    setEditingScheduleId(job.id);
    setSchedDate(job.scheduledDate ? job.scheduledDate.slice(0, 10) : '');
    setSchedTime(job.scheduledTime || '');
    setSchedSiteVisitDate(job.siteVisitDate ? job.siteVisitDate.slice(0, 10) : '');
    setSchedSiteVisitTime(job.siteVisitTime || '');
    setSchedStartDate(job.projectStartDate ? job.projectStartDate.slice(0, 10) : '');
    setSchedEndDate(job.projectEndDate ? job.projectEndDate.slice(0, 10) : '');
    setSchedNotes(job.providerNotes || '');
  };

  const handleSaveSchedule = async (job: OtherServiceEnquiryJob) => {
    if (!portal) return;
    setUpdatingJobId(job.id);
    try {
      const res = await OtherServicesService.updateJobStatusAndSchedule(job.id, {
        providerId: portal.provider.id,
        scheduledDate: schedDate || null,
        scheduledTime: schedTime || null,
        siteVisitDate: schedSiteVisitDate || null,
        siteVisitTime: schedSiteVisitTime || null,
        projectStartDate: schedStartDate || null,
        projectEndDate: schedEndDate || null,
        providerNotes: schedNotes || null
      });
      if (!res.success) {
        showNotice('error', res.error || 'Failed to save schedule.');
        return;
      }
      setEditingScheduleId(null);
      await loadPortal(true);
      showNotice('success', 'Schedule and appointment notes saved.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save schedule.');
    } finally {
      setUpdatingJobId(null);
    }
  };

  const openNewServiceForm = () => {
    setEditingService(null);
    setSvcTitle('');
    setSvcSubcategory(portal?.otherDetails.professionTitle || '');
    setSvcDescription('');
    setSvcPriceType('fixed');
    setSvcBasePrice('');
    setSvcUnit('');
    setSvcDurationText('');
    setSvcAreaText(portal?.otherDetails.serviceAreas || portal?.provider.city || '');
    setSvcPricingNotes('');
    setSvcPublishNow(true);
    setSvcImage(null);
    setSvcSessionFileId(null);
    setServiceFormOpen(true);
  };

  const openEditServiceForm = (svc: ServiceListing) => {
    setEditingService(svc);
    setSvcTitle(svc.title || '');
    setSvcSubcategory(svc.subcategory || '');
    setSvcDescription(svc.description || '');
    const pt = svc.priceType === 'hourly' ? 'hourly' : svc.priceType === 'quote' ? 'quote' : 'fixed';
    setSvcPriceType(pt);
    setSvcBasePrice(pt === 'quote' ? '' : String(svc.basePrice || ''));
    setSvcUnit(svc.unit || '');
    setSvcDurationText(svc.estimatedDurationText || '');
    setSvcAreaText(svc.serviceAreaText || '');
    setSvcPricingNotes(svc.pricingNotes || '');
    setSvcPublishNow(svc.isPublished !== false && svc.isAvailable !== false && !svc.isArchived);
    setSvcImage(
      svc.imageUrl
        ? { url: svc.imageUrl, fileId: svc.imagekitFileId, filePath: svc.imagekitFilePath }
        : null
    );
    setSvcSessionFileId(null);
    setServiceFormOpen(true);
  };

  const cancelServiceForm = async () => {
    if (svcSessionFileId && portal) {
      await ImageKitService.deleteImage(svcSessionFileId, { providerId: portal.provider.id }).catch(() => {});
    }
    setSvcSessionFileId(null);
    setServiceFormOpen(false);
    setEditingService(null);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portal) return;
    if (!svcTitle.trim()) {
      showNotice('error', 'Service title is required.');
      return;
    }
    const numericPrice = svcPriceType === 'quote' ? 0 : Number(svcBasePrice || 0);
    if (svcPriceType !== 'quote' && (!Number.isFinite(numericPrice) || numericPrice <= 0)) {
      showNotice('error', 'Enter a positive price for fixed or hourly services.');
      return;
    }
    setSavingService(true);
    try {
      const payload = {
        providerId: portal.provider.id,
        title: svcTitle.trim(),
        subcategory: svcSubcategory.trim() || undefined,
        description: svcDescription.trim() || undefined,
        priceType: svcPriceType,
        basePrice: numericPrice,
        unit: svcUnit.trim() || undefined,
        currency: portal.otherDetails.nativeCurrency || portal.provider.nativeCurrency || 'LKR',
        estimatedDurationText: svcDurationText.trim() || undefined,
        serviceAreaText: svcAreaText.trim() || undefined,
        pricingNotes: svcPricingNotes.trim() || undefined,
        isPublished: svcPublishNow,
        isAvailable: svcPublishNow,
        isArchived: false,
        imageUrl: svcImage?.url || undefined,
        imagekitFileId: svcImage?.fileId || undefined,
        imagekitFilePath: svcImage?.filePath || undefined
      };
      const res = editingService
        ? await OtherServicesService.updateService(editingService.id, payload)
        : await OtherServicesService.createService(payload);
      if (!res.success) {
        showNotice('error', res.error || 'Could not save service listing.');
        return;
      }
      setSvcSessionFileId(null);
      setServiceFormOpen(false);
      setEditingService(null);
      await loadPortal(true);
      showNotice('success', editingService ? 'Service listing updated.' : 'Service listing created.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Could not save service listing.');
    } finally {
      setSavingService(false);
    }
  };

  const handleChangeServiceStatus = async (svcId: string, status: 'published' | 'paused' | 'archived') => {
    if (!portal) return;
    setBusyServiceId(svcId);
    try {
      const res = await OtherServicesService.updateServiceStatus(svcId, status, portal.provider.id);
      if (!res.success) {
        showNotice('error', res.error || 'Could not update listing visibility.');
        return;
      }
      await loadPortal(true);
      showNotice(
        'success',
        status === 'published'
          ? 'Service listing published for customers.'
          : status === 'paused'
            ? 'Service listing paused and hidden from new customer discovery.'
            : 'Service listing archived.'
      );
    } catch (err: any) {
      showNotice('error', err?.message || 'Could not update listing visibility.');
    } finally {
      setBusyServiceId(null);
    }
  };

  const handleDeleteService = async (svcId: string) => {
    if (!portal) return;
    setBusyServiceId(svcId);
    try {
      const res = await OtherServicesService.deleteService(svcId, portal.provider.id);
      if (!res.success) {
        showNotice('error', res.error || 'Could not delete service listing.');
        return;
      }
      setConfirmDeleteServiceId(null);
      await loadPortal(true);
      showNotice('success', 'Service listing deleted.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Could not delete service listing.');
    } finally {
      setBusyServiceId(null);
    }
  };

  const openNewPortfolioForm = () => {
    setEditingPortfolio(null);
    setPortTitle('');
    setPortCategoryLabel(portal?.otherDetails.professionTitle || '');
    setPortDescription('');
    setPortTags('');
    setPortCompletionDate('');
    setPortLocationLabel(portal?.provider.city || '');
    setPortLinkedServiceId('');
    setPortIsPublished(true);
    setPortImage(null);
    setPortSessionFileId(null);
    setPortfolioFormOpen(true);
  };

  const openEditPortfolioForm = (item: OtherServicePortfolioItem) => {
    setEditingPortfolio(item);
    setPortTitle(item.title || '');
    setPortCategoryLabel(item.categoryLabel || '');
    setPortDescription(item.description || '');
    setPortTags((item.tags || []).join(', '));
    setPortCompletionDate(item.completionDate || '');
    setPortLocationLabel(item.locationLabel || '');
    setPortLinkedServiceId(item.serviceListingId || '');
    setPortIsPublished(item.isPublished !== false);
    setPortImage({
      url: item.imageUrl,
      fileId: item.imagekitFileId || undefined,
      filePath: item.imagekitFilePath || undefined
    });
    setPortSessionFileId(null);
    setPortfolioFormOpen(true);
  };

  const cancelPortfolioForm = async () => {
    if (portSessionFileId && portal) {
      await ImageKitService.deleteImage(portSessionFileId, { providerId: portal.provider.id }).catch(() => {});
    }
    setPortSessionFileId(null);
    setPortfolioFormOpen(false);
    setEditingPortfolio(null);
  };

  const handleSavePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portal) return;
    if (!portTitle.trim() || !portImage?.url) {
      showNotice('error', 'Portfolio title and uploaded work image are required.');
      return;
    }
    setSavingPortfolio(true);
    try {
      const payload = {
        providerId: portal.provider.id,
        title: portTitle.trim(),
        categoryLabel: portCategoryLabel.trim() || undefined,
        description: portDescription.trim() || undefined,
        tags: portTags.split(',').map((t) => t.trim()).filter(Boolean),
        completionDate: portCompletionDate.trim() || undefined,
        locationLabel: portLocationLabel.trim() || undefined,
        serviceListingId: portLinkedServiceId || undefined,
        imageUrl: portImage.url,
        imagekitFileId: portImage.fileId,
        imagekitFilePath: portImage.filePath,
        isPublished: portIsPublished
      };
      const res = editingPortfolio
        ? await OtherServicesService.updatePortfolioItem(editingPortfolio.id, payload)
        : await OtherServicesService.createPortfolioItem(payload);
      if (!res.success) {
        showNotice('error', res.error || 'Failed to save portfolio project.');
        return;
      }
      setPortSessionFileId(null);
      setPortfolioFormOpen(false);
      setEditingPortfolio(null);
      await loadPortal(true);
      showNotice('success', editingPortfolio ? 'Portfolio project updated.' : 'Completed work added to portfolio.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save portfolio project.');
    } finally {
      setSavingPortfolio(false);
    }
  };

  const handleTogglePortfolioVisibility = async (item: OtherServicePortfolioItem) => {
    if (!portal) return;
    setBusyPortfolioId(item.id);
    try {
      const res = await OtherServicesService.togglePortfolioVisibility(item.id, !item.isPublished, portal.provider.id);
      if (!res.success) {
        showNotice('error', res.error || 'Failed to update portfolio visibility.');
        return;
      }
      await loadPortal(true);
      showNotice('success', item.isPublished ? 'Portfolio item hidden from public view.' : 'Portfolio item published publicly.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update portfolio visibility.');
    } finally {
      setBusyPortfolioId(null);
    }
  };

  const handleDeletePortfolio = async (itemId: string) => {
    if (!portal) return;
    setBusyPortfolioId(itemId);
    try {
      const res = await OtherServicesService.deletePortfolioItem(itemId, portal.provider.id);
      if (!res.success) {
        showNotice('error', res.error || 'Failed to delete portfolio project.');
        return;
      }
      setConfirmDeletePortfolioId(null);
      await loadPortal(true);
      showNotice('success', 'Portfolio project deleted.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to delete portfolio project.');
    } finally {
      setBusyPortfolioId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portal) return;
    setSavingProfile(true);
    try {
      const res = await OtherServicesService.updateProfile({
        providerId: portal.provider.id,
        businessName: profBusinessName.trim(),
        professionTitle: profTitle.trim(),
        description: profDescription.trim(),
        serviceCategories: profCategories.split(',').map((s) => s.trim()).filter(Boolean),
        skills: profSkills.split(',').map((s) => s.trim()).filter(Boolean),
        qualificationsSummary: profQualifications.trim(),
        credentialReference: profCredentialRef.trim(),
        languagesSpoken: profLanguages.split(',').map((s) => s.trim()).filter(Boolean),
        serviceAreas: profServiceAreas.trim(),
        city: profCity.trim(),
        physicalAddress: profAddress.trim(),
        latitude: profLat ?? null,
        longitude: profLng ?? null,
        serviceRadiusKm: profRadiusKm,
        workingHours: profWorkingHours.trim(),
        weeklySchedule: profWeeklySchedule,
        availabilityNotes: profAvailabilityNotes.trim(),
        contactPreference: profContactPreference,
        contactPhone: profPhone.trim(),
        whatsappNumber: profWhatsapp.trim(),
        nativeCurrency: profCurrency.trim().toUpperCase() || 'LKR',
        siteVisitAvailable: profSiteVisit,
        remoteConsultationAvailable: profRemoteConsult,
        quoteTurnaroundNote: profQuoteTurnaround.trim(),
        isOnline: profIsOnline
      });
      if (!res.success) {
        showNotice('error', res.error || 'Failed to update profile settings.');
        return;
      }
      await loadPortal(true);
      showNotice('success', 'Provider profile & availability settings saved.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update profile settings.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-14 findora-glass rounded-2xl animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-24 findora-glass rounded-2xl animate-pulse" />
          ))}
        </div>
        <div className="h-72 findora-glass rounded-3xl animate-pulse" />
      </div>
    );
  }

  const currency = portal?.otherDetails.nativeCurrency || portal?.provider.nativeCurrency || 'LKR';
  const navTabs: Array<{ id: DashboardTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'enquiries', label: 'Enquiries & Quotes', count: portal?.metrics.openEnquiries },
    { id: 'bookings', label: 'Bookings & Schedule', count: portal?.metrics.confirmedBookings },
    { id: 'services', label: 'Service Listings', count: portal?.metrics.activeListings },
    { id: 'portfolio', label: 'Portfolio', count: portal?.portfolio.length },
    { id: 'feedback', label: 'Feedback', count: portal?.reviews.length },
    { id: 'profile', label: 'Profile & Availability' }
  ];

  return (
    <div className="min-h-[100dvh] text-[#31372B]">
      {/* Workspace Header & Tab Bar */}
      <div className="findora-glass rounded-none border-x-0 border-t-0 border-b border-[#31372B]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-[#5C6355] flex items-center gap-2">
              <span>Professional Services &amp; Trades</span>
              <span aria-hidden="true">·</span>
              <span>{portal?.otherDetails.professionTitle || 'Service Provider'}</span>
              {portal?.provider.city && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{portal.provider.city}</span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#31372B] tracking-tight truncate mt-0.5">
              {portal?.provider.businessName || portal?.provider.name || currentUser?.requestedProviderName || currentUser?.name || 'Services & Trades Workspace'}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void loadPortal(true)}
              disabled={refreshing}
              className="px-3.5 py-2 glass-btn-secondary text-[#31372B] text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#C93B2B] ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            {portal && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('services');
                  openNewServiceForm();
                }}
                className="px-4 py-2 findora-btn-coral text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Service</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean Single-Line Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto border-t border-[#31372B]/10">
          {navTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                  active
                    ? 'border-[#F95C4B] text-[#C93B2B]'
                    : 'border-transparent text-[#5C6355] hover:text-[#31372B]'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span className="font-mono tabular-nums text-[11px] text-[#5C6355]">{tab.count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {!portal ? (
          <SectionLoadError
            title="Section Data Unavailable"
            message={loadError || FRIENDLY_LISTINGS_ERROR}
            onRetry={() => void loadPortal(false)}
            isRetrying={loading || refreshing}
          />
        ) : (
          <>

        {feedbackBanner && (
          <div
            className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 text-xs backdrop-blur-sm ${
              feedbackBanner.type === 'success'
                ? 'bg-emerald-50/85 border-emerald-200/80 text-emerald-900'
                : 'bg-red-50/85 border-red-200/80 text-red-800'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              {feedbackBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
              )}
              <span>{feedbackBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-[#5C6355] hover:text-[#31372B] cursor-pointer transition-colors"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ==================== OVERVIEW TAB ==================== */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {(sectionErrors.provider || sectionErrors.details) && (
              <div
                role="alert"
                className="bg-amber-50/85 border border-amber-200/80 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Some provider profile details are temporarily unavailable.</span>{' '}
                    <span className="text-amber-800">{sectionErrors.provider || sectionErrors.details}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadPortal(true)}
                  className="px-3 py-1 bg-[#FAF7EE] border border-amber-300/80 hover:bg-amber-100/80 rounded-xl text-[11px] font-semibold text-amber-900 shrink-0 cursor-pointer transition-colors"
                >
                  Retry
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              <div className="glass-surface rounded-2xl p-4">
                <div className="text-xs text-[#5C6355] font-medium">Open Enquiries</div>
                <div className="text-2xl font-editorial font-bold font-mono tabular-nums text-[#31372B] mt-1">
                  {(sectionErrors.enquiries || sectionErrors.bookings) ? '—' : portal.metrics.openEnquiries}
                </div>
                <div className={`text-[11px] mt-1 ${(sectionErrors.enquiries || sectionErrors.bookings) ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                  {(sectionErrors.enquiries || sectionErrors.bookings) ? 'Unavailable' : 'Awaiting reply or quote'}
                </div>
              </div>
              <div className="glass-surface rounded-2xl p-4">
                <div className="text-xs text-[#5C6355] font-medium">Pending Quotes</div>
                <div className="text-2xl font-editorial font-bold font-mono tabular-nums text-[#31372B] mt-1">
                  {(sectionErrors.quotes || sectionErrors.enquiries) ? '—' : portal.metrics.pendingQuotes}
                </div>
                <div className={`text-[11px] mt-1 ${(sectionErrors.quotes || sectionErrors.enquiries) ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                  {(sectionErrors.quotes || sectionErrors.enquiries) ? 'Unavailable' : 'Draft or awaiting client'}
                </div>
              </div>
              <div className="glass-surface rounded-2xl p-4">
                <div className="text-xs text-[#5C6355] font-medium">Confirmed Bookings</div>
                <div className="text-2xl font-editorial font-bold font-mono tabular-nums text-[#C93B2B] mt-1">
                  {(sectionErrors.enquiries || sectionErrors.bookings) ? '—' : portal.metrics.confirmedBookings}
                </div>
                <div className={`text-[11px] mt-1 ${(sectionErrors.enquiries || sectionErrors.bookings) ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                  {(sectionErrors.enquiries || sectionErrors.bookings) ? 'Unavailable' : 'Approved to proceed'}
                </div>
              </div>
              <div className="glass-surface rounded-2xl p-4">
                <div className="text-xs text-[#5C6355] font-medium">Upcoming Work</div>
                <div className="text-2xl font-editorial font-bold font-mono tabular-nums text-[#31372B] mt-1">
                  {(sectionErrors.enquiries || sectionErrors.bookings) ? '—' : portal.metrics.upcomingWork}
                </div>
                <div className={`text-[11px] mt-1 ${(sectionErrors.enquiries || sectionErrors.bookings) ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                  {(sectionErrors.enquiries || sectionErrors.bookings) ? 'Unavailable' : 'Scheduled or in progress'}
                </div>
              </div>
              <div className="glass-surface rounded-2xl p-4">
                <div className="text-xs text-[#5C6355] font-medium">Active Listings</div>
                <div className="text-2xl font-editorial font-bold font-mono tabular-nums text-[#31372B] mt-1">
                  {sectionErrors.services ? '—' : portal.metrics.activeListings}
                </div>
                <div className={`text-[11px] mt-1 ${sectionErrors.services ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                  {sectionErrors.services
                    ? 'Unavailable'
                    : portal.metrics.pausedListings > 0
                    ? `${portal.metrics.pausedListings} paused`
                    : 'Published on marketplace'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Recent Enquiries & Quotations */}
              <div className="lg:col-span-7 findora-glass rounded-3xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#31372B]/10 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-editorial font-bold text-[#31372B]">Recent Enquiries &amp; Quotes</h2>
                    <p className="text-xs text-[#5C6355]">Latest customer requests and active quotations</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('enquiries')}
                    className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Manage all
                  </button>
                </div>

                {(sectionErrors.enquiries || sectionErrors.bookings) && portal.enquiries.length === 0 ? (
                  <div className="p-4">
                    <SectionLoadError
                      compact
                      title="Enquiries Unavailable"
                      message={sectionErrors.enquiries || sectionErrors.bookings}
                      onRetry={() => void loadPortal(true)}
                    />
                  </div>
                ) : portal.enquiries.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <MessageSquare className="w-6 h-6 text-[#5C6355] mx-auto" />
                    <div className="text-xs font-semibold text-[#31372B]">No customer enquiries yet</div>
                    <p className="text-xs text-[#5C6355] max-w-sm mx-auto">
                      Ensure at least one service listing is published and your profile availability is up to date so customers can contact you.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#31372B]/10">
                    {portal.enquiries.slice(0, 5).map((job) => (
                      <div key={job.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAF7EE]/60 transition-colors">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#31372B] truncate">
                            {job.customerName}
                            {job.serviceTitle ? ` · ${job.serviceTitle}` : ''}
                          </div>
                          <div className="text-[11px] text-[#5C6355] mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono tabular-nums">{job.createdAt.slice(0, 10)}</span>
                            <span aria-hidden="true">·</span>
                            <span className={`font-semibold ${getJobStatusStyle(job.workflowStatus)}`}>
                              {JOB_STATUS_LABELS[job.workflowStatus] || job.workflowStatus}
                            </span>
                            {job.quote && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {formatMoney(job.quote.currency, job.quote.totalAmount)} ({QUOTE_STATUS_LABELS[job.quote.status] || job.quote.status})
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedJobId(job.id);
                              setActiveTab('enquiries');
                            }}
                            className="px-3 py-1.5 glass-btn-secondary rounded-xl text-[11px] font-semibold text-[#31372B] cursor-pointer"
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Upcoming Confirmed Schedule & Profile Readiness */}
              <div className="lg:col-span-5 space-y-6">
                <div className="findora-glass rounded-3xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#31372B]/10 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-editorial font-bold text-[#31372B]">Upcoming Work</h2>
                      <p className="text-xs text-[#5C6355]">Confirmed appointments and active jobs</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('bookings')}
                      className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      View schedule
                    </button>
                  </div>

                  {(sectionErrors.bookings || sectionErrors.enquiries) && portal.enquiries.length === 0 ? (
                    <div className="p-4">
                      <SectionLoadError
                        compact
                        title="Schedule Unavailable"
                        message={sectionErrors.bookings || sectionErrors.enquiries}
                        onRetry={() => void loadPortal(true)}
                      />
                    </div>
                  ) : portal.enquiries.filter((e) => ['accepted', 'confirmed', 'scheduled', 'in_progress'].includes(e.workflowStatus)).length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#5C6355]">
                      No confirmed or in-progress jobs scheduled right now.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#31372B]/10">
                      {portal.enquiries
                        .filter((e) => ['accepted', 'confirmed', 'scheduled', 'in_progress'].includes(e.workflowStatus))
                        .slice(0, 4)
                        .map((job) => (
                          <div key={job.id} className="px-5 py-3 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#31372B] truncate">
                                {job.serviceTitle || 'Service Appointment'}
                              </div>
                              <div className="text-[11px] text-[#5C6355] mt-0.5 font-mono tabular-nums">
                                {job.scheduledDate || job.siteVisitDate || job.projectStartDate || 'Date TBD'}
                                {job.scheduledTime ? ` · ${job.scheduledTime}` : ''} · {job.customerName}
                              </div>
                            </div>
                            <span className={`text-[11px] font-semibold shrink-0 ${getJobStatusStyle(job.workflowStatus)}`}>
                              {JOB_STATUS_LABELS[job.workflowStatus] || job.workflowStatus}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                <div className="findora-glass rounded-3xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-editorial font-bold text-[#31372B]">Profile &amp; Reputation Snapshot</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('profile')}
                      className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                    >
                      Edit profile
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#31372B]/10">
                    <div>
                      <div className="text-[#5C6355]">Completed Jobs</div>
                      <div className="font-bold font-mono tabular-nums text-[#31372B] text-base mt-0.5">
                        {portal.metrics.completedJobs}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#5C6355]">Verified Reviews</div>
                      <div className="font-bold font-mono tabular-nums text-[#31372B] text-base mt-0.5">
                        {portal.metrics.averageRating != null
                          ? `${portal.metrics.averageRating} / 5 (${portal.metrics.reviewCount})`
                          : `${portal.metrics.reviewCount} reviews`}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-[#5C6355] pt-2 border-t border-[#31372B]/10">
                    {portal.otherDetails.credentialsVerifiedByPlatform
                      ? 'Credentials status: Verified by platform.'
                      : 'Self-reported qualifications & skills are shown to customers as unverified provider statements.'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== ENQUIRIES & QUOTES TAB ==================== */}
        {activeTab === 'enquiries' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 p-1.5 findora-glass rounded-2xl overflow-x-auto">
                {[
                  { id: 'all', label: 'All Enquiries' },
                  { id: 'open', label: 'New Requests' },
                  { id: 'quoted', label: 'Quoted' },
                  { id: 'accepted', label: 'Accepted / Active' },
                  { id: 'closed', label: 'Completed / Cancelled' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setEnquiryFilter(f.id as any)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer transition-colors ${
                      enquiryFilter === f.id
                        ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                        : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {sectionErrors.enquiries && portal.enquiries.length === 0 ? (
              <SectionLoadError
                title="Unable to Load Enquiries"
                message={sectionErrors.enquiries}
                onRetry={() => void loadPortal(true)}
              />
            ) : filteredEnquiries.length === 0 ? (
              <div className="findora-glass rounded-3xl p-10 text-center space-y-2">
                <FileText className="w-7 h-7 text-[#5C6355] mx-auto" />
                <div className="text-base font-editorial font-bold text-[#31372B]">No enquiries match this filter</div>
                <p className="text-xs text-[#5C6355]">Customer enquiries and quote requests for your services will appear here.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Queue */}
                <div className="lg:col-span-4 findora-glass rounded-3xl divide-y divide-[#31372B]/10 overflow-hidden">
                  {filteredEnquiries.map((job) => {
                    const isSelected = selectedJob?.id === job.id;
                    return (
                      <button
                        key={job.id}
                        type="button"
                        onClick={() => setSelectedJobId(job.id)}
                        className={`w-full text-left p-4 transition-colors cursor-pointer ${
                          isSelected ? 'bg-[#F95C4B]/10' : 'hover:bg-[#FAF7EE]/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#31372B] truncate">{job.customerName}</div>
                            <div className="text-[11px] text-[#5C6355] truncate mt-0.5">
                              {job.serviceTitle || 'Custom Service Request'}
                            </div>
                          </div>
                          <span className={`text-[10px] font-semibold shrink-0 ${getJobStatusStyle(job.workflowStatus)}`}>
                            {JOB_STATUS_LABELS[job.workflowStatus] || job.workflowStatus}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-[#5C6355] font-mono tabular-nums">
                          <span>{job.createdAt.slice(0, 10)}</span>
                          {job.quote ? (
                            <span className="font-semibold text-[#31372B]">
                              {formatMoney(job.quote.currency, job.quote.totalAmount)}
                            </span>
                          ) : job.estimatedBudget ? (
                            <span>Budget {formatMoney(job.currency, job.estimatedBudget)}</span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Right Detail, Thread & Quote Builder */}
                {selectedJob && (
                  <div className="lg:col-span-8 space-y-5">
                    {/* Customer Brief */}
                    <div className="findora-glass rounded-3xl p-5 sm:p-6 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#31372B]/10">
                        <div>
                          <div className="text-xs text-[#5C6355]">
                            Enquiry #{selectedJob.id.slice(0, 8)} · Received{' '}
                            <span className="font-mono tabular-nums">{selectedJob.createdAt.slice(0, 10)}</span>
                          </div>
                          <h2 className="text-lg font-editorial font-bold text-[#31372B] mt-0.5">
                            {selectedJob.serviceTitle || 'Custom Service Enquiry'}
                          </h2>
                        </div>
                        <span className={`text-xs font-semibold ${getJobStatusStyle(selectedJob.workflowStatus)}`}>
                          {JOB_STATUS_LABELS[selectedJob.workflowStatus] || selectedJob.workflowStatus}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-[#5C6355]">Customer:</span>{' '}
                          <span className="font-semibold text-[#31372B]">{selectedJob.customerName}</span>
                        </div>
                        {selectedJob.customerPhone && (
                          <div>
                            <span className="text-[#5C6355]">Phone:</span>{' '}
                            <span className="font-mono font-semibold text-[#31372B]">{selectedJob.customerPhone}</span>
                          </div>
                        )}
                        {selectedJob.address && (
                          <div className="sm:col-span-2">
                            <span className="text-[#5C6355]">Location:</span>{' '}
                            <span className="font-medium text-[#31372B]">{selectedJob.address}</span>
                          </div>
                        )}
                        {selectedJob.scheduledDate && (
                          <div>
                            <span className="text-[#5C6355]">Requested Date:</span>{' '}
                            <span className="font-mono tabular-nums font-medium text-[#31372B]">
                              {selectedJob.scheduledDate.slice(0, 10)}
                              {selectedJob.scheduledTime ? ` · ${selectedJob.scheduledTime}` : ''}
                            </span>
                          </div>
                        )}
                        {selectedJob.estimatedBudget != null && selectedJob.estimatedBudget > 0 && (
                          <div>
                            <span className="text-[#5C6355]">Customer Budget:</span>{' '}
                            <span className="font-mono tabular-nums font-semibold text-[#31372B]">
                              {formatMoney(selectedJob.currency, selectedJob.estimatedBudget)}
                            </span>
                          </div>
                        )}
                      </div>

                      {selectedJob.notes && (
                        <div className="p-3.5 glass-surface rounded-2xl text-xs text-[#31372B] leading-relaxed">
                          <div className="text-[11px] font-semibold text-[#5C6355] mb-1">Customer Request Notes</div>
                          {selectedJob.notes}
                        </div>
                      )}
                    </div>

                    {/* Follow-up Questions & Messages */}
                    <div className="findora-glass rounded-3xl p-5 sm:p-6 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-editorial font-bold text-[#31372B]">Follow-Up Questions &amp; Messages</h3>
                        <span className="text-xs font-mono tabular-nums text-[#5C6355]">
                          {selectedJob.messages.length} messages
                        </span>
                      </div>

                      {selectedJob.messages.length === 0 ? (
                        <p className="text-xs text-[#5C6355] py-2">
                          No messages yet. Ask clarifying questions about scope, site access, or timing before issuing a quote.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                          {selectedJob.messages.map((m) => (
                            <div
                              key={m.id}
                              className={`p-3 rounded-2xl border text-xs ${
                                m.senderRole === 'provider' || m.senderRole === 'admin'
                                  ? 'bg-[#F95C4B]/10 border-[#F95C4B]/20 ml-6'
                                  : 'glass-surface mr-6'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C6355] mb-1">
                                <span className="font-semibold text-[#31372B]">{m.senderName}</span>
                                <span className="font-mono tabular-nums">{m.createdAt.slice(0, 16).replace('T', ' ')}</span>
                              </div>
                              <div className="text-[#31372B] whitespace-pre-wrap">{m.message}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      <form onSubmit={handleSendMessage} className="flex gap-2 pt-2 border-t border-[#31372B]/10">
                        <input
                          type="text"
                          value={messageDraft}
                          onChange={(e) => setMessageDraft(e.target.value)}
                          placeholder="Ask a follow-up question or confirm arrival window..."
                          className="flex-1 px-3 py-2 glass-input rounded-xl text-xs"
                        />
                        <button
                          type="submit"
                          disabled={sendingMessage || !messageDraft.trim()}
                          className="px-4 py-2 bg-[#31372B] hover:bg-[#31372B]/90 text-[#FAF7EE] text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
                        >
                          {sendingMessage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                          <span>Send</span>
                        </button>
                      </form>
                    </div>

                    {/* Quotation Builder */}
                    <div className="findora-glass rounded-3xl p-5 sm:p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#31372B]/10">
                        <div>
                          <h3 className="text-base font-editorial font-bold text-[#31372B]">Quotation Builder</h3>
                          <p className="text-xs text-[#5C6355]">
                            {selectedJob.quote
                              ? `Quote ${selectedJob.quote.quoteNumber}`
                              : 'Prepare a structured quote with optional expiry date'}
                          </p>
                        </div>
                        {selectedJob.quote && (
                          <span className={`text-xs font-semibold ${getQuoteStatusStyle(selectedJob.quote.status)}`}>
                            {QUOTE_STATUS_LABELS[selectedJob.quote.status] || selectedJob.quote.status}
                          </span>
                        )}
                      </div>

                      {selectedJob.quote?.customerDecisionNote && (
                        <div className="p-3 glass-surface rounded-xl text-xs">
                          <span className="font-semibold text-[#31372B]">Customer Decision Note:</span>{' '}
                          <span className="text-[#5C6355]">{selectedJob.quote.customerDecisionNote}</span>
                        </div>
                      )}

                      {selectedJob.quote?.status === 'accepted' ? (
                        <div className="p-4 bg-emerald-50/85 border border-emerald-200/80 rounded-2xl text-xs text-emerald-900 space-y-1">
                          <div className="font-bold">
                            Accepted Quotation ({selectedJob.quote.quoteNumber}) ·{' '}
                            <span className="font-mono tabular-nums">
                              {formatMoney(selectedJob.quote.currency, selectedJob.quote.totalAmount)}
                            </span>
                          </div>
                          <p>Customer accepted this quote. Use the Bookings &amp; Schedule tab to confirm timing and progress job status.</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Quote Title</label>
                              <input
                                type="text"
                                value={quoteTitle}
                                onChange={(e) => setQuoteTitle(e.target.value)}
                                className="w-full px-3 py-2 glass-input rounded-xl text-xs"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Valid Until</label>
                                <input
                                  type="date"
                                  value={quoteValidUntil}
                                  onChange={(e) => setQuoteValidUntil(e.target.value)}
                                  className="w-full px-2.5 py-2 glass-input rounded-xl text-xs font-mono"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Est. Duration</label>
                                <input
                                  type="text"
                                  value={quoteEstDuration}
                                  onChange={(e) => setQuoteEstDuration(e.target.value)}
                                  placeholder="e.g. 2 days"
                                  className="w-full px-2.5 py-2 glass-input rounded-xl text-xs"
                                />
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Scope Summary</label>
                            <textarea
                              rows={2}
                              value={quoteScope}
                              onChange={(e) => setQuoteScope(e.target.value)}
                              placeholder="Clear summary of included work, exclusions, and deliverables..."
                              className="w-full px-3 py-2 glass-input rounded-xl text-xs"
                            />
                          </div>

                          {/* Line Items */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-semibold text-[#5C6355]">Itemized Pricing Breakdown</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setQuoteLines((prev) => [
                                    ...prev,
                                    {
                                      id: `li_${Date.now()}_${prev.length}`,
                                      description: '',
                                      category: 'labor',
                                      unit: 'unit',
                                      quantity: 1,
                                      unitPrice: 0,
                                      lineTotal: 0
                                    }
                                  ])
                                }
                                className="text-xs font-semibold text-[#C93B2B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Line Item</span>
                              </button>
                            </div>

                            {quoteLines.length > 0 ? (
                              <div className="space-y-2">
                                {quoteLines.map((li, idx) => (
                                  <div key={li.id} className="grid grid-cols-12 gap-2 items-center">
                                    <input
                                      type="text"
                                      value={li.description}
                                      onChange={(e) =>
                                        setQuoteLines((prev) =>
                                          prev.map((row, i) => (i === idx ? { ...row, description: e.target.value } : row))
                                        )
                                      }
                                      placeholder="Work or item description"
                                      className="col-span-12 sm:col-span-5 px-2.5 py-1.5 glass-input rounded-lg text-xs"
                                    />
                                    <input
                                      type="number"
                                      min="0.1"
                                      step="0.5"
                                      value={li.quantity}
                                      onChange={(e) =>
                                        setQuoteLines((prev) =>
                                          prev.map((row, i) =>
                                            i === idx ? { ...row, quantity: Number(e.target.value) || 0 } : row
                                          )
                                        )
                                      }
                                      className="col-span-4 sm:col-span-2 px-2 py-1.5 glass-input rounded-lg text-xs font-mono tabular-nums"
                                    />
                                    <input
                                      type="text"
                                      value={li.unit || 'unit'}
                                      onChange={(e) =>
                                        setQuoteLines((prev) =>
                                          prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row))
                                        )
                                      }
                                      className="col-span-4 sm:col-span-2 px-2 py-1.5 glass-input rounded-lg text-xs"
                                    />
                                    <input
                                      type="number"
                                      min="0"
                                      step="50"
                                      value={li.unitPrice}
                                      onChange={(e) =>
                                        setQuoteLines((prev) =>
                                          prev.map((row, i) =>
                                            i === idx ? { ...row, unitPrice: Number(e.target.value) || 0 } : row
                                          )
                                        )
                                      }
                                      className="col-span-3 sm:col-span-2 px-2 py-1.5 glass-input rounded-lg text-xs font-mono tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setQuoteLines((prev) => prev.filter((_, i) => i !== idx))}
                                      className="col-span-1 p-1.5 text-[#5C6355] hover:text-red-600 cursor-pointer flex justify-center transition-colors"
                                      aria-label="Remove line item"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div>
                                <label className="block text-[11px] text-[#5C6355] mb-1">
                                  Total Quote Amount ({currency})
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  value={quoteFlatAmount}
                                  onChange={(e) => setQuoteFlatAmount(e.target.value)}
                                  className="w-full sm:w-56 px-3 py-2 glass-input rounded-xl text-xs font-mono tabular-nums"
                                />
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-2 border-t border-[#31372B]/10">
                            <label className="inline-flex items-center gap-2 text-xs text-[#31372B] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={quoteIsFinal}
                                onChange={(e) => setQuoteIsFinal(e.target.checked)}
                                className="rounded accent-[#F95C4B]"
                              />
                              <span>Confirm as final fixed quotation price</span>
                            </label>
                            <div className="text-right">
                              <span className="text-xs text-[#5C6355]">Quote Total: </span>
                              <span className="text-base font-bold font-mono tabular-nums text-[#C93B2B]">
                                {formatMoney(currency, liveQuoteTotal)}
                              </span>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Terms / Notes</label>
                            <input
                              type="text"
                              value={quoteNotes}
                              onChange={(e) => setQuoteNotes(e.target.value)}
                              placeholder="Optional terms, site requirements, or schedule conditions..."
                              className="w-full px-3 py-2 glass-input rounded-xl text-xs"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-2">
                            <button
                              type="button"
                              disabled={savingQuote}
                              onClick={() => void handleSaveOrSendQuote('send_to_customer')}
                              className="px-4 py-2 findora-btn-coral text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              {savingQuote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                              <span>{selectedJob.quote ? 'Send Updated Quote' : 'Send Quote to Customer'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={savingQuote}
                              onClick={() => void handleSaveOrSendQuote('save_draft')}
                              className="px-3.5 py-2 glass-btn-secondary text-[#31372B] text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                            >
                              Save Draft
                            </button>
                            {selectedJob.quote && selectedJob.quote.status !== 'expired' && (
                              <button
                                type="button"
                                disabled={savingQuote}
                                onClick={() => void handleSaveOrSendQuote('mark_expired')}
                                className="px-3.5 py-2 border border-red-200/80 bg-red-50/80 hover:bg-red-100/80 text-red-700 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 transition-colors"
                              >
                                Mark Expired
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== BOOKINGS & SCHEDULE TAB ==================== */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1.5 findora-glass rounded-2xl overflow-x-auto">
                {[
                  { id: 'all', label: 'All Bookings' },
                  { id: 'confirmed', label: 'Confirmed / Scheduled' },
                  { id: 'in_progress', label: 'In Progress' },
                  { id: 'completed', label: 'Completed' },
                  { id: 'cancelled', label: 'Cancelled' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setBookingFilter(f.id as any)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      bookingFilter === f.id
                        ? 'bg-[#31372B] text-[#FAF7EE] shadow-sm'
                        : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {(sectionErrors.bookings || sectionErrors.enquiries) && portal.enquiries.length === 0 ? (
              <SectionLoadError
                title="Unable to Load Bookings"
                message={sectionErrors.bookings || sectionErrors.enquiries}
                onRetry={() => void loadPortal(true)}
              />
            ) : filteredBookings.length === 0 ? (
              <div className="findora-glass rounded-2xl p-10 text-center space-y-2">
                <Calendar className="w-7 h-7 text-[#5C6355] mx-auto" />
                <div className="text-sm font-bold font-editorial text-[#31372B]">No bookings in this view</div>
                <p className="text-xs text-[#5C6355]">Accepted quotes and scheduled appointments will appear here.</p>
              </div>
            ) : (
              <div className="findora-glass rounded-2xl divide-y divide-[#31372B]/10 overflow-hidden">
                {filteredBookings.map((job) => {
                  const isEditingThis = editingScheduleId === job.id;
                  const isQuoteRequiredPending =
                    (job.bookingType === 'quote_request' || job.servicePriceType === 'quote' || Boolean(job.quote)) &&
                    job.quote?.status !== 'accepted';

                  return (
                    <div key={job.id} className="p-5 space-y-3 hover:bg-[#FAF7EE]/40 transition-colors">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-bold font-editorial text-[#31372B]">
                              {job.serviceTitle || 'Service Appointment'}
                            </span>
                            <span aria-hidden="true" className="text-[#5C6355]">·</span>
                            <span className={`text-[11px] font-semibold ${getJobStatusStyle(job.workflowStatus)}`}>
                              {JOB_STATUS_LABELS[job.workflowStatus] || job.workflowStatus}
                            </span>
                          </div>
                          <div className="text-xs text-[#5C6355] flex flex-wrap items-center gap-2">
                            <span className="font-medium text-[#31372B]">{job.customerName}</span>
                            {job.customerPhone && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{job.customerPhone}</span>
                              </>
                            )}
                            {job.address && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{job.address}</span>
                              </>
                            )}
                          </div>
                          <div className="text-[11px] text-[#5C6355] font-mono tabular-nums flex flex-wrap items-center gap-3">
                            <span>
                              Appointment: {job.scheduledDate ? job.scheduledDate.slice(0, 10) : 'TBD'}
                              {job.scheduledTime ? ` at ${job.scheduledTime}` : ''}
                            </span>
                            {job.siteVisitDate && (
                              <span>
                                · Site Visit: {job.siteVisitDate.slice(0, 10)}
                                {job.siteVisitTime ? ` ${job.siteVisitTime}` : ''}
                              </span>
                            )}
                            {job.totalAmount > 0 && (
                              <span>· Amount: {formatMoney(job.currency, job.totalAmount)}</span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => (isEditingThis ? setEditingScheduleId(null) : openScheduleEditor(job))}
                            className="glass-btn-secondary px-3 py-1.5 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {isEditingThis ? 'Close Schedule' : 'Schedule & Notes'}
                          </button>

                          {job.workflowStatus === 'requested' || job.workflowStatus === 'accepted' || job.workflowStatus === 'quoted' ? (
                            <button
                              type="button"
                              disabled={updatingJobId === job.id || isQuoteRequiredPending}
                              onClick={() => void handleUpdateJobStatus(job, 'confirmed')}
                              title={
                                isQuoteRequiredPending
                                  ? 'Quote-based jobs require customer acceptance of the active quotation before confirming.'
                                  : undefined
                              }
                              className="findora-btn-coral px-3 py-1.5 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                            >
                              Confirm Booking
                            </button>
                          ) : null}

                          {['confirmed', 'scheduled', 'accepted'].includes(job.workflowStatus) && !isQuoteRequiredPending && (
                            <button
                              type="button"
                              disabled={updatingJobId === job.id}
                              onClick={() => void handleUpdateJobStatus(job, 'in_progress')}
                              className="findora-btn-obsidian px-3 py-1.5 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              Start Work
                            </button>
                          )}

                          {['confirmed', 'scheduled', 'in_progress'].includes(job.workflowStatus) && !isQuoteRequiredPending && (
                            <button
                              type="button"
                              disabled={updatingJobId === job.id}
                              onClick={() => void handleUpdateJobStatus(job, 'completed')}
                              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-[#FAF7EE] text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                            >
                              Mark Completed
                            </button>
                          )}

                          {!['completed', 'cancelled'].includes(job.workflowStatus) && (
                            <button
                              type="button"
                              disabled={updatingJobId === job.id}
                              onClick={() => void handleUpdateJobStatus(job, 'cancelled')}
                              className="px-3 py-1.5 border border-red-200/80 bg-red-50/80 hover:bg-red-100/80 text-red-700 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>

                      {isQuoteRequiredPending && !['completed', 'cancelled'].includes(job.workflowStatus) && (
                        <div className="text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-xl px-3.5 py-2">
                          Awaiting customer acceptance of your quotation before confirming or starting work.{' '}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedJobId(job.id);
                              setActiveTab('enquiries');
                            }}
                            className="font-semibold underline cursor-pointer"
                          >
                            Review quote
                          </button>
                        </div>
                      )}

                      {isEditingThis && (
                        <div className="pt-3 border-t border-[#31372B]/10 grid grid-cols-1 sm:grid-cols-3 gap-3 glass-surface p-4 rounded-2xl">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Appointment Date</label>
                            <input
                              type="date"
                              value={schedDate}
                              onChange={(e) => setSchedDate(e.target.value)}
                              className="glass-input w-full px-2.5 py-1.5 rounded-xl text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Appointment Time</label>
                            <input
                              type="time"
                              value={schedTime}
                              onChange={(e) => setSchedTime(e.target.value)}
                              className="glass-input w-full px-2.5 py-1.5 rounded-xl text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Site Visit Date</label>
                            <input
                              type="date"
                              value={schedSiteVisitDate}
                              onChange={(e) => setSchedSiteVisitDate(e.target.value)}
                              className="glass-input w-full px-2.5 py-1.5 rounded-xl text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Site Visit Time</label>
                            <input
                              type="time"
                              value={schedSiteVisitTime}
                              onChange={(e) => setSchedSiteVisitTime(e.target.value)}
                              className="glass-input w-full px-2.5 py-1.5 rounded-xl text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Work Start Date</label>
                            <input
                              type="date"
                              value={schedStartDate}
                              onChange={(e) => setSchedStartDate(e.target.value)}
                              className="glass-input w-full px-2.5 py-1.5 rounded-xl text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Work End Date</label>
                            <input
                              type="date"
                              value={schedEndDate}
                              onChange={(e) => setSchedEndDate(e.target.value)}
                              className="glass-input w-full px-2.5 py-1.5 rounded-xl text-xs font-mono"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Provider Job Notes</label>
                            <textarea
                              rows={2}
                              value={schedNotes}
                              onChange={(e) => setSchedNotes(e.target.value)}
                              placeholder="Internal arrival instructions, tools required, or customer notes..."
                              className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                            />
                          </div>
                          <div className="sm:col-span-3 flex items-center gap-2">
                            <button
                              type="button"
                              disabled={updatingJobId === job.id}
                              onClick={() => void handleSaveSchedule(job)}
                              className="findora-btn-coral px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              Save Schedule
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingScheduleId(null)}
                              className="glass-btn-secondary px-3 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== SERVICE LISTINGS TAB ==================== */}
        {activeTab === 'services' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1.5 findora-glass rounded-2xl overflow-x-auto">
                {[
                  { id: 'active', label: 'Published' },
                  { id: 'paused', label: 'Paused' },
                  { id: 'archived', label: 'Archived' },
                  { id: 'all', label: 'All Listings' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setServiceStatusFilter(f.id as any)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      serviceStatusFilter === f.id
                        ? 'bg-[#31372B] text-[#FAF7EE] shadow-sm'
                        : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {!serviceFormOpen && (
                <button
                  type="button"
                  onClick={openNewServiceForm}
                  className="findora-btn-coral px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Service Listing</span>
                </button>
              )}
            </div>

            {serviceFormOpen && (
              <form onSubmit={handleSaveService} className="findora-glass rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#31372B]/10">
                  <h2 className="text-base font-bold font-editorial text-[#31372B]">
                    {editingService ? 'Edit Service Listing' : 'New Service Listing'}
                  </h2>
                  <button type="button" onClick={() => void cancelServiceForm()} className="text-[#5C6355] hover:text-[#31372B] cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Service Title *</label>
                    <input
                      type="text"
                      required
                      value={svcTitle}
                      onChange={(e) => setSvcTitle(e.target.value)}
                      placeholder="e.g. Home Electrical Rewiring & Safety Inspection"
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Specialty / Subcategory</label>
                    <input
                      type="text"
                      value={svcSubcategory}
                      onChange={(e) => setSvcSubcategory(e.target.value)}
                      placeholder="e.g. Electrical, Plumbing, Tax Consulting, Landscaping"
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Service Description</label>
                  <textarea
                    rows={3}
                    value={svcDescription}
                    onChange={(e) => setSvcDescription(e.target.value)}
                    placeholder="Explain what is included, deliverables, customer requirements, and turnaround..."
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Pricing Model</label>
                    <select
                      value={svcPriceType}
                      onChange={(e) => setSvcPriceType(e.target.value as any)}
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                    >
                      <option value="fixed">Fixed Price</option>
                      <option value="hourly">Hourly Rate</option>
                      <option value="quote">Quote Required</option>
                    </select>
                  </div>
                  {svcPriceType !== 'quote' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Price ({currency}) *</label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={svcBasePrice}
                        onChange={(e) => setSvcBasePrice(e.target.value)}
                        className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono tabular-nums"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Estimated Duration</label>
                    <input
                      type="text"
                      value={svcDurationText}
                      onChange={(e) => setSvcDurationText(e.target.value)}
                      placeholder="e.g. 2 - 3 hours"
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Service Area</label>
                    <input
                      type="text"
                      value={svcAreaText}
                      onChange={(e) => setSvcAreaText(e.target.value)}
                      placeholder="e.g. Colombo & Gampaha"
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Unit / Pricing Notes</label>
                      <input
                        type="text"
                        value={svcPricingNotes}
                        onChange={(e) => setSvcPricingNotes(e.target.value)}
                        placeholder="e.g. Site visit inspection included within 10km"
                        className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-[#31372B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={svcPublishNow}
                        onChange={(e) => setSvcPublishNow(e.target.checked)}
                        className="rounded border-[#31372B]/20 accent-[#F95C4B]"
                      />
                      <span>Publish immediately for customer discovery &amp; bookings</span>
                    </label>
                  </div>

                  <div>
                    <ServiceImageUpload
                      uploadType="other_service"
                      providerId={portal.provider.id}
                      value={svcImage}
                      label="Service Cover Image (Optional)"
                      onUploadComplete={(asset) => {
                        setSvcImage(asset);
                        if (asset.fileId) setSvcSessionFileId(asset.fileId);
                      }}
                      onRemove={() => setSvcImage(null)}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2 border-t border-[#31372B]/10">
                  <button
                    type="submit"
                    disabled={savingService}
                    className="findora-btn-coral px-5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {savingService && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{editingService ? 'Save Service Changes' : 'Create Service'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void cancelServiceForm()}
                    className="glass-btn-secondary px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {sectionErrors.services && portal.services.length === 0 ? (
              <SectionLoadError
                title="Unable to Load Service Listings"
                message={sectionErrors.services}
                onRetry={() => void loadPortal(true)}
              />
            ) : filteredServices.length === 0 ? (
              <div className="findora-glass rounded-2xl p-10 text-center space-y-3">
                <Layers className="w-7 h-7 text-[#5C6355] mx-auto" />
                <div className="text-sm font-bold font-editorial text-[#31372B]">No {serviceStatusFilter === 'all' ? '' : serviceStatusFilter} service listings</div>
                <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                  Publish services with transparent fixed, hourly, or quote-required pricing so customers can book or request an estimate.
                </p>
                {serviceStatusFilter !== 'archived' && !serviceFormOpen && (
                  <button
                    type="button"
                    onClick={openNewServiceForm}
                    className="findora-btn-coral px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Service Listing</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="findora-glass rounded-2xl divide-y divide-[#31372B]/10 overflow-hidden">
                {filteredServices.map((svc) => {
                  const isArchived = Boolean(svc.isArchived);
                  const isPublished = !isArchived && svc.isPublished !== false && svc.isAvailable !== false;
                  const stateLabel = isArchived ? 'Archived' : isPublished ? 'Published' : 'Paused';
                  return (
                    <div key={svc.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAF7EE]/40 transition-colors">
                      <div className="flex items-start gap-4 min-w-0">
                        {svc.imageUrl ? (
                          <img
                            src={svc.imageUrl}
                            alt={svc.title}
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 rounded-xl object-cover border border-[#31372B]/10 shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-[#FAF7EE] via-[#E8DEC8]/70 to-[#F95C4B]/15 border border-[#31372B]/10 flex items-center justify-center shrink-0 text-[#5C6355]">
                            <Briefcase className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold font-editorial text-[#31372B] truncate">{svc.title}</span>
                            <span aria-hidden="true" className="text-[#5C6355]">·</span>
                            <span
                              className={`text-[11px] font-semibold ${
                                isPublished
                                  ? 'text-emerald-700'
                                  : isArchived
                                    ? 'text-[#5C6355]'
                                    : 'text-amber-700'
                              }`}
                            >
                              {stateLabel}
                            </span>
                          </div>
                          <div className="text-xs text-[#5C6355] flex flex-wrap items-center gap-2">
                            <span className="font-mono tabular-nums font-semibold text-[#31372B]">
                              {svc.priceType === 'quote'
                                ? 'Quote Required'
                                : `${formatMoney(svc.currency || currency, svc.basePrice)}${svc.priceType === 'hourly' ? ' / hr' : ''}`}
                            </span>
                            {svc.subcategory && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{svc.subcategory}</span>
                              </>
                            )}
                            {svc.estimatedDurationText && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{svc.estimatedDurationText}</span>
                              </>
                            )}
                            {svc.serviceAreaText && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{svc.serviceAreaText}</span>
                              </>
                            )}
                          </div>
                          {svc.description && (
                            <p className="text-xs text-[#5C6355] line-clamp-2">{svc.description}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditServiceForm(svc)}
                          className="glass-btn-secondary px-3 py-1.5 text-xs font-semibold rounded-xl inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {!isPublished && (
                          <button
                            type="button"
                            disabled={busyServiceId === svc.id}
                            onClick={() => void handleChangeServiceStatus(svc.id, 'published')}
                            className="px-3 py-1.5 border border-emerald-200/80 bg-emerald-50/80 hover:bg-emerald-100/80 text-emerald-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>Publish</span>
                          </button>
                        )}
                        {isPublished && (
                          <button
                            type="button"
                            disabled={busyServiceId === svc.id}
                            onClick={() => void handleChangeServiceStatus(svc.id, 'paused')}
                            className="px-3 py-1.5 border border-amber-200/80 bg-amber-50/80 hover:bg-amber-100/80 text-amber-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Pause</span>
                          </button>
                        )}
                        {!isArchived && (
                          <button
                            type="button"
                            disabled={busyServiceId === svc.id}
                            onClick={() => void handleChangeServiceStatus(svc.id, 'archived')}
                            className="glass-btn-secondary px-3 py-1.5 text-[#5C6355] text-xs font-semibold rounded-xl inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            <span>Archive</span>
                          </button>
                        )}
                        {confirmDeleteServiceId === svc.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyServiceId === svc.id}
                              onClick={() => void handleDeleteService(svc.id)}
                              className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-[#FAF7EE] text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteServiceId(null)}
                              className="glass-btn-secondary px-2.5 py-1.5 text-xs rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteServiceId(svc.id)}
                            className="p-1.5 text-[#5C6355] hover:text-red-600 cursor-pointer transition-colors"
                            aria-label="Delete service listing"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== PORTFOLIO TAB ==================== */}
        {activeTab === 'portfolio' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold font-editorial text-[#31372B]">Completed Work Portfolio</h2>
                <p className="text-xs text-[#5C6355]">
                  Upload genuine completed projects with tags and toggle public visibility per item.
                </p>
              </div>
              {!portfolioFormOpen && (
                <button
                  type="button"
                  onClick={openNewPortfolioForm}
                  className="findora-btn-coral px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Work Sample</span>
                </button>
              )}
            </div>

            {portfolioFormOpen && (
              <form onSubmit={handleSavePortfolio} className="findora-glass rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#31372B]/10">
                  <h3 className="text-base font-bold font-editorial text-[#31372B]">
                    {editingPortfolio ? 'Edit Portfolio Work' : 'Add Completed Work Sample'}
                  </h3>
                  <button type="button" onClick={() => void cancelPortfolioForm()} className="text-[#5C6355] hover:text-[#31372B] cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Project Title *</label>
                    <input
                      type="text"
                      required
                      value={portTitle}
                      onChange={(e) => setPortTitle(e.target.value)}
                      placeholder="e.g. Commercial Solar Inverter & Panel Upgrade"
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Trade / Category Label</label>
                    <input
                      type="text"
                      value={portCategoryLabel}
                      onChange={(e) => setPortCategoryLabel(e.target.value)}
                      placeholder="e.g. Electrical Installation"
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Project Description</label>
                  <textarea
                    rows={3}
                    value={portDescription}
                    onChange={(e) => setPortDescription(e.target.value)}
                    placeholder="Describe the scope delivered, challenges solved, and final outcome..."
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Tags (comma-separated)</label>
                    <input
                      type="text"
                      value={portTags}
                      onChange={(e) => setPortTags(e.target.value)}
                      placeholder="solar, wiring, residential"
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Completion Date</label>
                    <input
                      type="date"
                      value={portCompletionDate}
                      onChange={(e) => setPortCompletionDate(e.target.value)}
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Location</label>
                    <input
                      type="text"
                      value={portLocationLabel}
                      onChange={(e) => setPortLocationLabel(e.target.value)}
                      placeholder="e.g. Nugegoda"
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Link to Service Listing (Optional)</label>
                      <select
                        value={portLinkedServiceId}
                        onChange={(e) => setPortLinkedServiceId(e.target.value)}
                        className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                      >
                        <option value="">None / General Portfolio</option>
                        {portal.services.filter((s) => !s.isArchived).map((s) => (
                          <option key={s.id} value={s.id}>{s.title}</option>
                        ))}
                      </select>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-[#31372B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={portIsPublished}
                        onChange={(e) => setPortIsPublished(e.target.checked)}
                        className="rounded border-[#31372B]/20 accent-[#F95C4B]"
                      />
                      <span>Visible on public provider profile &amp; service listings</span>
                    </label>
                  </div>

                  <div>
                    <ServiceImageUpload
                      uploadType="other_portfolio"
                      providerId={portal.provider.id}
                      value={portImage}
                      label="Completed Work Photo *"
                      onUploadComplete={(asset) => {
                        setPortImage(asset);
                        if (asset.fileId) setPortSessionFileId(asset.fileId);
                      }}
                      onRemove={() => setPortImage(null)}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2 border-t border-[#31372B]/10">
                  <button
                    type="submit"
                    disabled={savingPortfolio}
                    className="findora-btn-coral px-5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {savingPortfolio && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{editingPortfolio ? 'Save Work Sample' : 'Upload to Portfolio'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void cancelPortfolioForm()}
                    className="glass-btn-secondary px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {sectionErrors.portfolio && portal.portfolio.length === 0 ? (
              <SectionLoadError
                title="Unable to Load Portfolio"
                message={sectionErrors.portfolio}
                onRetry={() => void loadPortal(true)}
              />
            ) : portal.portfolio.length === 0 ? (
              <div className="findora-glass rounded-2xl p-10 text-center space-y-3">
                <FolderKanban className="w-7 h-7 text-[#5C6355] mx-auto" />
                <div className="text-sm font-bold font-editorial text-[#31372B]">No portfolio items uploaded yet</div>
                <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                  Showcase real photographs of your completed projects with brief descriptions and tags.
                </p>
                {!portfolioFormOpen && (
                  <button
                    type="button"
                    onClick={openNewPortfolioForm}
                    className="findora-btn-coral px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Upload First Work Sample</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {portal.portfolio.map((item) => (
                  <div key={item.id} className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col">
                    <div className="aspect-[4/3] bg-gradient-to-br from-[#FAF7EE] via-[#E8DEC8]/70 to-[#F95C4B]/15 overflow-hidden border-b border-[#31372B]/10">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#5C6355]">
                          <ImageIcon className="w-7 h-7" />
                        </div>
                      )}
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1.5">
                        <div className="text-xs text-[#5C6355] flex flex-wrap items-center gap-1.5">
                          <span className={item.isPublished ? 'text-emerald-700 font-semibold' : 'text-[#5C6355] font-semibold'}>
                            {item.isPublished ? 'Public' : 'Private'}
                          </span>
                          {item.categoryLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.categoryLabel}</span>
                            </>
                          )}
                          {item.completionDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{item.completionDate.slice(0, 10)}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-sm font-bold font-editorial text-[#31372B]">{item.title}</h3>
                        {item.description && (
                          <p className="text-xs text-[#5C6355] line-clamp-2">{item.description}</p>
                        )}
                        {item.tags.length > 0 && (
                          <div className="text-[11px] text-[#5C6355]">
                            Tags: {item.tags.join(' · ')}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[#31372B]/10 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditPortfolioForm(item)}
                            className="glass-btn-secondary px-2.5 py-1 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busyPortfolioId === item.id}
                            onClick={() => void handleTogglePortfolioVisibility(item)}
                            className="glass-btn-secondary px-2.5 py-1 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {item.isPublished ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            <span>{item.isPublished ? 'Make Private' : 'Publish'}</span>
                          </button>
                        </div>

                        {confirmDeletePortfolioId === item.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busyPortfolioId === item.id}
                              onClick={() => void handleDeletePortfolio(item.id)}
                              className="px-2 py-1 bg-red-600 hover:bg-red-700 text-[#FAF7EE] text-[11px] font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePortfolioId(null)}
                              className="glass-btn-secondary px-2 py-1 text-[11px] rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePortfolioId(item.id)}
                            className="p-1.5 text-[#5C6355] hover:text-red-600 cursor-pointer transition-colors"
                            aria-label="Delete portfolio item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== CUSTOMER FEEDBACK TAB ==================== */}
        {activeTab === 'feedback' && (
          <div className="space-y-4">
            <div className="findora-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold font-editorial text-[#31372B]">Verified Completed-Work Feedback</h2>
                <p className="text-xs text-[#5C6355]">
                  Only reviews submitted by customers with a verified completed booking for your services are shown here.
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs text-[#5C6355]">Average Rating</div>
                <div className="text-lg font-bold font-editorial font-mono tabular-nums text-[#31372B]">
                  {portal.metrics.averageRating != null ? `${portal.metrics.averageRating} / 5.0` : 'No ratings yet'}
                </div>
              </div>
            </div>

            {sectionErrors.feedback && portal.reviews.length === 0 ? (
              <SectionLoadError
                title="Unable to Load Customer Feedback"
                message={sectionErrors.feedback}
                onRetry={() => void loadPortal(true)}
              />
            ) : portal.reviews.length === 0 ? (
              <div className="findora-glass rounded-2xl p-10 text-center space-y-2">
                <Star className="w-7 h-7 text-[#5C6355] mx-auto" />
                <div className="text-sm font-bold font-editorial text-[#31372B]">No completed-work reviews yet</div>
                <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                  When customers review services after their booking reaches Completed status, their genuine feedback appears here.
                </p>
              </div>
            ) : (
              <div className="findora-glass rounded-2xl divide-y divide-[#31372B]/10 overflow-hidden">
                {portal.reviews.map((rev) => (
                  <div key={rev.id} className="p-5 space-y-2 hover:bg-[#FAF7EE]/40 transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold font-editorial text-[#31372B]">{rev.reviewerName}</div>
                        <div className="text-xs text-[#5C6355]">
                          {rev.listingTitle}
                          {rev.completedBookingId ? ` · Completed Job #${rev.completedBookingId.slice(0, 8)}` : ''}
                          {rev.completedBookingDate ? ` · ${rev.completedBookingDate.slice(0, 10)}` : ''}
                        </div>
                      </div>
                      <div className="font-mono tabular-nums text-xs font-bold text-[#C93B2B]">
                        {rev.rating.toFixed(1)} / 5.0
                      </div>
                    </div>
                    {rev.title && <div className="text-xs font-semibold text-[#31372B]">{rev.title}</div>}
                    <p className="text-xs text-[#31372B] leading-relaxed">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== PROFILE & AVAILABILITY TAB ==================== */}
        {activeTab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="space-y-6">
            <div className="findora-glass rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#31372B]/10">
                <div>
                  <h2 className="text-base font-bold font-editorial text-[#31372B]">Profession, Skills &amp; Self-Reported Credentials</h2>
                  <p className="text-xs text-[#5C6355]">Configure how customers see your specialization, skills, and languages.</p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#31372B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profIsOnline}
                    onChange={(e) => setProfIsOnline(e.target.checked)}
                    className="rounded border-[#31372B]/20 accent-[#F95C4B]"
                  />
                  <span>Accepting new enquiries</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Business or Professional Name *</label>
                  <input
                    type="text"
                    required
                    value={profBusinessName}
                    onChange={(e) => setProfBusinessName(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Profession / Trade Title</label>
                  <input
                    type="text"
                    value={profTitle}
                    onChange={(e) => setProfTitle(e.target.value)}
                    placeholder="e.g. Licensed Electrician, Tax & Accounting Advisor, Landscape Contractor"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">About Your Practice &amp; Experience</label>
                <textarea
                  rows={3}
                  value={profDescription}
                  onChange={(e) => setProfDescription(e.target.value)}
                  placeholder="Describe the types of jobs you handle, your work standards, and typical turnaround..."
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Service Focus Areas (comma-separated)</label>
                  <input
                    type="text"
                    value={profCategories}
                    onChange={(e) => setProfCategories(e.target.value)}
                    placeholder="Wiring, Fault Diagnostics, Solar"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Key Skills (comma-separated)</label>
                  <input
                    type="text"
                    value={profSkills}
                    onChange={(e) => setProfSkills(e.target.value)}
                    placeholder="3-Phase Systems, Testing, Maintenance"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Languages Spoken (comma-separated)</label>
                  <input
                    type="text"
                    value={profLanguages}
                    onChange={(e) => setProfLanguages(e.target.value)}
                    placeholder="English, Sinhala, Tamil"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#31372B]/10">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">
                    Qualifications &amp; Credentials (Self-Reported)
                  </label>
                  <textarea
                    rows={2}
                    value={profQualifications}
                    onChange={(e) => setProfQualifications(e.target.value)}
                    placeholder="List degrees, NVQ certifications, trade memberships, or years of practice..."
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">
                    License / Registration Reference (Optional)
                  </label>
                  <input
                    type="text"
                    value={profCredentialRef}
                    onChange={(e) => setProfCredentialRef(e.target.value)}
                    placeholder="Optional trade or professional registration number"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                  <p className="text-[11px] text-[#5C6355] mt-1.5">
                    {portal.otherDetails.credentialsVerifiedByPlatform
                      ? 'Platform verification: Credentials verified by Findora.'
                      : 'Notice: Findora displays self-reported qualifications as provider-stated details and does not claim they are platform-verified.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Service Area & Contact Preferences */}
            <div className="findora-glass rounded-2xl p-6 space-y-5">
              <div className="pb-3 border-b border-[#31372B]/10">
                <h2 className="text-base font-bold font-editorial text-[#31372B]">Service Area, Location &amp; Contact Preferences</h2>
                <p className="text-xs text-[#5C6355]">Set where you travel for work and how customers should reach you.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">City / Base Town</label>
                  <input
                    type="text"
                    value={profCity}
                    onChange={(e) => setProfCity(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Service Coverage Description</label>
                  <input
                    type="text"
                    value={profServiceAreas}
                    onChange={(e) => setProfServiceAreas(e.target.value)}
                    placeholder="e.g. Western Province, Colombo 1-15"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Service Radius (km)</label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={profRadiusKm}
                    onChange={(e) => setProfRadiusKm(Number(e.target.value) || 15)}
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-4 glass-surface rounded-2xl">
                <div className="text-xs">
                  <div className="font-semibold text-[#31372B]">Base Location Pin</div>
                  <div className="text-[#5C6355] mt-0.5 font-mono">
                    {profAddress || 'No street address pinned'}
                    {profLat != null && profLng != null
                      ? ` · ${profLat.toFixed(4)}, ${profLng.toFixed(4)}`
                      : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMapPicker(true)}
                  className="glass-btn-secondary px-3.5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#C93B2B]" />
                  <span>Pin Base Location</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Preferred Contact Method</label>
                  <select
                    value={profContactPreference}
                    onChange={(e) => setProfContactPreference(e.target.value as any)}
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  >
                    <option value="phone_and_app">Phone &amp; App Messages</option>
                    <option value="app_messages">App Messages Only</option>
                    <option value="phone">Direct Phone Call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">Email</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Contact Phone</label>
                  <input
                    type="text"
                    value={profPhone}
                    onChange={(e) => setProfPhone(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">WhatsApp Number</label>
                  <input
                    type="text"
                    value={profWhatsapp}
                    onChange={(e) => setProfWhatsapp(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Quoting Currency</label>
                  <input
                    type="text"
                    maxLength={3}
                    value={profCurrency}
                    onChange={(e) => setProfCurrency(e.target.value.toUpperCase())}
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono uppercase"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#31372B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profSiteVisit}
                    onChange={(e) => setProfSiteVisit(e.target.checked)}
                    className="rounded border-[#31372B]/20 accent-[#F95C4B]"
                  />
                  <span>Site visits available</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#31372B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profRemoteConsult}
                    onChange={(e) => setProfRemoteConsult(e.target.checked)}
                    className="rounded border-[#31372B]/20 accent-[#F95C4B]"
                  />
                  <span>Remote consultations supported</span>
                </label>
              </div>
            </div>

            {/* Weekly Availability Schedule */}
            <div className="findora-glass rounded-2xl p-6 space-y-4">
              <div className="pb-3 border-b border-[#31372B]/10">
                <h2 className="text-base font-bold font-editorial text-[#31372B]">Weekly Availability Schedule</h2>
                <p className="text-xs text-[#5C6355]">Configure standard hours and notes for customer enquiries.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Operating Hours Summary</label>
                  <input
                    type="text"
                    value={profWorkingHours}
                    onChange={(e) => setProfWorkingHours(e.target.value)}
                    placeholder="e.g. Mon - Sat, 08:30 - 17:30"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Quote Turnaround Note</label>
                  <input
                    type="text"
                    value={profQuoteTurnaround}
                    onChange={(e) => setProfQuoteTurnaround(e.target.value)}
                    placeholder="e.g. Estimates delivered within 24 hours of site check"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="divide-y divide-[#31372B]/10 border border-[#31372B]/10 rounded-2xl overflow-hidden">
                {profWeeklySchedule.map((slot, idx) => (
                  <div key={slot.day} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs bg-[#FAF7EE]/45">
                    <label className="inline-flex items-center gap-2 font-semibold text-[#31372B] w-32 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slot.enabled}
                        onChange={(e) =>
                          setProfWeeklySchedule((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, enabled: e.target.checked } : row))
                          )
                        }
                        className="rounded border-[#31372B]/20 accent-[#F95C4B]"
                      />
                      <span>{slot.day}</span>
                    </label>
                    {slot.enabled ? (
                      <div className="flex items-center gap-2 font-mono">
                        <input
                          type="time"
                          value={slot.startTime}
                          onChange={(e) =>
                            setProfWeeklySchedule((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, startTime: e.target.value } : row))
                            )
                          }
                          className="glass-input px-2 py-1 rounded-xl text-xs"
                        />
                        <span className="text-[#5C6355]">to</span>
                        <input
                          type="time"
                          value={slot.endTime}
                          onChange={(e) =>
                            setProfWeeklySchedule((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, endTime: e.target.value } : row))
                            )
                          }
                          className="glass-input px-2 py-1 rounded-xl text-xs"
                        />
                      </div>
                    ) : (
                      <span className="text-[#5C6355]">Unavailable</span>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Availability Notes</label>
                <input
                  type="text"
                  value={profAvailabilityNotes}
                  onChange={(e) => setProfAvailabilityNotes(e.target.value)}
                  placeholder="e.g. Emergency callouts on Sundays by prior arrangement"
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="findora-btn-coral px-6 py-2.5 text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Save Profile &amp; Availability</span>
                </button>
              </div>
            </div>
          </form>
        )}
          </>
        )}
      </div>

      {/* Map Picker Modal */}
      {showMapPicker && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl max-w-2xl w-full p-5 max-h-[90dvh] overflow-y-auto">
            <GoogleMapPinPicker
              initialLat={profLat}
              initialLng={profLng}
              initialAddress={profAddress}
              initialRadiusKm={profRadiusKm}
              showRadiusSlider
              title="Set Base Service Location"
              confirmButtonText="Confirm Service Location"
              onConfirm={(res: GoogleMapPinPickerResult) => {
                setProfLat(res.latitude);
                setProfLng(res.longitude);
                if (res.formattedAddress) setProfAddress(res.formattedAddress);
                if (res.city) setProfCity(res.city);
                if (res.radiusKm) setProfRadiusKm(res.radiusKm);
                setShowMapPicker(false);
              }}
              onCancel={() => setShowMapPicker(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
