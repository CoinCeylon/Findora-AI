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
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Scissors,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { SalonService } from '../services/salonService';
import { ImageKitService } from '../services/imageKitService';
import { ServiceImageUpload, UploadedOfferingImage } from './ServiceImageUpload';
import { GoogleMapPinPicker, PinLocationResult } from './RealGoogleMapPinPicker';
import { SectionLoadError } from './SectionLoadError';
import {
  SalonAppointmentRecord,
  SalonPackageCategory,
  SalonPortalData,
  SalonPortfolioCategory,
  SalonPortfolioItem,
  SalonScheduleSlot,
  SalonServicePackage,
  SalonServiceSubcategory,
  SalonStaffMember,
  ServiceListing
} from '../types';
import {
  FRIENDLY_LISTINGS_ERROR,
  PortalSectionErrors,
  sanitizeSectionErrors,
  sanitizeUserErrorMessage
} from '../utils/safeErrorMessages';

type SalonTabId =
  | 'overview'
  | 'services'
  | 'appointments'
  | 'staff'
  | 'packages'
  | 'portfolio'
  | 'profile';

const DEFAULT_SALON_SCHEDULE: SalonScheduleSlot[] = [
  { day: 'Monday', enabled: true, startTime: '09:00', endTime: '20:00' },
  { day: 'Tuesday', enabled: true, startTime: '09:00', endTime: '20:00' },
  { day: 'Wednesday', enabled: true, startTime: '09:00', endTime: '20:00' },
  { day: 'Thursday', enabled: true, startTime: '09:00', endTime: '20:00' },
  { day: 'Friday', enabled: true, startTime: '09:00', endTime: '20:30' },
  { day: 'Saturday', enabled: true, startTime: '08:30', endTime: '20:30' },
  { day: 'Sunday', enabled: true, startTime: '09:30', endTime: '18:00' }
];

const SALON_SERVICE_CATEGORIES: Array<{ value: SalonServiceSubcategory; label: string }> = [
  { value: 'haircut', label: 'Haircuts & Fades' },
  { value: 'styling', label: 'Styling & Blowouts' },
  { value: 'grooming', label: 'Grooming & Wash' },
  { value: 'beard_shave', label: 'Beard Trim & Hot Towel Shave' },
  { value: 'coloring', label: 'Hair Coloring & Highlights' },
  { value: 'treatment', label: 'Keratin, Scalp & Hair Treatments' },
  { value: 'other', label: 'Other Salon Service' }
];

const SALON_PACKAGE_CATEGORIES: Array<{ value: SalonPackageCategory; label: string }> = [
  { value: 'combo_package', label: 'Hair & Grooming Combo' },
  { value: 'haircut_styling', label: 'Haircut & Styling Bundle' },
  { value: 'beard_grooming', label: 'Beard & Shave Grooming' },
  { value: 'coloring_highlights', label: 'Color & Highlights Package' },
  { value: 'hair_treatment', label: 'Hair & Scalp Treatment Bundle' },
  { value: 'custom', label: 'Custom Salon Package' }
];

const SALON_PORTFOLIO_CATEGORIES: Array<{ value: SalonPortfolioCategory; label: string }> = [
  { value: 'haircut', label: 'Haircut' },
  { value: 'styling', label: 'Hair Styling' },
  { value: 'beard_grooming', label: 'Beard & Grooming' },
  { value: 'coloring', label: 'Color & Highlights' },
  { value: 'treatment', label: 'Hair Treatment' },
  { value: 'salon_space', label: 'Salon Interior & Chairs' }
];

const STATUS_BADGE_MAP: Record<string, string> = {
  pending: 'text-amber-700',
  requested: 'text-amber-700',
  confirmed: 'text-emerald-700',
  accepted: 'text-emerald-700',
  scheduled: 'text-sky-700',
  rescheduled: 'text-sky-700',
  in_progress: 'text-[#C93B2B]',
  completed: 'text-emerald-800',
  declined: 'text-red-700',
  cancelled: 'text-[#5C6355]'
};

const formatDateShort = (val?: string | null): string => {
  if (!val) return 'Date TBD';
  return val.slice(0, 10);
};

export const SalonDashboard: React.FC = () => {
  const { currentUser, setActiveView } = useApp();
  const { toast, confirm } = useFeedback();

  const [activeTab, setActiveTab] = useState<SalonTabId>('overview');
  const [portal, setPortal] = useState<SalonPortalData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<PortalSectionErrors>({});

  // Service Menu State
  const [serviceCatFilter, setServiceCatFilter] = useState<'all' | SalonServiceSubcategory>('all');
  const [serviceQuery, setServiceQuery] = useState('');
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceListing | null>(null);
  const [svcTitle, setSvcTitle] = useState('');
  const [svcSubcategory, setSvcSubcategory] = useState<SalonServiceSubcategory>('haircut');
  const [svcDescription, setSvcDescription] = useState('');
  const [svcDuration, setSvcDuration] = useState('45');
  const [svcPriceType, setSvcPriceType] = useState<'fixed' | 'hourly' | 'range' | 'quote'>('fixed');
  const [svcPrice, setSvcPrice] = useState('');
  const [svcSuitableFor, setSvcSuitableFor] = useState('');
  const [svcPrepNotes, setSvcPrepNotes] = useState('');
  const [svcIsAvailable, setSvcIsAvailable] = useState(true);
  const [svcImage, setSvcImage] = useState<UploadedOfferingImage | null>(null);
  const [svcOriginalFileId, setSvcOriginalFileId] = useState<string | null>(null);
  const [svcTempUploadedIds, setSvcTempUploadedIds] = useState<string[]>([]);
  const [isSavingService, setIsSavingService] = useState(false);

  // Package State
  const [isPkgModalOpen, setIsPkgModalOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<SalonServicePackage | null>(null);
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgCategory, setPkgCategory] = useState<SalonPackageCategory>('combo_package');
  const [pkgDescription, setPkgDescription] = useState('');
  const [pkgInclusions, setPkgInclusions] = useState<string[]>([]);
  const [pkgInclusionInput, setPkgInclusionInput] = useState('');
  const [pkgDuration, setPkgDuration] = useState('60');
  const [pkgPriceType, setPkgPriceType] = useState<'fixed' | 'quote' | 'hourly' | 'range'>('fixed');
  const [pkgPrice, setPkgPrice] = useState('');
  const [pkgIsAvailable, setPkgIsAvailable] = useState(true);
  const [pkgImage, setPkgImage] = useState<UploadedOfferingImage | null>(null);
  const [pkgOriginalFileId, setPkgOriginalFileId] = useState<string | null>(null);
  const [pkgTempUploadedIds, setPkgTempUploadedIds] = useState<string[]>([]);
  const [isSavingPkg, setIsSavingPkg] = useState(false);

  // Staff State
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<SalonStaffMember | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('Senior Stylist & Barber');
  const [staffSpecialties, setStaffSpecialties] = useState('');
  const [staffActive, setStaffActive] = useState(true);
  const [staffNotes, setStaffNotes] = useState('');
  const [staffSchedule, setStaffSchedule] = useState<SalonScheduleSlot[]>(DEFAULT_SALON_SCHEDULE);
  const [isSavingStaff, setIsSavingStaff] = useState(false);

  // Portfolio State
  const [portfolioVisFilter, setPortfolioVisFilter] = useState<'all' | 'published' | 'private'>('all');
  const [portfolioCatFilter, setPortfolioCatFilter] = useState<'all' | SalonPortfolioCategory>('all');
  const [isPortModalOpen, setIsPortModalOpen] = useState(false);
  const [editingPort, setEditingPort] = useState<SalonPortfolioItem | null>(null);
  const [portTitle, setPortTitle] = useState('');
  const [portCategory, setPortCategory] = useState<SalonPortfolioCategory>('haircut');
  const [portDescription, setPortDescription] = useState('');
  const [portTags, setPortTags] = useState('');
  const [portServiceId, setPortServiceId] = useState('');
  const [portPublished, setPortPublished] = useState(false);
  const [portImage, setPortImage] = useState<UploadedOfferingImage | null>(null);
  const [portOriginalFileId, setPortOriginalFileId] = useState<string | null>(null);
  const [portTempUploadedIds, setPortTempUploadedIds] = useState<string[]>([]);
  const [isSavingPort, setIsSavingPort] = useState(false);

  // Appointments State
  const [apptQuery, setApptQuery] = useState('');
  const [apptStatusFilter, setApptStatusFilter] = useState<'all' | 'requests' | 'upcoming' | 'completed' | 'closed'>('all');
  const [apptDateFilter, setApptDateFilter] = useState<string>('');
  const [apptServiceFilter, setApptServiceFilter] = useState<string>('all');
  const [apptStylistFilter, setApptStylistFilter] = useState<string>('all');
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [assignStaffId, setAssignStaffId] = useState('');
  const [providerNotesDraft, setProviderNotesDraft] = useState('');
  const [isUpdatingAppt, setIsUpdatingAppt] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);

  // Profile & Availability Draft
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
    workingHours: string;
    weeklySchedule: SalonScheduleSlot[];
    slotDurationMinutes: string;
    bookingBufferMinutes: string;
    appointmentLeadHours: string;
    appointmentCapacity: string;
    walkInsAccepted: boolean;
    advanceBookingDays: string;
    specialtiesText: string;
    contactPreference: string;
    nativeCurrency: string;
  } | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const loadPortal = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setLoadError(null);
    setSectionErrors({});

    const res = await SalonService.fetchPortal();
    if (!res.success || !res.provider || !res.salonDetails) {
      setLoadError(sanitizeUserErrorMessage(res.error, FRIENDLY_LISTINGS_ERROR));
      setIsLoading(false);
      return;
    }

    setSectionErrors(sanitizeSectionErrors(res.sectionErrors) || {});

    const nextPortal: SalonPortalData = {
      provider: res.provider,
      salonDetails: res.salonDetails,
      services: res.services || [],
      packages: res.packages || [],
      staff: res.staff || [],
      appointments: res.appointments || [],
      portfolio: res.portfolio || [],
      metrics: res.metrics || {
        todayScheduleCount: 0,
        upcomingAppointments: 0,
        newRequests: 0,
        servicesNeedingAttention: 0,
        activeServices: 0,
        activePackages: 0,
        publicPortfolioCount: 0,
        privatePortfolioCount: 0,
        activeStaffCount: 0
      }
    };

    setPortal(nextPortal);
    setProfileDraft({
      businessName: nextPortal.provider.businessName || nextPortal.provider.name || '',
      description: nextPortal.provider.description || '',
      phone: nextPortal.provider.contactPhone || nextPortal.provider.phone || '',
      whatsappNumber: nextPortal.salonDetails.whatsappNumber || '',
      email: nextPortal.provider.contactEmail || '',
      city: nextPortal.provider.city || '',
      address: nextPortal.provider.physicalAddress || nextPortal.provider.address || '',
      formattedAddress: nextPortal.provider.formattedAddress || nextPortal.provider.address || '',
      latitude: nextPortal.provider.latitude ?? null,
      longitude: nextPortal.provider.longitude ?? null,
      genderFocus: nextPortal.salonDetails.genderFocus || 'unisex',
      workingHours: nextPortal.salonDetails.workingHours || 'Mon–Sun 09:00 – 20:00',
      weeklySchedule:
        Array.isArray(nextPortal.salonDetails.weeklySchedule) && nextPortal.salonDetails.weeklySchedule.length > 0
          ? nextPortal.salonDetails.weeklySchedule
          : DEFAULT_SALON_SCHEDULE,
      slotDurationMinutes: String(nextPortal.salonDetails.slotDurationMinutes || 30),
      bookingBufferMinutes: String(nextPortal.salonDetails.bookingBufferMinutes ?? 10),
      appointmentLeadHours: String(nextPortal.salonDetails.appointmentLeadHours ?? 2),
      appointmentCapacity: String(nextPortal.salonDetails.appointmentCapacity || 2),
      walkInsAccepted: nextPortal.salonDetails.walkInsAccepted !== false,
      advanceBookingDays: String(nextPortal.salonDetails.advanceBookingDays || 30),
      specialtiesText: (nextPortal.salonDetails.specialties || []).join(', '),
      contactPreference: nextPortal.salonDetails.contactPreference || 'phone_and_app',
      nativeCurrency: nextPortal.salonDetails.nativeCurrency || nextPortal.provider.nativeCurrency || 'LKR'
    });

    if (nextPortal.appointments.length > 0) {
      setSelectedBookingId((prev) =>
        prev && nextPortal.appointments.some((a) => a.id === prev) ? prev : nextPortal.appointments[0].id
      );
    } else {
      setSelectedBookingId(null);
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  const providerId = portal?.provider?.id || '';
  const currency = portal?.salonDetails?.nativeCurrency || portal?.provider?.nativeCurrency || 'LKR';
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Derived lists for Overview & Filters
  const todaysAppointments = useMemo(() => {
    if (!portal) return [];
    return portal.appointments
      .filter(
        (a) =>
          String(a.scheduledDate || '').slice(0, 10) === todayIso &&
          !['declined', 'cancelled'].includes(a.status)
      )
      .sort((a, b) => String(a.scheduledTime || '99:99').localeCompare(String(b.scheduledTime || '99:99')));
  }, [portal, todayIso]);

  const upcomingAppointmentsList = useMemo(() => {
    if (!portal) return [];
    return portal.appointments
      .filter((a) => ['confirmed', 'scheduled', 'rescheduled', 'accepted', 'in_progress'].includes(a.status))
      .sort((a, b) => String(a.scheduledDate || '9999-99-99').localeCompare(String(b.scheduledDate || '9999-99-99')));
  }, [portal]);

  const newBookingRequests = useMemo(() => {
    if (!portal) return [];
    return portal.appointments.filter((a) => ['pending', 'requested'].includes(a.status));
  }, [portal]);

  const servicesNeedingAttentionList = useMemo(() => {
    if (!portal) return [];
    return portal.services.filter(
      (s) =>
        s.isAvailable === false ||
        s.availabilityStatus === 'closed' ||
        !s.imageUrl ||
        (s.priceType !== 'quote' && Number(s.basePrice || 0) <= 0)
    );
  }, [portal]);

  const filteredServices = useMemo(() => {
    if (!portal) return [];
    const q = serviceQuery.trim().toLowerCase();
    return portal.services.filter((s) => {
      if (serviceCatFilter !== 'all' && String(s.subcategory || 'other') !== serviceCatFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        String(s.description || '').toLowerCase().includes(q) ||
        String(s.subcategory || '').toLowerCase().includes(q)
      );
    });
  }, [portal, serviceCatFilter, serviceQuery]);

  const filteredAppointments = useMemo(() => {
    if (!portal) return [];
    const q = apptQuery.trim().toLowerCase();
    return portal.appointments.filter((a) => {
      if (apptStatusFilter === 'requests' && !['pending', 'requested'].includes(a.status)) return false;
      if (
        apptStatusFilter === 'upcoming' &&
        !['confirmed', 'scheduled', 'rescheduled', 'accepted', 'in_progress'].includes(a.status)
      ) {
        return false;
      }
      if (apptStatusFilter === 'completed' && a.status !== 'completed') return false;
      if (apptStatusFilter === 'closed' && !['declined', 'cancelled'].includes(a.status)) return false;
      if (apptDateFilter && String(a.scheduledDate || '').slice(0, 10) !== apptDateFilter) return false;
      if (apptServiceFilter !== 'all' && String(a.serviceId || '') !== apptServiceFilter) return false;
      if (apptStylistFilter === 'unassigned' && a.staffMemberId) return false;
      if (apptStylistFilter !== 'all' && apptStylistFilter !== 'unassigned' && String(a.staffMemberId || '') !== apptStylistFilter) {
        return false;
      }
      if (!q) return true;
      return (
        a.customerName.toLowerCase().includes(q) ||
        String(a.customerPhone || '').toLowerCase().includes(q) ||
        String(a.serviceTitle || '').toLowerCase().includes(q) ||
        String(a.packageTitle || '').toLowerCase().includes(q) ||
        String(a.staffMemberName || '').toLowerCase().includes(q)
      );
    });
  }, [portal, apptQuery, apptStatusFilter, apptDateFilter, apptServiceFilter, apptStylistFilter]);

  const selectedAppointment: SalonAppointmentRecord | null = useMemo(() => {
    if (!portal || !selectedBookingId) return null;
    return portal.appointments.find((a) => a.id === selectedBookingId) || null;
  }, [portal, selectedBookingId]);

  useEffect(() => {
    if (selectedAppointment) {
      setRescheduleDate(selectedAppointment.scheduledDate ? selectedAppointment.scheduledDate.slice(0, 10) : '');
      setRescheduleTime(selectedAppointment.scheduledTime || '');
      setAssignStaffId(selectedAppointment.staffMemberId || '');
      setProviderNotesDraft(selectedAppointment.providerNotes || '');
    }
  }, [selectedAppointment?.id]);

  const filteredPortfolio = useMemo(() => {
    if (!portal) return [];
    return portal.portfolio.filter((item) => {
      if (portfolioVisFilter === 'published' && !item.isPublished) return false;
      if (portfolioVisFilter === 'private' && item.isPublished) return false;
      if (portfolioCatFilter !== 'all' && item.category !== portfolioCatFilter) return false;
      return true;
    });
  }, [portal, portfolioVisFilter, portfolioCatFilter]);

  // Helper to clean up abandoned temp ImageKit files
  const cleanupTempUploads = useCallback(
    async (ids: string[], keepId?: string | null) => {
      const toDelete = ids.filter((id) => id && id !== keepId);
      if (toDelete.length > 0 && providerId) {
        await ImageKitService.cleanupFiles(toDelete, { providerId });
      }
    },
    [providerId]
  );

  // ---------------- Service Menu Handlers ----------------
  const openServiceModal = (svc?: ServiceListing) => {
    if (svc) {
      setEditingService(svc);
      setSvcTitle(svc.title);
      setSvcSubcategory(((svc.subcategory as SalonServiceSubcategory) || 'haircut'));
      setSvcDescription(svc.description || '');
      setSvcDuration(svc.durationMinutes ? String(svc.durationMinutes) : '45');
      setSvcPriceType((svc.priceType as any) || 'fixed');
      setSvcPrice(svc.basePrice > 0 ? String(svc.basePrice) : '');
      setSvcSuitableFor(svc.suitableFor || '');
      setSvcPrepNotes(svc.preparationNotes || '');
      setSvcIsAvailable(svc.isAvailable !== false);
      const url = svc.imageUrl || svc.image_url || '';
      const fId = svc.imagekitFileId || svc.imagekit_file_id || undefined;
      const fPath = svc.imagekitFilePath || svc.imagekit_file_path || undefined;
      setSvcImage(url ? { url, fileId: fId, filePath: fPath } : null);
      setSvcOriginalFileId(fId || null);
    } else {
      setEditingService(null);
      setSvcTitle('');
      setSvcSubcategory('haircut');
      setSvcDescription('');
      setSvcDuration('45');
      setSvcPriceType('fixed');
      setSvcPrice('');
      setSvcSuitableFor('');
      setSvcPrepNotes('');
      setSvcIsAvailable(true);
      setSvcImage(null);
      setSvcOriginalFileId(null);
    }
    setSvcTempUploadedIds([]);
    setIsServiceModalOpen(true);
  };

  const closeServiceModal = async () => {
    await cleanupTempUploads(svcTempUploadedIds);
    setSvcTempUploadedIds([]);
    setIsServiceModalOpen(false);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!svcTitle.trim() || isSavingService) return;
    setIsSavingService(true);

    const payload = {
      providerId,
      title: svcTitle.trim(),
      subcategory: svcSubcategory,
      description: svcDescription.trim(),
      durationMinutes: svcDuration ? Number(svcDuration) : null,
      priceType: svcPriceType,
      basePrice: svcPriceType === 'quote' ? 0 : Number(svcPrice || 0),
      currency,
      suitableFor: svcSuitableFor.trim(),
      preparationNotes: svcPrepNotes.trim(),
      isAvailable: svcIsAvailable,
      imageUrl: svcImage?.url || null,
      imagekitFileId: svcImage?.fileId || null,
      imagekitFilePath: svcImage?.filePath || null
    };

    const res = editingService
      ? await SalonService.updateService(editingService.id, payload)
      : await SalonService.createService(payload);

    setIsSavingService(false);

    if (!res.success || !res.service) {
      toast.error(res.error || 'Failed to save salon service.');
      return;
    }

    await cleanupTempUploads(svcTempUploadedIds, svcImage?.fileId || null);
    setSvcTempUploadedIds([]);
    setIsServiceModalOpen(false);
    toast.success(editingService ? 'Service updated.' : 'Service added to your menu.');
    await loadPortal(true);
  };

  const handleToggleServiceAvailability = async (svc: ServiceListing) => {
    const nextAvail = svc.isAvailable === false;
    const res = await SalonService.updateService(svc.id, { providerId, isAvailable: nextAvail });
    if (!res.success) {
      toast.error(res.error || 'Could not update service availability.');
      return;
    }
    toast.success(nextAvail ? `${svc.title} marked available.` : `${svc.title} paused.`);
    await loadPortal(true);
  };

  const handleDeleteService = async (svc: ServiceListing) => {
    const confirmed = await confirm({
      title: 'Delete Salon Service',
      description: `Remove "${svc.title}" from your salon service menu? This cannot be undone.`,
      confirmLabel: 'Delete Service',
      cancelLabel: 'Cancel',
      tone: 'danger'
    });
    if (!confirmed) return;
    const res = await SalonService.deleteService(svc.id, providerId);
    if (!res.success) {
      toast.error(res.error || 'Unable to delete service.');
      return;
    }
    toast.success('Service removed from menu.');
    await loadPortal(true);
  };

  // ---------------- Packages Handlers ----------------
  const openPkgModal = (pkg?: SalonServicePackage) => {
    if (pkg) {
      setEditingPkg(pkg);
      setPkgTitle(pkg.title);
      setPkgCategory(pkg.packageCategory);
      setPkgDescription(pkg.description || '');
      setPkgInclusions(pkg.inclusions || []);
      setPkgDuration(pkg.durationMinutes ? String(pkg.durationMinutes) : '60');
      setPkgPriceType(pkg.pricingType);
      setPkgPrice(pkg.price > 0 ? String(pkg.price) : '');
      setPkgIsAvailable(pkg.isAvailable);
      setPkgImage(
        pkg.imageUrl
          ? { url: pkg.imageUrl, fileId: pkg.imagekitFileId || undefined, filePath: pkg.imagekitFilePath || undefined }
          : null
      );
      setPkgOriginalFileId(pkg.imagekitFileId || null);
    } else {
      setEditingPkg(null);
      setPkgTitle('');
      setPkgCategory('combo_package');
      setPkgDescription('');
      setPkgInclusions([]);
      setPkgDuration('60');
      setPkgPriceType('fixed');
      setPkgPrice('');
      setPkgIsAvailable(true);
      setPkgImage(null);
      setPkgOriginalFileId(null);
    }
    setPkgInclusionInput('');
    setPkgTempUploadedIds([]);
    setIsPkgModalOpen(true);
  };

  const closePkgModal = async () => {
    await cleanupTempUploads(pkgTempUploadedIds);
    setPkgTempUploadedIds([]);
    setIsPkgModalOpen(false);
  };

  const addInclusion = () => {
    const clean = pkgInclusionInput.trim();
    if (!clean) return;
    setPkgInclusions((prev) => [...prev, clean]);
    setPkgInclusionInput('');
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgTitle.trim() || pkgInclusions.length === 0 || isSavingPkg) {
      if (pkgInclusions.length === 0) {
        toast.error('Add at least one real service included in this package.');
      }
      return;
    }
    setIsSavingPkg(true);

    const payload = {
      providerId,
      title: pkgTitle.trim(),
      packageCategory: pkgCategory,
      description: pkgDescription.trim(),
      inclusions: pkgInclusions,
      durationMinutes: pkgDuration ? Number(pkgDuration) : null,
      pricingType: pkgPriceType,
      price: pkgPriceType === 'quote' ? 0 : Number(pkgPrice || 0),
      currency,
      isAvailable: pkgIsAvailable,
      imageUrl: pkgImage?.url || null,
      imagekitFileId: pkgImage?.fileId || null,
      imagekitFilePath: pkgImage?.filePath || null
    };

    const res = editingPkg
      ? await SalonService.updatePackage(editingPkg.id, payload)
      : await SalonService.createPackage(payload);

    setIsSavingPkg(false);
    if (!res.success) {
      toast.error(res.error || 'Failed to save salon package.');
      return;
    }

    await cleanupTempUploads(pkgTempUploadedIds, pkgImage?.fileId || null);
    setPkgTempUploadedIds([]);
    setIsPkgModalOpen(false);
    toast.success(editingPkg ? 'Package updated.' : 'Salon package created.');
    await loadPortal(true);
  };

  const handleDeletePackage = async (pkg: SalonServicePackage) => {
    const ok = await confirm({
      title: 'Delete Package',
      description: `Remove "${pkg.title}" from your active salon packages?`,
      confirmLabel: 'Delete Package',
      cancelLabel: 'Cancel',
      tone: 'danger'
    });
    if (!ok) return;
    const res = await SalonService.deletePackage(pkg.id, providerId);
    if (!res.success) {
      toast.error(res.error || 'Failed to delete package.');
      return;
    }
    toast.success('Package deleted.');
    await loadPortal(true);
  };

  // ---------------- Staff Handlers ----------------
  const openStaffModal = (st?: SalonStaffMember) => {
    if (st) {
      setEditingStaff(st);
      setStaffName(st.name);
      setStaffRole(st.roleTitle);
      setStaffSpecialties((st.specialties || []).join(', '));
      setStaffActive(st.isActive);
      setStaffNotes(st.notes || '');
      setStaffSchedule(
        Array.isArray(st.weeklySchedule) && st.weeklySchedule.length > 0 ? st.weeklySchedule : DEFAULT_SALON_SCHEDULE
      );
    } else {
      setEditingStaff(null);
      setStaffName('');
      setStaffRole('Senior Hair Stylist');
      setStaffSpecialties('');
      setStaffActive(true);
      setStaffNotes('');
      setStaffSchedule(profileDraft?.weeklySchedule || DEFAULT_SALON_SCHEDULE);
    }
    setIsStaffModalOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || isSavingStaff) return;
    setIsSavingStaff(true);

    const payload = {
      providerId,
      name: staffName.trim(),
      roleTitle: staffRole.trim() || 'Hair Stylist & Barber',
      specialties: staffSpecialties
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      weeklySchedule: staffSchedule,
      isActive: staffActive,
      notes: staffNotes.trim() || null
    };

    const res = editingStaff
      ? await SalonService.updateStaff(editingStaff.id, payload)
      : await SalonService.createStaff(payload);

    setIsSavingStaff(false);
    if (!res.success) {
      toast.error(res.error || 'Failed to save stylist profile.');
      return;
    }
    setIsStaffModalOpen(false);
    toast.success(editingStaff ? 'Stylist updated.' : 'Stylist added to team.');
    await loadPortal(true);
  };

  const handleDeleteStaff = async (st: SalonStaffMember) => {
    const ok = await confirm({
      title: 'Remove Stylist',
      description: `Remove ${st.name} from your salon staff list?`,
      confirmLabel: 'Remove',
      cancelLabel: 'Cancel',
      tone: 'danger'
    });
    if (!ok) return;
    const res = await SalonService.deleteStaff(st.id, providerId);
    if (!res.success) {
      toast.error(res.error || 'Failed to remove stylist.');
      return;
    }
    toast.success('Stylist removed.');
    await loadPortal(true);
  };

  // ---------------- Portfolio Handlers ----------------
  const openPortfolioModal = (item?: SalonPortfolioItem) => {
    if (item) {
      setEditingPort(item);
      setPortTitle(item.title);
      setPortCategory(item.category);
      setPortDescription(item.description || '');
      setPortTags((item.tags || []).join(', '));
      setPortServiceId(item.serviceListingId || '');
      setPortPublished(item.isPublished);
      setPortImage({
        url: item.imageUrl,
        fileId: item.imagekitFileId || undefined,
        filePath: item.imagekitFilePath || undefined
      });
      setPortOriginalFileId(item.imagekitFileId || null);
    } else {
      setEditingPort(null);
      setPortTitle('');
      setPortCategory('haircut');
      setPortDescription('');
      setPortTags('');
      setPortServiceId('');
      setPortPublished(false);
      setPortImage(null);
      setPortOriginalFileId(null);
    }
    setPortTempUploadedIds([]);
    setIsPortModalOpen(true);
  };

  const closePortfolioModal = async () => {
    await cleanupTempUploads(portTempUploadedIds);
    setPortTempUploadedIds([]);
    setIsPortModalOpen(false);
  };

  const handleSavePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portTitle.trim() || !portImage?.url || isSavingPort) {
      if (!portImage?.url) toast.error('Please upload a salon photo first.');
      return;
    }
    setIsSavingPort(true);

    const payload = {
      providerId,
      title: portTitle.trim(),
      category: portCategory,
      description: portDescription.trim(),
      tags: portTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      serviceListingId: portServiceId || null,
      isPublished: portPublished,
      imageUrl: portImage.url,
      imagekitFileId: portImage.fileId || null,
      imagekitFilePath: portImage.filePath || null
    };

    const res = editingPort
      ? await SalonService.updatePortfolioItem(editingPort.id, payload)
      : await SalonService.createPortfolioItem(payload);

    setIsSavingPort(false);
    if (!res.success) {
      toast.error(res.error || 'Failed to save portfolio photo.');
      return;
    }
    await cleanupTempUploads(portTempUploadedIds, portImage.fileId || null);
    setPortTempUploadedIds([]);
    setIsPortModalOpen(false);
    toast.success(editingPort ? 'Portfolio photo updated.' : 'Portfolio photo added.');
    await loadPortal(true);
  };

  const handleTogglePortfolioPublish = async (item: SalonPortfolioItem) => {
    const res = await SalonService.updatePortfolioItem(item.id, {
      providerId,
      isPublished: !item.isPublished
    });
    if (!res.success) {
      toast.error(res.error || 'Could not update photo visibility.');
      return;
    }
    toast.success(
      !item.isPublished ? 'Photo published to your public salon gallery.' : 'Photo moved to private drafts.'
    );
    await loadPortal(true);
  };

  const handleDeletePortfolioItem = async (item: SalonPortfolioItem) => {
    const ok = await confirm({
      title: 'Delete Portfolio Photo',
      description: `Permanently delete "${item.title}"?`,
      confirmLabel: 'Delete Photo',
      cancelLabel: 'Cancel',
      tone: 'danger'
    });
    if (!ok) return;
    const res = await SalonService.deletePortfolioItem(item.id, providerId);
    if (!res.success) {
      toast.error(res.error || 'Failed to delete portfolio photo.');
      return;
    }
    toast.success('Portfolio photo deleted.');
    await loadPortal(true);
  };

  // ---------------- Appointment Actions ----------------
  const handleUpdateAppointment = async (
    bookingId: string,
    patch: {
      status?: string;
      scheduledDate?: string | null;
      scheduledTime?: string | null;
      staffMemberId?: string | null;
      providerNotes?: string | null;
    },
    successMsg: string
  ) => {
    setIsUpdatingAppt(true);
    const res = await SalonService.updateAppointment(bookingId, { providerId, ...patch });
    setIsUpdatingAppt(false);
    if (!res.success) {
      toast.error(res.error || 'Unable to update appointment.');
      return;
    }
    toast.success(successMsg);
    await loadPortal(true);
  };

  const handleSendAppointmentMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppointment || !replyText.trim() || isSendingReply) return;
    setIsSendingReply(true);
    const res = await SalonService.sendAppointmentMessage(selectedAppointment.id, replyText.trim(), providerId);
    setIsSendingReply(false);
    if (!res.success) {
      toast.error(res.error || 'Failed to send message.');
      return;
    }
    setReplyText('');
    toast.success('Message sent to client.');
    await loadPortal(true);
  };

  // ---------------- Profile & Schedule Save ----------------
  const handleSaveProfileSection = async (toastMsg: string) => {
    if (!profileDraft || isSavingProfile) return;
    setIsSavingProfile(true);
    const res = await SalonService.updateProfile({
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
      workingHours: profileDraft.workingHours,
      weeklySchedule: profileDraft.weeklySchedule,
      slotDurationMinutes: Number(profileDraft.slotDurationMinutes) || 30,
      bookingBufferMinutes: Number(profileDraft.bookingBufferMinutes) || 0,
      appointmentLeadHours: Number(profileDraft.appointmentLeadHours) || 0,
      appointmentCapacity: Number(profileDraft.appointmentCapacity) || 2,
      walkInsAccepted: profileDraft.walkInsAccepted,
      advanceBookingDays: Number(profileDraft.advanceBookingDays) || 30,
      specialties: profileDraft.specialtiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      contactPreference: profileDraft.contactPreference,
      nativeCurrency: profileDraft.nativeCurrency
    });
    setIsSavingProfile(false);
    if (!res.success) {
      toast.error(res.error || 'Failed to save salon profile.');
      return;
    }
    toast.success(toastMsg);
    await loadPortal(true);
  };

  // ---------------- Render States ----------------
  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-5">
        <div className="h-20 rounded-3xl findora-glass animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-24 rounded-2xl findora-glass animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-2xl findora-glass animate-pulse" />
      </div>
    );
  }

  const navItems: Array<{ id: SalonTabId; label: string; icon: React.ComponentType<any>; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: Calendar },
    { id: 'services', label: 'Service Menu', icon: Scissors, badge: portal?.services.length },
    { id: 'appointments', label: 'Appointments', icon: CalendarClock, badge: portal?.metrics.newRequests || undefined },
    { id: 'staff', label: 'Staff & Hours', icon: Users },
    { id: 'packages', label: 'Packages', icon: Layers, badge: portal?.packages.length },
    { id: 'portfolio', label: 'Portfolio', icon: ImageIcon, badge: portal?.portfolio.length },
    { id: 'profile', label: 'Salon Profile', icon: Settings }
  ];

  const salonTitle =
    portal?.provider.businessName ||
    portal?.provider.name ||
    currentUser?.requestedProviderName ||
    currentUser?.name ||
    'Hair & Grooming Salon';

  return (
    <div className="max-w-[1360px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 text-[#31372B]">
      {/* Compact Workspace Top Header */}
      <header className="findora-glass rounded-3xl px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FAF7EE] via-[#E8DEC8]/70 to-[#F95C4B]/15 border border-[#31372B]/10 text-[#C93B2B] flex items-center justify-center shrink-0">
            <Scissors className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold font-editorial tracking-tight text-[#31372B] truncate">
                {salonTitle}
              </h1>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Approved Hair &amp; Grooming Salon</span>
              </span>
            </div>
            {portal ? (
              <div className="text-[11px] text-[#5C6355] flex flex-wrap items-center gap-x-2">
                <span>{portal.provider.city || 'Sri Lanka'}</span>
                <span>·</span>
                <span className="capitalize">{portal.salonDetails.genderFocus} salon</span>
                <span>·</span>
                <span>{portal.salonDetails.workingHours}</span>
                <span>·</span>
                <span className="font-mono tabular-nums">{portal.salonDetails.slotDurationMinutes}m slots</span>
              </div>
            ) : (
              <div className="text-[11px] text-[#5C6355]">Salon &amp; Grooming Workspace</div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {portal && (
            <button
              type="button"
              onClick={() => openServiceModal()}
              className="findora-btn-coral min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Service</span>
              <span className="sm:hidden">Service</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadPortal(true)}
            className="glass-btn-secondary min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#C93B2B]" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="glass-btn-secondary min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Marketplace
          </button>
        </div>
      </header>

      {/* Mobile Horizontal Nav */}
      <nav
        aria-label="Salon Dashboard Sections"
        className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 border transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#31372B] border-[#31372B] text-[#FAF7EE] shadow-sm'
                  : 'bg-[#FAF7EE]/65 border-[#31372B]/12 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-[#FAF7EE]/85' : 'text-[#5C6355]'
                  }`}
                >
                  · {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Main Split: Desktop Sidebar + Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="hidden lg:block lg:col-span-3 xl:col-span-2 findora-glass rounded-2xl p-2 space-y-1 sticky top-20">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#31372B] text-[#FAF7EE] shadow-sm'
                    : 'text-[#5C6355] hover:bg-[#E8DEC8]/45 hover:text-[#31372B]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F95C4B]' : 'text-[#5C6355]'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-[#FAF7EE]/80' : 'text-[#5C6355]'}`}>{item.badge}</span>
                )}
              </button>
            );
          })}
          {currentUser?.isMasterAdmin && (
            <div className="pt-2 mt-2 border-t border-[#31372B]/10 px-2 pb-1 text-[10px] text-[#5C6355]">
              Viewing as Master Admin
            </div>
          )}
        </aside>

        {!portal ? (
          <main className="lg:col-span-9 xl:col-span-10">
            <SectionLoadError
              title="Salon Data Unavailable"
              message={loadError || FRIENDLY_LISTINGS_ERROR}
              onRetry={() => void loadPortal()}
              isRetrying={isLoading}
            />
          </main>
        ) : (
        <main className="lg:col-span-9 xl:col-span-10 space-y-5 min-w-0">
          {/* ==================== TAB 1: OVERVIEW ==================== */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {(sectionErrors.provider || sectionErrors.details) && (
                <div
                  role="alert"
                  className="bg-amber-50/85 border border-amber-200/80 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 backdrop-blur-sm"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Some salon profile details are temporarily unavailable.</span>{' '}
                      <span className="text-amber-800">{sectionErrors.provider || sectionErrors.details}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadPortal(true)}
                    className="px-3 py-1 bg-[#FAF7EE] border border-amber-300 hover:bg-amber-100 rounded-xl text-[11px] font-semibold text-amber-900 shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Real Operational KPI Strip */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  {
                    label: "Today's Schedule",
                    value: sectionErrors.appointments ? '—' : portal.metrics.todayScheduleCount,
                    sub: sectionErrors.appointments
                      ? 'Unavailable'
                      : sectionErrors.details
                      ? 'Chair capacity unavailable'
                      : `${portal.salonDetails.appointmentCapacity} chair capacity`,
                    unavailable: Boolean(sectionErrors.appointments),
                    tab: 'appointments' as SalonTabId
                  },
                  {
                    label: 'Upcoming Confirmed',
                    value: sectionErrors.appointments ? '—' : portal.metrics.upcomingAppointments,
                    sub: sectionErrors.appointments
                      ? 'Unavailable'
                      : sectionErrors.staff
                      ? 'Staff count unavailable'
                      : `${portal.metrics.activeStaffCount} active stylists`,
                    unavailable: Boolean(sectionErrors.appointments),
                    tab: 'appointments' as SalonTabId
                  },
                  {
                    label: 'New Booking Requests',
                    value: sectionErrors.appointments ? '—' : portal.metrics.newRequests,
                    sub: sectionErrors.appointments
                      ? 'Unavailable'
                      : portal.metrics.newRequests > 0
                      ? 'Awaiting confirmation'
                      : 'All requests reviewed',
                    unavailable: Boolean(sectionErrors.appointments),
                    tab: 'appointments' as SalonTabId
                  },
                  {
                    label: 'Services Needing Attention',
                    value: sectionErrors.services ? '—' : portal.metrics.servicesNeedingAttention,
                    sub: sectionErrors.services ? 'Unavailable' : `${portal.metrics.activeServices} active on menu`,
                    unavailable: Boolean(sectionErrors.services),
                    tab: 'services' as SalonTabId
                  }
                ].map((kpi) => (
                  <button
                    key={kpi.label}
                    type="button"
                    onClick={() => setActiveTab(kpi.tab)}
                    className="glass-surface glass-card-hover rounded-2xl p-4 text-left transition-all cursor-pointer"
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                      {kpi.label}
                    </div>
                    <div className="text-2xl font-bold font-editorial font-mono tabular-nums text-[#31372B] mt-1">
                      {kpi.value}
                    </div>
                    <div className={`text-[11px] mt-0.5 ${kpi.unavailable ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                      {kpi.sub}
                    </div>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                {/* Today's Schedule + Upcoming */}
                <section className="xl:col-span-7 findora-glass rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[#31372B]/10 pb-3">
                    <div>
                      <h2 className="text-base font-bold font-editorial text-[#31372B]">Today&apos;s Schedule &amp; Upcoming Appointments</h2>
                      <p className="text-xs text-[#5C6355]">
                        Real client appointments booked for {todayIso} and upcoming dates.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('appointments')}
                      className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      View all
                    </button>
                  </div>

                  {sectionErrors.appointments && portal.appointments.length === 0 ? (
                    <SectionLoadError
                      compact
                      title="Appointments Unavailable"
                      message={sectionErrors.appointments}
                      onRetry={() => void loadPortal(true)}
                    />
                  ) : todaysAppointments.length === 0 && upcomingAppointmentsList.length === 0 ? (
                    <div className="py-8 text-center space-y-2 border border-dashed border-[#31372B]/15 rounded-2xl">
                      <Calendar className="w-7 h-7 text-[#5C6355] opacity-40 mx-auto" />
                      <div className="text-xs font-bold text-[#31372B]">No appointments scheduled yet</div>
                      <p className="text-[11px] text-[#5C6355] max-w-sm mx-auto">
                        Confirmed bookings for today and upcoming dates will appear here automatically as clients book from your salon profile.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#31372B]/10">
                      {(todaysAppointments.length > 0 ? todaysAppointments : upcomingAppointmentsList)
                        .slice(0, 6)
                        .map((appt) => (
                          <div key={appt.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-semibold text-[#C93B2B] tabular-nums">
                                  {formatDateShort(appt.scheduledDate)}
                                  {appt.scheduledTime ? ` · ${appt.scheduledTime}` : ''}
                                </span>
                                <span className="font-bold text-[#31372B]">{appt.customerName}</span>
                              </div>
                              <div className="text-[11px] text-[#5C6355] truncate">
                                {appt.packageTitle || appt.serviceTitle || 'Salon Appointment'}
                                {appt.staffMemberName ? ` · Stylist: ${appt.staffMemberName}` : ' · Stylist unassigned'}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-[11px] font-semibold capitalize ${
                                  STATUS_BADGE_MAP[appt.status] || 'text-[#31372B]'
                                }`}
                              >
                                {appt.status.replace(/_/g, ' ')}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedBookingId(appt.id);
                                  setActiveTab('appointments');
                                }}
                                className="glass-btn-secondary px-2.5 py-1 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Manage
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </section>

                {/* New Booking Requests + Services Needing Attention */}
                <div className="xl:col-span-5 space-y-5">
                  <section className="findora-glass rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-[#31372B]/10 pb-2.5">
                      <h2 className="text-base font-bold font-editorial text-[#31372B]">New Booking Requests</h2>
                      <span className="font-mono text-xs font-bold text-[#C93B2B] tabular-nums">
                        {newBookingRequests.length}
                      </span>
                    </div>

                    {sectionErrors.appointments && portal.appointments.length === 0 ? (
                      <SectionLoadError
                        compact
                        title="Booking Requests Unavailable"
                        message={sectionErrors.appointments}
                        onRetry={() => void loadPortal(true)}
                      />
                    ) : newBookingRequests.length === 0 ? (
                      <p className="text-xs text-[#5C6355] py-3">
                        No pending requests waiting for confirmation.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {newBookingRequests.slice(0, 4).map((req) => (
                          <div key={req.id} className="p-3 glass-surface rounded-2xl space-y-2 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-bold text-[#31372B]">{req.customerName}</div>
                                <div className="text-[11px] text-[#5C6355]">
                                  {req.packageTitle || req.serviceTitle || 'Salon Booking'} · {formatDateShort(req.scheduledDate)}
                                  {req.scheduledTime ? ` at ${req.scheduledTime}` : ''}
                                </div>
                              </div>
                              <span className="text-[11px] font-mono font-bold text-[#31372B] tabular-nums">
                                {req.totalAmount > 0 ? `${req.currency} ${req.totalAmount.toLocaleString()}` : 'Quote'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isUpdatingAppt}
                                onClick={() =>
                                  void handleUpdateAppointment(
                                    req.id,
                                    { status: 'confirmed' },
                                    `Appointment confirmed for ${req.customerName}.`
                                  )
                                }
                                className="findora-btn-coral px-2.5 py-1 rounded-xl text-[11px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedBookingId(req.id);
                                  setActiveTab('appointments');
                                }}
                                className="glass-btn-secondary px-2.5 py-1 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Assign / Reschedule
                              </button>
                              <button
                                type="button"
                                disabled={isUpdatingAppt}
                                onClick={() =>
                                  void handleUpdateAppointment(req.id, { status: 'declined' }, 'Booking request declined.')
                                }
                                className="px-2.5 py-1 bg-red-50/80 hover:bg-red-100/80 border border-red-200/80 text-red-700 rounded-xl text-[11px] font-semibold cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="findora-glass rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-[#31372B]/10 pb-2.5">
                      <h2 className="text-base font-bold font-editorial text-[#31372B]">Services Needing Attention</h2>
                      <span className="font-mono text-xs font-bold text-amber-700 tabular-nums">
                        {servicesNeedingAttentionList.length}
                      </span>
                    </div>

                    {sectionErrors.services && portal.services.length === 0 ? (
                      <SectionLoadError
                        compact
                        title="Salon Menu Unavailable"
                        message={sectionErrors.services}
                        onRetry={() => void loadPortal(true)}
                      />
                    ) : portal.services.length === 0 ? (
                      <div className="space-y-2 py-2">
                        <p className="text-xs text-[#5C6355]">
                          Your salon service menu is empty. Add your haircuts, styling, beard grooming, coloring, and treatment listings so local customers can book you.
                        </p>
                        <button
                          type="button"
                          onClick={() => openServiceModal()}
                          className="findora-btn-coral px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Create First Salon Service
                        </button>
                      </div>
                    ) : servicesNeedingAttentionList.length === 0 ? (
                      <p className="text-xs text-emerald-700 font-medium py-2">
                        All active salon services have pricing, photos, and availability set.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {servicesNeedingAttentionList.slice(0, 5).map((svc) => {
                          const reasons: string[] = [];
                          if (svc.isAvailable === false || svc.availabilityStatus === 'closed') reasons.push('Paused');
                          if (!svc.imageUrl) reasons.push('Missing photo');
                          if (svc.priceType !== 'quote' && Number(svc.basePrice || 0) <= 0) reasons.push('Missing price');
                          return (
                            <div
                              key={svc.id}
                              className="p-2.5 glass-surface rounded-xl flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-[#31372B] truncate">{svc.title}</div>
                                <div className="text-[11px] text-amber-800">{reasons.join(' · ')}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => openServiceModal(svc)}
                                className="glass-btn-secondary px-2.5 py-1 rounded-xl text-[11px] font-semibold shrink-0 cursor-pointer whitespace-nowrap"
                              >
                                Fix
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            </div>
          )}

          {/* ==================== TAB 2: SERVICE MENU ==================== */}
          {activeTab === 'services' && (
            <div className="space-y-4">
              <div className="findora-glass rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold font-editorial text-[#31372B]">Salon Service Menu</h2>
                    <p className="text-xs text-[#5C6355]">
                      Manage haircuts, styling, grooming, beard services, coloring, and hair treatments with real durations and pricing.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openServiceModal()}
                    className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Salon Service</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[#31372B]/10">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={serviceQuery}
                      onChange={(e) => setServiceQuery(e.target.value)}
                      placeholder="Search haircuts, fades, beard trim, coloring..."
                      className="glass-input w-full pl-8 pr-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                  <select
                    value={serviceCatFilter}
                    onChange={(e) => setServiceCatFilter(e.target.value as any)}
                    className="glass-input px-3 py-2 rounded-xl text-xs font-semibold text-[#31372B]"
                  >
                    <option value="all">All Service Categories</option>
                    {SALON_SERVICE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {sectionErrors.services && portal.services.length === 0 ? (
                <SectionLoadError
                  title="Unable to Load Salon Services"
                  message={sectionErrors.services}
                  onRetry={() => void loadPortal(true)}
                />
              ) : filteredServices.length === 0 ? (
                <div className="findora-glass rounded-2xl p-10 text-center space-y-3">
                  <Scissors className="w-8 h-8 text-[#5C6355] opacity-40 mx-auto" />
                  <div className="text-sm font-bold font-editorial text-[#31372B]">No salon services match this view</div>
                  <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                    Add the real services your salon performs so customers can see duration, pricing, and book appointments.
                  </p>
                  <button
                    type="button"
                    onClick={() => openServiceModal()}
                    className="findora-btn-coral px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Add Salon Service
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredServices.map((svc) => {
                    const isAvail = svc.isAvailable !== false && svc.availabilityStatus !== 'closed';
                    return (
                      <div key={svc.id} className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col">
                        {svc.imageUrl && (
                          <div className="aspect-16/9 bg-gradient-to-br from-[#FAF7EE] via-[#E8DEC8]/70 to-[#F95C4B]/15 border-b border-[#31372B]/10">
                            <img src={svc.imageUrl} alt={svc.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="p-4 flex-1 flex flex-col justify-between gap-3 text-xs">
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold text-[#C93B2B] capitalize">
                                  {String(svc.subcategory || 'salon').replace(/_/g, ' ')}
                                  {svc.durationMinutes ? ` · ${svc.durationMinutes} mins` : ''}
                                </div>
                                <h3 className="text-sm font-bold font-editorial text-[#31372B] truncate">{svc.title}</h3>
                              </div>
                              <div className="text-right font-mono font-bold text-[#31372B] shrink-0 tabular-nums">
                                {svc.priceType === 'quote' || svc.basePrice <= 0
                                  ? 'Quote Required'
                                  : `${svc.currency || currency} ${svc.basePrice.toLocaleString()}`}
                                <div className="text-[10px] font-sans font-normal text-[#5C6355] capitalize">
                                  {svc.priceType} rate
                                </div>
                              </div>
                            </div>
                            {svc.description && <p className="text-[#5C6355] line-clamp-2">{svc.description}</p>}
                            {svc.suitableFor && (
                              <div className="text-[11px] text-[#5C6355]">
                                Suitable for: <span className="text-[#31372B] font-medium">{svc.suitableFor}</span>
                              </div>
                            )}
                          </div>

                          <div className="pt-2.5 border-t border-[#31372B]/10 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => void handleToggleServiceAvailability(svc)}
                              className={`text-[11px] font-semibold cursor-pointer hover:underline ${
                                isAvail
                                  ? 'text-emerald-700'
                                  : 'text-[#5C6355]'
                              }`}
                            >
                              {isAvail ? 'Available · Click to pause' : 'Paused · Click to resume'}
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openServiceModal(svc)}
                                className="glass-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteService(svc)}
                                className="p-1.5 bg-red-50/80 hover:bg-red-100/80 border border-red-200/80 text-red-700 rounded-xl cursor-pointer transition-colors"
                                title="Delete service"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 3: APPOINTMENTS ==================== */}
          {activeTab === 'appointments' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="findora-glass rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold font-editorial text-[#31372B]">Salon Appointments &amp; Requests</h2>
                    <p className="text-xs text-[#5C6355]">
                      Filter by date, service, stylist, or status. Customer contact info is restricted to your salon.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all' as const, label: 'All' },
                      { id: 'requests' as const, label: 'Requests' },
                      { id: 'upcoming' as const, label: 'Confirmed' },
                      { id: 'completed' as const, label: 'Completed' },
                      { id: 'closed' as const, label: 'Declined / Cancelled' }
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setApptStatusFilter(st.id)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          apptStatusFilter === st.id
                            ? 'bg-[#31372B] border-[#31372B] text-[#FAF7EE] shadow-sm'
                            : 'bg-[#FAF7EE]/65 border-[#31372B]/12 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[#31372B]/10">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={apptQuery}
                      onChange={(e) => setApptQuery(e.target.value)}
                      placeholder="Client name, phone, service..."
                      className="glass-input w-full pl-8 pr-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={apptDateFilter}
                      onChange={(e) => setApptDateFilter(e.target.value)}
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                      aria-label="Filter appointments by date"
                    />
                    {apptDateFilter && (
                      <button
                        type="button"
                        onClick={() => setApptDateFilter('')}
                        className="glass-btn-secondary p-2 rounded-xl text-[#5C6355] cursor-pointer shrink-0"
                        title="Clear date"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <select
                    value={apptServiceFilter}
                    onChange={(e) => setApptServiceFilter(e.target.value)}
                    className="glass-input px-3 py-2 rounded-xl text-xs font-medium"
                  >
                    <option value="all">All Services</option>
                    {portal.services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={apptStylistFilter}
                    onChange={(e) => setApptStylistFilter(e.target.value)}
                    className="glass-input px-3 py-2 rounded-xl text-xs font-medium"
                  >
                    <option value="all">All Stylists</option>
                    <option value="unassigned">Unassigned</option>
                    {portal.staff.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {sectionErrors.appointments && portal.appointments.length === 0 ? (
                <SectionLoadError
                  title="Unable to Load Appointments"
                  message={sectionErrors.appointments}
                  onRetry={() => void loadPortal(true)}
                />
              ) : filteredAppointments.length === 0 ? (
                <div className="findora-glass rounded-2xl p-10 text-center space-y-2">
                  <CalendarClock className="w-8 h-8 text-[#5C6355] opacity-40 mx-auto" />
                  <div className="text-sm font-bold font-editorial text-[#31372B]">No matching appointments</div>
                  <p className="text-xs text-[#5C6355]">
                    Adjust your filters or check back when customers submit booking requests.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Left List */}
                  <div className="lg:col-span-5 findora-glass rounded-2xl divide-y divide-[#31372B]/10 overflow-hidden">
                    {filteredAppointments.map((appt) => {
                      const isSel = selectedAppointment?.id === appt.id;
                      return (
                        <button
                          key={appt.id}
                          type="button"
                          onClick={() => setSelectedBookingId(appt.id)}
                          className={`w-full p-3.5 text-left transition-colors cursor-pointer space-y-1 ${
                            isSel ? 'bg-[#E8DEC8]/55' : 'hover:bg-[#FAF7EE]/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs text-[#31372B] truncate">{appt.customerName}</span>
                            <span
                              className={`text-[11px] font-semibold capitalize shrink-0 ${
                                STATUS_BADGE_MAP[appt.status] || 'text-[#31372B]'
                              }`}
                            >
                              {appt.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#C93B2B] font-semibold truncate">
                            {appt.packageTitle || appt.serviceTitle || 'Salon Appointment'}
                          </div>
                          <div className="text-[11px] text-[#5C6355] flex flex-wrap items-center gap-x-2">
                            <span className="font-mono tabular-nums">{formatDateShort(appt.scheduledDate)}</span>
                            {appt.scheduledTime && <span className="font-mono">{appt.scheduledTime}</span>}
                            {appt.staffMemberName && <span>· {appt.staffMemberName}</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Management Detail Pane */}
                  <div className="lg:col-span-7 findora-glass rounded-2xl p-5 space-y-5">
                    {selectedAppointment ? (
                      <>
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#31372B]/10 pb-3.5">
                          <div>
                            <div className="text-[11px] font-mono text-[#5C6355]">
                              Booking #{selectedAppointment.id.slice(0, 8)} · Created {formatDateShort(selectedAppointment.createdAt)}
                            </div>
                            <h3 className="text-base font-bold font-editorial text-[#31372B] mt-0.5">
                              {selectedAppointment.customerName}
                            </h3>
                            <div className="text-xs text-[#C93B2B] font-semibold">
                              {selectedAppointment.packageTitle || selectedAppointment.serviceTitle || 'Salon Appointment'}
                            </div>
                          </div>
                          <div className="text-right">
                            <span
                              className={`text-xs font-bold capitalize ${
                                STATUS_BADGE_MAP[selectedAppointment.status] || 'text-[#31372B]'
                              }`}
                            >
                              {selectedAppointment.status.replace(/_/g, ' ')}
                            </span>
                            <div className="font-mono font-bold text-sm text-[#31372B] mt-1 tabular-nums">
                              {selectedAppointment.totalAmount > 0
                                ? `${selectedAppointment.currency} ${selectedAppointment.totalAmount.toLocaleString()}`
                                : 'Quote / Pay at Salon'}
                            </div>
                          </div>
                        </div>

                        {/* Restricted Client Contact Info */}
                        <div className="p-3.5 glass-surface rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div>
                            <span className="text-[10px] uppercase font-semibold text-[#5C6355] block">Client Phone</span>
                            <span className="font-mono font-semibold text-[#31372B]">
                              {selectedAppointment.customerPhone || 'Not provided'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-semibold text-[#5C6355] block">Client Email</span>
                            <span className="font-mono text-[#31372B] break-all">
                              {selectedAppointment.customerEmail || 'Not provided'}
                            </span>
                          </div>
                          {selectedAppointment.notes && (
                            <div className="sm:col-span-2 pt-1.5 border-t border-[#31372B]/10">
                              <span className="text-[10px] uppercase font-semibold text-[#5C6355] block">Client Request Notes</span>
                              <p className="text-[#31372B] mt-0.5">{selectedAppointment.notes}</p>
                            </div>
                          )}
                        </div>

                        {/* Quick Status Transitions */}
                        <div className="space-y-2">
                          <div className="text-xs font-bold text-[#31372B]">Update Booking Status</div>
                          <div className="flex flex-wrap gap-2">
                            {['pending', 'requested'].includes(selectedAppointment.status) && (
                              <button
                                type="button"
                                disabled={isUpdatingAppt}
                                onClick={() =>
                                  void handleUpdateAppointment(
                                    selectedAppointment.id,
                                    { status: 'confirmed', staffMemberId: assignStaffId || null },
                                    'Appointment accepted and confirmed.'
                                  )
                                }
                                className="findora-btn-coral min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Accept &amp; Confirm</span>
                              </button>
                            )}
                            {['confirmed', 'scheduled', 'rescheduled', 'accepted'].includes(selectedAppointment.status) && (
                              <button
                                type="button"
                                disabled={isUpdatingAppt}
                                onClick={() =>
                                  void handleUpdateAppointment(
                                    selectedAppointment.id,
                                    { status: 'in_progress' },
                                    'Client checked in — appointment in progress.'
                                  )
                                }
                                className="findora-btn-coral min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                Start Service
                              </button>
                            )}
                            {['confirmed', 'scheduled', 'rescheduled', 'accepted', 'in_progress'].includes(
                              selectedAppointment.status
                            ) && (
                              <button
                                type="button"
                                disabled={isUpdatingAppt}
                                onClick={() =>
                                  void handleUpdateAppointment(
                                    selectedAppointment.id,
                                    { status: 'completed' },
                                    'Appointment marked completed.'
                                  )
                                }
                                className="min-h-[36px] px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-[#FAF7EE] rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                              >
                                Mark Completed
                              </button>
                            )}
                            {!['declined', 'cancelled', 'completed'].includes(selectedAppointment.status) && (
                              <button
                                type="button"
                                disabled={isUpdatingAppt}
                                onClick={() =>
                                  void handleUpdateAppointment(
                                    selectedAppointment.id,
                                    {
                                      status: ['pending', 'requested'].includes(selectedAppointment.status)
                                        ? 'declined'
                                        : 'cancelled'
                                    },
                                    'Appointment closed.'
                                  )
                                }
                                className="min-h-[36px] px-3.5 py-1.5 bg-red-50/80 hover:bg-red-100/80 border border-red-200/80 text-red-700 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                              >
                                {['pending', 'requested'].includes(selectedAppointment.status) ? 'Decline' : 'Cancel Booking'}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Reschedule, Stylist Assignment & Internal Notes */}
                        <div className="p-4 glass-surface rounded-2xl space-y-3 text-xs">
                          <div className="font-bold text-[#31372B]">Schedule, Stylist Assignment &amp; Salon Notes</div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block font-semibold text-[#31372B] mb-1">Appointment Date</label>
                              <input
                                type="date"
                                value={rescheduleDate}
                                onChange={(e) => setRescheduleDate(e.target.value)}
                                className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-[#31372B] mb-1">Time Slot</label>
                              <input
                                type="text"
                                value={rescheduleTime}
                                onChange={(e) => setRescheduleTime(e.target.value)}
                                placeholder="e.g. 10:30 AM"
                                className="glass-input w-full px-3 py-2 rounded-xl"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-[#31372B] mb-1">Assigned Stylist</label>
                              <select
                                value={assignStaffId}
                                onChange={(e) => setAssignStaffId(e.target.value)}
                                className="glass-input w-full px-3 py-2 rounded-xl"
                              >
                                <option value="">Unassigned</option>
                                {portal.staff.map((st) => (
                                  <option key={st.id} value={st.id}>
                                    {st.name} ({st.roleTitle})
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                          <div>
                            <label className="block font-semibold text-[#31372B] mb-1">
                              Internal Salon Notes (Private to Salon)
                            </label>
                            <textarea
                              rows={2}
                              value={providerNotesDraft}
                              onChange={(e) => setProviderNotesDraft(e.target.value)}
                              placeholder="Color formula, chair prep, or stylist notes..."
                              className="glass-input w-full px-3 py-2 rounded-xl"
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={isUpdatingAppt}
                              onClick={() => {
                                const dateChanged =
                                  rescheduleDate !== (selectedAppointment.scheduledDate?.slice(0, 10) || '') ||
                                  rescheduleTime !== (selectedAppointment.scheduledTime || '');
                                void handleUpdateAppointment(
                                  selectedAppointment.id,
                                  {
                                    status:
                                      dateChanged && !['completed', 'declined', 'cancelled'].includes(selectedAppointment.status)
                                        ? 'rescheduled'
                                        : selectedAppointment.status,
                                    scheduledDate: rescheduleDate || null,
                                    scheduledTime: rescheduleTime || null,
                                    staffMemberId: assignStaffId || null,
                                    providerNotes: providerNotesDraft.trim() || null
                                  },
                                  dateChanged ? 'Appointment rescheduled & saved.' : 'Appointment details saved.'
                                );
                              }}
                              className="findora-btn-obsidian min-h-[36px] px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <Save className="w-3.5 h-3.5 text-[#F95C4B]" />
                              <span>Save Schedule &amp; Assignment</span>
                            </button>
                          </div>
                        </div>

                        {/* Message Thread */}
                        <div className="border-t border-[#31372B]/10 pt-4 space-y-3">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#31372B]">
                            <MessageSquare className="w-3.5 h-3.5 text-[#C93B2B]" />
                            <span>Client Appointment Messages ({selectedAppointment.messages.length})</span>
                          </div>
                          {selectedAppointment.messages.length > 0 && (
                            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                              {selectedAppointment.messages.map((m) => (
                                <div
                                  key={m.id}
                                  className={`p-2.5 rounded-xl text-xs border ${
                                    m.senderRole === 'customer'
                                      ? 'bg-[#FAF7EE]/70 border-[#31372B]/10'
                                      : 'bg-[#E8DEC8]/55 border-[#31372B]/15'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 text-[10px] text-[#5C6355] mb-0.5">
                                    <span className="font-bold text-[#31372B]">{m.senderName}</span>
                                    <span className="font-mono">{new Date(m.createdAt).toLocaleString()}</span>
                                  </div>
                                  <p className="text-[#31372B]">{m.message}</p>
                                </div>
                              ))}
                            </div>
                          )}
                          <form onSubmit={handleSendAppointmentMessage} className="flex gap-2">
                            <input
                              type="text"
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder="Send time update or note to client..."
                              className="glass-input flex-1 px-3 py-2 rounded-xl text-xs"
                            />
                            <button
                              type="submit"
                              disabled={!replyText.trim() || isSendingReply}
                              className="findora-btn-coral px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              {isSendingReply ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                              <span>Send</span>
                            </button>
                          </form>
                        </div>
                      </>
                    ) : (
                      <div className="py-12 text-center text-xs text-[#5C6355]">
                        Select an appointment from the list to view details and update status.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 4: STAFF & AVAILABILITY ==================== */}
          {activeTab === 'staff' && profileDraft && (
            <div className="space-y-5">
              {/* Salon Hours, Time Slots & Capacity */}
              <section className="findora-glass rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#31372B]/10 pb-3">
                  <div>
                    <h2 className="text-base font-bold font-editorial text-[#31372B]">Salon Working Hours, Time Slots &amp; Capacity</h2>
                    <p className="text-xs text-[#5C6355]">
                      Configure open hours, appointment slot intervals, buffer time, and concurrent chair capacity.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isSavingProfile}
                    onClick={() => void handleSaveProfileSection('Salon hours & capacity saved.')}
                    className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>Save Hours &amp; Capacity</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Hours Summary</label>
                    <input
                      type="text"
                      value={profileDraft.workingHours}
                      onChange={(e) => setProfileDraft({ ...profileDraft, workingHours: e.target.value })}
                      placeholder="Mon–Sun 09:00 – 20:00"
                      className="glass-input w-full px-3 py-2 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Time Slot Interval</label>
                    <select
                      value={profileDraft.slotDurationMinutes}
                      onChange={(e) => setProfileDraft({ ...profileDraft, slotDurationMinutes: e.target.value })}
                      className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                    >
                      {[15, 20, 30, 45, 60].map((m) => (
                        <option key={m} value={String(m)}>
                          {m} minutes
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Concurrent Chairs / Capacity</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={profileDraft.appointmentCapacity}
                      onChange={(e) => setProfileDraft({ ...profileDraft, appointmentCapacity: e.target.value })}
                      className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Buffer Between Bookings (mins)</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={profileDraft.bookingBufferMinutes}
                      onChange={(e) => setProfileDraft({ ...profileDraft, bookingBufferMinutes: e.target.value })}
                      className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 text-xs pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={profileDraft.walkInsAccepted}
                      onChange={(e) => setProfileDraft({ ...profileDraft, walkInsAccepted: e.target.checked })}
                      className="accent-[#F95C4B]"
                    />
                    <span className="font-semibold text-[#31372B]">Walk-in clients accepted</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#5C6355]">Advance booking window:</span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={profileDraft.advanceBookingDays}
                      onChange={(e) => setProfileDraft({ ...profileDraft, advanceBookingDays: e.target.value })}
                      className="glass-input w-20 px-2.5 py-1 rounded-xl font-mono"
                    />
                    <span className="text-[#5C6355]">days</span>
                  </div>
                </div>

                {/* Weekly Schedule Rows */}
                <div className="divide-y divide-[#31372B]/10 border border-[#31372B]/10 rounded-2xl overflow-hidden text-xs">
                  {profileDraft.weeklySchedule.map((slot, idx) => (
                    <div key={slot.day} className="px-3.5 py-2.5 bg-[#FAF7EE]/45 flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2.5 min-w-[130px] cursor-pointer">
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
                        <span className={`font-semibold ${slot.enabled ? 'text-[#31372B]' : 'text-[#5C6355]'}`}>
                          {slot.day}
                        </span>
                      </label>
                      {slot.enabled ? (
                        <div className="flex items-center gap-2 font-mono">
                          <input
                            type="time"
                            value={slot.startTime}
                            onChange={(e) => {
                              const next = [...profileDraft.weeklySchedule];
                              next[idx] = { ...slot, startTime: e.target.value };
                              setProfileDraft({ ...profileDraft, weeklySchedule: next });
                            }}
                            className="glass-input px-2 py-1 rounded-xl text-xs"
                          />
                          <span className="text-[#5C6355]">to</span>
                          <input
                            type="time"
                            value={slot.endTime}
                            onChange={(e) => {
                              const next = [...profileDraft.weeklySchedule];
                              next[idx] = { ...slot, endTime: e.target.value };
                              setProfileDraft({ ...profileDraft, weeklySchedule: next });
                            }}
                            className="glass-input px-2 py-1 rounded-xl text-xs"
                          />
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#5C6355]">Closed</span>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Stylists & Barbers */}
              <section className="findora-glass rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#31372B]/10 pb-3">
                  <div>
                    <h2 className="text-base font-bold font-editorial text-[#31372B]">Stylists &amp; Team Profiles</h2>
                    <p className="text-xs text-[#5C6355]">
                      Manage your stylists, barbers, specialties, and working days for appointment assignment.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openStaffModal()}
                    className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Stylist</span>
                  </button>
                </div>

                {sectionErrors.staff && portal.staff.length === 0 ? (
                  <SectionLoadError
                    compact
                    title="Unable to Load Stylists"
                    message={sectionErrors.staff}
                    onRetry={() => void loadPortal(true)}
                  />
                ) : portal.staff.length === 0 ? (
                  <div className="p-8 text-center border border-dashed border-[#31372B]/15 rounded-2xl space-y-2">
                    <Users className="w-7 h-7 text-[#5C6355] opacity-40 mx-auto" />
                    <div className="text-xs font-bold text-[#31372B]">No stylists added yet</div>
                    <p className="text-[11px] text-[#5C6355] max-w-md mx-auto">
                      Add your barbers, hair stylists, and colorists so appointments can be assigned cleanly by shift.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {portal.staff.map((st) => {
                      const activeDays = (st.weeklySchedule || []).filter((d) => d.enabled).map((d) => d.day.slice(0, 3));
                      return (
                        <div key={st.id} className="p-4 glass-surface rounded-2xl space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold font-editorial text-sm text-[#31372B]">{st.name}</div>
                              <div className="text-[11px] font-semibold text-[#C93B2B]">{st.roleTitle}</div>
                            </div>
                            <span
                              className={`text-[11px] font-semibold ${
                                st.isActive
                                  ? 'text-emerald-700'
                                  : 'text-[#5C6355]'
                              }`}
                            >
                              {st.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                          {st.specialties.length > 0 && (
                            <div className="text-[11px] text-[#31372B]">
                              Specialties: <span className="text-[#5C6355]">{st.specialties.join(' · ')}</span>
                            </div>
                          )}
                          <div className="text-[11px] text-[#5C6355]">
                            Schedule: <span className="font-mono text-[#31372B]">{activeDays.join(', ') || 'Custom'}</span>
                          </div>
                          <div className="pt-2 border-t border-[#31372B]/10 flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openStaffModal(st)}
                              className="glass-btn-secondary px-2.5 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteStaff(st)}
                              className="p-1.5 bg-red-50/80 hover:bg-red-100/80 border border-red-200/80 text-red-700 rounded-xl cursor-pointer transition-colors"
                              title="Remove stylist"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ==================== TAB 5: PACKAGES ==================== */}
          {activeTab === 'packages' && (
            <div className="space-y-4">
              <div className="findora-glass rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold font-editorial text-[#31372B]">Salon Service Packages</h2>
                  <p className="text-xs text-[#5C6355]">
                    Create genuine service combinations with clear inclusions, duration, and actual package pricing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openPkgModal()}
                  className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Package</span>
                </button>
              </div>

              {sectionErrors.packages && portal.packages.length === 0 ? (
                <SectionLoadError
                  title="Unable to Load Salon Packages"
                  message={sectionErrors.packages}
                  onRetry={() => void loadPortal(true)}
                />
              ) : portal.packages.length === 0 ? (
                <div className="findora-glass rounded-2xl p-10 text-center space-y-3">
                  <Layers className="w-8 h-8 text-[#5C6355] opacity-40 mx-auto" />
                  <div className="text-sm font-bold font-editorial text-[#31372B]">No salon packages created yet</div>
                  <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                    Combine real services you offer (for example: Haircut + Beard Grooming + Hot Towel Finish) with explicit inclusions and honest pricing.
                  </p>
                  <button
                    type="button"
                    onClick={() => openPkgModal()}
                    className="findora-btn-coral px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Create First Package
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {portal.packages.map((pkg) => (
                    <div key={pkg.id} className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col">
                      {pkg.imageUrl && (
                        <div className="aspect-16/9 bg-gradient-to-br from-[#FAF7EE] via-[#E8DEC8]/70 to-[#F95C4B]/15 border-b border-[#31372B]/10">
                          <img src={pkg.imageUrl} alt={pkg.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        </div>
                      )}
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3 text-xs">
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] font-semibold text-[#C93B2B] capitalize">
                                {pkg.packageCategory.replace(/_/g, ' ')}
                                {pkg.durationMinutes ? ` · ${pkg.durationMinutes} mins` : ''}
                              </div>
                              <h3 className="text-sm font-bold font-editorial text-[#31372B]">{pkg.title}</h3>
                            </div>
                            <div className="text-right font-mono font-bold text-[#31372B] shrink-0 tabular-nums">
                              {pkg.pricingType === 'quote' || pkg.price <= 0
                                ? 'Quote Required'
                                : `${pkg.currency} ${pkg.price.toLocaleString()}`}
                            </div>
                          </div>
                          {pkg.description && <p className="text-[#5C6355]">{pkg.description}</p>}
                          {pkg.inclusions.length > 0 && (
                            <ul className="space-y-1 border-t border-[#31372B]/10 pt-2">
                              {pkg.inclusions.map((inc, i) => (
                                <li key={i} className="flex items-start gap-1.5 text-[11px] text-[#31372B]">
                                  <Check className="w-3.5 h-3.5 text-[#C93B2B] shrink-0 mt-0.5" />
                                  <span>{inc}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div className="pt-2.5 border-t border-[#31372B]/10 flex items-center justify-between gap-2">
                          <span
                            className={`text-[11px] font-semibold ${
                              pkg.isAvailable ? 'text-emerald-700' : 'text-[#5C6355]'
                            }`}
                          >
                            {pkg.isAvailable ? 'Available for booking' : 'Hidden'}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openPkgModal(pkg)}
                              className="glass-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeletePackage(pkg)}
                              className="p-1.5 bg-red-50/80 hover:bg-red-100/80 border border-red-200/80 text-red-700 rounded-xl cursor-pointer transition-colors"
                              title="Delete package"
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

          {/* ==================== TAB 6: PORTFOLIO ==================== */}
          {activeTab === 'portfolio' && (
            <div className="space-y-4">
              <div className="findora-glass rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: 'all' as const, label: `All (${portal.portfolio.length})` },
                    { id: 'published' as const, label: `Public (${portal.metrics.publicPortfolioCount})` },
                    { id: 'private' as const, label: `Private Drafts (${portal.metrics.privatePortfolioCount})` }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPortfolioVisFilter(f.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        portfolioVisFilter === f.id
                          ? 'bg-[#31372B] text-[#FAF7EE] shadow-sm'
                          : 'bg-[#FAF7EE]/65 text-[#5C6355] border border-[#31372B]/12 hover:bg-[#E8DEC8]/45 hover:text-[#31372B]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                  <select
                    value={portfolioCatFilter}
                    onChange={(e) => setPortfolioCatFilter(e.target.value as any)}
                    className="glass-input px-3 py-1.5 rounded-xl text-xs font-semibold"
                  >
                    <option value="all">All Categories</option>
                    {SALON_PORTFOLIO_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => openPortfolioModal()}
                  className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Upload Work Photo</span>
                </button>
              </div>

              {sectionErrors.portfolio && portal.portfolio.length === 0 ? (
                <SectionLoadError
                  title="Unable to Load Salon Portfolio"
                  message={sectionErrors.portfolio}
                  onRetry={() => void loadPortal(true)}
                />
              ) : filteredPortfolio.length === 0 ? (
                <div className="findora-glass rounded-2xl p-10 text-center space-y-3">
                  <ImageIcon className="w-8 h-8 text-[#5C6355] opacity-40 mx-auto" />
                  <div className="text-sm font-bold font-editorial text-[#31372B]">No salon photos in this view</div>
                  <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                    Upload real haircuts, fades, beard styling, hair color, and salon interior photos and choose which ones appear publicly.
                  </p>
                  <button
                    type="button"
                    onClick={() => openPortfolioModal()}
                    className="findora-btn-coral px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Upload Salon Photo
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredPortfolio.map((item) => (
                    <div key={item.id} className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col">
                      <div className="aspect-4/3 bg-gradient-to-br from-[#FAF7EE] via-[#E8DEC8]/70 to-[#F95C4B]/15 border-b border-[#31372B]/10">
                        <img src={item.imageUrl} alt={item.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3 text-xs">
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-bold font-editorial text-sm text-[#31372B]">{item.title}</h3>
                            <span
                              className={`text-[11px] font-semibold shrink-0 ${
                                item.isPublished ? 'text-emerald-700' : 'text-[#5C6355]'
                              }`}
                            >
                              {item.isPublished ? 'Public' : 'Private'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#C93B2B] capitalize font-semibold">
                            {item.category.replace(/_/g, ' ')}
                            {item.tags.length > 0 ? ` · ${item.tags.join(' · ')}` : ''}
                          </div>
                          {item.description && <p className="text-[#5C6355] line-clamp-2">{item.description}</p>}
                        </div>

                        <div className="pt-2.5 border-t border-[#31372B]/10 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void handleTogglePortfolioPublish(item)}
                            className="glass-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {item.isPublished ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5 text-[#C93B2B]" />
                            )}
                            <span>{item.isPublished ? 'Make Private' : 'Publish'}</span>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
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
                              className="p-1.5 bg-red-50/80 hover:bg-red-100/80 border border-red-200/80 text-red-700 rounded-xl cursor-pointer transition-colors"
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

          {/* ==================== TAB 7: SALON PROFILE ==================== */}
          {activeTab === 'profile' && profileDraft && (
            <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#31372B]/10 pb-3">
                <div>
                  <h2 className="text-base font-bold font-editorial text-[#31372B]">Salon Profile &amp; Location</h2>
                  <p className="text-xs text-[#5C6355]">
                    Update customer-facing business details, clientele focus, contact channels, and map pin.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSavingProfile}
                  onClick={() => void handleSaveProfileSection('Salon profile updated.')}
                  className="findora-btn-coral min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save Profile</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Salon Business Name</label>
                  <input
                    type="text"
                    value={profileDraft.businessName}
                    onChange={(e) => setProfileDraft({ ...profileDraft, businessName: e.target.value })}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Clientele Focus</label>
                  <select
                    value={profileDraft.genderFocus}
                    onChange={(e) => setProfileDraft({ ...profileDraft, genderFocus: e.target.value as any })}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  >
                    <option value="unisex">Unisex Hair &amp; Grooming</option>
                    <option value="men">Men&apos;s Grooming &amp; Barbershop</option>
                    <option value="women">Women&apos;s Hair &amp; Styling</option>
                    <option value="all">All Clients &amp; Families</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Phone</label>
                  <input
                    type="text"
                    value={profileDraft.phone}
                    onChange={(e) => setProfileDraft({ ...profileDraft, phone: e.target.value })}
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">WhatsApp Number</label>
                  <input
                    type="text"
                    value={profileDraft.whatsappNumber}
                    onChange={(e) => setProfileDraft({ ...profileDraft, whatsappNumber: e.target.value })}
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">City</label>
                  <input
                    type="text"
                    value={profileDraft.city}
                    onChange={(e) => setProfileDraft({ ...profileDraft, city: e.target.value })}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Currency</label>
                  <select
                    value={profileDraft.nativeCurrency}
                    onChange={(e) => setProfileDraft({ ...profileDraft, nativeCurrency: e.target.value })}
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                  >
                    <option value="LKR">LKR (Sri Lankan Rupee)</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block font-semibold text-[#31372B] mb-1">Signature Specialties (comma-separated)</label>
                  <input
                    type="text"
                    value={profileDraft.specialtiesText}
                    onChange={(e) => setProfileDraft({ ...profileDraft, specialtiesText: e.target.value })}
                    placeholder="Skin Fades, Scissor Cuts, Beard Sculpting, Balayage, Keratin Smoothing"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-semibold text-[#31372B] mb-1">Salon Description</label>
                  <textarea
                    rows={3}
                    value={profileDraft.description}
                    onChange={(e) => setProfileDraft({ ...profileDraft, description: e.target.value })}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div className="md:col-span-2 space-y-2">
                  <label className="block font-semibold text-[#31372B] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#C93B2B]" />
                    <span>Salon Map Location &amp; Address</span>
                  </label>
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
        </main>
        )}
      </div>

      {portal && (
        <>
      {/* ==================== MODAL: SERVICE FORM ==================== */}
      {isServiceModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-xl max-h-[92dvh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-[#31372B]/10 flex items-center justify-between sticky top-0 bg-[#FAF7EE]/95 backdrop-blur-md z-10">
              <h3 className="text-base font-bold font-editorial text-[#31372B]">
                {editingService ? 'Edit Salon Service' : 'Add Salon Service'}
              </h3>
              <button type="button" onClick={() => void closeServiceModal()} className="p-1 text-[#5C6355] hover:text-[#31372B] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveService} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Service Title *</label>
                <input
                  type="text"
                  required
                  value={svcTitle}
                  onChange={(e) => setSvcTitle(e.target.value)}
                  placeholder="e.g. Precision Skin Fade & Wash, Signature Haircut & Blowout"
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Service Category</label>
                  <select
                    value={svcSubcategory}
                    onChange={(e) => setSvcSubcategory(e.target.value as SalonServiceSubcategory)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  >
                    {SALON_SERVICE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Duration (minutes)</label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={svcDuration}
                    onChange={(e) => setSvcDuration(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Pricing Type</label>
                  <select
                    value={svcPriceType}
                    onChange={(e) => setSvcPriceType(e.target.value as any)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  >
                    <option value="fixed">Fixed Price</option>
                    <option value="range">Starting / Range Price</option>
                    <option value="hourly">Hourly Rate</option>
                    <option value="quote">Quote Required</option>
                  </select>
                </div>
                {svcPriceType !== 'quote' && (
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Price ({currency})</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      required
                      value={svcPrice}
                      onChange={(e) => setSvcPrice(e.target.value)}
                      placeholder="e.g. 2500"
                      className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={svcDescription}
                  onChange={(e) => setSvcDescription(e.target.value)}
                  placeholder="Describe what is included in this cut, styling, grooming, or treatment..."
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Suitable For (Optional)</label>
                  <input
                    type="text"
                    value={svcSuitableFor}
                    onChange={(e) => setSvcSuitableFor(e.target.value)}
                    placeholder="e.g. All hair types, Men's grooming"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Prep Notes (Optional)</label>
                  <input
                    type="text"
                    value={svcPrepNotes}
                    onChange={(e) => setSvcPrepNotes(e.target.value)}
                    placeholder="e.g. Wash included"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={svcIsAvailable}
                  onChange={(e) => setSvcIsAvailable(e.target.checked)}
                  className="accent-[#F95C4B]"
                />
                <span className="font-semibold text-[#31372B]">Service currently available for booking</span>
              </label>

              <ServiceImageUpload
                uploadType="salon_service"
                providerId={providerId}
                value={svcImage}
                label="Service Photo (Optional)"
                onUploadComplete={(asset) => {
                  setSvcImage(asset);
                  if (asset.fileId && asset.fileId !== svcOriginalFileId) {
                    setSvcTempUploadedIds((prev) => [...prev, asset.fileId!]);
                  }
                }}
                onRemove={() => setSvcImage(null)}
              />

              <div className="pt-2 border-t border-[#31372B]/10 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void closeServiceModal()}
                  className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingService}
                  className="findora-btn-coral px-4 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isSavingService && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingService ? 'Save Service' : 'Add Service'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: PACKAGE FORM ==================== */}
      {isPkgModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-xl max-h-[92dvh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-[#31372B]/10 flex items-center justify-between sticky top-0 bg-[#FAF7EE]/95 backdrop-blur-md z-10">
              <h3 className="text-base font-bold font-editorial text-[#31372B]">
                {editingPkg ? 'Edit Salon Package' : 'Create Salon Package'}
              </h3>
              <button type="button" onClick={() => void closePkgModal()} className="p-1 text-[#5C6355] hover:text-[#31372B] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePackage} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Package Title *</label>
                <input
                  type="text"
                  required
                  value={pkgTitle}
                  onChange={(e) => setPkgTitle(e.target.value)}
                  placeholder="e.g. Executive Haircut & Hot Towel Beard Grooming"
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Category</label>
                  <select
                    value={pkgCategory}
                    onChange={(e) => setPkgCategory(e.target.value as SalonPackageCategory)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  >
                    {SALON_PACKAGE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Total Duration (minutes)</label>
                  <input
                    type="number"
                    min={10}
                    max={600}
                    value={pkgDuration}
                    onChange={(e) => setPkgDuration(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Included Services *</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pkgInclusionInput}
                    onChange={(e) => setPkgInclusionInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addInclusion();
                      }
                    }}
                    placeholder="Add an included service (e.g. Wash & Blow Dry)"
                    className="glass-input flex-1 px-3 py-2 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={addInclusion}
                    className="glass-btn-secondary px-3 py-2 text-[#C93B2B] font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Add
                  </button>
                </div>
                {pkgInclusions.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {pkgInclusions.map((inc, idx) => (
                      <li
                        key={idx}
                        className="px-2.5 py-1.5 glass-surface rounded-xl flex items-center justify-between gap-2"
                      >
                        <span>{inc}</span>
                        <button
                          type="button"
                          onClick={() => setPkgInclusions((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Pricing Type</label>
                  <select
                    value={pkgPriceType}
                    onChange={(e) => setPkgPriceType(e.target.value as any)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  >
                    <option value="fixed">Fixed Package Price</option>
                    <option value="range">Starting / Range Price</option>
                    <option value="quote">Quote Required</option>
                  </select>
                </div>
                {pkgPriceType !== 'quote' && (
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Package Price ({currency})</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      required
                      value={pkgPrice}
                      onChange={(e) => setPkgPrice(e.target.value)}
                      className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Package Notes</label>
                <textarea
                  rows={2}
                  value={pkgDescription}
                  onChange={(e) => setPkgDescription(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pkgIsAvailable}
                  onChange={(e) => setPkgIsAvailable(e.target.checked)}
                  className="accent-[#F95C4B]"
                />
                <span className="font-semibold text-[#31372B]">Package currently available for booking</span>
              </label>

              <ServiceImageUpload
                uploadType="salon_package"
                providerId={providerId}
                value={pkgImage}
                label="Package Cover Image (Optional)"
                onUploadComplete={(asset) => {
                  setPkgImage(asset);
                  if (asset.fileId && asset.fileId !== pkgOriginalFileId) {
                    setPkgTempUploadedIds((prev) => [...prev, asset.fileId!]);
                  }
                }}
                onRemove={() => setPkgImage(null)}
              />

              <div className="pt-2 border-t border-[#31372B]/10 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void closePkgModal()}
                  className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPkg}
                  className="findora-btn-coral px-4 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isSavingPkg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingPkg ? 'Save Package' : 'Create Package'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: STAFF FORM ==================== */}
      {isStaffModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-lg max-h-[92dvh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-[#31372B]/10 flex items-center justify-between sticky top-0 bg-[#FAF7EE]/95 backdrop-blur-md z-10">
              <h3 className="text-base font-bold font-editorial text-[#31372B]">
                {editingStaff ? 'Edit Stylist Profile' : 'Add Stylist / Barber'}
              </h3>
              <button type="button" onClick={() => setIsStaffModalOpen(false)} className="p-1 text-[#5C6355] hover:text-[#31372B] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStaff} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="e.g. Kasun Perera"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Role / Title</label>
                  <input
                    type="text"
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value)}
                    placeholder="Senior Barber / Colorist"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Specialties (comma-separated)</label>
                <input
                  type="text"
                  value={staffSpecialties}
                  onChange={(e) => setStaffSpecialties(e.target.value)}
                  placeholder="Skin fades, Beard shaping, Balayage"
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1.5">Working Days &amp; Shifts</label>
                <div className="divide-y divide-[#31372B]/10 border border-[#31372B]/10 rounded-2xl overflow-hidden">
                  {staffSchedule.map((slot, idx) => (
                    <div key={slot.day} className="px-3 py-2 flex items-center justify-between gap-2 bg-[#FAF7EE]/45">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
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
                        <span className="font-semibold text-[#31372B]">{slot.day}</span>
                      </label>
                      {slot.enabled ? (
                        <div className="flex items-center gap-1.5 font-mono">
                          <input
                            type="time"
                            value={slot.startTime}
                            onChange={(e) => {
                              const next = [...staffSchedule];
                              next[idx] = { ...slot, startTime: e.target.value };
                              setStaffSchedule(next);
                            }}
                            className="glass-input px-1.5 py-1 rounded-lg text-[11px]"
                          />
                          <span className="text-[#5C6355]">-</span>
                          <input
                            type="time"
                            value={slot.endTime}
                            onChange={(e) => {
                              const next = [...staffSchedule];
                              next[idx] = { ...slot, endTime: e.target.value };
                              setStaffSchedule(next);
                            }}
                            className="glass-input px-1.5 py-1 rounded-lg text-[11px]"
                          />
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#5C6355]">Day Off</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Internal Staff Notes (Private)</label>
                <textarea
                  rows={2}
                  value={staffNotes}
                  onChange={(e) => setStaffNotes(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={staffActive}
                  onChange={(e) => setStaffActive(e.target.checked)}
                  className="accent-[#F95C4B]"
                />
                <span className="font-semibold text-[#31372B]">Active for appointment assignment</span>
              </label>

              <div className="pt-2 border-t border-[#31372B]/10 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsStaffModalOpen(false)}
                  className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingStaff}
                  className="findora-btn-coral px-4 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isSavingStaff && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingStaff ? 'Save Stylist' : 'Add Stylist'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: PORTFOLIO PHOTO FORM ==================== */}
      {isPortModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-xl max-h-[92dvh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-[#31372B]/10 flex items-center justify-between sticky top-0 bg-[#FAF7EE]/95 backdrop-blur-md z-10">
              <h3 className="text-base font-bold font-editorial text-[#31372B]">
                {editingPort ? 'Edit Salon Portfolio Photo' : 'Upload Salon Work Photo'}
              </h3>
              <button type="button" onClick={() => void closePortfolioModal()} className="p-1 text-[#5C6355] hover:text-[#31372B] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePortfolio} className="p-5 space-y-4 text-xs">
              <ServiceImageUpload
                uploadType="salon_portfolio"
                providerId={providerId}
                value={portImage}
                label="Salon / Hair / Grooming Photo *"
                onUploadComplete={(asset) => {
                  setPortImage(asset);
                  if (asset.fileId && asset.fileId !== portOriginalFileId) {
                    setPortTempUploadedIds((prev) => [...prev, asset.fileId!]);
                  }
                }}
                onRemove={() => setPortImage(null)}
              />
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Photo Title *</label>
                <input
                  type="text"
                  required
                  value={portTitle}
                  onChange={(e) => setPortTitle(e.target.value)}
                  placeholder="e.g. Textured Crop with Mid Skin Fade"
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Category</label>
                  <select
                    value={portCategory}
                    onChange={(e) => setPortCategory(e.target.value as SalonPortfolioCategory)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  >
                    {SALON_PORTFOLIO_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Linked Service (Optional)</label>
                  <select
                    value={portServiceId}
                    onChange={(e) => setPortServiceId(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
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
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Style Tags (comma-separated)</label>
                <input
                  type="text"
                  value={portTags}
                  onChange={(e) => setPortTags(e.target.value)}
                  placeholder="Skin fade, Textured crop, Matte finish"
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Notes / Technique</label>
                <textarea
                  rows={2}
                  value={portDescription}
                  onChange={(e) => setPortDescription(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={portPublished}
                  onChange={(e) => setPortPublished(e.target.checked)}
                  className="accent-[#F95C4B]"
                />
                <span className="font-semibold text-[#31372B]">Publish publicly on salon showcase (uncheck for private draft)</span>
              </label>

              <div className="pt-2 border-t border-[#31372B]/10 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void closePortfolioModal()}
                  className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPort || !portImage?.url}
                  className="findora-btn-coral px-4 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isSavingPort && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingPort ? 'Save Changes' : 'Save Photo'}</span>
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

export default SalonDashboard;
