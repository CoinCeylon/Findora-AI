import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Home,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Scissors,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import BeautyService from '../services/beautyService';
import { ImageKitService } from '../services/imageKitService';
import { ServiceImageUpload, UploadedOfferingImage } from './ServiceImageUpload';
import { GoogleMapPinPicker, PinLocationResult } from './RealGoogleMapPinPicker';
import { SectionLoadError } from './SectionLoadError';
import {
  BeautyAppointmentRecord,
  BeautyBridalMilestone,
  BeautyBridalWorkflow,
  BeautyPackageCategory,
  BeautyParlourProfile,
  BeautyPortalData,
  BeautyPortfolioCategory,
  BeautyPortfolioItem,
  BeautyScheduleSlot,
  BeautyServicePackage,
  BeautyStaffMember,
  ServiceListing
} from '../types';
import {
  FRIENDLY_LISTINGS_ERROR,
  PortalSectionErrors,
  sanitizeSectionErrors,
  sanitizeUserErrorMessage
} from '../utils/safeErrorMessages';

type BeautyTabId =
  | 'overview'
  | 'services'
  | 'packages'
  | 'appointments'
  | 'bridal'
  | 'home_service'
  | 'staff'
  | 'portfolio'
  | 'settings';

const DEFAULT_SCHEDULE: BeautyScheduleSlot[] = [
  { day: 'Monday', enabled: true, startTime: '09:00', endTime: '18:30' },
  { day: 'Tuesday', enabled: true, startTime: '09:00', endTime: '18:30' },
  { day: 'Wednesday', enabled: true, startTime: '09:00', endTime: '18:30' },
  { day: 'Thursday', enabled: true, startTime: '09:00', endTime: '18:30' },
  { day: 'Friday', enabled: true, startTime: '09:00', endTime: '19:00' },
  { day: 'Saturday', enabled: true, startTime: '08:30', endTime: '19:00' },
  { day: 'Sunday', enabled: false, startTime: '09:00', endTime: '17:00' }
];

const BEAUTY_SERVICE_CATEGORIES = [
  { value: 'facial_skincare', label: 'Facials & Skin Care' },
  { value: 'hair_styling', label: 'Hair Styling & Treatments' },
  { value: 'makeup', label: 'Makeup & Party Dressing' },
  { value: 'bridal_dressing', label: 'Bridal Dressing' },
  { value: 'mehndi', label: 'Mehndi Art' },
  { value: 'home_appointment', label: 'Home Beauty Appointment' },
  { value: 'beauty_treatment', label: 'General Parlour Treatment' }
];

const PACKAGE_CATEGORIES: Array<{ value: BeautyPackageCategory; label: string }> = [
  { value: 'bridal', label: 'Bridal Dressing Package' },
  { value: 'pre_bridal', label: 'Pre-Bridal Grooming' },
  { value: 'party', label: 'Party & Homecoming' },
  { value: 'skin_hair', label: 'Skin & Hair Care Bundle' },
  { value: 'mehndi', label: 'Mehndi & Sangeet' },
  { value: 'custom', label: 'Custom Package' }
];

const PORTFOLIO_CATEGORIES: Array<{ value: BeautyPortfolioCategory; label: string }> = [
  { value: 'bridal', label: 'Bridal Dressing' },
  { value: 'makeup', label: 'Makeup Looks' },
  { value: 'hair', label: 'Hair Styling' },
  { value: 'mehndi', label: 'Mehndi Designs' },
  { value: 'facial_skin', label: 'Skin Care Results' },
  { value: 'nails_other', label: 'Nails & Other' }
];

const formatStatusText = (status?: string | null) =>
  String(status || 'pending')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const BeautyParlourDashboard: React.FC = () => {
  const { currentUser, loadServiceProviders, loadServiceListings } = useApp();
  const { showToast, confirm } = useFeedback();
  const refreshLiveMarketplaceData = useCallback(async () => {
    await Promise.all([loadServiceProviders?.(), loadServiceListings?.()]);
  }, [loadServiceProviders, loadServiceListings]);
  const toast = useCallback(
    (opts: { variant: 'success' | 'error' | 'warning' | 'info'; title?: string; message: string }) =>
      showToast({ type: opts.variant, title: opts.title, message: opts.message }),
    [showToast]
  );

  const [activeTab, setActiveTab] = useState<BeautyTabId>('overview');
  const [portal, setPortal] = useState<BeautyPortalData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<PortalSectionErrors>({});

  // Filters & active selections
  const [serviceSearch, setServiceSearch] = useState('');
  const [serviceCategoryFilter, setServiceCategoryFilter] = useState('all');
  const [appointmentFilter, setAppointmentFilter] = useState<string>('all');
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | null>(null);
  const [portfolioFilter, setPortfolioFilter] = useState<'all' | 'published' | 'private'>('all');

  // Message & notes state
  const [messageDrafts, setMessageDrafts] = useState<Record<string, string>>({});
  const [providerNotesDrafts, setProviderNotesDrafts] = useState<Record<string, string>>({});
  const [busyAppointmentId, setBusyAppointmentId] = useState<string | null>(null);

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState<BeautyAppointmentRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleNote, setRescheduleNote] = useState('');
  const [isSavingReschedule, setIsSavingReschedule] = useState(false);

  // Service Menu Modal
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceListing | null>(null);
  const [svcTitle, setSvcTitle] = useState('');
  const [svcSubcategory, setSvcSubcategory] = useState('facial_skincare');
  const [svcDescription, setSvcDescription] = useState('');
  const [svcDurationMins, setSvcDurationMins] = useState('60');
  const [svcDurationText, setSvcDurationText] = useState('');
  const [svcPriceType, setSvcPriceType] = useState<'fixed' | 'hourly' | 'range' | 'quote'>('fixed');
  const [svcPrice, setSvcPrice] = useState('');
  const [svcSuitableFor, setSvcSuitableFor] = useState('');
  const [svcPrepNotes, setSvcPrepNotes] = useState('');
  const [svcHomeAvailable, setSvcHomeAvailable] = useState(false);
  const [svcIsAvailable, setSvcIsAvailable] = useState(true);
  const [svcImage, setSvcImage] = useState<UploadedOfferingImage | null>(null);
  const [svcSessionUploads, setSvcSessionUploads] = useState<string[]>([]);
  const [svcImageUploading, setSvcImageUploading] = useState(false);
  const [isSavingService, setIsSavingService] = useState(false);

  // Package Modal
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<BeautyServicePackage | null>(null);
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgCategory, setPkgCategory] = useState<BeautyPackageCategory>('bridal');
  const [pkgDescription, setPkgDescription] = useState('');
  const [pkgDurationMins, setPkgDurationMins] = useState('180');
  const [pkgPriceType, setPkgPriceType] = useState<'fixed' | 'quote' | 'hourly' | 'range'>('fixed');
  const [pkgPrice, setPkgPrice] = useState('');
  const [pkgInclusions, setPkgInclusions] = useState<string[]>(['']);
  const [pkgHomeAvailable, setPkgHomeAvailable] = useState(false);
  const [pkgIsAvailable, setPkgIsAvailable] = useState(true);
  const [pkgImage, setPkgImage] = useState<UploadedOfferingImage | null>(null);
  const [pkgSessionUploads, setPkgSessionUploads] = useState<string[]>([]);
  const [pkgImageUploading, setPkgImageUploading] = useState(false);
  const [isSavingPkg, setIsSavingPkg] = useState(false);

  // Staff Modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<BeautyStaffMember | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('Senior Bridal Dresser & Makeup Artist');
  const [staffSpecialtiesText, setStaffSpecialtiesText] = useState('');
  const [staffHomeEligible, setStaffHomeEligible] = useState(true);
  const [staffIsActive, setStaffIsActive] = useState(true);
  const [staffSchedule, setStaffSchedule] = useState<BeautyScheduleSlot[]>(DEFAULT_SCHEDULE);
  const [staffNotes, setStaffNotes] = useState('');
  const [isSavingStaff, setIsSavingStaff] = useState(false);

  // Portfolio Modal
  const [portfolioModalOpen, setPortfolioModalOpen] = useState(false);
  const [editingPortfolio, setEditingPortfolio] = useState<BeautyPortfolioItem | null>(null);
  const [portTitle, setPortTitle] = useState('');
  const [portCategory, setPortCategory] = useState<BeautyPortfolioCategory>('bridal');
  const [portDescription, setPortDescription] = useState('');
  const [portTagsText, setPortTagsText] = useState('');
  const [portServiceId, setPortServiceId] = useState('');
  const [portIsPublished, setPortIsPublished] = useState(false);
  const [portImage, setPortImage] = useState<UploadedOfferingImage | null>(null);
  const [portSessionUploads, setPortSessionUploads] = useState<string[]>([]);
  const [portImageUploading, setPortImageUploading] = useState(false);
  const [isSavingPortfolio, setIsSavingPortfolio] = useState(false);

  // Bridal Workflow Editor state
  const [selectedBridalBookingId, setSelectedBridalBookingId] = useState<string | null>(null);
  const [wfDraft, setWfDraft] = useState<Partial<BeautyBridalWorkflow> | null>(null);
  const [isSavingWorkflow, setIsSavingWorkflow] = useState(false);

  // Availability / Home Service / Studio Settings Draft
  const [profileDraft, setProfileDraft] = useState<{
    businessName: string;
    description: string;
    phone: string;
    whatsappNumber: string;
    email: string;
    city: string;
    address: string;
    formattedAddress: string;
    latitude: number | null;
    longitude: number | null;
    genderFocus: 'all' | 'women' | 'men' | 'unisex';
    bridalPackagesAvailable: boolean;
    homeVisitAvailable: boolean;
    appointmentLeadHours: string;
    appointmentCapacity: string;
    workingHours: string;
    weeklySchedule: BeautyScheduleSlot[];
    specialtiesText: string;
    homeServiceAreas: string;
    homeServiceRadiusKm: string;
    homeVisitTravelFee: string;
    homeVisitNotes: string;
    bridalConsultationRequired: boolean;
    bridalTrialIncluded: boolean;
    bridalAdvanceBookingDays: string;
    contactPreference: 'phone_and_app' | 'phone' | 'whatsapp' | 'email' | 'app_messages';
    portfolioNotes: string;
    nativeCurrency: string;
  } | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const hydrateDraftsFromPortal = useCallback((data: BeautyPortalData) => {
    const p = data.provider;
    const bd: BeautyParlourProfile = data.beautyDetails;
    setProfileDraft({
      businessName: p.businessName || p.name || '',
      description: p.description || '',
      phone: p.contactPhone || p.phone || '',
      whatsappNumber: bd.whatsappNumber || '',
      email: p.contactEmail || '',
      city: p.city || '',
      address: p.physicalAddress || p.address || '',
      formattedAddress: p.formattedAddress || p.physicalAddress || p.address || '',
      latitude: p.latitude ?? null,
      longitude: p.longitude ?? null,
      genderFocus: bd.genderFocus || 'unisex',
      bridalPackagesAvailable: Boolean(bd.bridalPackagesAvailable),
      homeVisitAvailable: Boolean(bd.homeVisitAvailable),
      appointmentLeadHours: String(bd.appointmentLeadHours ?? 2),
      appointmentCapacity: String(bd.appointmentCapacity ?? 2),
      workingHours: bd.workingHours || p.operatingHours || '',
      weeklySchedule: bd.weeklySchedule?.length ? bd.weeklySchedule : DEFAULT_SCHEDULE,
      specialtiesText: (bd.specialties || []).join(', '),
      homeServiceAreas: bd.homeServiceAreas || '',
      homeServiceRadiusKm: String(bd.homeServiceRadiusKm ?? 15),
      homeVisitTravelFee: bd.homeVisitTravelFee != null ? String(bd.homeVisitTravelFee) : '',
      homeVisitNotes: bd.homeVisitNotes || '',
      bridalConsultationRequired: Boolean(bd.bridalConsultationRequired),
      bridalTrialIncluded: Boolean(bd.bridalTrialIncluded),
      bridalAdvanceBookingDays: String(bd.bridalAdvanceBookingDays ?? 30),
      contactPreference: bd.contactPreference || 'phone_and_app',
      portfolioNotes: bd.portfolioNotes || '',
      nativeCurrency: bd.nativeCurrency || p.nativeCurrency || 'LKR'
    });

    const notesInit: Record<string, string> = {};
    for (const apt of data.appointments || []) {
      notesInit[apt.id] = apt.providerNotes || '';
    }
    setProviderNotesDrafts(notesInit);
  }, []);

  const loadPortal = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    setSectionErrors({});

    const res = await BeautyService.fetchPortal();
    if (!res.success || !res.provider || !res.beautyDetails) {
      setLoadError(sanitizeUserErrorMessage(res.error, FRIENDLY_LISTINGS_ERROR));
      setIsLoading(false);
      return;
    }

    const portalData: BeautyPortalData = {
      provider: res.provider,
      beautyDetails: res.beautyDetails,
      services: res.services || [],
      packages: res.packages || [],
      staff: res.staff || [],
      appointments: res.appointments || [],
      portfolio: res.portfolio || [],
      metrics: res.metrics || {
        upcomingAppointments: 0,
        newEnquiries: 0,
        bridalBookings: 0,
        homeServiceRequests: 0,
        servicesNeedingAttention: 0,
        activeServices: 0,
        activePackages: 0,
        publicPortfolioCount: 0,
        privatePortfolioCount: 0,
        activeStaffCount: 0
      }
    };

    setSectionErrors(sanitizeSectionErrors(res.sectionErrors));
    setPortal(portalData);
    hydrateDraftsFromPortal(portalData);
    setIsLoading(false);
  }, [hydrateDraftsFromPortal]);

  useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  const providerId = portal?.provider?.id || currentUser?.providerId || '';
  const currency = portal?.beautyDetails?.nativeCurrency || portal?.provider?.nativeCurrency || 'LKR';

  const servicesNeedingAttentionList = useMemo(() => {
    if (!portal) return [];
    const items: Array<{ id: string; title: string; reason: string; targetTab: BeautyTabId }> = [];
    for (const s of portal.services) {
      if (s.isAvailable === false || s.is_available === false) {
        items.push({ id: s.id, title: s.title, reason: 'Service paused / hidden from customers', targetTab: 'services' });
      } else if (!s.imageUrl) {
        items.push({ id: s.id, title: s.title, reason: 'Missing service photo', targetTab: 'services' });
      } else if (s.priceType !== 'quote' && Number(s.basePrice || 0) <= 0) {
        items.push({ id: s.id, title: s.title, reason: 'Price is 0 — set rate or Quote Required', targetTab: 'services' });
      }
    }
    for (const a of portal.appointments) {
      if (['pending', 'requested'].includes(a.status)) {
        items.push({
          id: `apt_${a.id}`,
          title: `${a.customerName} · ${a.serviceTitle || a.packageTitle || 'Appointment'}`,
          reason: 'Booking request awaiting confirmation or reschedule',
          targetTab: 'appointments'
        });
      } else if (a.isBridalBooking && (!a.bridalWorkflow || (!a.bridalWorkflow.consultationDate && a.bridalWorkflow.consultationStatus === 'pending'))) {
        items.push({
          id: `bridal_${a.id}`,
          title: `${a.customerName} · Bridal Booking`,
          reason: 'Consultation / trial date not yet scheduled',
          targetTab: 'bridal'
        });
      }
    }
    return items;
  }, [portal]);

  const filteredServices = useMemo(() => {
    if (!portal) return [];
    return portal.services.filter((s) => {
      const matchCat =
        serviceCategoryFilter === 'all' || String(s.subcategory || '').toLowerCase() === serviceCategoryFilter;
      const q = serviceSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        s.title.toLowerCase().includes(q) ||
        String(s.description || '').toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [portal, serviceCategoryFilter, serviceSearch]);

  const filteredAppointments = useMemo(() => {
    if (!portal) return [];
    if (appointmentFilter === 'all') return portal.appointments;
    if (appointmentFilter === 'pending') {
      return portal.appointments.filter((a) => ['pending', 'requested'].includes(a.status));
    }
    if (appointmentFilter === 'confirmed') {
      return portal.appointments.filter((a) => ['confirmed', 'scheduled', 'accepted', 'in_progress'].includes(a.status));
    }
    return portal.appointments.filter((a) => a.status === appointmentFilter);
  }, [portal, appointmentFilter]);

  const bridalBookings = useMemo(() => {
    if (!portal) return [];
    return portal.appointments.filter((a) => a.isBridalBooking);
  }, [portal]);

  const homeServiceAppointments = useMemo(() => {
    if (!portal) return [];
    return portal.appointments.filter((a) => a.isHomeServiceRequest);
  }, [portal]);

  const filteredPortfolio = useMemo(() => {
    if (!portal) return [];
    if (portfolioFilter === 'published') return portal.portfolio.filter((p) => p.isPublished);
    if (portfolioFilter === 'private') return portal.portfolio.filter((p) => !p.isPublished);
    return portal.portfolio;
  }, [portal, portfolioFilter]);

  const selectedAppointment = useMemo(() => {
    if (!portal || !filteredAppointments.length) return null;
    return (
      filteredAppointments.find((a) => a.id === selectedAppointmentId) ||
      filteredAppointments[0] ||
      null
    );
  }, [portal, filteredAppointments, selectedAppointmentId]);

  const selectedBridalAppointment = useMemo(() => {
    if (!bridalBookings.length) return null;
    return (
      bridalBookings.find((a) => a.id === selectedBridalBookingId) ||
      bridalBookings[0] ||
      null
    );
  }, [bridalBookings, selectedBridalBookingId]);

  useEffect(() => {
    if (!selectedBridalAppointment) {
      setWfDraft(null);
      return;
    }
    const wf = selectedBridalAppointment.bridalWorkflow;
    setWfDraft({
      bookingId: selectedBridalAppointment.id,
      packageId: wf?.packageId || selectedBridalAppointment.packageId || null,
      assignedStaffId: wf?.assignedStaffId || selectedBridalAppointment.staffMemberId || null,
      brideOrClientName: wf?.brideOrClientName || selectedBridalAppointment.customerName,
      eventType: wf?.eventType || 'bridal_dressing',
      consultationStatus: wf?.consultationStatus || 'pending',
      consultationDate: wf?.consultationDate || '',
      consultationTime: wf?.consultationTime || '',
      trialStatus: wf?.trialStatus || 'pending',
      trialDate: wf?.trialDate || '',
      trialTime: wf?.trialTime || '',
      trialNotes: wf?.trialNotes || '',
      eventDate: wf?.eventDate || selectedBridalAppointment.eventDate || '',
      eventTime: wf?.eventTime || '',
      eventVenue: wf?.eventVenue || selectedBridalAppointment.address || '',
      workflowStatus: wf?.workflowStatus || 'enquiry',
      milestones:
        wf?.milestones && wf.milestones.length > 0
          ? wf.milestones
          : [
              { id: 'ms_1', key: 'consultation', title: 'Bridal Consultation & Look Brief', scheduledDate: selectedBridalAppointment.scheduledDate || null, status: 'pending', notes: '' },
              { id: 'ms_2', key: 'trial', title: 'Trial Hair & Makeup Session', scheduledDate: null, status: 'pending', notes: '' },
              { id: 'ms_3', key: 'fitting_or_mehndi', title: 'Draping / Jewellery & Mehndi Prep', scheduledDate: null, status: 'pending', notes: '' },
              { id: 'ms_4', key: 'event_day_prep', title: 'Event Day Dressing & Styling', scheduledDate: selectedBridalAppointment.eventDate || null, status: 'pending', notes: '' }
            ]
    });
  }, [selectedBridalAppointment]);

  // ==========================================================
  // Handlers: Profile, Hours, Capacity, Home Service Coverage
  // ==========================================================

  const handleSaveProfileSection = async (successMsg = 'Studio settings saved.') => {
    if (!profileDraft || !providerId) return;
    setIsSavingProfile(true);
    const res = await BeautyService.updateProfile({
      providerId,
      businessName: profileDraft.businessName,
      description: profileDraft.description,
      phone: profileDraft.phone,
      whatsappNumber: profileDraft.whatsappNumber,
      email: profileDraft.email,
      city: profileDraft.city,
      address: profileDraft.address,
      formattedAddress: profileDraft.formattedAddress,
      latitude: profileDraft.latitude,
      longitude: profileDraft.longitude,
      genderFocus: profileDraft.genderFocus,
      bridalPackagesAvailable: profileDraft.bridalPackagesAvailable,
      homeVisitAvailable: profileDraft.homeVisitAvailable,
      appointmentLeadHours: Number(profileDraft.appointmentLeadHours || 2),
      appointmentCapacity: Number(profileDraft.appointmentCapacity || 2),
      stylistsCount: Math.max(1, portal?.staff?.filter((s) => s.isActive).length || 1),
      workingHours: profileDraft.workingHours,
      weeklySchedule: profileDraft.weeklySchedule,
      specialties: profileDraft.specialtiesText,
      homeServiceAreas: profileDraft.homeServiceAreas,
      homeServiceRadiusKm: Number(profileDraft.homeServiceRadiusKm || 15),
      homeVisitTravelFee: profileDraft.homeVisitTravelFee.trim() !== '' ? Number(profileDraft.homeVisitTravelFee) : null,
      homeVisitNotes: profileDraft.homeVisitNotes,
      bridalConsultationRequired: profileDraft.bridalConsultationRequired,
      bridalTrialIncluded: profileDraft.bridalTrialIncluded,
      bridalAdvanceBookingDays: Number(profileDraft.bridalAdvanceBookingDays || 30),
      contactPreference: profileDraft.contactPreference,
      portfolioNotes: profileDraft.portfolioNotes,
      nativeCurrency: profileDraft.nativeCurrency
    });
    setIsSavingProfile(false);
    if (!res.success) {
      toast({ variant: 'error', title: 'Update Failed', message: res.error || 'Could not save studio settings.' });
      return;
    }
    toast({ variant: 'success', title: 'Saved', message: successMsg });
    await loadPortal();
    void refreshLiveMarketplaceData?.();
  };

  // ==========================================================
  // Handlers: Service Menu CRUD + ImageKit Cleanup
  // ==========================================================

  const openServiceModal = (service?: ServiceListing) => {
    setEditingService(service || null);
    setSvcTitle(service?.title || '');
    setSvcSubcategory(String(service?.subcategory || 'facial_skincare'));
    setSvcDescription(service?.description || '');
    setSvcDurationMins(service?.durationMinutes ? String(service.durationMinutes) : '60');
    setSvcDurationText(service?.estimatedDurationText || '');
    setSvcPriceType((service?.priceType as 'fixed' | 'hourly' | 'range' | 'quote') || 'fixed');
    setSvcPrice(service && service.priceType !== 'quote' ? String(service.basePrice ?? '') : '');
    setSvcSuitableFor((service as any)?.suitable_for || '');
    setSvcPrepNotes((service as any)?.preparation_notes || '');
    setSvcHomeAvailable(Boolean((service as any)?.home_service_available));
    setSvcIsAvailable(service ? service.isAvailable !== false : true);
    setSvcImage(
      service?.imageUrl
        ? {
            url: service.imageUrl,
            fileId: service.imagekitFileId,
            filePath: service.imagekitFilePath
          }
        : null
    );
    setSvcSessionUploads([]);
    setServiceModalOpen(true);
  };

  const closeServiceModal = () => {
    if (svcSessionUploads.length > 0) {
      void ImageKitService.cleanupFiles(svcSessionUploads, { providerId });
    }
    setSvcSessionUploads([]);
    setServiceModalOpen(false);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (svcImageUploading) return;
    if (!svcTitle.trim()) {
      toast({ variant: 'error', title: 'Title Required', message: 'Please enter a service name.' });
      return;
    }

    setIsSavingService(true);
    const payload = {
      providerId,
      title: svcTitle.trim(),
      subcategory: svcSubcategory,
      description: svcDescription.trim(),
      durationMinutes: svcDurationMins.trim() ? Number(svcDurationMins) : null,
      estimatedDurationText: svcDurationText.trim() || null,
      priceType: svcPriceType,
      basePrice: svcPriceType === 'quote' ? 0 : Number(svcPrice || 0),
      currency,
      suitableFor: svcSuitableFor.trim() || null,
      preparationNotes: svcPrepNotes.trim() || null,
      homeServiceAvailable: svcHomeAvailable,
      isAvailable: svcIsAvailable,
      imageUrl: svcImage?.url || null,
      imagekitFileId: svcImage?.fileId || null,
      imagekitFilePath: svcImage?.filePath || null
    };

    const res = editingService
      ? await BeautyService.updateService(editingService.id, payload)
      : await BeautyService.createService(payload);

    setIsSavingService(false);
    if (!res.success) {
      toast({ variant: 'error', title: 'Save Failed', message: res.error || 'Could not save beauty service.' });
      return;
    }

    const keptId = svcImage?.fileId || '';
    const orphans = svcSessionUploads.filter((id) => id !== keptId);
    if (orphans.length > 0) {
      void ImageKitService.cleanupFiles(orphans, { providerId });
    }
    setSvcSessionUploads([]);
    setServiceModalOpen(false);
    toast({ variant: 'success', title: editingService ? 'Service Updated' : 'Service Created', message: `"${svcTitle.trim()}" saved.` });
    await loadPortal();
    void refreshLiveMarketplaceData?.();
  };

  const handleDeleteService = async (service: ServiceListing) => {
    const ok = await confirm({
      title: 'Delete Service Listing',
      description: `Remove "${service.title}" from your service menu?`,
      confirmLabel: 'Delete Service',
      tone: 'danger'
    });
    if (!ok) return;
    const res = await BeautyService.deleteService(service.id, providerId);
    if (!res.success) {
      toast({ variant: 'error', title: 'Delete Failed', message: res.error || 'Unable to delete service.' });
      return;
    }
    toast({ variant: 'success', title: 'Removed', message: 'Service listing deleted.' });
    await loadPortal();
    void refreshLiveMarketplaceData?.();
  };

  // ==========================================================
  // Handlers: Packages CRUD + ImageKit Cleanup
  // ==========================================================

  const openPackageModal = (pkg?: BeautyServicePackage) => {
    setEditingPkg(pkg || null);
    setPkgTitle(pkg?.title || '');
    setPkgCategory(pkg?.packageCategory || 'bridal');
    setPkgDescription(pkg?.description || '');
    setPkgDurationMins(pkg?.durationMinutes ? String(pkg.durationMinutes) : '180');
    setPkgPriceType(pkg?.pricingType || 'fixed');
    setPkgPrice(pkg && pkg.pricingType !== 'quote' ? String(pkg.price ?? '') : '');
    setPkgInclusions(pkg?.inclusions?.length ? [...pkg.inclusions] : ['']);
    setPkgHomeAvailable(Boolean(pkg?.homeServiceAvailable));
    setPkgIsAvailable(pkg ? pkg.isAvailable !== false : true);
    setPkgImage(
      pkg?.imageUrl
        ? {
            url: pkg.imageUrl,
            fileId: pkg.imagekitFileId || undefined,
            filePath: pkg.imagekitFilePath || undefined
          }
        : null
    );
    setPkgSessionUploads([]);
    setPkgModalOpen(true);
  };

  const closePackageModal = () => {
    if (pkgSessionUploads.length > 0) {
      void ImageKitService.cleanupFiles(pkgSessionUploads, { providerId });
    }
    setPkgSessionUploads([]);
    setPkgModalOpen(false);
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pkgImageUploading) return;
    const cleanInclusions = pkgInclusions.map((i) => i.trim()).filter(Boolean);
    if (!pkgTitle.trim() || cleanInclusions.length === 0) {
      toast({
        variant: 'error',
        title: 'Incomplete Package',
        message: 'Enter a package title and at least one real service inclusion.'
      });
      return;
    }
    setIsSavingPkg(true);
    const payload = {
      providerId,
      title: pkgTitle.trim(),
      packageCategory: pkgCategory,
      description: pkgDescription.trim(),
      inclusions: cleanInclusions,
      durationMinutes: pkgDurationMins.trim() ? Number(pkgDurationMins) : null,
      pricingType: pkgPriceType,
      price: pkgPriceType === 'quote' ? 0 : Number(pkgPrice || 0),
      currency,
      homeServiceAvailable: pkgHomeAvailable,
      isAvailable: pkgIsAvailable,
      imageUrl: pkgImage?.url || null,
      imagekitFileId: pkgImage?.fileId || null,
      imagekitFilePath: pkgImage?.filePath || null
    };

    const res = editingPkg
      ? await BeautyService.updatePackage(editingPkg.id, payload)
      : await BeautyService.createPackage(payload);
    setIsSavingPkg(false);

    if (!res.success) {
      toast({ variant: 'error', title: 'Save Failed', message: res.error || 'Could not save package.' });
      return;
    }

    const keptId = pkgImage?.fileId || '';
    const orphans = pkgSessionUploads.filter((id) => id !== keptId);
    if (orphans.length > 0) {
      void ImageKitService.cleanupFiles(orphans, { providerId });
    }
    setPkgSessionUploads([]);
    setPkgModalOpen(false);
    toast({ variant: 'success', title: editingPkg ? 'Package Updated' : 'Package Created', message: `"${pkgTitle.trim()}" saved.` });
    await loadPortal();
  };

  const handleDeletePackage = async (pkg: BeautyServicePackage) => {
    const ok = await confirm({
      title: 'Delete Service Package',
      description: `Remove "${pkg.title}" from your package offerings?`,
      confirmLabel: 'Delete Package',
      tone: 'danger'
    });
    if (!ok) return;
    const res = await BeautyService.deletePackage(pkg.id, providerId);
    if (!res.success) {
      toast({ variant: 'error', title: 'Delete Failed', message: res.error || 'Unable to delete package.' });
      return;
    }
    toast({ variant: 'success', title: 'Deleted', message: 'Package removed.' });
    await loadPortal();
  };

  // ==========================================================
  // Handlers: Staff & Specialist Schedules
  // ==========================================================

  const openStaffModal = (member?: BeautyStaffMember) => {
    setEditingStaff(member || null);
    setStaffName(member?.name || '');
    setStaffRole(member?.roleTitle || 'Stylist & Beautician');
    setStaffSpecialtiesText((member?.specialties || []).join(', '));
    setStaffHomeEligible(member ? member.homeVisitEligible !== false : true);
    setStaffIsActive(member ? member.isActive !== false : true);
    setStaffSchedule(member?.weeklySchedule?.length ? member.weeklySchedule : DEFAULT_SCHEDULE);
    setStaffNotes(member?.notes || '');
    setStaffModalOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim()) {
      toast({ variant: 'error', title: 'Name Required', message: 'Please enter the staff member name.' });
      return;
    }
    setIsSavingStaff(true);
    const payload = {
      providerId,
      name: staffName.trim(),
      roleTitle: staffRole.trim(),
      specialties: staffSpecialtiesText,
      homeVisitEligible: staffHomeEligible,
      isActive: staffIsActive,
      weeklySchedule: staffSchedule,
      notes: staffNotes.trim() || null
    };
    const res = editingStaff
      ? await BeautyService.updateStaff(editingStaff.id, payload)
      : await BeautyService.createStaff(payload);
    setIsSavingStaff(false);
    if (!res.success) {
      toast({ variant: 'error', title: 'Save Failed', message: res.error || 'Unable to save staff profile.' });
      return;
    }
    setStaffModalOpen(false);
    toast({ variant: 'success', title: editingStaff ? 'Staff Updated' : 'Staff Added', message: `${staffName.trim()} saved.` });
    await loadPortal();
  };

  const handleDeleteStaff = async (member: BeautyStaffMember) => {
    const ok = await confirm({
      title: 'Remove Staff Member',
      description: `Remove ${member.name} from studio staff & schedules?`,
      confirmLabel: 'Remove Staff',
      tone: 'danger'
    });
    if (!ok) return;
    const res = await BeautyService.deleteStaff(member.id, providerId);
    if (!res.success) {
      toast({ variant: 'error', title: 'Failed', message: res.error || 'Unable to remove staff member.' });
      return;
    }
    toast({ variant: 'success', title: 'Removed', message: 'Staff member removed.' });
    await loadPortal();
  };

  // ==========================================================
  // Handlers: Portfolio CRUD + ImageKit Cleanup
  // ==========================================================

  const openPortfolioModal = (item?: BeautyPortfolioItem) => {
    setEditingPortfolio(item || null);
    setPortTitle(item?.title || '');
    setPortCategory(item?.category || 'bridal');
    setPortDescription(item?.description || '');
    setPortTagsText((item?.tags || []).join(', '));
    setPortServiceId(item?.serviceListingId || '');
    setPortIsPublished(Boolean(item?.isPublished));
    setPortImage(
      item?.imageUrl
        ? {
            url: item.imageUrl,
            fileId: item.imagekitFileId || undefined,
            filePath: item.imagekitFilePath || undefined
          }
        : null
    );
    setPortSessionUploads([]);
    setPortfolioModalOpen(true);
  };

  const closePortfolioModal = () => {
    if (portSessionUploads.length > 0) {
      void ImageKitService.cleanupFiles(portSessionUploads, { providerId });
    }
    setPortSessionUploads([]);
    setPortfolioModalOpen(false);
  };

  const handleSavePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (portImageUploading) return;
    if (!portTitle.trim() || !portImage?.url) {
      toast({
        variant: 'error',
        title: 'Photo & Title Required',
        message: 'Upload a genuine look photo and provide a title before saving.'
      });
      return;
    }

    setIsSavingPortfolio(true);
    const payload = {
      providerId,
      title: portTitle.trim(),
      category: portCategory,
      description: portDescription.trim(),
      tags: portTagsText,
      serviceListingId: portServiceId || null,
      isPublished: portIsPublished,
      imageUrl: portImage.url,
      imagekitFileId: portImage.fileId || null,
      imagekitFilePath: portImage.filePath || null
    };

    const res = editingPortfolio
      ? await BeautyService.updatePortfolioItem(editingPortfolio.id, payload)
      : await BeautyService.createPortfolioItem(payload);
    setIsSavingPortfolio(false);

    if (!res.success) {
      toast({ variant: 'error', title: 'Save Failed', message: res.error || 'Could not save portfolio photo.' });
      return;
    }

    const keptId = portImage.fileId || '';
    const orphans = portSessionUploads.filter((id) => id !== keptId);
    if (orphans.length > 0) {
      void ImageKitService.cleanupFiles(orphans, { providerId });
    }
    setPortSessionUploads([]);
    setPortfolioModalOpen(false);
    toast({ variant: 'success', title: editingPortfolio ? 'Portfolio Updated' : 'Photo Added', message: 'Portfolio showcase updated.' });
    await loadPortal();
  };

  const handleTogglePortfolioPublish = async (item: BeautyPortfolioItem) => {
    const res = await BeautyService.updatePortfolioItem(item.id, {
      providerId,
      isPublished: !item.isPublished
    });
    if (!res.success) {
      toast({ variant: 'error', title: 'Update Failed', message: res.error || 'Unable to change visibility.' });
      return;
    }
    toast({
      variant: 'success',
      title: !item.isPublished ? 'Published to Marketplace' : 'Moved to Private Draft',
      message: `"${item.title}" is now ${!item.isPublished ? 'visible to customers' : 'private'}.`
    });
    await loadPortal();
  };

  const handleDeletePortfolioItem = async (item: BeautyPortfolioItem) => {
    const ok = await confirm({
      title: 'Delete Portfolio Photo',
      description: `Permanently delete "${item.title}" from your portfolio?`,
      confirmLabel: 'Delete Photo',
      tone: 'danger'
    });
    if (!ok) return;
    const res = await BeautyService.deletePortfolioItem(item.id, providerId);
    if (!res.success) {
      toast({ variant: 'error', title: 'Failed', message: res.error || 'Could not remove photo.' });
      return;
    }
    toast({ variant: 'success', title: 'Deleted', message: 'Portfolio item removed.' });
    await loadPortal();
  };

  // ==========================================================
  // Handlers: Appointments, Reschedule, Bridal Workflow, Chat
  // ==========================================================

  const handleAppointmentAction = async (
    apt: BeautyAppointmentRecord,
    status: string,
    extra: { staffMemberId?: string | null; providerNotes?: string | null } = {}
  ) => {
    setBusyAppointmentId(apt.id);
    const res = await BeautyService.updateAppointment(apt.id, {
      providerId,
      status,
      providerNotes: extra.providerNotes !== undefined ? extra.providerNotes : providerNotesDrafts[apt.id],
      staffMemberId: extra.staffMemberId !== undefined ? extra.staffMemberId : apt.staffMemberId
    });
    setBusyAppointmentId(null);
    if (!res.success) {
      toast({ variant: 'error', title: 'Action Failed', message: res.error || 'Unable to update appointment.' });
      return;
    }
    toast({ variant: 'success', title: 'Updated', message: `Appointment marked as ${formatStatusText(status)}.` });
    await loadPortal();
  };

  const handleSubmitReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleDate) return;
    setIsSavingReschedule(true);
    const res = await BeautyService.updateAppointment(rescheduleTarget.id, {
      providerId,
      status: 'rescheduled',
      scheduledDate: rescheduleDate,
      scheduledTime: rescheduleTime || null,
      providerNotes: rescheduleNote.trim() || rescheduleTarget.providerNotes || null
    });
    setIsSavingReschedule(false);
    if (!res.success) {
      toast({ variant: 'error', title: 'Reschedule Failed', message: res.error || 'Could not reschedule appointment.' });
      return;
    }
    setRescheduleTarget(null);
    toast({ variant: 'success', title: 'Rescheduled', message: `New date saved (${rescheduleDate}).` });
    await loadPortal();
  };

  const handleSendAppointmentMessage = async (bookingId: string) => {
    const text = (messageDrafts[bookingId] || '').trim();
    if (!text) return;
    setBusyAppointmentId(bookingId);
    const res = await BeautyService.sendAppointmentMessage(bookingId, text, providerId);
    setBusyAppointmentId(null);
    if (!res.success) {
      toast({ variant: 'error', title: 'Send Failed', message: res.error || 'Unable to send reply.' });
      return;
    }
    setMessageDrafts((prev) => ({ ...prev, [bookingId]: '' }));
    await loadPortal();
  };

  const handleSaveBridalWorkflow = async () => {
    if (!selectedBridalAppointment || !wfDraft) return;
    setIsSavingWorkflow(true);
    const res = await BeautyService.saveBridalWorkflow(selectedBridalAppointment.id, {
      providerId,
      ...wfDraft
    });
    setIsSavingWorkflow(false);
    if (!res.success) {
      toast({ variant: 'error', title: 'Save Failed', message: res.error || 'Could not save bridal workflow.' });
      return;
    }
    toast({ variant: 'success', title: 'Bridal Timeline Saved', message: 'Consultation, trial, and milestones updated.' });
    await loadPortal();
  };

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto my-8 findora-glass rounded-3xl py-16 px-4 text-center space-y-3 text-[#31372B]">
        <Loader2 className="w-7 h-7 animate-spin text-[#F95C4B] mx-auto" />
        <p className="text-xs font-medium text-[#5C6355]">Loading Beauty Parlour &amp; Bridal Console...</p>
      </div>
    );
  }

  const tabs: Array<{ id: BeautyTabId; label: string; count?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'services', label: 'Service Menu', count: portal?.services.length },
    { id: 'packages', label: 'Packages', count: portal?.packages.length },
    { id: 'appointments', label: 'Appointments', count: portal?.appointments.length },
    { id: 'bridal', label: 'Bridal Workflow', count: portal ? bridalBookings.length : undefined },
    { id: 'home_service', label: 'Home Service', count: portal ? homeServiceAppointments.length : undefined },
    { id: 'staff', label: 'Availability & Staff', count: portal?.staff.length },
    { id: 'portfolio', label: 'Portfolio', count: portal?.portfolio.length },
    { id: 'settings', label: 'Studio Settings' }
  ];

  const headerTitle =
    portal?.provider.businessName ||
    portal?.provider.name ||
    currentUser?.requestedProviderName ||
    currentUser?.name ||
    'Beauty Parlour & Bridal Studio';

  return (
    <div className="max-w-7xl mx-auto space-y-5 text-[#31372B]">
      {/* Header Bar */}
      <div className="findora-glass rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#F95C4B]/12 text-[#C93B2B] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold font-editorial text-[#31372B] truncate">
                {headerTitle}
              </h1>
              <span className="text-[#31372B]/25">·</span>
              <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Approved Beauty &amp; Bridal Provider
              </span>
            </div>
            {portal ? (
              <div className="text-xs text-[#5C6355] mt-0.5 flex flex-wrap items-center gap-x-2">
                <span>{portal.provider.city || 'Location not set'}</span>
                <span>·</span>
                <span className="capitalize">{portal.beautyDetails.genderFocus} clientele</span>
                <span>·</span>
                <span>{portal.beautyDetails.homeVisitAvailable ? 'Home visits offered' : 'In-parlour only'}</span>
                <span>·</span>
                <span className="font-mono tabular-nums">Capacity {portal.beautyDetails.appointmentCapacity}/slot</span>
              </div>
            ) : (
              <div className="text-xs text-[#5C6355] mt-0.5">Beauty &amp; Bridal Workspace</div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadPortal()}
            className="glass-btn-secondary min-h-[38px] px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#F95C4B]" />
            <span>Refresh</span>
          </button>
          {portal && (
            <button
              type="button"
              onClick={() => openServiceModal()}
              className="findora-btn-coral min-h-[38px] px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Service</span>
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Navigation Tabs */}
      <div className="bg-[#F6F4F1]/45 backdrop-blur-xl rounded-2xl p-1.5 flex overflow-x-auto no-scrollbar gap-1.5">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] py-2 px-3.5 rounded-xl text-xs whitespace-nowrap shrink-0 transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                isActive
                  ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                  : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45 font-medium'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className={`font-mono tabular-nums text-[11px] ${isActive ? 'text-[#FAF7EE]/80' : 'text-[#5C6355]'}`}>({tab.count})</span>
              )}
            </button>
          );
        })}
      </div>

      {!portal ? (
        <SectionLoadError
          title="Studio Data Unavailable"
          message={loadError || FRIENDLY_LISTINGS_ERROR}
          onRetry={() => void loadPortal()}
        />
      ) : (
        <>

      {/* ================= TAB 1: OVERVIEW ================= */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {(sectionErrors.provider || sectionErrors.details) && (
            <div
              role="alert"
              className="glass-surface bg-amber-500/12 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Some studio profile details are temporarily unavailable.</span>{' '}
                  <span className="text-amber-800">
                    {sectionErrors.provider || sectionErrors.details}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadPortal()}
                className="glass-btn-secondary px-3 py-1 text-[11px] font-semibold text-amber-900 shrink-0 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-surface rounded-2xl p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                Upcoming Appointments
              </div>
              <div className="text-2xl font-bold font-editorial font-mono tabular-nums text-[#31372B]">
                {sectionErrors.appointments ? '—' : portal.metrics.upcomingAppointments}
              </div>
              <div className={`text-[11px] ${sectionErrors.appointments ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {sectionErrors.appointments ? 'Unavailable — retry loading' : 'Confirmed, scheduled & in progress'}
              </div>
            </div>

            <div className="glass-surface rounded-2xl p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                New Enquiries
              </div>
              <div className="text-2xl font-bold font-editorial font-mono tabular-nums text-[#C93B2B]">
                {sectionErrors.appointments ? '—' : portal.metrics.newEnquiries}
              </div>
              <div className={`text-[11px] ${sectionErrors.appointments ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {sectionErrors.appointments ? 'Unavailable — retry loading' : 'Pending acceptance or time confirmation'}
              </div>
            </div>

            <div className="glass-surface rounded-2xl p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                Bridal Bookings
              </div>
              <div className="text-2xl font-bold font-editorial font-mono tabular-nums text-[#31372B]">
                {sectionErrors.appointments ? '—' : portal.metrics.bridalBookings}
              </div>
              <div className={`text-[11px] ${sectionErrors.appointments ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {sectionErrors.appointments ? 'Unavailable — retry loading' : 'Active bridal dressing & trial workflows'}
              </div>
            </div>

            <div className="glass-surface rounded-2xl p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                Needs Attention
              </div>
              <div className="text-2xl font-bold font-editorial font-mono tabular-nums text-amber-700">
                {sectionErrors.services && sectionErrors.appointments ? '—' : servicesNeedingAttentionList.length}
              </div>
              <div className={`text-[11px] ${(sectionErrors.services || sectionErrors.appointments) ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {sectionErrors.services && sectionErrors.appointments
                  ? 'Unavailable'
                  : sectionErrors.services
                  ? 'Partial — service menu unavailable'
                  : sectionErrors.appointments
                  ? 'Partial — bookings unavailable'
                  : 'Services paused, incomplete or awaiting action'}
              </div>
            </div>
          </div>

          {/* Studio Readiness Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: 'Service Menu',
                count: portal.services.length,
                unit: 'service(s)',
                error: sectionErrors.services,
                tab: 'services' as BeautyTabId
              },
              {
                label: 'Packages',
                count: portal.packages.length,
                unit: 'package(s)',
                error: sectionErrors.packages,
                tab: 'packages' as BeautyTabId
              },
              {
                label: 'Staff',
                count: portal.staff.length,
                unit: 'member(s)',
                error: sectionErrors.staff,
                tab: 'staff' as BeautyTabId
              },
              {
                label: 'Portfolio Looks',
                count: portal.portfolio.length,
                unit: 'look(s)',
                error: sectionErrors.portfolio,
                tab: 'portfolio' as BeautyTabId
              }
            ].map((item) => (
              <div
                key={item.tab}
                className={`glass-surface rounded-2xl p-3.5 flex items-center justify-between gap-2 ${
                  item.error ? 'bg-amber-500/12' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#5C6355]">{item.label}</div>
                  {item.error ? (
                    <div className="text-xs font-semibold text-amber-800 mt-0.5">Unavailable</div>
                  ) : (
                    <div className="text-xs font-bold text-[#31372B] mt-0.5 font-mono tabular-nums">
                      {item.count} <span className="font-sans font-normal text-[#5C6355]">{item.unit}</span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab(item.tab)}
                  className="glass-btn-secondary px-2.5 py-1 text-[11px] font-semibold text-[#C93B2B] shrink-0 cursor-pointer"
                >
                  Open
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Attention Queue */}
            <div className="lg:col-span-6 findora-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between pb-1">
                <h2 className="text-sm font-bold font-editorial text-[#31372B]">Items Needing Attention</h2>
                <span className="text-xs font-mono tabular-nums text-[#5C6355]">
                  {sectionErrors.services && sectionErrors.appointments ? '—' : `${servicesNeedingAttentionList.length} item(s)`}
                </span>
              </div>

              {(sectionErrors.services || sectionErrors.appointments) && (
                <SectionLoadError
                  compact
                  title="Attention Queue Partially Unavailable"
                  message={sectionErrors.services || sectionErrors.appointments}
                  onRetry={() => void loadPortal()}
                />
              )}

              {servicesNeedingAttentionList.length === 0 ? (
                !sectionErrors.services && !sectionErrors.appointments ? (
                  <div className="py-8 text-center space-y-1.5 text-xs text-[#5C6355]">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
                    <p className="font-semibold text-[#31372B]">All listings and requests are up to date</p>
                    <p>No paused services, missing photos, or unreviewed booking requests.</p>
                  </div>
                ) : null
              ) : (
                <div className="space-y-2">
                  {servicesNeedingAttentionList.slice(0, 8).map((item) => (
                    <div key={item.id} className="p-3 rounded-xl bg-[#FAF7EE]/40 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#31372B] truncate">{item.title}</div>
                        <div className="text-[11px] text-[#5C6355]">{item.reason}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab(item.targetTab)}
                        className="glass-btn-secondary px-3 py-1.5 text-[11px] font-semibold text-[#C93B2B] shrink-0 cursor-pointer"
                      >
                        Review
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Upcoming & Recent Appointments */}
            <div className="lg:col-span-6 findora-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between pb-1">
                <h2 className="text-sm font-bold font-editorial text-[#31372B]">Recent Bookings &amp; Enquiries</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('appointments')}
                  className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  Open Queue
                </button>
              </div>

              {portal.appointments.length === 0 ? (
                sectionErrors.appointments ? (
                  <SectionLoadError
                    compact
                    title="Bookings Unavailable"
                    message={sectionErrors.appointments}
                    onRetry={() => void loadPortal()}
                  />
                ) : (
                  <div className="py-8 text-center space-y-1.5 text-xs text-[#5C6355]">
                    <Calendar className="w-6 h-6 text-[#5C6355] opacity-40 mx-auto" />
                    <p className="font-semibold text-[#31372B]">No bookings received yet</p>
                    <p>Customer appointment requests for treatments, packages, and home visits appear here.</p>
                  </div>
                )
              ) : (
                <div className="space-y-2">
                  {portal.appointments.slice(0, 6).map((apt) => (
                    <div key={apt.id} className="p-3 rounded-xl bg-[#FAF7EE]/40 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#31372B] truncate">
                          {apt.customerName} · {apt.serviceTitle || apt.packageTitle || 'Service Request'}
                        </div>
                        <div className="text-[11px] text-[#5C6355] font-mono tabular-nums">
                          {apt.scheduledDate || 'Flexible date'}
                          {apt.scheduledTime ? ` at ${apt.scheduledTime}` : ''} ·{' '}
                          <span className="font-sans">{formatStatusText(apt.serviceMode)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAppointmentId(apt.id);
                          setActiveTab('appointments');
                        }}
                        className="glass-btn-secondary px-2.5 py-1 text-[11px] font-semibold text-[#31372B] shrink-0 cursor-pointer"
                      >
                        {formatStatusText(apt.status)}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: SERVICE MENU ================= */}
      {activeTab === 'services' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={serviceSearch}
                onChange={(e) => setServiceSearch(e.target.value)}
                placeholder="Search facials, makeup, bridal, mehndi, hair..."
                className="glass-input flex-1 min-w-[200px] px-3 py-2 text-xs"
              />
              <select
                value={serviceCategoryFilter}
                onChange={(e) => setServiceCategoryFilter(e.target.value)}
                className="glass-input px-3 py-2 text-xs"
              >
                <option value="all">All Categories</option>
                {BEAUTY_SERVICE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => openServiceModal()}
              className="findora-btn-coral min-h-[38px] px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Beauty Service</span>
            </button>
          </div>

          {filteredServices.length === 0 ? (
            sectionErrors.services && portal.services.length === 0 ? (
              <SectionLoadError
                title="Service Menu Unavailable"
                message={sectionErrors.services}
                onRetry={() => void loadPortal()}
              />
            ) : (
              <div className="findora-glass rounded-2xl p-10 text-center space-y-3">
                <Scissors className="w-8 h-8 text-[#5C6355] opacity-40 mx-auto" />
                <div className="text-sm font-bold font-editorial text-[#31372B]">No matching beauty services</div>
                <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                  Add facials, hair styling, makeup, bridal dressing, mehndi, skin care, or home appointment services with genuine pricing and durations.
                </p>
                <button
                  type="button"
                  onClick={() => openServiceModal()}
                  className="findora-btn-coral px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Create First Service
                </button>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredServices.map((svc) => (
                <div key={svc.id} className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col">
                  <div className="aspect-16/9 bg-gradient-to-br from-[#FAF7EE] via-[#E8DEC8]/70 to-[#F95C4B]/15 relative">
                    {svc.imageUrl ? (
                      <img
                        src={svc.imageUrl}
                        alt={svc.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-[#5C6355] text-xs gap-1">
                        <ImageIcon className="w-5 h-5 opacity-40" />
                        <span>No image uploaded</span>
                      </div>
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold font-editorial text-[#31372B] leading-snug">{svc.title}</h3>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            svc.isAvailable !== false ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {svc.isAvailable !== false ? 'Available' : 'Paused'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#5C6355] flex flex-wrap items-center gap-x-1.5">
                        <span className="capitalize">{String(svc.subcategory || 'treatment').replace(/_/g, ' ')}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          {svc.estimatedDurationText || (svc.durationMinutes ? `${svc.durationMinutes} mins` : 'Duration flexible')}
                        </span>
                        {(svc as any).home_service_available && (
                          <>
                            <span>·</span>
                            <span className="text-[#C93B2B] font-semibold">Home Visit Ready</span>
                          </>
                        )}
                      </div>
                      {svc.description && (
                        <p className="text-xs text-[#5C6355] line-clamp-2">{svc.description}</p>
                      )}
                    </div>

                    <div className="pt-3 bg-[#FAF7EE]/30 -mx-4 px-4 -mb-4 pb-4 flex items-center justify-between gap-2">
                      <div className="font-mono font-bold tabular-nums text-sm text-[#31372B]">
                        {svc.priceType === 'quote'
                          ? 'Quote Required'
                          : `${svc.currency || currency} ${Number(svc.basePrice || 0).toLocaleString()}`}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openServiceModal(svc)}
                          className="glass-btn-secondary p-1.5 text-[#31372B] cursor-pointer"
                          title="Edit service"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteService(svc)}
                          className="p-1.5 bg-red-500/10 hover:bg-red-500/20 rounded-xl text-red-700 transition-colors cursor-pointer"
                          title="Delete service"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: PACKAGES ================= */}
      {activeTab === 'packages' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold font-editorial text-[#31372B]">Beauty &amp; Bridal Packages</h2>
              <p className="text-xs text-[#5C6355]">
                Publish exact treatment inclusions, session durations, and real pricing without fabricated discounts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openPackageModal()}
              className="findora-btn-coral min-h-[38px] px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Package</span>
            </button>
          </div>

          {portal.packages.length === 0 ? (
            sectionErrors.packages ? (
              <SectionLoadError
                title="Packages Unavailable"
                message={sectionErrors.packages}
                onRetry={() => void loadPortal()}
              />
            ) : (
              <div className="findora-glass rounded-2xl p-10 text-center space-y-3">
                <Layers className="w-8 h-8 text-[#5C6355] opacity-40 mx-auto" />
                <div className="text-sm font-bold font-editorial text-[#31372B]">No service packages created yet</div>
                <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                  Build real bridal dressing bundles, pre-bridal grooming packages, or party dressing packages with explicit inclusions.
                </p>
                <button
                  type="button"
                  onClick={() => openPackageModal()}
                  className="findora-btn-coral px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Create Package
                </button>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {portal.packages.map((pkg) => (
                <div key={pkg.id} className="findora-glass glass-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {pkg.imageUrl && (
                          <img
                            src={pkg.imageUrl}
                            alt={pkg.title}
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 rounded-xl object-cover shrink-0 shadow-xs"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#C93B2B]">
                            {PACKAGE_CATEGORIES.find((c) => c.value === pkg.packageCategory)?.label || pkg.packageCategory}
                          </div>
                          <h3 className="text-sm font-bold font-editorial text-[#31372B]">{pkg.title}</h3>
                          <div className="text-[11px] text-[#5C6355] font-mono tabular-nums mt-0.5">
                            {pkg.durationMinutes ? `${pkg.durationMinutes} mins` : 'Custom duration'}
                            {pkg.homeServiceAvailable ? ' · Home / Venue Eligible' : ' · Studio Only'}
                            {' · '}
                            <span className={pkg.isAvailable ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                              {pkg.isAvailable ? 'Active' : 'Paused'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="font-mono font-bold tabular-nums text-sm text-[#31372B] shrink-0">
                        {pkg.pricingType === 'quote'
                          ? 'Quote Required'
                          : `${pkg.currency} ${Number(pkg.price || 0).toLocaleString()}`}
                      </div>
                    </div>

                    {pkg.description && <p className="text-xs text-[#5C6355]">{pkg.description}</p>}

                    <div className="glass-surface rounded-xl p-3">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#5C6355] mb-1.5">
                        Included Services ({pkg.inclusions.length})
                      </div>
                      <ul className="space-y-1 text-xs text-[#31372B]">
                        {pkg.inclusions.map((inc, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <Check className="w-3.5 h-3.5 text-[#F95C4B] shrink-0 mt-0.5" />
                            <span>{inc}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openPackageModal(pkg)}
                      className="glass-btn-secondary px-3 py-1.5 text-xs font-semibold text-[#31372B] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeletePackage(pkg)}
                      className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 rounded-xl text-xs font-semibold text-red-700 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 4: APPOINTMENTS ================= */}
      {activeTab === 'appointments' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'all', label: 'All' },
                { key: 'pending', label: 'Pending' },
                { key: 'confirmed', label: 'Confirmed' },
                { key: 'rescheduled', label: 'Rescheduled' },
                { key: 'completed', label: 'Completed' },
                { key: 'declined', label: 'Declined' }
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setAppointmentFilter(f.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                    appointmentFilter === f.key
                      ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                      : 'bg-[#FAF7EE]/60 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="text-xs font-mono tabular-nums text-[#5C6355]">
              {filteredAppointments.length} appointment(s)
            </span>
          </div>

          {filteredAppointments.length === 0 ? (
            sectionErrors.appointments && portal.appointments.length === 0 ? (
              <SectionLoadError
                title="Appointments Unavailable"
                message={sectionErrors.appointments}
                onRetry={() => void loadPortal()}
              />
            ) : (
              <div className="findora-glass rounded-2xl p-10 text-center space-y-2 text-xs text-[#5C6355]">
                <Calendar className="w-8 h-8 opacity-40 mx-auto text-[#C93B2B]" />
                <div className="text-sm font-editorial font-bold text-[#31372B]">No appointments in this filter</div>
                <p>Booking requests from customers appear here for acceptance, rescheduling, and staff assignment.</p>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left List */}
              <div className="lg:col-span-5 findora-glass rounded-2xl p-2 space-y-1.5">
                {filteredAppointments.map((apt) => {
                  const isSelected = selectedAppointment?.id === apt.id;
                  return (
                    <button
                      key={apt.id}
                      type="button"
                      onClick={() => setSelectedAppointmentId(apt.id)}
                      className={`w-full text-left p-3.5 rounded-xl transition-colors cursor-pointer space-y-1 ${
                        isSelected ? 'bg-[#E8DEC8]/65 shadow-sm' : 'hover:bg-[#FAF7EE]/65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#31372B] truncate">{apt.customerName}</span>
                        <span className="text-[11px] font-semibold text-[#C93B2B] shrink-0">
                          {formatStatusText(apt.status)}
                        </span>
                      </div>
                      <div className="text-xs text-[#31372B] truncate">
                        {apt.serviceTitle || apt.packageTitle || 'Beauty Appointment'}
                      </div>
                      <div className="text-[11px] text-[#5C6355] font-mono tabular-nums">
                        {apt.scheduledDate || 'Flexible date'}
                        {apt.scheduledTime ? ` · ${apt.scheduledTime}` : ''} ·{' '}
                        <span className="font-sans">{formatStatusText(apt.serviceMode)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right Detail & Actions */}
              {selectedAppointment && (
                <div className="lg:col-span-7 findora-glass rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-1">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#C93B2B]">
                        {formatStatusText(selectedAppointment.serviceMode)}
                        {selectedAppointment.isBridalBooking ? ' · Bridal Booking' : ''}
                      </div>
                      <h3 className="text-base font-editorial font-bold text-[#31372B]">{selectedAppointment.customerName}</h3>
                      <div className="text-xs text-[#5C6355] mt-0.5">
                        {selectedAppointment.customerPhone || 'No phone'}
                        {selectedAppointment.customerEmail ? ` · ${selectedAppointment.customerEmail}` : ''}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold text-[#31372B]">
                        {formatStatusText(selectedAppointment.status)}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#5C6355]">
                        {selectedAppointment.scheduledDate || 'Flexible date'}
                        {selectedAppointment.scheduledTime ? ` at ${selectedAppointment.scheduledTime}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs glass-surface rounded-xl p-3.5">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5C6355] block">Requested Service / Package</span>
                      <span className="font-bold text-[#31372B]">
                        {selectedAppointment.packageTitle || selectedAppointment.serviceTitle || 'Custom Treatment'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5C6355] block">Assign Stylist / Specialist</span>
                      <select
                        value={selectedAppointment.staffMemberId || ''}
                        onChange={(e) =>
                          void handleAppointmentAction(selectedAppointment, selectedAppointment.status, {
                            staffMemberId: e.target.value || null
                          })
                        }
                        className="mt-0.5 w-full px-2.5 py-1.5 glass-input rounded-xl text-xs"
                      >
                        <option value="">Unassigned</option>
                        {portal.staff
                          .filter((st) => st.isActive)
                          .map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.name} ({st.roleTitle})
                            </option>
                          ))}
                      </select>
                    </div>
                    {selectedAppointment.address && (
                      <div className="sm:col-span-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5C6355] block">
                          Appointment / Visit Address
                        </span>
                        <span className="text-[#31372B]">{selectedAppointment.address}</span>
                      </div>
                    )}
                    {selectedAppointment.notes && (
                      <div className="sm:col-span-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5C6355] block">Customer Notes</span>
                        <span className="text-[#31372B] whitespace-pre-line">{selectedAppointment.notes}</span>
                      </div>
                    )}
                  </div>

                  {/* Consent-Restricted Sensitive Client Preferences */}
                  {selectedAppointment.clientPreferences && (
                    <div className="p-3.5 glass-surface rounded-xl space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#31372B] inline-flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-[#C93B2B]" />
                          Consent-Protected Client Skin &amp; Allergy Notes
                        </span>
                        <span className="text-[10px] font-mono text-[#C93B2B]">
                          Private · Consent Verified
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        {selectedAppointment.clientPreferences.skinType && (
                          <div>
                            <strong className="text-[#5C6355]">Skin Type:</strong>{' '}
                            <span className="text-[#31372B]">{selectedAppointment.clientPreferences.skinType}</span>
                          </div>
                        )}
                        {selectedAppointment.clientPreferences.hairTypeOrNotes && (
                          <div>
                            <strong className="text-[#5C6355]">Hair Type:</strong>{' '}
                            <span className="text-[#31372B]">{selectedAppointment.clientPreferences.hairTypeOrNotes}</span>
                          </div>
                        )}
                        {selectedAppointment.clientPreferences.allergiesOrSensitivities && (
                          <div className="sm:col-span-2 text-red-700">
                            <strong>Allergies / Sensitivities:</strong>{' '}
                            <span>{selectedAppointment.clientPreferences.allergiesOrSensitivities}</span>
                          </div>
                        )}
                        {selectedAppointment.clientPreferences.skinNotes && (
                          <div className="sm:col-span-2">
                            <strong className="text-[#5C6355]">Skin Notes:</strong>{' '}
                            <span className="text-[#31372B]">{selectedAppointment.clientPreferences.skinNotes}</span>
                          </div>
                        )}
                        {selectedAppointment.clientPreferences.styleOrShadePreferences && (
                          <div className="sm:col-span-2">
                            <strong className="text-[#5C6355]">Shade / Style Preferences:</strong>{' '}
                            <span className="text-[#31372B]">{selectedAppointment.clientPreferences.styleOrShadePreferences}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Internal Provider Note */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#31372B]">Studio Response / Appointment Notes</label>
                    <textarea
                      rows={2}
                      value={providerNotesDrafts[selectedAppointment.id] ?? selectedAppointment.providerNotes ?? ''}
                      onChange={(e) =>
                        setProviderNotesDrafts((prev) => ({
                          ...prev,
                          [selectedAppointment.id]: e.target.value
                        }))
                      }
                      placeholder="Confirmation details, preparation advice, or stylist instructions..."
                      className="w-full px-3 py-2 glass-input rounded-xl text-xs"
                    />
                  </div>

                  {/* Primary Decision Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyAppointmentId === selectedAppointment.id}
                      onClick={() => void handleAppointmentAction(selectedAppointment, 'confirmed')}
                      className="findora-btn-coral min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Accept Appointment</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAppointmentId === selectedAppointment.id}
                      onClick={() => {
                        setRescheduleTarget(selectedAppointment);
                        setRescheduleDate(selectedAppointment.scheduledDate || new Date().toISOString().split('T')[0]);
                        setRescheduleTime(selectedAppointment.scheduledTime || '10:00');
                        setRescheduleNote(providerNotesDrafts[selectedAppointment.id] || '');
                      }}
                      className="glass-btn-secondary min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <CalendarClock className="w-3.5 h-3.5 text-[#C93B2B]" />
                      <span>Reschedule</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAppointmentId === selectedAppointment.id}
                      onClick={() => void handleAppointmentAction(selectedAppointment, 'completed')}
                      className="min-h-[38px] px-3.5 py-2 bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-800 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      disabled={busyAppointmentId === selectedAppointment.id}
                      onClick={() => void handleAppointmentAction(selectedAppointment, 'declined')}
                      className="min-h-[38px] px-3.5 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-700 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                    >
                      Decline
                    </button>
                    {selectedAppointment.isBridalBooking && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBridalBookingId(selectedAppointment.id);
                          setActiveTab('bridal');
                        }}
                        className="min-h-[38px] px-3.5 py-2 bg-[#E8DEC8]/70 hover:bg-[#E8DEC8] text-[#31372B] rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                      >
                        Open Bridal Workflow
                      </button>
                    )}
                  </div>

                  {/* Follow-up Thread */}
                  <div className="pt-2 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#31372B]">
                      <MessageSquare className="w-3.5 h-3.5 text-[#C93B2B]" />
                      <span>Client Follow-up Thread ({selectedAppointment.messages.length})</span>
                    </div>
                    {selectedAppointment.messages.length > 0 && (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto">
                        {selectedAppointment.messages.map((m) => (
                          <div
                            key={m.id}
                            className={`p-2.5 rounded-xl text-[11px] ${
                              m.senderRole === 'beauty_provider'
                                ? 'bg-[#E8DEC8]/55 ml-4'
                                : 'glass-surface mr-4'
                            }`}
                          >
                            <div className="font-bold text-[#31372B] mb-0.5">{m.senderName}</div>
                            <div className="text-[#31372B]">{m.message}</div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={messageDrafts[selectedAppointment.id] || ''}
                        onChange={(e) =>
                          setMessageDrafts((prev) => ({
                            ...prev,
                            [selectedAppointment.id]: e.target.value
                          }))
                        }
                        placeholder="Confirm slot details, preparation guidance, or look notes..."
                        className="flex-1 px-3 py-2 glass-input rounded-xl text-xs"
                      />
                      <button
                        type="button"
                        disabled={
                          busyAppointmentId === selectedAppointment.id ||
                          !(messageDrafts[selectedAppointment.id] || '').trim()
                        }
                        onClick={() => void handleSendAppointmentMessage(selectedAppointment.id)}
                        className="findora-btn-obsidian px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 5: BRIDAL WORKFLOW ================= */}
      {activeTab === 'bridal' && (
        <div className="space-y-4">
          {bridalBookings.length === 0 ? (
            sectionErrors.bridal || sectionErrors.appointments ? (
              <SectionLoadError
                title="Bridal Workflow Unavailable"
                message={sectionErrors.bridal || sectionErrors.appointments}
                onRetry={() => void loadPortal()}
              />
            ) : (
              <div className="findora-glass rounded-2xl p-10 text-center space-y-2 text-xs text-[#5C6355]">
                <Sparkles className="w-8 h-8 opacity-40 mx-auto text-[#C93B2B]" />
                <div className="text-sm font-editorial font-bold text-[#31372B]">No bridal bookings active yet</div>
                <p className="max-w-md mx-auto">
                  When customers request bridal dressing, bridal packages, or event-venue styling, their consultation, trial, event venue, and milestone checklist appear here.
                </p>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-4 findora-glass rounded-2xl p-2 space-y-1.5">
                {bridalBookings.map((b) => {
                  const active = selectedBridalAppointment?.id === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBridalBookingId(b.id)}
                      className={`w-full text-left p-3.5 rounded-xl cursor-pointer space-y-1 transition-colors ${
                        active ? 'bg-[#E8DEC8]/65 shadow-sm' : 'hover:bg-[#FAF7EE]/65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#31372B] truncate">{b.customerName}</span>
                        <span className="text-[11px] font-semibold text-[#C93B2B] shrink-0">
                          {formatStatusText(b.bridalWorkflow?.workflowStatus || b.status)}
                        </span>
                      </div>
                      <div className="text-xs text-[#5C6355] truncate">
                        {b.packageTitle || b.serviceTitle || 'Bridal Booking'}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#5C6355]">
                        Event: {b.bridalWorkflow?.eventDate || b.eventDate || 'Date TBD'}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedBridalAppointment && wfDraft && (
                <div className="lg:col-span-8 findora-glass rounded-2xl p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
                    <div>
                      <h2 className="text-base font-editorial font-bold text-[#31372B]">
                        Bridal Dressing Plan · {wfDraft.brideOrClientName || selectedBridalAppointment.customerName}
                      </h2>
                      <p className="text-xs text-[#5C6355]">
                        Track consultation, makeup/draping trial, event venue, and dressing milestones.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isSavingWorkflow}
                      onClick={() => void handleSaveBridalWorkflow()}
                      className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {isSavingWorkflow ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      <span>Save Bridal Plan</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Workflow Stage</label>
                      <select
                        value={wfDraft.workflowStatus || 'enquiry'}
                        onChange={(e) => setWfDraft((prev) => ({ ...prev, workflowStatus: e.target.value as any }))}
                        className="w-full px-3 py-2 glass-input rounded-xl"
                      >
                        <option value="enquiry">New Enquiry</option>
                        <option value="consultation_scheduled">Consultation Scheduled</option>
                        <option value="trial_scheduled">Trial Scheduled</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                        <option value="declined">Declined</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Selected Bridal Package</label>
                      <select
                        value={wfDraft.packageId || ''}
                        onChange={(e) => setWfDraft((prev) => ({ ...prev, packageId: e.target.value || null }))}
                        className="w-full px-3 py-2 glass-input rounded-xl"
                      >
                        <option value="">Custom / Service Only</option>
                        {portal.packages.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Lead Bridal Artist</label>
                      <select
                        value={wfDraft.assignedStaffId || ''}
                        onChange={(e) => setWfDraft((prev) => ({ ...prev, assignedStaffId: e.target.value || null }))}
                        className="w-full px-3 py-2 glass-input rounded-xl"
                      >
                        <option value="">Unassigned</option>
                        {portal.staff
                          .filter((s) => s.isActive)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  {/* Consultation & Trial Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 glass-surface rounded-2xl space-y-2.5">
                      <div className="font-bold text-[#31372B]">1. Bridal Consultation</div>
                      <select
                        value={wfDraft.consultationStatus || 'pending'}
                        onChange={(e) => setWfDraft((prev) => ({ ...prev, consultationStatus: e.target.value as any }))}
                        className="w-full px-3 py-2 glass-input rounded-xl"
                      >
                        <option value="pending">Pending Scheduling</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="completed">Completed</option>
                        <option value="not_required">Not Required</option>
                      </select>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={wfDraft.consultationDate || ''}
                          onChange={(e) => setWfDraft((prev) => ({ ...prev, consultationDate: e.target.value }))}
                          className="px-2.5 py-2 glass-input rounded-xl font-mono"
                        />
                        <input
                          type="time"
                          value={wfDraft.consultationTime || ''}
                          onChange={(e) => setWfDraft((prev) => ({ ...prev, consultationTime: e.target.value }))}
                          className="px-2.5 py-2 glass-input rounded-xl font-mono"
                        />
                      </div>
                    </div>

                    <div className="p-4 glass-surface rounded-2xl space-y-2.5">
                      <div className="font-bold text-[#31372B]">2. Trial Makeup &amp; Draping Session</div>
                      <select
                        value={wfDraft.trialStatus || 'pending'}
                        onChange={(e) => setWfDraft((prev) => ({ ...prev, trialStatus: e.target.value as any }))}
                        className="w-full px-3 py-2 glass-input rounded-xl"
                      >
                        <option value="pending">Pending Scheduling</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="completed">Completed</option>
                        <option value="not_required">Not Required</option>
                      </select>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={wfDraft.trialDate || ''}
                          onChange={(e) => setWfDraft((prev) => ({ ...prev, trialDate: e.target.value }))}
                          className="px-2.5 py-2 glass-input rounded-xl font-mono"
                        />
                        <input
                          type="time"
                          value={wfDraft.trialTime || ''}
                          onChange={(e) => setWfDraft((prev) => ({ ...prev, trialTime: e.target.value }))}
                          className="px-2.5 py-2 glass-input rounded-xl font-mono"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={wfDraft.trialNotes || ''}
                        onChange={(e) => setWfDraft((prev) => ({ ...prev, trialNotes: e.target.value }))}
                        placeholder="Approved foundation shade, saree draping style, veil / jewellery notes..."
                        className="w-full px-3 py-2 glass-input rounded-xl"
                      />
                    </div>
                  </div>

                  {/* Main Event Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs p-4 glass-surface rounded-2xl">
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Event Date</label>
                      <input
                        type="date"
                        value={wfDraft.eventDate || ''}
                        onChange={(e) => setWfDraft((prev) => ({ ...prev, eventDate: e.target.value }))}
                        className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Dressing Start Time</label>
                      <input
                        type="time"
                        value={wfDraft.eventTime || ''}
                        onChange={(e) => setWfDraft((prev) => ({ ...prev, eventTime: e.target.value }))}
                        className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Event / Dressing Venue</label>
                      <input
                        type="text"
                        value={wfDraft.eventVenue || ''}
                        onChange={(e) => setWfDraft((prev) => ({ ...prev, eventVenue: e.target.value }))}
                        placeholder="Hotel, residence, or studio"
                        className="w-full px-3 py-2 glass-input rounded-xl"
                      />
                    </div>
                  </div>

                  {/* Milestones Checklist */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-[#31372B]">Bridal Milestones</div>
                    <div className="space-y-2">
                      {(wfDraft.milestones || []).map((ms: BeautyBridalMilestone, idx: number) => (
                        <div
                          key={ms.id || idx}
                          className="p-3 glass-surface rounded-xl grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center text-xs"
                        >
                          <div className="sm:col-span-5 font-semibold text-[#31372B]">{ms.title}</div>
                          <div className="sm:col-span-3">
                            <input
                              type="date"
                              value={ms.scheduledDate || ''}
                              onChange={(e) => {
                                const next = [...(wfDraft.milestones || [])];
                                next[idx] = { ...ms, scheduledDate: e.target.value || null };
                                setWfDraft((prev) => ({ ...prev, milestones: next }));
                              }}
                              className="w-full px-2.5 py-1.5 glass-input rounded-xl font-mono"
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <select
                              value={ms.status}
                              onChange={(e) => {
                                const next = [...(wfDraft.milestones || [])];
                                next[idx] = { ...ms, status: e.target.value as any };
                                setWfDraft((prev) => ({ ...prev, milestones: next }));
                              }}
                              className="w-full px-2.5 py-1.5 glass-input rounded-xl"
                            >
                              <option value="pending">Pending</option>
                              <option value="scheduled">Scheduled</option>
                              <option value="completed">Completed</option>
                              <option value="skipped">Not Needed</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 6: HOME SERVICE ================= */}
      {activeTab === 'home_service' && profileDraft && (
        <div className="space-y-5">
          <div className="findora-glass rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
              <div>
                <h2 className="text-sm font-editorial font-bold text-[#31372B]">Home-Appointment Coverage &amp; Travel Settings</h2>
                <p className="text-xs text-[#5C6355]">
                  Configure areas covered for home beauty appointments and bridal venue dressing.
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingProfile}
                onClick={() => void handleSaveProfileSection('Home-service coverage saved.')}
                className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Coverage</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
              <label className="sm:col-span-2 lg:col-span-4 flex items-center gap-2.5 p-3 glass-surface rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={profileDraft.homeVisitAvailable}
                  onChange={(e) => setProfileDraft({ ...profileDraft, homeVisitAvailable: e.target.checked })}
                  className="accent-[#F95C4B]"
                />
                <span className="font-bold text-[#31372B]">
                  Accept Home Appointments &amp; Event Venue Bridal Calls
                </span>
              </label>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#31372B] mb-1">Covered Cities &amp; Zones</label>
                <input
                  type="text"
                  value={profileDraft.homeServiceAreas}
                  onChange={(e) => setProfileDraft({ ...profileDraft, homeServiceAreas: e.target.value })}
                  placeholder="e.g. Colombo 3–7, Dehiwala, Mount Lavinia, Kotte"
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Max Travel Radius (km)</label>
                <input
                  type="number"
                  min={1}
                  value={profileDraft.homeServiceRadiusKm}
                  onChange={(e) => setProfileDraft({ ...profileDraft, homeServiceRadiusKm: e.target.value })}
                  className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Travel Fee ({currency}, optional)</label>
                <input
                  type="number"
                  min={0}
                  value={profileDraft.homeVisitTravelFee}
                  onChange={(e) => setProfileDraft({ ...profileDraft, homeVisitTravelFee: e.target.value })}
                  placeholder="0 if included"
                  className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block font-semibold text-[#31372B] mb-1">Home-Visit Setup &amp; Policy Notes</label>
                <textarea
                  rows={2}
                  value={profileDraft.homeVisitNotes}
                  onChange={(e) => setProfileDraft({ ...profileDraft, homeVisitNotes: e.target.value })}
                  placeholder="e.g. Morning slots start 05:30 AM for bridal dressing; adequate natural lighting & power outlet required."
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>
            </div>
          </div>

          <div className="findora-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-sm font-editorial font-bold text-[#31372B]">Home &amp; Event-Venue Booking Requests</h2>
              <span className="text-xs font-mono tabular-nums text-[#5C6355]">
                {homeServiceAppointments.length} request(s)
              </span>
            </div>

            {homeServiceAppointments.length === 0 ? (
              sectionErrors.appointments ? (
                <SectionLoadError
                  compact
                  title="Home-Service Requests Unavailable"
                  message={sectionErrors.appointments}
                  onRetry={() => void loadPortal()}
                />
              ) : (
                <div className="py-8 text-center text-xs text-[#5C6355] space-y-1">
                  <Home className="w-7 h-7 opacity-40 mx-auto text-[#C93B2B]" />
                  <p className="font-semibold text-[#31372B]">No home-service requests yet</p>
                  <p>Requests where customers choose Home Visit or Bridal Event Venue appear here.</p>
                </div>
              )
            ) : (
              <div className="space-y-2">
                {homeServiceAppointments.map((apt) => (
                  <div key={apt.id} className="p-3.5 rounded-xl bg-[#FAF7EE]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 text-xs">
                      <div className="font-bold text-[#31372B]">
                        {apt.customerName} · {apt.serviceTitle || apt.packageTitle}
                      </div>
                      <div className="text-[#5C6355]">
                        <MapPin className="w-3 h-3 inline mr-1 text-[#C93B2B]" />
                        {apt.address || 'Customer address pending'}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#5C6355]">
                        {apt.scheduledDate || 'Flexible date'}
                        {apt.scheduledTime ? ` at ${apt.scheduledTime}` : ''} · {formatStatusText(apt.serviceMode)} ·{' '}
                        <span className="text-[#C93B2B] font-bold">{formatStatusText(apt.status)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleAppointmentAction(apt, 'confirmed')}
                        className="findora-btn-coral px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Approve Home Call
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAppointmentId(apt.id);
                          setActiveTab('appointments');
                        }}
                        className="glass-btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 7: AVAILABILITY & STAFF ================= */}
      {activeTab === 'staff' && profileDraft && (
        <div className="space-y-5">
          <div className="findora-glass rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
              <div>
                <h2 className="text-sm font-editorial font-bold text-[#31372B]">Studio Hours &amp; Appointment Capacity</h2>
                <p className="text-xs text-[#5C6355]">
                  Set weekly parlour opening hours, concurrent client capacity, and advance booking notice.
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingProfile}
                onClick={() => void handleSaveProfileSection('Studio hours and capacity saved.')}
                className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Schedule &amp; Capacity</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Display Opening Hours</label>
                <input
                  type="text"
                  value={profileDraft.workingHours}
                  onChange={(e) => setProfileDraft({ ...profileDraft, workingHours: e.target.value })}
                  placeholder="Tue–Sun 09:00 AM – 06:30 PM"
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Concurrent Appointment Capacity</label>
                <input
                  type="number"
                  min={1}
                  value={profileDraft.appointmentCapacity}
                  onChange={(e) => setProfileDraft({ ...profileDraft, appointmentCapacity: e.target.value })}
                  className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Minimum Notice Lead Time (hours)</label>
                <input
                  type="number"
                  min={1}
                  value={profileDraft.appointmentLeadHours}
                  onChange={(e) => setProfileDraft({ ...profileDraft, appointmentLeadHours: e.target.value })}
                  className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold text-[#31372B]">Weekly Parlour Operating Slots</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {profileDraft.weeklySchedule.map((slot, idx) => (
                  <div
                    key={slot.day}
                    className="flex items-center justify-between gap-2 p-2.5 glass-surface rounded-xl"
                  >
                    <label className="flex items-center gap-2 font-semibold text-[#31372B] min-w-[110px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slot.enabled}
                        onChange={(e) => {
                          const next = [...profileDraft.weeklySchedule];
                          next[idx] = { ...slot, enabled: e.target.checked };
                          setProfileDraft({ ...profileDraft, weeklySchedule: next });
                        }}
                        className="accent-[#F95C4B]"
                      />
                      <span>{slot.day}</span>
                    </label>
                    <div className="flex items-center gap-1.5 font-mono">
                      <input
                        type="time"
                        disabled={!slot.enabled}
                        value={slot.startTime}
                        onChange={(e) => {
                          const next = [...profileDraft.weeklySchedule];
                          next[idx] = { ...slot, startTime: e.target.value };
                          setProfileDraft({ ...profileDraft, weeklySchedule: next });
                        }}
                        className="px-2 py-1 glass-input rounded-lg disabled:opacity-40"
                      />
                      <span className="text-[#5C6355]">–</span>
                      <input
                        type="time"
                        disabled={!slot.enabled}
                        value={slot.endTime}
                        onChange={(e) => {
                          const next = [...profileDraft.weeklySchedule];
                          next[idx] = { ...slot, endTime: e.target.value };
                          setProfileDraft({ ...profileDraft, weeklySchedule: next });
                        }}
                        className="px-2 py-1 glass-input rounded-lg disabled:opacity-40"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Staff Directory */}
          <div className="findora-glass rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
              <div>
                <h2 className="text-sm font-editorial font-bold text-[#31372B]">Beauticians, Stylists &amp; Bridal Staff</h2>
                <p className="text-xs text-[#5C6355]">
                  Assign staff specialties and individual weekly availability schedules for parlour and home bookings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openStaffModal()}
                className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Staff Member</span>
              </button>
            </div>

            {portal.staff.length === 0 ? (
              sectionErrors.staff ? (
                <SectionLoadError
                  compact
                  title="Staff Directory Unavailable"
                  message={sectionErrors.staff}
                  onRetry={() => void loadPortal()}
                />
              ) : (
                <div className="py-8 text-center text-xs text-[#5C6355] space-y-2">
                  <Users className="w-7 h-7 opacity-40 mx-auto text-[#C93B2B]" />
                  <p className="font-semibold text-[#31372B]">No staff profiles added yet</p>
                  <p>Add your stylists, bridal dressers, facialists, and mehndi artists to assign them to appointments.</p>
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {portal.staff.map((st) => {
                  const activeDays = st.weeklySchedule.filter((s) => s.enabled).map((s) => s.day.slice(0, 3)).join(', ');
                  return (
                    <div key={st.id} className="p-4 glass-surface rounded-2xl space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-editorial font-bold text-sm text-[#31372B]">{st.name}</div>
                          <div className="text-[#C93B2B] font-semibold">{st.roleTitle}</div>
                        </div>
                        <span className={`text-[11px] font-semibold ${st.isActive ? 'text-emerald-700' : 'text-[#5C6355]'}`}>
                          {st.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      {st.specialties.length > 0 && (
                        <div className="text-[#5C6355]">Specialties: {st.specialties.join(' · ')}</div>
                      )}
                      <div className="text-[11px] text-[#5C6355]">
                        Schedule: {activeDays || 'Flexible'} · {st.homeVisitEligible ? 'Home visits eligible' : 'In-studio only'}
                      </div>
                      <div className="pt-2 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openStaffModal(st)}
                          className="glass-btn-secondary px-2.5 py-1 rounded-xl font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Edit Schedule
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteStaff(st)}
                          className="px-2.5 py-1 bg-red-500/10 hover:bg-red-500/20 rounded-xl font-semibold text-red-700 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 8: PORTFOLIO ================= */}
      {activeTab === 'portfolio' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: `All (${portal.portfolio.length})` },
                  { id: 'published', label: `Public Showcase (${portal.metrics.publicPortfolioCount})` },
                  { id: 'private', label: `Private Drafts (${portal.metrics.privatePortfolioCount})` }
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPortfolioFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                    portfolioFilter === f.id
                      ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                      : 'bg-[#FAF7EE]/60 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => openPortfolioModal()}
              className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Upload Portfolio Photo</span>
            </button>
          </div>

          {filteredPortfolio.length === 0 ? (
            sectionErrors.portfolio && portal.portfolio.length === 0 ? (
              <SectionLoadError
                title="Portfolio Unavailable"
                message={sectionErrors.portfolio}
                onRetry={() => void loadPortal()}
              />
            ) : (
              <div className="findora-glass rounded-2xl p-10 text-center space-y-3">
                <ImageIcon className="w-8 h-8 opacity-40 text-[#C93B2B] mx-auto" />
                <div className="text-sm font-editorial font-bold text-[#31372B]">No portfolio photos in this view</div>
                <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                  Upload genuine bridal dressing, makeup, hair, facial, or mehndi photos and choose which looks are publicly visible.
                </p>
                <button
                  type="button"
                  onClick={() => openPortfolioModal()}
                  className="findora-btn-coral px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Upload Look Photo
                </button>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPortfolio.map((item) => (
                <div key={item.id} className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col">
                  <div className="aspect-4/3 bg-gradient-to-br from-[#FAF7EE] via-[#E8DEC8]/70 to-[#F95C4B]/15 overflow-hidden">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-editorial font-bold text-sm text-[#31372B]">{item.title}</h3>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            item.isPublished ? 'text-emerald-700' : 'text-[#5C6355]'
                          }`}
                        >
                          {item.isPublished ? 'Public' : 'Private Draft'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#C93B2B] capitalize font-semibold">
                        {item.category.replace(/_/g, ' ')}
                        {item.tags.length > 0 ? ` · ${item.tags.join(' · ')}` : ''}
                      </div>
                      {item.description && <p className="text-[#5C6355] line-clamp-2">{item.description}</p>}
                    </div>

                    <div className="pt-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleTogglePortfolioPublish(item)}
                        className="glass-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {item.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-[#C93B2B]" />}
                        <span>{item.isPublished ? 'Make Private' : 'Publish'}</span>
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPortfolioModal(item)}
                          className="glass-btn-secondary p-1.5 rounded-xl cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePortfolioItem(item)}
                          className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-700 rounded-xl cursor-pointer transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 9: STUDIO SETTINGS ================= */}
      {activeTab === 'settings' && profileDraft && (
        <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
            <div>
              <h2 className="text-base font-editorial font-bold text-[#31372B]">Studio Profile, Bridal Policy &amp; Location</h2>
              <p className="text-xs text-[#5C6355]">
                Update customer-facing parlour information, bridal consultation policies, and map pin.
              </p>
            </div>
            <button
              type="button"
              disabled={isSavingProfile}
              onClick={() => void handleSaveProfileSection('Studio profile updated.')}
              className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Profile</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Studio / Parlour Name</label>
              <input
                type="text"
                value={profileDraft.businessName}
                onChange={(e) => setProfileDraft({ ...profileDraft, businessName: e.target.value })}
                className="w-full px-3 py-2 glass-input rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Clientele Focus</label>
              <select
                value={profileDraft.genderFocus}
                onChange={(e) => setProfileDraft({ ...profileDraft, genderFocus: e.target.value as any })}
                className="w-full px-3 py-2 glass-input rounded-xl"
              >
                <option value="women">Ladies &amp; Bridal</option>
                <option value="unisex">Unisex / All Clients</option>
                <option value="all">All Clients &amp; Families</option>
                <option value="men">Gents Grooming</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Phone</label>
              <input
                type="text"
                value={profileDraft.phone}
                onChange={(e) => setProfileDraft({ ...profileDraft, phone: e.target.value })}
                className="w-full px-3 py-2 glass-input rounded-xl font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">WhatsApp Number</label>
              <input
                type="text"
                value={profileDraft.whatsappNumber}
                onChange={(e) => setProfileDraft({ ...profileDraft, whatsappNumber: e.target.value })}
                className="w-full px-3 py-2 glass-input rounded-xl font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold text-[#31372B] mb-1">Signature Specialties (comma-separated)</label>
              <input
                type="text"
                value={profileDraft.specialtiesText}
                onChange={(e) => setProfileDraft({ ...profileDraft, specialtiesText: e.target.value })}
                placeholder="Kandyan Bridal Dressing, Airbrush Makeup, Hydra Facials, Organic Mehndi"
                className="w-full px-3 py-2 glass-input rounded-xl"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold text-[#31372B] mb-1">Studio Description</label>
              <textarea
                rows={3}
                value={profileDraft.description}
                onChange={(e) => setProfileDraft({ ...profileDraft, description: e.target.value })}
                className="w-full px-3 py-2 glass-input rounded-xl"
              />
            </div>

            <div className="md:col-span-2 p-4 glass-surface rounded-2xl space-y-3">
              <div className="font-bold text-[#31372B]">Bridal Booking Policies</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileDraft.bridalPackagesAvailable}
                    onChange={(e) => setProfileDraft({ ...profileDraft, bridalPackagesAvailable: e.target.checked })}
                    className="accent-[#F95C4B]"
                  />
                  <span>Bridal Dressing Offered</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileDraft.bridalConsultationRequired}
                    onChange={(e) => setProfileDraft({ ...profileDraft, bridalConsultationRequired: e.target.checked })}
                    className="accent-[#F95C4B]"
                  />
                  <span>Consultation Before Booking</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileDraft.bridalTrialIncluded}
                    onChange={(e) => setProfileDraft({ ...profileDraft, bridalTrialIncluded: e.target.checked })}
                    className="accent-[#F95C4B]"
                  />
                  <span>Trial Session Included</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Bridal Advance Notice (Days)</label>
                  <input
                    type="number"
                    min={1}
                    value={profileDraft.bridalAdvanceBookingDays}
                    onChange={(e) => setProfileDraft({ ...profileDraft, bridalAdvanceBookingDays: e.target.value })}
                    className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">City</label>
                  <input
                    type="text"
                    value={profileDraft.city}
                    onChange={(e) => setProfileDraft({ ...profileDraft, city: e.target.value })}
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
              </div>
            </div>

            <div className="md:col-span-2 space-y-2">
              <label className="block font-semibold text-[#31372B]">Studio Map Location &amp; Address</label>
              <GoogleMapPinPicker
                initialLat={profileDraft.latitude ?? undefined}
                initialLng={profileDraft.longitude ?? undefined}
                initialAddress={profileDraft.formattedAddress || profileDraft.address}
                onConfirm={(pin: PinLocationResult) =>
                  setProfileDraft((prev) =>
                    prev
                      ? {
                          ...prev,
                          latitude: pin.latitude,
                          longitude: pin.longitude,
                          address: pin.formattedAddress || prev.address,
                          formattedAddress: pin.formattedAddress || prev.formattedAddress,
                          city: pin.city || prev.city
                        }
                      : prev
                  )
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 1: SERVICE MENU ================= */}
      {serviceModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 sticky top-0 bg-[#FAF7EE]/85 backdrop-blur-xl z-10 -mx-5 sm:-mx-6 px-5 sm:px-6 -mt-5 sm:-mt-6 pt-5 sm:pt-6 rounded-t-3xl">
              <h3 className="text-base font-editorial font-bold text-[#31372B]">
                {editingService ? 'Edit Beauty Service' : 'Add Beauty Service'}
              </h3>
              <button type="button" onClick={closeServiceModal} className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-xl cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Service Name *</label>
                  <input
                    type="text"
                    required
                    value={svcTitle}
                    onChange={(e) => setSvcTitle(e.target.value)}
                    placeholder="e.g. Gold Radiance Facial / Kandyan Bridal"
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Category</label>
                  <select
                    value={svcSubcategory}
                    onChange={(e) => setSvcSubcategory(e.target.value)}
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  >
                    {BEAUTY_SERVICE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={svcDescription}
                  onChange={(e) => setSvcDescription(e.target.value)}
                  placeholder="Describe products/steps included, suitability, and look finish..."
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Duration (mins)</label>
                  <input
                    type="number"
                    min={5}
                    value={svcDurationMins}
                    onChange={(e) => setSvcDurationMins(e.target.value)}
                    className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Pricing Type</label>
                  <select
                    value={svcPriceType}
                    onChange={(e) => setSvcPriceType(e.target.value as any)}
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  >
                    <option value="fixed">Fixed Price</option>
                    <option value="range">Starting / Range</option>
                    <option value="hourly">Hourly Rate</option>
                    <option value="quote">Quote Required</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">
                    {svcPriceType === 'quote' ? 'Price (Quote Required)' : `Price (${currency})`}
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={svcPriceType === 'quote'}
                    value={svcPriceType === 'quote' ? '' : svcPrice}
                    onChange={(e) => setSvcPrice(e.target.value)}
                    placeholder={svcPriceType === 'quote' ? 'Quoted per enquiry' : '0'}
                    className="w-full px-3 py-2 glass-input rounded-xl font-mono disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center gap-2 p-2.5 glass-surface rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={svcHomeAvailable}
                    onChange={(e) => setSvcHomeAvailable(e.target.checked)}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold">Available as Home Appointment</span>
                </label>
                <label className="flex items-center gap-2 p-2.5 glass-surface rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={svcIsAvailable}
                    onChange={(e) => setSvcIsAvailable(e.target.checked)}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold">Active &amp; Bookable Now</span>
                </label>
              </div>

              <ServiceImageUpload
                uploadType="beauty_service"
                providerId={providerId}
                value={svcImage}
                label="Service Photo (Optional)"
                onUploadStart={() => setSvcImageUploading(true)}
                onUploadComplete={(asset) => {
                  setSvcImageUploading(false);
                  setSvcImage(asset);
                  if (asset.fileId) setSvcSessionUploads((prev) => [...prev, asset.fileId!]);
                }}
                onRemove={() => setSvcImage(null)}
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeServiceModal}
                  className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingService || svcImageUploading}
                  className="findora-btn-coral px-4 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSavingService && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Service</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 2: PACKAGES ================= */}
      {pkgModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 sticky top-0 bg-[#FAF7EE]/85 backdrop-blur-xl z-10 -mx-5 sm:-mx-6 px-5 sm:px-6 -mt-5 sm:-mt-6 pt-5 sm:pt-6 rounded-t-3xl">
              <h3 className="text-base font-editorial font-bold text-[#31372B]">
                {editingPkg ? 'Edit Beauty Package' : 'Create Beauty / Bridal Package'}
              </h3>
              <button type="button" onClick={closePackageModal} className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-xl cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePackage} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Package Title *</label>
                  <input
                    type="text"
                    required
                    value={pkgTitle}
                    onChange={(e) => setPkgTitle(e.target.value)}
                    placeholder="e.g. Complete Kandyan Bridal Package"
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Package Category</label>
                  <select
                    value={pkgCategory}
                    onChange={(e) => setPkgCategory(e.target.value as BeautyPackageCategory)}
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  >
                    {PACKAGE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Package Description</label>
                <textarea
                  rows={2}
                  value={pkgDescription}
                  onChange={(e) => setPkgDescription(e.target.value)}
                  placeholder="Specify genuine scope, draping/retouch coverage, or session notes..."
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-[#31372B]">Exact Package Inclusions *</label>
                  <button
                    type="button"
                    onClick={() => setPkgInclusions((prev) => [...prev, ''])}
                    className="text-[11px] font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                  >
                    + Add inclusion
                  </button>
                </div>
                {pkgInclusions.map((inc, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={inc}
                      onChange={(e) => {
                        const next = [...pkgInclusions];
                        next[idx] = e.target.value;
                        setPkgInclusions(next);
                      }}
                      placeholder={`Inclusion ${idx + 1} (e.g. Bridal hair & HD makeup)`}
                      className="flex-1 px-3 py-2 glass-input rounded-xl"
                    />
                    {pkgInclusions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPkgInclusions((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 text-red-700 bg-red-500/10 hover:bg-red-500/20 rounded-xl cursor-pointer transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Total Duration (mins)</label>
                  <input
                    type="number"
                    min={15}
                    value={pkgDurationMins}
                    onChange={(e) => setPkgDurationMins(e.target.value)}
                    className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Pricing Type</label>
                  <select
                    value={pkgPriceType}
                    onChange={(e) => setPkgPriceType(e.target.value as any)}
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  >
                    <option value="fixed">Fixed Price</option>
                    <option value="range">Starting Price</option>
                    <option value="quote">Quote Required</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Price ({currency})</label>
                  <input
                    type="number"
                    min={0}
                    disabled={pkgPriceType === 'quote'}
                    value={pkgPriceType === 'quote' ? '' : pkgPrice}
                    onChange={(e) => setPkgPrice(e.target.value)}
                    placeholder={pkgPriceType === 'quote' ? 'On consultation' : '0'}
                    className="w-full px-3 py-2 glass-input rounded-xl font-mono disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center gap-2 p-2.5 glass-surface rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pkgHomeAvailable}
                    onChange={(e) => setPkgHomeAvailable(e.target.checked)}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold">Home / Event Venue Available</span>
                </label>
                <label className="flex items-center gap-2 p-2.5 glass-surface rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pkgIsAvailable}
                    onChange={(e) => setPkgIsAvailable(e.target.checked)}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold">Package Active</span>
                </label>
              </div>

              <ServiceImageUpload
                uploadType="beauty_package"
                providerId={providerId}
                value={pkgImage}
                label="Package Cover Image (Optional)"
                onUploadStart={() => setPkgImageUploading(true)}
                onUploadComplete={(asset) => {
                  setPkgImageUploading(false);
                  setPkgImage(asset);
                  if (asset.fileId) setPkgSessionUploads((prev) => [...prev, asset.fileId!]);
                }}
                onRemove={() => setPkgImage(null)}
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closePackageModal}
                  className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPkg || pkgImageUploading}
                  className="findora-btn-coral px-4 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSavingPkg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Package</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 3: STAFF ================= */}
      {staffModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl max-w-lg w-full p-5 sm:p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 sticky top-0 bg-[#FAF7EE]/85 backdrop-blur-xl z-10 -mx-5 sm:-mx-6 px-5 sm:px-6 -mt-5 sm:-mt-6 pt-5 sm:pt-6 rounded-t-3xl">
              <h3 className="text-base font-editorial font-bold text-[#31372B]">
                {editingStaff ? 'Edit Staff Schedule' : 'Add Stylist / Bridal Specialist'}
              </h3>
              <button type="button" onClick={() => setStaffModalOpen(false)} className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-xl cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Role / Specialty Title</label>
                  <input
                    type="text"
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value)}
                    placeholder="e.g. Bridal Dresser / Esthetician"
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Skills (comma-separated)</label>
                <input
                  type="text"
                  value={staffSpecialtiesText}
                  onChange={(e) => setStaffSpecialtiesText(e.target.value)}
                  placeholder="Kandyan Draping, HD Airbrush Makeup, Hydra Facial"
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center gap-2 p-2.5 glass-surface rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={staffHomeEligible}
                    onChange={(e) => setStaffHomeEligible(e.target.checked)}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold">Home Visit Eligible</span>
                </label>
                <label className="flex items-center gap-2 p-2.5 glass-surface rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={staffIsActive}
                    onChange={(e) => setStaffIsActive(e.target.checked)}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold">Active Staff Member</span>
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="block font-semibold text-[#31372B]">Weekly Shift Availability</label>
                {staffSchedule.map((slot, idx) => (
                  <div key={slot.day} className="flex items-center justify-between gap-2 p-2 glass-surface rounded-xl">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slot.enabled}
                        onChange={(e) => {
                          const next = [...staffSchedule];
                          next[idx] = { ...slot, enabled: e.target.checked };
                          setStaffSchedule(next);
                        }}
                        className="accent-[#F95C4B]"
                      />
                      <span className="font-semibold">{slot.day}</span>
                    </label>
                    <div className="flex items-center gap-1 font-mono">
                      <input
                        type="time"
                        disabled={!slot.enabled}
                        value={slot.startTime}
                        onChange={(e) => {
                          const next = [...staffSchedule];
                          next[idx] = { ...slot, startTime: e.target.value };
                          setStaffSchedule(next);
                        }}
                        className="px-2 py-1 glass-input rounded-lg disabled:opacity-40"
                      />
                      <span className="text-[#5C6355]">–</span>
                      <input
                        type="time"
                        disabled={!slot.enabled}
                        value={slot.endTime}
                        onChange={(e) => {
                          const next = [...staffSchedule];
                          next[idx] = { ...slot, endTime: e.target.value };
                          setStaffSchedule(next);
                        }}
                        className="px-2 py-1 glass-input rounded-lg disabled:opacity-40"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStaffModalOpen(false)}
                  className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingStaff}
                  className="findora-btn-coral px-4 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSavingStaff && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Staff Member</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 4: PORTFOLIO ================= */}
      {portfolioModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl max-w-lg w-full p-5 sm:p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 sticky top-0 bg-[#FAF7EE]/85 backdrop-blur-xl z-10 -mx-5 sm:-mx-6 px-5 sm:px-6 -mt-5 sm:-mt-6 pt-5 sm:pt-6 rounded-t-3xl">
              <h3 className="text-base font-editorial font-bold text-[#31372B]">
                {editingPortfolio ? 'Edit Portfolio Look' : 'Upload Portfolio Photo'}
              </h3>
              <button type="button" onClick={closePortfolioModal} className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-xl cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePortfolio} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Look / Work Title *</label>
                  <input
                    type="text"
                    required
                    value={portTitle}
                    onChange={(e) => setPortTitle(e.target.value)}
                    placeholder="e.g. Kandyan Bridal Look — Morning"
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Category</label>
                  <select
                    value={portCategory}
                    onChange={(e) => setPortCategory(e.target.value as BeautyPortfolioCategory)}
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  >
                    {PORTFOLIO_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={portDescription}
                  onChange={(e) => setPortDescription(e.target.value)}
                  placeholder="Describe styling techniques, finish, or occasion..."
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Style Tags (comma-separated)</label>
                  <input
                    type="text"
                    value={portTagsText}
                    onChange={(e) => setPortTagsText(e.target.value)}
                    placeholder="Kandyan, Dewy, Floral Hair"
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Linked Service (Optional)</label>
                  <select
                    value={portServiceId}
                    onChange={(e) => setPortServiceId(e.target.value)}
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  >
                    <option value="">None</option>
                    {portal.services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <ServiceImageUpload
                uploadType="beauty_portfolio"
                providerId={providerId}
                value={portImage}
                label="Portfolio Image *"
                onUploadStart={() => setPortImageUploading(true)}
                onUploadComplete={(asset) => {
                  setPortImageUploading(false);
                  setPortImage(asset);
                  if (asset.fileId) setPortSessionUploads((prev) => [...prev, asset.fileId!]);
                }}
                onRemove={() => setPortImage(null)}
              />

              <label className="flex items-center gap-2 p-3 glass-surface rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={portIsPublished}
                  onChange={(e) => setPortIsPublished(e.target.checked)}
                  className="accent-[#F95C4B]"
                />
                <span className="font-semibold text-[#31372B]">
                  Publish to Public Studio Showcase (unchecked keeps this photo as a private draft)
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closePortfolioModal}
                  className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPortfolio || portImageUploading}
                  className="findora-btn-coral px-4 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSavingPortfolio && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Photo</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 5: RESCHEDULE APPOINTMENT ================= */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between pb-1">
              <h3 className="text-sm font-editorial font-bold text-[#31372B]">Reschedule · {rescheduleTarget.customerName}</h3>
              <button type="button" onClick={() => setRescheduleTarget(null)} className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-xl cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitReschedule} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">New Date *</label>
                  <input
                    type="date"
                    required
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                    className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">New Time</label>
                  <input
                    type="time"
                    value={rescheduleTime}
                    onChange={(e) => setRescheduleTime(e.target.value)}
                    className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Note for Client</label>
                <textarea
                  rows={2}
                  value={rescheduleNote}
                  onChange={(e) => setRescheduleNote(e.target.value)}
                  placeholder="Optional reason or proposed slot notes..."
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="glass-btn-secondary px-3.5 py-2 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingReschedule}
                  className="findora-btn-coral px-4 py-2 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSavingReschedule ? 'Saving...' : 'Confirm Reschedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};

export default BeautyParlourDashboard;
