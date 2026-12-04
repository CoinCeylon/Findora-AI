import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Calendar,
  Car,
  CheckCircle2,
  ClipboardList,
  Copy,
  Edit3,
  LayoutDashboard,
  Loader2,
  Package,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wrench,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MechanicService } from '../services/mechanicService';
import { ImageKitService } from '../services/imageKitService';
import { ServiceImageUpload, UploadedOfferingImage } from './ServiceImageUpload';
import { SectionLoadError } from './SectionLoadError';
import {
  MechanicExpense,
  MechanicExpenseCategory,
  MechanicJobRecord,
  MechanicJobStatus,
  MechanicPart,
  MechanicPaymentMethod,
  MechanicPortalData,
  MechanicRepairBill,
  MechanicRepairCategory,
  MechanicVehicleType,
  ServiceListing,
  ServicePriceType
} from '../types';

type MechanicTab = 'overview' | 'services' | 'jobs' | 'pos' | 'expenses' | 'workshop';
type DateRangePreset = 'today' | '7d' | '30d' | 'month' | 'custom';

interface PosDraftItem {
  draftId: string;
  lineType: 'labor' | 'part';
  serviceListingId?: string | null;
  partId?: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
}

const REPAIR_CATEGORY_OPTIONS: Array<{ value: MechanicRepairCategory; label: string }> = [
  { value: 'general_maintenance', label: 'General Maintenance & Servicing' },
  { value: 'engine_drivetrain', label: 'Engine & Drivetrain' },
  { value: 'brakes_suspension', label: 'Brakes & Suspension' },
  { value: 'electrical_diagnostics', label: 'Electrical & OBD Diagnostics' },
  { value: 'oil_lube_service', label: 'Oil, Filter & Lube Service' },
  { value: 'tires_alignment', label: 'Tyres, Balancing & Alignment' },
  { value: 'ac_cooling', label: 'A/C & Cooling Systems' },
  { value: 'body_paint', label: 'Bodywork & Paint' },
  { value: 'roadside_recovery', label: 'Roadside Assistance & Recovery' }
];

const VEHICLE_TYPE_OPTIONS: Array<{ value: MechanicVehicleType; label: string }> = [
  { value: 'car', label: 'Car' },
  { value: 'suv', label: 'SUV / 4x4' },
  { value: 'motorcycle', label: 'Motorcycle' },
  { value: 'three_wheeler', label: 'Three-Wheeler' },
  { value: 'van', label: 'Van' },
  { value: 'light_truck', label: 'Light Truck' },
  { value: 'heavy_commercial', label: 'Heavy / Commercial' },
  { value: 'hybrid_ev', label: 'Hybrid / EV' }
];

const EXPENSE_CATEGORY_OPTIONS: Array<{ value: MechanicExpenseCategory; label: string }> = [
  { value: 'parts_purchase', label: 'Parts & Spares Purchase' },
  { value: 'consumables', label: 'Oils, Fluids & Consumables' },
  { value: 'tools_equipment', label: 'Tools & Workshop Equipment' },
  { value: 'workshop_rent', label: 'Workshop Rent / Lease' },
  { value: 'utilities', label: 'Electricity, Water & Utilities' },
  { value: 'subcontract_labor', label: 'Subcontract / Specialist Labor' },
  { value: 'towing_transport', label: 'Towing & Parts Transport' },
  { value: 'marketing_admin', label: 'Admin & Advertising' },
  { value: 'other', label: 'Other Workshop Expense' }
];

const JOB_STATUS_OPTIONS: Array<{ value: MechanicJobStatus; label: string }> = [
  { value: 'pending', label: 'Pending Review' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'in_progress', label: 'In Bay / In Progress' },
  { value: 'awaiting_parts', label: 'Awaiting Parts' },
  { value: 'ready_for_pickup', label: 'Ready for Pickup' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' }
];

const PAYMENT_METHOD_OPTIONS: Array<{ value: MechanicPaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'qr', label: 'QR / Wallet' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'split', label: 'Split Payment' }
];

const computePresetDates = (preset: Exclude<DateRangePreset, 'custom'>): { from: string; to: string } => {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  if (preset === 'today') return { from: to, to };
  if (preset === '7d') return { from: new Date(now.getTime() - 6 * 86400000).toISOString().slice(0, 10), to };
  if (preset === 'month') return { from: `${to.slice(0, 7)}-01`, to };
  return { from: new Date(now.getTime() - 29 * 86400000).toISOString().slice(0, 10), to };
};

const formatCurrency = (amount: number, currency = 'LKR') => {
  const n = Number(amount || 0);
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatRepairCat = (cat?: string | null) =>
  REPAIR_CATEGORY_OPTIONS.find((c) => c.value === cat)?.label || String(cat || 'General Repair').replace(/_/g, ' ');

const formatVehicleType = (vt: string) =>
  VEHICLE_TYPE_OPTIONS.find((v) => v.value === vt)?.label || vt.replace(/_/g, ' ');

const formatExpenseCat = (cat: string) =>
  EXPENSE_CATEGORY_OPTIONS.find((c) => c.value === cat)?.label || cat.replace(/_/g, ' ');

const createIdempotencyKey = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? `mpos_${crypto.randomUUID()}`
    : `mpos_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

export const MechanicDashboard: React.FC = () => {
  const { currentUser, location: appLocation } = useApp();
  const [activeTab, setActiveTab] = useState<MechanicTab>('overview');

  // Date range state for Overview & Financials
  const [datePreset, setDatePreset] = useState<DateRangePreset>('30d');
  const initialRange = useMemo(() => computePresetDates('30d'), []);
  const [fromDate, setFromDate] = useState<string>(initialRange.from);
  const [toDate, setToDate] = useState<string>(initialRange.to);

  // Portal state
  const [portalData, setPortalData] = useState<MechanicPortalData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isPermissionError, setIsPermissionError] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Services filters & modal
  const [serviceSearch, setServiceSearch] = useState('');
  const [serviceStatusFilter, setServiceStatusFilter] = useState<'all' | 'published' | 'paused' | 'archived'>('all');
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceListing | null>(null);
  const [isSavingService, setIsSavingService] = useState(false);
  const [serviceFormError, setServiceFormError] = useState<string | null>(null);
  const [svcTitle, setSvcTitle] = useState('');
  const [svcDescription, setSvcDescription] = useState('');
  const [svcRepairCategory, setSvcRepairCategory] = useState<MechanicRepairCategory>('general_maintenance');
  const [svcVehicleTypes, setSvcVehicleTypes] = useState<MechanicVehicleType[]>(['car', 'suv']);
  const [svcPriceType, setSvcPriceType] = useState<ServicePriceType>('fixed');
  const [svcBasePrice, setSvcBasePrice] = useState('');
  const [svcDurationMins, setSvcDurationMins] = useState('60');
  const [svcDurationText, setSvcDurationText] = useState('');
  const [svcPartsNote, setSvcPartsNote] = useState('');
  const [svcBookingReqs, setSvcBookingReqs] = useState('');
  const [svcPricingNotes, setSvcPricingNotes] = useState('');
  const [svcInstantBooking, setSvcInstantBooking] = useState(true);
  const [svcEmergency, setSvcEmergency] = useState(false);
  const [svcImage, setSvcImage] = useState<UploadedOfferingImage | null>(null);
  const [svcOriginalFileId, setSvcOriginalFileId] = useState<string | null>(null);
  const svcTempUploadsRef = useRef<string[]>([]);

  // Jobs filters & editor
  const [jobSearch, setJobSearch] = useState('');
  const [jobStatusFilter, setJobStatusFilter] = useState<'all' | MechanicJobStatus>('all');
  const [editingJob, setEditingJob] = useState<MechanicJobRecord | null>(null);
  const [jobEditStatus, setJobEditStatus] = useState<MechanicJobStatus>('confirmed');
  const [jobEditNotes, setJobEditNotes] = useState('');
  const [jobEditDiagnostics, setJobEditDiagnostics] = useState('');
  const [jobEditDate, setJobEditDate] = useState('');
  const [jobEditTime, setJobEditTime] = useState('');
  const [jobEditMake, setJobEditMake] = useState('');
  const [jobEditModel, setJobEditModel] = useState('');
  const [jobEditPlate, setJobEditPlate] = useState('');
  const [jobEditOdometer, setJobEditOdometer] = useState('');
  const [isSavingJob, setIsSavingJob] = useState(false);

  // Repair POS Register State (preserved on save error!)
  const [posItems, setPosItems] = useState<PosDraftItem[]>([]);
  const [posIdempotencyKey, setPosIdempotencyKey] = useState<string>(() => createIdempotencyKey());
  const [posBookingId, setPosBookingId] = useState<string | null>(null);
  const [posMarkJobCompleted, setPosMarkJobCompleted] = useState<boolean>(true);
  const [posCustomerName, setPosCustomerName] = useState('');
  const [posCustomerPhone, setPosCustomerPhone] = useState('');
  const [posCustomerConsent, setPosCustomerConsent] = useState(false);
  const [posVehicleType, setPosVehicleType] = useState<string>('car');
  const [posVehicleMake, setPosVehicleMake] = useState('');
  const [posVehicleModel, setPosVehicleModel] = useState('');
  const [posVehicleYear, setPosVehicleYear] = useState('');
  const [posVehiclePlate, setPosVehiclePlate] = useState('');
  const [posOdometer, setPosOdometer] = useState('');
  const [posDiscountType, setPosDiscountType] = useState<'fixed' | 'percent'>('fixed');
  const [posDiscountValue, setPosDiscountValue] = useState('0');
  const [posTaxPercent, setPosTaxPercent] = useState('0');
  const [posPaymentMethod, setPosPaymentMethod] = useState<MechanicPaymentMethod>('cash');
  const [posAmountReceived, setPosAmountReceived] = useState('');
  const [posNotes, setPosNotes] = useState('');
  const [customLineType, setCustomLineType] = useState<'labor' | 'part'>('labor');
  const [customLineDesc, setCustomLineDesc] = useState('');
  const [customLineQty, setCustomLineQty] = useState('1');
  const [customLinePrice, setCustomLinePrice] = useState('');
  const [isSubmittingBill, setIsSubmittingBill] = useState(false);
  const [posSaveError, setPosSaveError] = useState<string | null>(null);
  const [billSearch, setBillSearch] = useState('');
  const [receiptBill, setReceiptBill] = useState<MechanicRepairBill | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [paymentTopupBill, setPaymentTopupBill] = useState<MechanicRepairBill | null>(null);
  const [topupAmount, setTopupAmount] = useState('');
  const [isSavingTopup, setIsSavingTopup] = useState(false);

  // Expenses State
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<'all' | MechanicExpenseCategory>('all');
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<MechanicExpense | null>(null);
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expCategory, setExpCategory] = useState<MechanicExpenseCategory>('parts_purchase');
  const [expVendor, setExpVendor] = useState('');
  const [expDescription, setExpDescription] = useState('');
  const [expRef, setExpRef] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expNotes, setExpNotes] = useState('');
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [expenseFormError, setExpenseFormError] = useState<string | null>(null);

  // Parts Catalog Modal State
  const [isPartModalOpen, setIsPartModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<MechanicPart | null>(null);
  const [partName, setPartName] = useState('');
  const [partSku, setPartSku] = useState('');
  const [partBrand, setPartBrand] = useState('');
  const [partCategory, setPartCategory] = useState('filters_lubricants');
  const [partUnit, setPartUnit] = useState('piece');
  const [partUnitCost, setPartUnitCost] = useState('0');
  const [partSellingPrice, setPartSellingPrice] = useState('0');
  const [partTrackStock, setPartTrackStock] = useState(false);
  const [partStockQty, setPartStockQty] = useState('0');
  const [partLowStockThreshold, setPartLowStockThreshold] = useState('3');
  const [partNotes, setPartNotes] = useState('');
  const [isSavingPart, setIsSavingPart] = useState(false);
  const [partFormError, setPartFormError] = useState<string | null>(null);

  // Workshop Settings State
  const [wsBusinessName, setWsBusinessName] = useState('');
  const [wsPhone, setWsPhone] = useState('');
  const [wsWhatsapp, setWsWhatsapp] = useState('');
  const [wsAddress, setWsAddress] = useState('');
  const [wsCity, setWsCity] = useState('');
  const [wsSpecialties, setWsSpecialties] = useState('');
  const [wsBays, setWsBays] = useState('1');
  const [wsHourlyRate, setWsHourlyRate] = useState('');
  const [wsTaxPercent, setWsTaxPercent] = useState('0');
  const [wsEmergencySurcharge, setWsEmergencySurcharge] = useState('');
  const [wsWorkingHours, setWsWorkingHours] = useState('08:00 - 18:00');
  const [wsServiceRadius, setWsServiceRadius] = useState('15');
  const [wsWarrantyPolicy, setWsWarrantyPolicy] = useState('');
  const [wsRoadside, setWsRoadside] = useState(false);
  const [wsDiagnostics, setWsDiagnostics] = useState(false);
  const [wsTowing, setWsTowing] = useState(false);
  const [wsAcceptedVehicles, setWsAcceptedVehicles] = useState<string[]>(['car', 'motorcycle', 'three_wheeler']);
  const [wsDescription, setWsDescription] = useState('');
  const [isSavingWorkshop, setIsSavingWorkshop] = useState(false);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const loadPortal = useCallback(async (opts?: { silent?: boolean; from?: string; to?: string }) => {
    const queryFrom = opts?.from ?? fromDate;
    const queryTo = opts?.to ?? toDate;
    if (opts?.silent) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setLoadError(null);
    setIsPermissionError(false);

    const res = await MechanicService.fetchPortal({
      providerId: currentUser?.providerId,
      from: queryFrom,
      to: queryTo
    });

    if (!res.success || !res.provider || !res.mechanicDetails) {
      setIsPermissionError(res.errorType === 'permission_denied' || res.errorType === 'authentication');
      setLoadError(res.error || 'Unable to load mechanic workshop dashboard.');
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    const loadedData: MechanicPortalData = {
      provider: res.provider,
      mechanicDetails: res.mechanicDetails,
      services: res.services || [],
      jobs: res.jobs || [],
      parts: res.parts || [],
      bills: res.bills || [],
      expenses: res.expenses || [],
      financialSummary: res.financialSummary || {
        periodStart: queryFrom,
        periodEnd: queryTo,
        currency: res.mechanicDetails.nativeCurrency || 'LKR',
        billCount: 0,
        paidBillCount: 0,
        partialOrUnpaidBillCount: 0,
        grossRevenue: 0,
        laborRevenue: 0,
        partsRevenue: 0,
        taxCollected: 0,
        discountsGiven: 0,
        cashCollected: 0,
        outstandingReceivables: 0,
        expenseCount: 0,
        recordedExpenses: 0,
        expensesByCategory: [],
        netProfit: 0,
        cashNetPosition: 0
      },
      sectionErrors: res.sectionErrors,
      metrics: res.metrics || {
        periodBookingsCount: 0,
        periodEnquiriesCount: 0,
        periodCompletedJobsCount: 0,
        activeJobsCount: 0,
        upcomingAppointmentsCount: 0,
        pendingCount: 0,
        confirmedCount: 0,
        inProgressCount: 0,
        awaitingPartsCount: 0,
        readyForPickupCount: 0,
        completedCount: 0,
        cancelledCount: 0,
        activeListingsCount: 0,
        pausedListingsCount: 0,
        archivedListingsCount: 0,
        lowStockPartsCount: 0
      }
    };

    setPortalData(loadedData);

    // Sync workshop settings form
    setWsBusinessName(res.provider.businessName || res.provider.name || '');
    setWsPhone(res.provider.contactPhone || res.provider.phone || '');
    setWsWhatsapp(res.mechanicDetails.whatsappNumber || '');
    setWsAddress(res.provider.physicalAddress || res.provider.address || '');
    setWsCity(res.provider.city || '');
    setWsSpecialties(res.mechanicDetails.vehicleSpecialties || '');
    setWsBays(String(res.mechanicDetails.workshopBays || 1));
    setWsHourlyRate(res.mechanicDetails.laborHourlyRate != null ? String(res.mechanicDetails.laborHourlyRate) : '');
    setWsTaxPercent(String(res.mechanicDetails.taxPercent ?? 0));
    setWsEmergencySurcharge(res.mechanicDetails.emergencySurcharge != null ? String(res.mechanicDetails.emergencySurcharge) : '');
    setWsWorkingHours(res.mechanicDetails.workingHours || '08:00 - 18:00');
    setWsServiceRadius(String(res.provider.serviceRadiusKm || 15));
    setWsWarrantyPolicy(res.mechanicDetails.warrantyPolicy || '');
    setWsRoadside(Boolean(res.mechanicDetails.mobileRoadsideAssistance));
    setWsDiagnostics(Boolean(res.mechanicDetails.diagnosticsSupported));
    setWsTowing(Boolean(res.mechanicDetails.towingAvailable));
    setWsAcceptedVehicles(res.mechanicDetails.acceptedVehicleTypes || ['car', 'motorcycle', 'three_wheeler']);
    setWsDescription(res.provider.description || '');

    // Pre-seed default POS tax % only when register is empty
    setPosTaxPercent((prev) => (posItems.length === 0 && prev === '0' ? String(res.mechanicDetails?.taxPercent ?? 0) : prev));

    setIsLoading(false);
    setIsRefreshing(false);
  }, [currentUser?.providerId, fromDate, toDate, posItems.length]);

  useEffect(() => {
    void loadPortal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, currentUser?.providerId]);

  const handleSelectDatePreset = (preset: Exclude<DateRangePreset, 'custom'>) => {
    const range = computePresetDates(preset);
    setDatePreset(preset);
    setFromDate(range.from);
    setToDate(range.to);
    void loadPortal({ silent: true, from: range.from, to: range.to });
  };

  const handleApplyCustomRange = (e: React.FormEvent) => {
    e.preventDefault();
    setDatePreset('custom');
    void loadPortal({ silent: true, from: fromDate, to: toDate });
  };

  const currency = portalData?.mechanicDetails?.nativeCurrency || portalData?.provider?.nativeCurrency || appLocation?.currency || 'LKR';
  const providerId = portalData?.provider?.id || currentUser?.providerId || '';

  // -----------------------------------------------------------------------
  // Service Offerings CRUD + ImageKit Cleanup
  // -----------------------------------------------------------------------
  const cleanupTempUploads = async (excludeFileId?: string | null) => {
    const toDelete = svcTempUploadsRef.current.filter((fid) => fid && fid !== excludeFileId && fid !== svcOriginalFileId);
    if (toDelete.length > 0 && providerId) {
      await ImageKitService.cleanupFiles(toDelete, { providerId });
    }
    svcTempUploadsRef.current = [];
  };

  const openCreateServiceModal = () => {
    setEditingService(null);
    setSvcTitle('');
    setSvcDescription('');
    setSvcRepairCategory('general_maintenance');
    setSvcVehicleTypes(['car', 'suv']);
    setSvcPriceType('fixed');
    setSvcBasePrice('');
    setSvcDurationMins('60');
    setSvcDurationText('');
    setSvcPartsNote('');
    setSvcBookingReqs('');
    setSvcPricingNotes('');
    setSvcInstantBooking(true);
    setSvcEmergency(false);
    setSvcImage(null);
    setSvcOriginalFileId(null);
    svcTempUploadsRef.current = [];
    setServiceFormError(null);
    setIsServiceModalOpen(true);
  };

  const openEditServiceModal = (svc: ServiceListing) => {
    setEditingService(svc);
    setSvcTitle(svc.title || '');
    setSvcDescription(svc.description || '');
    setSvcRepairCategory(((svc as any).repairCategory || svc.subcategory || 'general_maintenance') as MechanicRepairCategory);
    const vts = Array.isArray((svc as any).vehicleTypes) && (svc as any).vehicleTypes.length > 0
      ? (svc as any).vehicleTypes
      : (svc.suitableFor ? svc.suitableFor.split(',').map((s) => s.trim()).filter(Boolean) : ['car']);
    setSvcVehicleTypes(vts as MechanicVehicleType[]);
    setSvcPriceType(svc.priceType || 'fixed');
    setSvcBasePrice(svc.basePrice > 0 ? String(svc.basePrice) : '');
    setSvcDurationMins(svc.durationMinutes ? String(svc.durationMinutes) : '');
    setSvcDurationText(svc.estimatedDurationText || '');
    setSvcPartsNote((svc as any).partsMaterialsNote || '');
    setSvcBookingReqs((svc as any).bookingRequirements || svc.preparationNotes || '');
    setSvcPricingNotes(svc.pricingNotes || '');
    setSvcInstantBooking(Boolean(svc.instantBooking ?? svc.instant_booking));
    setSvcEmergency(Boolean(svc.emergencyService ?? svc.emergency_service));
    const fileId = svc.imagekitFileId || svc.imagekit_file_id || undefined;
    setSvcOriginalFileId(fileId || null);
    setSvcImage(
      svc.imageUrl
        ? {
            url: svc.imageUrl,
            fileId,
            filePath: svc.imagekitFilePath || svc.imagekit_file_path || undefined
          }
        : null
    );
    svcTempUploadsRef.current = [];
    setServiceFormError(null);
    setIsServiceModalOpen(true);
  };

  const closeServiceModal = async () => {
    await cleanupTempUploads(null);
    setIsServiceModalOpen(false);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!svcTitle.trim()) {
      setServiceFormError('Service name is required.');
      return;
    }
    const priceNum = svcPriceType === 'quote' ? 0 : Number(svcBasePrice || 0);
    if (svcPriceType !== 'quote' && (!Number.isFinite(priceNum) || priceNum <= 0)) {
      setServiceFormError('Enter a positive labor/service charge or choose Quote Required.');
      return;
    }

    setIsSavingService(true);
    setServiceFormError(null);

    const payload = {
      providerId,
      title: svcTitle.trim(),
      description: svcDescription.trim(),
      repairCategory: svcRepairCategory,
      vehicleTypes: svcVehicleTypes,
      priceType: svcPriceType,
      basePrice: priceNum,
      currency,
      durationMinutes: svcDurationMins ? Number(svcDurationMins) : null,
      estimatedDurationText: svcDurationText.trim() || null,
      partsMaterialsNote: svcPartsNote.trim() || null,
      bookingRequirements: svcBookingReqs.trim() || null,
      pricingNotes: svcPricingNotes.trim() || null,
      instantBooking: svcPriceType !== 'quote' && svcInstantBooking,
      emergencyService: svcEmergency,
      imageUrl: svcImage?.url || null,
      imagekitFileId: svcImage?.fileId || null,
      imagekitFilePath: svcImage?.filePath || null
    };

    const res = editingService
      ? await MechanicService.updateService(editingService.id, payload)
      : await MechanicService.createService(payload);

    setIsSavingService(false);
    if (!res.success || !res.service) {
      setServiceFormError(res.error || 'Could not save service listing.');
      return;
    }

    await cleanupTempUploads(res.service.imagekitFileId || res.service.imagekit_file_id || null);
    setIsServiceModalOpen(false);
    showToast('success', editingService ? 'Service offering updated.' : 'Service offering published.');
    void loadPortal({ silent: true });
  };

  const handleToggleServiceStatus = async (svc: ServiceListing, nextStatus: 'published' | 'paused' | 'archived') => {
    const res = await MechanicService.updateServiceStatus(svc.id, nextStatus, providerId);
    if (!res.success) {
      showToast('error', res.error || 'Unable to update listing status.');
      return;
    }
    showToast('success', `Listing "${svc.title}" marked as ${nextStatus}.`);
    void loadPortal({ silent: true });
  };

  const handleDeleteService = async (svc: ServiceListing) => {
    const res = await MechanicService.deleteService(svc.id, providerId);
    if (!res.success) {
      showToast('error', res.error || 'Unable to delete service listing.');
      return;
    }
    showToast('success', `Listing "${svc.title}" deleted.`);
    void loadPortal({ silent: true });
  };

  // -----------------------------------------------------------------------
  // Jobs / Bookings Handlers
  // -----------------------------------------------------------------------
  const openEditJobModal = (job: MechanicJobRecord) => {
    setEditingJob(job);
    setJobEditStatus(job.status);
    setJobEditNotes(job.providerNotes || '');
    setJobEditDiagnostics(job.diagnosticNotes || '');
    setJobEditDate(job.scheduledDate ? String(job.scheduledDate).slice(0, 10) : '');
    setJobEditTime(job.scheduledTime || '');
    setJobEditMake(job.vehicleMake || '');
    setJobEditModel(job.vehicleModel || '');
    setJobEditPlate(job.vehiclePlate || '');
    setJobEditOdometer(job.odometerKm != null ? String(job.odometerKm) : '');
  };

  const handleSaveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJob) return;
    setIsSavingJob(true);
    const res = await MechanicService.updateJob(editingJob.id, {
      providerId,
      status: jobEditStatus,
      providerNotes: jobEditNotes.trim(),
      diagnosticNotes: jobEditDiagnostics.trim(),
      scheduledDate: jobEditDate || null,
      scheduledTime: jobEditTime.trim() || null,
      vehicleMake: jobEditMake.trim() || null,
      vehicleModel: jobEditModel.trim() || null,
      vehiclePlate: jobEditPlate.trim() || null,
      odometerKm: jobEditOdometer !== '' ? Number(jobEditOdometer) : null
    });
    setIsSavingJob(false);
    if (!res.success) {
      showToast('error', res.error || 'Failed to update job.');
      return;
    }
    setEditingJob(null);
    showToast('success', 'Repair job updated.');
    void loadPortal({ silent: true });
  };

  const handleLoadJobIntoPos = (job: MechanicJobRecord) => {
    setPosBookingId(job.id);
    setPosCustomerName(job.customerName || '');
    setPosCustomerPhone(job.customerPhone || '');
    setPosCustomerConsent(Boolean(job.customerPhone));
    setPosVehicleMake(job.vehicleMake || '');
    setPosVehicleModel(job.vehicleModel || '');
    setPosVehicleYear(job.vehicleYear || '');
    setPosVehiclePlate(job.vehiclePlate || '');
    setPosOdometer(job.odometerKm != null ? String(job.odometerKm) : '');
    setPosNotes(job.diagnosticNotes || job.notes || '');
    setPosSaveError(null);
    setPosIdempotencyKey(createIdempotencyKey());

    const matchedSvc = portalData?.services?.find((s) => s.id === job.serviceId);
    const laborLine: PosDraftItem = {
      draftId: `draft_${Date.now()}`,
      lineType: 'labor',
      serviceListingId: matchedSvc?.id || job.serviceId || null,
      description: job.serviceTitle || matchedSvc?.title || 'Repair / Diagnostic Service',
      quantity: 1,
      unitPrice: matchedSvc && matchedSvc.basePrice > 0 ? matchedSvc.basePrice : Math.max(0, job.totalAmount || 0)
    };
    setPosItems([laborLine]);
    setActiveTab('pos');
  };

  // -----------------------------------------------------------------------
  // Repair POS Calculations & Submit (Preserves register on error!)
  // -----------------------------------------------------------------------
  const addServiceToPos = (svc: ServiceListing) => {
    setPosSaveError(null);
    setPosItems((prev) => [
      ...prev,
      {
        draftId: `svc_${svc.id}_${Date.now()}`,
        lineType: 'labor',
        serviceListingId: svc.id,
        description: svc.title,
        quantity: 1,
        unitPrice: svc.basePrice > 0 ? svc.basePrice : 0
      }
    ]);
  };

  const addPartToPos = (part: MechanicPart) => {
    setPosSaveError(null);
    setPosItems((prev) => {
      const existingIdx = prev.findIndex((p) => p.partId === part.id);
      if (existingIdx >= 0) {
        return prev.map((it, idx) => (idx === existingIdx ? { ...it, quantity: it.quantity + 1 } : it));
      }
      return [
        ...prev,
        {
          draftId: `part_${part.id}_${Date.now()}`,
          lineType: 'part',
          partId: part.id,
          description: part.name,
          quantity: 1,
          unitPrice: part.sellingPrice
        }
      ];
    });
  };

  const addCustomLineToPos = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLineDesc.trim()) return;
    const qty = Math.max(0.1, Number(customLineQty || 1) || 1);
    const price = Math.max(0, Number(customLinePrice || 0) || 0);
    setPosSaveError(null);
    setPosItems((prev) => [
      ...prev,
      {
        draftId: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        lineType: customLineType,
        description: customLineDesc.trim(),
        quantity: qty,
        unitPrice: price
      }
    ]);
    setCustomLineDesc('');
    setCustomLineQty('1');
    setCustomLinePrice('');
  };

  const posTotals = useMemo(() => {
    const laborTotal = posItems
      .filter((i) => i.lineType === 'labor')
      .reduce((s, i) => s + i.quantity * i.unitPrice, 0);
    const partsTotal = posItems
      .filter((i) => i.lineType === 'part')
      .reduce((s, i) => s + i.quantity * i.unitPrice, 0);
    const subtotal = laborTotal + partsTotal;
    const rawDisc = Math.max(0, Number(posDiscountValue || 0) || 0);
    const discountAmount = posDiscountType === 'percent'
      ? Math.min(subtotal, (subtotal * Math.min(100, rawDisc)) / 100)
      : Math.min(subtotal, rawDisc);
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const taxPct = Math.max(0, Math.min(100, Number(posTaxPercent || 0) || 0));
    const taxAmount = (taxableBase * taxPct) / 100;
    const finalTotal = taxableBase + taxAmount;
    const received = posAmountReceived !== '' && Number.isFinite(Number(posAmountReceived))
      ? Math.max(0, Number(posAmountReceived))
      : finalTotal;
    const changeDue = received > finalTotal ? received - finalTotal : 0;
    const balanceDue = received < finalTotal ? finalTotal - received : 0;
    return {
      laborTotal,
      partsTotal,
      subtotal,
      discountAmount,
      taxAmount,
      finalTotal,
      received,
      changeDue,
      balanceDue
    };
  }, [posItems, posDiscountType, posDiscountValue, posTaxPercent, posAmountReceived]);

  const resetPosRegister = () => {
    setPosItems([]);
    setPosBookingId(null);
    setPosCustomerName('');
    setPosCustomerPhone('');
    setPosCustomerConsent(false);
    setPosVehicleMake('');
    setPosVehicleModel('');
    setPosVehicleYear('');
    setPosVehiclePlate('');
    setPosOdometer('');
    setPosDiscountValue('0');
    setPosAmountReceived('');
    setPosNotes('');
    setPosSaveError(null);
    setPosIdempotencyKey(createIdempotencyKey());
  };

  const handleSubmitRepairBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (posItems.length === 0) {
      setPosSaveError('Add at least one labor charge or part before generating a repair bill.');
      return;
    }

    setIsSubmittingBill(true);
    setPosSaveError(null);

    const res = await MechanicService.createRepairBill({
      providerId,
      idempotencyKey: posIdempotencyKey,
      bookingId: posBookingId || undefined,
      markBookingCompleted: Boolean(posBookingId && posMarkJobCompleted),
      customerName: posCustomerName.trim() || 'Walk-in Customer',
      customerPhone: posCustomerPhone.trim() || null,
      customerConsent: Boolean(posCustomerConsent),
      vehicleType: posVehicleType || null,
      vehicleMake: posVehicleMake.trim() || null,
      vehicleModel: posVehicleModel.trim() || null,
      vehicleYear: posVehicleYear.trim() || null,
      vehiclePlate: posVehiclePlate.trim() || null,
      odometerKm: posOdometer !== '' ? Number(posOdometer) : null,
      discountType: posDiscountType,
      discountValue: Number(posDiscountValue || 0) || 0,
      taxPercent: Number(posTaxPercent || 0) || 0,
      paymentMethod: posPaymentMethod,
      amountReceived: posAmountReceived !== '' ? Number(posAmountReceived) : posTotals.finalTotal,
      currency,
      notes: posNotes.trim() || null,
      items: posItems.map((it) => ({
        lineType: it.lineType,
        serviceListingId: it.serviceListingId || null,
        partId: it.partId || null,
        description: it.description,
        quantity: it.quantity,
        unitPrice: it.unitPrice
      }))
    });

    setIsSubmittingBill(false);
    if (!res.success || !res.bill) {
      // CRITICAL: Preserve all items, inputs, and idempotencyKey so the mechanic can retry safely!
      setPosSaveError(res.error || 'Failed to save repair bill. Your items and inputs are preserved.');
      return;
    }

    setReceiptBill(res.bill);
    resetPosRegister();
    showToast(
      'success',
      res.duplicate
        ? `Recovered existing bill ${res.bill.billNumber} cleanly.`
        : `Repair bill ${res.bill.billNumber} saved.`
    );
    void loadPortal({ silent: true });
  };

  const handleSavePaymentTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTopupBill) return;
    const amt = Number(topupAmount || 0);
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast('error', 'Enter a positive payment amount.');
      return;
    }
    setIsSavingTopup(true);
    const res = await MechanicService.recordBillPayment(paymentTopupBill.id, amt, providerId);
    setIsSavingTopup(false);
    if (!res.success) {
      showToast('error', res.error || 'Failed to record payment.');
      return;
    }
    setPaymentTopupBill(null);
    setTopupAmount('');
    showToast('success', 'Payment recorded on repair bill.');
    void loadPortal({ silent: true });
  };

  const handleCopyReceiptSummary = async (bill: MechanicRepairBill) => {
    const vehicleStr = [bill.vehicleYear, bill.vehicleMake, bill.vehicleModel, bill.vehiclePlate].filter(Boolean).join(' ');
    const lines = [
      `${portalData?.provider?.businessName || portalData?.provider?.name || 'Workshop'} — Repair Bill ${bill.billNumber}`,
      `Date: ${new Date(bill.billedAt).toLocaleString()}`,
      `Customer: ${bill.customerName}${bill.customerPhone ? ` (${bill.customerPhone})` : ''}`,
      ...(vehicleStr ? [`Vehicle: ${vehicleStr}`] : []),
      '--- Items ---',
      ...bill.items.map((it) => `${it.lineType === 'labor' ? '[Labor]' : '[Part]'} ${it.description} x${it.quantity} @ ${formatCurrency(it.unitPrice, bill.currency)} = ${formatCurrency(it.lineTotal, bill.currency)}`),
      `Subtotal: ${formatCurrency(bill.subtotal, bill.currency)}`,
      ...(bill.discountAmount > 0 ? [`Discount: -${formatCurrency(bill.discountAmount, bill.currency)}`] : []),
      ...(bill.taxAmount > 0 ? [`Tax (${bill.taxPercent}%): ${formatCurrency(bill.taxAmount, bill.currency)}`] : []),
      `Total: ${formatCurrency(bill.totalAmount, bill.currency)}`,
      `Paid (${bill.paymentMethod.replace(/_/g, ' ')}): ${formatCurrency(bill.amountReceived, bill.currency)}`,
      ...(bill.balanceDue > 0 ? [`Balance Due: ${formatCurrency(bill.balanceDue, bill.currency)}`] : [])
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedReceipt(true);
      window.setTimeout(() => setCopiedReceipt(false), 2000);
    } catch {
      showToast('error', 'Clipboard copy unavailable in this browser.');
    }
  };

  // -----------------------------------------------------------------------
  // Expense Handlers
  // -----------------------------------------------------------------------
  const openCreateExpenseModal = () => {
    setEditingExpense(null);
    setExpDate(new Date().toISOString().slice(0, 10));
    setExpCategory('parts_purchase');
    setExpVendor('');
    setExpDescription('');
    setExpRef('');
    setExpAmount('');
    setExpNotes('');
    setExpenseFormError(null);
    setIsExpenseModalOpen(true);
  };

  const openEditExpenseModal = (exp: MechanicExpense) => {
    setEditingExpense(exp);
    setExpDate(exp.expenseDate.slice(0, 10));
    setExpCategory(exp.category);
    setExpVendor(exp.vendorName || '');
    setExpDescription(exp.description);
    setExpRef(exp.referenceNo || '');
    setExpAmount(String(exp.amount));
    setExpNotes(exp.notes || '');
    setExpenseFormError(null);
    setIsExpenseModalOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expDescription.trim()) {
      setExpenseFormError('Expense description is required.');
      return;
    }
    const amt = Number(expAmount || 0);
    if (!Number.isFinite(amt) || amt <= 0) {
      setExpenseFormError('Enter an expense amount greater than zero.');
      return;
    }
    setIsSavingExpense(true);
    setExpenseFormError(null);

    const payload = {
      providerId,
      expenseDate: expDate,
      category: expCategory,
      vendorName: expVendor.trim() || null,
      description: expDescription.trim(),
      referenceNo: expRef.trim() || null,
      amount: amt,
      currency,
      notes: expNotes.trim() || null
    };

    const res = editingExpense
      ? await MechanicService.updateExpense(editingExpense.id, payload)
      : await MechanicService.createExpense(payload);

    setIsSavingExpense(false);
    if (!res.success) {
      setExpenseFormError(res.error || 'Unable to save expense.');
      return;
    }
    setIsExpenseModalOpen(false);
    showToast('success', editingExpense ? 'Expense updated.' : 'Workshop expense recorded.');
    void loadPortal({ silent: true });
  };

  const handleDeleteExpense = async (exp: MechanicExpense) => {
    const res = await MechanicService.deleteExpense(exp.id, providerId);
    if (!res.success) {
      showToast('error', res.error || 'Unable to delete expense.');
      return;
    }
    showToast('success', 'Expense removed.');
    void loadPortal({ silent: true });
  };

  // -----------------------------------------------------------------------
  // Parts Inventory Handlers
  // -----------------------------------------------------------------------
  const openCreatePartModal = () => {
    setEditingPart(null);
    setPartName('');
    setPartSku('');
    setPartBrand('');
    setPartCategory('filters_lubricants');
    setPartUnit('piece');
    setPartUnitCost('0');
    setPartSellingPrice('0');
    setPartTrackStock(false);
    setPartStockQty('0');
    setPartLowStockThreshold('3');
    setPartNotes('');
    setPartFormError(null);
    setIsPartModalOpen(true);
  };

  const openEditPartModal = (part: MechanicPart) => {
    setEditingPart(part);
    setPartName(part.name);
    setPartSku(part.sku || '');
    setPartBrand(part.brand || '');
    setPartCategory(part.category || 'general_parts');
    setPartUnit(part.unit || 'piece');
    setPartUnitCost(String(part.unitCost ?? 0));
    setPartSellingPrice(String(part.sellingPrice ?? 0));
    setPartTrackStock(Boolean(part.trackStock));
    setPartStockQty(String(part.stockQuantity ?? 0));
    setPartLowStockThreshold(String(part.lowStockThreshold ?? 3));
    setPartNotes(part.notes || '');
    setPartFormError(null);
    setIsPartModalOpen(true);
  };

  const handleSavePart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partName.trim()) {
      setPartFormError('Part name is required.');
      return;
    }
    setIsSavingPart(true);
    setPartFormError(null);
    const payload = {
      providerId,
      name: partName.trim(),
      sku: partSku.trim() || null,
      brand: partBrand.trim() || null,
      category: partCategory.trim() || 'general_parts',
      unit: partUnit.trim() || 'piece',
      unitCost: Math.max(0, Number(partUnitCost || 0) || 0),
      sellingPrice: Math.max(0, Number(partSellingPrice || 0) || 0),
      currency,
      trackStock: partTrackStock,
      stockQuantity: Math.max(0, Math.round(Number(partStockQty || 0) || 0)),
      lowStockThreshold: Math.max(0, Math.round(Number(partLowStockThreshold || 3) || 0)),
      notes: partNotes.trim() || null
    };
    const res = editingPart
      ? await MechanicService.updatePart(editingPart.id, payload)
      : await MechanicService.createPart(payload);
    setIsSavingPart(false);
    if (!res.success) {
      setPartFormError(res.error || 'Unable to save part.');
      return;
    }
    setIsPartModalOpen(false);
    showToast('success', editingPart ? 'Part updated.' : 'Part added to catalog.');
    void loadPortal({ silent: true });
  };

  const handleDeletePart = async (part: MechanicPart) => {
    const res = await MechanicService.deletePart(part.id, providerId);
    if (!res.success) {
      showToast('error', res.error || 'Unable to archive part.');
      return;
    }
    showToast('success', `Part "${part.name}" archived.`);
    void loadPortal({ silent: true });
  };

  // -----------------------------------------------------------------------
  // Workshop Profile Settings Handler
  // -----------------------------------------------------------------------
  const handleSaveWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingWorkshop(true);
    const res = await MechanicService.updateProfile({
      providerId,
      businessName: wsBusinessName.trim(),
      contactPhone: wsPhone.trim(),
      whatsappNumber: wsWhatsapp.trim(),
      physicalAddress: wsAddress.trim(),
      city: wsCity.trim(),
      vehicleSpecialties: wsSpecialties.trim(),
      workshopBays: Math.max(1, Number(wsBays || 1) || 1),
      laborHourlyRate: wsHourlyRate !== '' ? Number(wsHourlyRate) : null,
      taxPercent: Math.max(0, Math.min(100, Number(wsTaxPercent || 0) || 0)),
      emergencySurcharge: wsEmergencySurcharge !== '' ? Number(wsEmergencySurcharge) : null,
      workingHours: wsWorkingHours.trim(),
      serviceRadiusKm: Math.max(1, Number(wsServiceRadius || 15) || 15),
      warrantyPolicy: wsWarrantyPolicy.trim(),
      mobileRoadsideAssistance: wsRoadside,
      diagnosticsSupported: wsDiagnostics,
      towingAvailable: wsTowing,
      acceptedVehicleTypes: wsAcceptedVehicles,
      description: wsDescription.trim(),
      nativeCurrency: currency
    });
    setIsSavingWorkshop(false);
    if (!res.success) {
      showToast('error', res.error || 'Unable to update workshop profile.');
      return;
    }
    showToast('success', 'Workshop profile and preferences saved.');
    void loadPortal({ silent: true });
  };

  // -----------------------------------------------------------------------
  // Derived Filtered Views
  // -----------------------------------------------------------------------
  const filteredServices = useMemo(() => {
    const list = portalData?.services || [];
    const q = serviceSearch.trim().toLowerCase();
    return list.filter((s) => {
      const state = s.isArchived ? 'archived' : s.isPublished !== false && s.isAvailable !== false ? 'published' : 'paused';
      if (serviceStatusFilter !== 'all' && state !== serviceStatusFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q) ||
        String((s as any).repairCategory || s.subcategory || '').toLowerCase().includes(q)
      );
    });
  }, [portalData?.services, serviceSearch, serviceStatusFilter]);

  const filteredJobs = useMemo(() => {
    const list = portalData?.jobs || [];
    const q = jobSearch.trim().toLowerCase();
    return list.filter((j) => {
      if (jobStatusFilter !== 'all' && j.status !== jobStatusFilter) return false;
      if (!q) return true;
      return (
        j.customerName.toLowerCase().includes(q) ||
        (j.serviceTitle || '').toLowerCase().includes(q) ||
        (j.vehiclePlate || '').toLowerCase().includes(q) ||
        (j.vehicleMake || '').toLowerCase().includes(q) ||
        (j.vehicleModel || '').toLowerCase().includes(q)
      );
    });
  }, [portalData?.jobs, jobSearch, jobStatusFilter]);

  const upcomingJobs = useMemo(() => {
    return (portalData?.jobs || [])
      .filter((j) => !['completed', 'cancelled'].includes(j.status))
      .slice(0, 6);
  }, [portalData?.jobs]);

  const filteredBills = useMemo(() => {
    const list = portalData?.bills || [];
    const q = billSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (b) =>
        b.billNumber.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        (b.vehiclePlate || '').toLowerCase().includes(q) ||
        (b.vehicleMake || '').toLowerCase().includes(q)
    );
  }, [portalData?.bills, billSearch]);

  const filteredExpenses = useMemo(() => {
    const list = portalData?.expenses || [];
    if (expenseCategoryFilter === 'all') return list;
    return list.filter((e) => e.category === expenseCategoryFilter);
  }, [portalData?.expenses, expenseCategoryFilter]);

  // -----------------------------------------------------------------------
  // Render Guard States (Loading / Error / Permission)
  // -----------------------------------------------------------------------
  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto py-20 px-4 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#F95C4B] mx-auto" />
        <p className="text-sm font-medium text-[#5C6355]">Loading Motor Mechanic workshop workspace...</p>
      </div>
    );
  }

  if (!portalData && loadError) {
    return (
      <div className="max-w-2xl mx-auto my-12 px-4">
        {isPermissionError ? (
          <div role="alert" className="findora-glass bg-red-500/10 rounded-3xl p-8 text-center space-y-4">
            <ShieldAlert className="w-9 h-9 text-red-600 mx-auto" />
            <h2 className="text-lg font-editorial font-bold text-[#31372B]">Workshop Access Restricted</h2>
            <p className="text-sm text-[#5C6355] leading-relaxed">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadPortal()}
              className="findora-btn-coral min-h-[44px] px-5 py-2.5 text-xs font-bold rounded-xl inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Verify Access &amp; Retry</span>
            </button>
          </div>
        ) : (
          <SectionLoadError
            title="Mechanic Dashboard Unavailable"
            message={loadError}
            onRetry={() => void loadPortal()}
            isRetrying={isRefreshing}
          />
        )}
      </div>
    );
  }

  const fin = portalData!.financialSummary;
  const metrics = portalData!.metrics;
  const sectionErrors = portalData?.sectionErrors || {};
  const workshopName = portalData?.provider?.businessName || portalData?.provider?.name || 'Motor Mechanic Workshop';

  const navTabs: Array<{ id: MechanicTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'services', label: 'Services', icon: <Wrench className="w-4 h-4" />, badge: metrics.activeListingsCount },
    { id: 'jobs', label: 'Jobs & Bookings', icon: <ClipboardList className="w-4 h-4" />, badge: metrics.activeJobsCount + metrics.pendingCount },
    { id: 'pos', label: 'Repair POS & Bills', icon: <Receipt className="w-4 h-4" /> },
    { id: 'expenses', label: 'Expenses & P&L', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'workshop', label: 'Parts & Workshop', icon: <Settings className="w-4 h-4" />, badge: metrics.lowStockPartsCount > 0 ? metrics.lowStockPartsCount : undefined }
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 text-[#31372B] space-y-5">
      {/* Feedback Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-2xl findora-glass-elevated text-xs font-semibold flex items-center gap-2.5 ${
            toast.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-950'
              : 'bg-red-500/15 text-red-950'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header Strip */}
      <header className="findora-glass rounded-3xl px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#C93B2B] font-semibold uppercase tracking-wider">
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>Motor Mechanic &amp; Vehicle Repair</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#31372B] truncate">{workshopName}</h1>
          <p className="text-xs text-[#5C6355] font-mono tabular-nums">
            {portalData?.provider?.city || 'Local Service Area'} · {portalData?.mechanicDetails?.workshopBays || 1} bay(s) · Currency {currency}
            {portalData?.mechanicDetails?.mobileRoadsideAssistance ? ' · Roadside Mobile' : ''}
            {portalData?.mechanicDetails?.diagnosticsSupported ? ' · OBD Diagnostics' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('pos')}
            className="findora-btn-coral min-h-[44px] px-4 py-2 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Receipt className="w-4 h-4" />
            <span>New Repair Bill</span>
          </button>
          <button
            type="button"
            onClick={() => void loadPortal({ silent: true })}
            disabled={isRefreshing}
            className="glass-btn-secondary min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#C93B2B] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Main Workspace: Sidebar on lg+, Horizontal Scroll Tabs on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <nav aria-label="Mechanic workspace navigation" className="lg:col-span-3 xl:col-span-2">
          <div className="findora-glass rounded-2xl p-2 flex lg:flex-col gap-1 overflow-x-auto">
            {navTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[44px] px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#31372B] text-[#FAF7EE] shadow-sm'
                      : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className={isActive ? 'text-[#FAF7EE]' : 'text-[#C93B2B]'}>{tab.icon}</span>
                    <span>{tab.label}</span>
                  </span>
                  {tab.badge != null && tab.badge > 0 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                        isActive ? 'bg-[#FAF7EE]/20 text-[#FAF7EE]' : 'bg-[#E8DEC8]/70 text-[#31372B]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <main className="lg:col-span-9 xl:col-span-10 space-y-5 min-w-0">
          {/* ============================================================== */}
          {/* TAB 1: OVERVIEW                                                 */}
          {/* ============================================================== */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* Selectable Date Range Controls */}
              <div className="findora-glass rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-editorial font-bold text-[#31372B] flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#C93B2B]" />
                    <span>Reporting Period</span>
                  </div>
                  <p className="text-xs text-[#5C6355] font-mono tabular-nums">
                    Showing recorded transactions from {fin.periodStart} to {fin.periodEnd}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'today', label: 'Today' },
                      { id: '7d', label: 'Last 7 Days' },
                      { id: '30d', label: 'Last 30 Days' },
                      { id: 'month', label: 'This Month' }
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectDatePreset(p.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        datePreset === p.id
                          ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                          : 'bg-[#FAF7EE]/60 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}

                  <form onSubmit={handleApplyCustomRange} className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="date"
                      aria-label="Period start date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="min-h-[38px] px-2.5 py-1 glass-input rounded-xl text-xs font-mono text-[#31372B]"
                    />
                    <span className="text-xs text-[#5C6355]">to</span>
                    <input
                      type="date"
                      aria-label="Period end date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="min-h-[38px] px-2.5 py-1 glass-input rounded-xl text-xs font-mono text-[#31372B]"
                    />
                    <button
                      type="submit"
                      className="findora-btn-obsidian min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      Apply
                    </button>
                  </form>
                </div>
              </div>

              {(sectionErrors.bills || sectionErrors.expenses || sectionErrors.jobs || sectionErrors.services) && (
                <SectionLoadError
                  compact
                  title="Some workshop sections could not be loaded"
                  message={sectionErrors.bills || sectionErrors.expenses || sectionErrors.jobs || sectionErrors.services}
                  onRetry={() => void loadPortal({ silent: true })}
                  isRetrying={isRefreshing}
                />
              )}

              {/* Primary KPI Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
                <div className="glass-surface rounded-2xl p-4 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                    Bookings &amp; Enquiries
                  </div>
                  <div className="text-2xl font-editorial font-bold font-mono tabular-nums text-[#31372B]">
                    {metrics.periodBookingsCount + metrics.periodEnquiriesCount}
                  </div>
                  <div className="text-xs text-[#5C6355] font-mono tabular-nums">
                    {metrics.periodBookingsCount} bookings · {metrics.periodEnquiriesCount} enquiries
                  </div>
                </div>

                <div className="glass-surface rounded-2xl p-4 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                    Completed Jobs
                  </div>
                  <div className="text-2xl font-editorial font-bold font-mono tabular-nums text-[#31372B]">
                    {metrics.periodCompletedJobsCount}
                  </div>
                  <div className="text-xs text-[#5C6355] font-mono tabular-nums">
                    {metrics.activeJobsCount} currently active in bays
                  </div>
                </div>

                <div className="glass-surface rounded-2xl p-4 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                    Gross Billed Revenue
                  </div>
                  <div className="text-xl font-editorial font-bold font-mono tabular-nums text-[#31372B] truncate" title={formatCurrency(fin.grossRevenue, currency)}>
                    {formatCurrency(fin.grossRevenue, currency)}
                  </div>
                  <div className="text-xs text-[#5C6355] font-mono tabular-nums">
                    {fin.billCount} repair bill(s) · Collected {formatCurrency(fin.cashCollected, currency)}
                  </div>
                </div>

                <div className="glass-surface rounded-2xl p-4 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                    Recorded Expenses
                  </div>
                  <div className="text-xl font-editorial font-bold font-mono tabular-nums text-[#31372B] truncate" title={formatCurrency(fin.recordedExpenses, currency)}>
                    {formatCurrency(fin.recordedExpenses, currency)}
                  </div>
                  <div className="text-xs text-[#5C6355] font-mono tabular-nums">
                    {fin.expenseCount} recorded entry/entries
                  </div>
                </div>

                <div className="glass-surface rounded-2xl p-4 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355] flex items-center justify-between">
                    <span>Net Profit / Loss</span>
                    {fin.netProfit >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5 text-red-600" />
                    )}
                  </div>
                  <div
                    className={`text-xl font-editorial font-bold font-mono tabular-nums truncate ${
                      fin.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                    title={formatCurrency(fin.netProfit, currency)}
                  >
                    {formatCurrency(fin.netProfit, currency)}
                  </div>
                  <div className="text-[11px] text-[#5C6355]">
                    Revenue minus recorded expenses only
                  </div>
                </div>
              </div>

              {/* Revenue vs Profit Transparency Note */}
              <div className="glass-surface rounded-2xl px-4 py-3 text-xs text-[#5C6355] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>
                  <strong className="text-[#31372B]">Period Accounting ({fin.periodStart} to {fin.periodEnd}):</strong>{' '}
                  Gross Revenue ({formatCurrency(fin.grossRevenue, currency)}) reflects invoiced labor &amp; parts before costs.
                  Net Profit ({formatCurrency(fin.netProfit, currency)}) deducts only genuine expenses recorded in your ledger.
                  {fin.outstandingReceivables > 0 && (
                    <span className="text-amber-700 font-semibold">
                      {' '}Outstanding unpaid balance: {formatCurrency(fin.outstandingReceivables, currency)}.
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('expenses')}
                  className="text-xs font-bold text-[#C93B2B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Record Expense / View P&amp;L →
                </button>
              </div>

              {/* Job Status Summary */}
              <section className="findora-glass rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-editorial font-bold text-[#31372B]">Job Status Summary</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('jobs')}
                    className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                  >
                    Manage All Jobs
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                  {[
                    { label: 'Pending / Quoted', count: metrics.pendingCount, status: 'pending' as MechanicJobStatus },
                    { label: 'Confirmed', count: metrics.confirmedCount, status: 'confirmed' as MechanicJobStatus },
                    { label: 'In Bay', count: metrics.inProgressCount, status: 'in_progress' as MechanicJobStatus },
                    { label: 'Awaiting Parts', count: metrics.awaitingPartsCount, status: 'awaiting_parts' as MechanicJobStatus },
                    { label: 'Ready for Pickup', count: metrics.readyForPickupCount, status: 'ready_for_pickup' as MechanicJobStatus },
                    { label: 'Completed (All)', count: metrics.completedCount, status: 'completed' as MechanicJobStatus }
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setJobStatusFilter(item.status);
                        setActiveTab('jobs');
                      }}
                      className="p-3 rounded-xl glass-surface hover:bg-[#E8DEC8]/45 text-left transition-colors cursor-pointer"
                    >
                      <div className="text-[11px] text-[#5C6355] font-medium">{item.label}</div>
                      <div className="text-lg font-editorial font-bold font-mono tabular-nums text-[#31372B] mt-0.5">{item.count}</div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Two-Column Overview Lists: Upcoming Appointments & Recent Repair Bills */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {/* Upcoming Appointments */}
                <section className="findora-glass rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between pb-1">
                    <h2 className="text-sm font-editorial font-bold text-[#31372B]">Upcoming &amp; Active Appointments</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('jobs')}
                      className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                    >
                      View Queue
                    </button>
                  </div>

                  {sectionErrors.jobs ? (
                    <SectionLoadError
                      compact
                      title="Jobs unavailable"
                      message={sectionErrors.jobs}
                      onRetry={() => void loadPortal({ silent: true })}
                    />
                  ) : upcomingJobs.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#5C6355]">
                      No active or upcoming repair bookings yet. Published services appear to local motorists automatically.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {upcomingJobs.map((job) => (
                        <div key={job.id} className="p-3 rounded-xl bg-[#FAF7EE]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs font-bold text-[#31372B] truncate">
                              {job.customerName} · {job.serviceTitle || 'Vehicle Service'}
                            </div>
                            <div className="text-[11px] text-[#5C6355] font-mono tabular-nums">
                              {[job.vehicleMake, job.vehicleModel, job.vehiclePlate].filter(Boolean).join(' ') || job.vehicleDetails || 'Vehicle details pending'}
                              {job.scheduledDate ? ` · ${String(job.scheduledDate).slice(0, 10)}` : ''}
                              {job.scheduledTime ? ` ${job.scheduledTime}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[11px] font-semibold text-[#C93B2B] capitalize">
                              {job.status.replace(/_/g, ' ')}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleLoadJobIntoPos(job)}
                              className="glass-btn-secondary min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Bill in POS
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Recent Repair Bills */}
                <section className="findora-glass rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between pb-1">
                    <h2 className="text-sm font-editorial font-bold text-[#31372B]">Recent Repair Bills ({fin.periodStart} – {fin.periodEnd})</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('pos')}
                      className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                    >
                      Open POS Register
                    </button>
                  </div>

                  {sectionErrors.bills ? (
                    <SectionLoadError
                      compact
                      title="Bills unavailable"
                      message={sectionErrors.bills}
                      onRetry={() => void loadPortal({ silent: true })}
                    />
                  ) : (portalData?.bills || []).length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#5C6355]">
                      No repair bills recorded in this date range yet. Create an itemized labor &amp; parts bill in Repair POS.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(portalData?.bills || []).slice(0, 6).map((bill) => (
                        <div key={bill.id} className="p-3 rounded-xl bg-[#FAF7EE]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs font-bold text-[#31372B] font-mono tabular-nums">
                              {bill.billNumber} · {bill.customerName}
                            </div>
                            <div className="text-[11px] text-[#5C6355] font-mono tabular-nums">
                              {[bill.vehicleMake, bill.vehicleModel, bill.vehiclePlate].filter(Boolean).join(' ') || 'Walk-in Vehicle'}
                              {' · '}
                              {bill.paymentStatus.toUpperCase()}
                              {' · '}
                              {new Date(bill.billedAt).toLocaleDateString()}
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="text-xs font-bold font-mono tabular-nums text-[#31372B]">
                              {formatCurrency(bill.totalAmount, bill.currency)}
                            </span>
                            <button
                              type="button"
                              onClick={() => setReceiptBill(bill)}
                              className="glass-btn-secondary min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Receipt
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: SERVICES & RATE CARD                                     */}
          {/* ============================================================== */}
          {activeTab === 'services' && (
            <div className="space-y-4">
              <div className="findora-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={serviceSearch}
                      onChange={(e) => setServiceSearch(e.target.value)}
                      placeholder="Search repair services..."
                      className="w-full min-h-[42px] pl-9 pr-3 py-2 glass-input rounded-xl text-xs"
                    />
                  </div>
                  {(['all', 'published', 'paused', 'archived'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setServiceStatusFilter(st)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        serviceStatusFilter === st
                          ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                          : 'bg-[#FAF7EE]/60 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={openCreateServiceModal}
                  className="findora-btn-coral min-h-[44px] px-4 py-2 text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Repair Service</span>
                </button>
              </div>

              {sectionErrors.services && (
                <SectionLoadError
                  compact
                  title="Service listings unavailable"
                  message={sectionErrors.services}
                  onRetry={() => void loadPortal({ silent: true })}
                />
              )}

              {filteredServices.length === 0 ? (
                <div className="findora-glass rounded-2xl p-10 text-center space-y-3">
                  <Wrench className="w-8 h-8 text-[#C93B2B] mx-auto opacity-60" />
                  <h3 className="text-sm font-editorial font-bold text-[#31372B]">No Mechanic Services Listed</h3>
                  <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                    Publish your workshop repair services, diagnostics, oil &amp; brake packages, or roadside recovery rates so local motorists can find and book your workshop.
                  </p>
                  <button
                    type="button"
                    onClick={openCreateServiceModal}
                    className="findora-btn-coral min-h-[44px] px-4 py-2 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create First Service</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredServices.map((svc) => {
                    const state = svc.isArchived
                      ? 'archived'
                      : svc.isPublished !== false && svc.isAvailable !== false
                        ? 'published'
                        : 'paused';
                    const vts: string[] = Array.isArray((svc as any).vehicleTypes) && (svc as any).vehicleTypes.length > 0
                      ? (svc as any).vehicleTypes
                      : (svc.suitableFor ? svc.suitableFor.split(',').map((x) => x.trim()).filter(Boolean) : []);

                    return (
                      <article
                        key={svc.id}
                        className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          {svc.imageUrl && (
                            <div className="aspect-16/9 bg-gradient-to-br from-[#FAF7EE] via-[#E8DEC8]/70 to-[#F95C4B]/15 overflow-hidden">
                              <img
                                src={svc.imageUrl}
                                alt={svc.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                          <div className="p-4 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-semibold text-[#C93B2B] uppercase tracking-wider truncate">
                                {formatRepairCat((svc as any).repairCategory || svc.subcategory)}
                              </span>
                              <span
                                className={`font-bold capitalize shrink-0 ${
                                  state === 'published'
                                    ? 'text-emerald-700'
                                    : state === 'paused'
                                      ? 'text-amber-700'
                                      : 'text-[#5C6355]'
                                }`}
                              >
                                {state}
                              </span>
                            </div>

                            <h3 className="text-sm font-editorial font-bold text-[#31372B] leading-snug">{svc.title}</h3>
                            {svc.description && (
                              <p className="text-xs text-[#5C6355] line-clamp-2">{svc.description}</p>
                            )}

                            <div className="pt-1 text-xs font-mono tabular-nums text-[#31372B]">
                              <span className="font-bold">
                                {svc.priceType === 'quote' || svc.basePrice <= 0
                                  ? 'Quote Required'
                                  : formatCurrency(svc.basePrice, svc.currency || currency)}
                              </span>
                              <span className="text-[#5C6355]">
                                {' · '}
                                {svc.priceType === 'hourly' ? 'Hourly' : svc.priceType === 'range' ? 'Estimate Range' : svc.priceType === 'quote' ? 'On Inspection' : 'Fixed Labor'}
                                {svc.durationMinutes ? ` · ${svc.durationMinutes} mins` : ''}
                              </span>
                            </div>

                            {vts.length > 0 && (
                              <div className="text-[11px] text-[#5C6355]">
                                Vehicles: {vts.map(formatVehicleType).join(' · ')}
                              </div>
                            )}
                            {(svc as any).partsMaterialsNote && (
                              <div className="text-[11px] text-[#5C6355]">
                                Parts/Materials: {(svc as any).partsMaterialsNote}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="px-4 py-3 bg-[#FAF7EE]/40 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditServiceModal(svc)}
                              className="glass-btn-secondary min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-[#C93B2B]" />
                              <span>Edit</span>
                            </button>

                            {state === 'published' ? (
                              <button
                                type="button"
                                onClick={() => void handleToggleServiceStatus(svc, 'paused')}
                                className="min-h-[36px] px-2.5 py-1 bg-amber-500/12 hover:bg-amber-500/20 rounded-xl text-xs font-semibold text-amber-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                              >
                                <PauseCircle className="w-3.5 h-3.5" />
                                <span>Pause</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleToggleServiceStatus(svc, 'published')}
                                className="min-h-[36px] px-2.5 py-1 bg-emerald-500/12 hover:bg-emerald-500/20 rounded-xl text-xs font-semibold text-emerald-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                              >
                                <PlayCircle className="w-3.5 h-3.5" />
                                <span>Publish</span>
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {state !== 'archived' && (
                              <button
                                type="button"
                                onClick={() => void handleToggleServiceStatus(svc, 'archived')}
                                title="Archive listing"
                                className="glass-btn-secondary min-h-[36px] px-2 py-1 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Archive className="w-3.5 h-3.5" />
                                <span>Archive</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteService(svc)}
                              title="Delete listing"
                              className="min-h-[36px] px-2 py-1 bg-red-500/10 hover:bg-red-500/20 rounded-xl text-xs font-semibold text-red-700 inline-flex items-center cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: JOBS & BOOKINGS                                          */}
          {/* ============================================================== */}
          {activeTab === 'jobs' && (
            <div className="space-y-4">
              <div className="findora-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={jobSearch}
                    onChange={(e) => setJobSearch(e.target.value)}
                    placeholder="Search customer, plate, vehicle make, or service..."
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 glass-input rounded-xl text-xs"
                  />
                </div>

                <select
                  aria-label="Filter repair jobs by status"
                  value={jobStatusFilter}
                  onChange={(e) => setJobStatusFilter(e.target.value as any)}
                  className="min-h-[42px] px-3 py-2 glass-input rounded-xl text-xs font-semibold"
                >
                  <option value="all">All Statuses</option>
                  {JOB_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {sectionErrors.jobs && (
                <SectionLoadError
                  compact
                  title="Jobs unavailable"
                  message={sectionErrors.jobs}
                  onRetry={() => void loadPortal({ silent: true })}
                />
              )}

              {filteredJobs.length === 0 ? (
                <div className="findora-glass rounded-2xl p-10 text-center space-y-2">
                  <Car className="w-8 h-8 text-[#C93B2B] mx-auto opacity-60" />
                  <h3 className="text-sm font-editorial font-bold text-[#31372B]">No Matching Bookings or Repair Jobs</h3>
                  <p className="text-xs text-[#5C6355]">
                    Customer booking requests and service enquiries will appear here with vehicle details and issue notes.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredJobs.map((job) => (
                    <div
                      key={job.id}
                      className="findora-glass rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-editorial font-bold text-[#31372B] text-sm">{job.customerName}</span>
                          {job.customerPhone && (
                            <span className="font-mono text-[#5C6355]">· {job.customerPhone}</span>
                          )}
                          <span className="text-[#C93B2B] font-semibold capitalize">
                            · {job.status.replace(/_/g, ' ')}
                          </span>
                        </div>

                        <div className="text-xs font-semibold text-[#31372B]">
                          {job.serviceTitle || 'General Repair / Inspection'}
                          {job.totalAmount > 0 && (
                            <span className="font-mono text-[#5C6355]"> · Est. {formatCurrency(job.totalAmount, job.currency)}</span>
                          )}
                        </div>

                        <div className="text-xs text-[#5C6355] font-mono tabular-nums">
                          Vehicle: {[job.vehicleYear, job.vehicleMake, job.vehicleModel, job.vehiclePlate].filter(Boolean).join(' ') || job.vehicleDetails || 'Not provided'}
                          {job.odometerKm != null ? ` · ${job.odometerKm.toLocaleString()} km` : ''}
                          {job.scheduledDate ? ` · Scheduled ${String(job.scheduledDate).slice(0, 10)}` : ''}
                          {job.scheduledTime ? ` ${job.scheduledTime}` : ''}
                        </div>

                        {job.notes && (
                          <p className="text-xs text-[#31372B] glass-surface rounded-xl px-3 py-2">
                            Customer issue: {job.notes}
                          </p>
                        )}
                        {job.diagnosticNotes && (
                          <p className="text-xs text-[#C93B2B] font-medium">
                            Diagnostics: {job.diagnosticNotes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditJobModal(job)}
                          className="glass-btn-secondary min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Update Status / Notes
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLoadJobIntoPos(job)}
                          className="findora-btn-coral min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>Bill in POS</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 4: REPAIR POS & BILLING                                     */}
          {/* ============================================================== */}
          {activeTab === 'pos' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Left Pane: Quick Pickers + Line Items */}
                <div className="xl:col-span-7 space-y-4">
                  {/* Labor Quick-Pick */}
                  <div className="findora-glass rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-editorial font-bold text-[#31372B]">1. Add Labor Services &amp; Parts</h2>
                      {posBookingId && (
                        <span className="text-[11px] font-mono text-[#C93B2B] font-semibold">
                          Linked Booking #{posBookingId.slice(0, 8)}
                        </span>
                      )}
                    </div>

                    {(portalData?.services || []).filter((s) => !s.isArchived && s.isPublished !== false).length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                          Your Repair Services (Tap to add labor)
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(portalData?.services || [])
                            .filter((s) => !s.isArchived && s.isPublished !== false)
                            .slice(0, 12)
                            .map((svc) => (
                              <button
                                key={svc.id}
                                type="button"
                                onClick={() => addServiceToPos(svc)}
                                className="glass-btn-secondary min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5 text-[#C93B2B]" />
                                <span>{svc.title}</span>
                                <span className="font-mono text-[#5C6355]">
                                  {svc.basePrice > 0 ? formatCurrency(svc.basePrice, svc.currency || currency) : 'Custom'}
                                </span>
                              </button>
                            ))}
                        </div>
                      </div>
                    )}

                    {(portalData?.parts || []).filter((p) => p.isActive && !p.isArchived).length > 0 && (
                      <div className="space-y-1.5 pt-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                          Parts &amp; Consumables Catalog
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(portalData?.parts || [])
                            .filter((p) => p.isActive && !p.isArchived)
                            .slice(0, 12)
                            .map((part) => {
                              const outOfStock = part.trackStock && part.stockQuantity <= 0;
                              return (
                                <button
                                  key={part.id}
                                  type="button"
                                  disabled={outOfStock}
                                  onClick={() => addPartToPos(part)}
                                  className="glass-btn-secondary min-h-[38px] px-3 py-1.5 disabled:opacity-45 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                                >
                                  <Package className="w-3.5 h-3.5 text-[#C93B2B]" />
                                  <span>{part.name}</span>
                                  <span className="font-mono text-[#5C6355]">
                                    {formatCurrency(part.sellingPrice, part.currency)}
                                    {part.trackStock ? ` (${part.stockQuantity} left)` : ''}
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {/* Custom Labor / Part Line Entry */}
                    <form onSubmit={addCustomLineToPos} className="pt-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Type</label>
                        <select
                          value={customLineType}
                          onChange={(e) => setCustomLineType(e.target.value as 'labor' | 'part')}
                          className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs font-semibold"
                        >
                          <option value="labor">Labor</option>
                          <option value="part">Part</option>
                        </select>
                      </div>
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Description</label>
                        <input
                          type="text"
                          value={customLineDesc}
                          onChange={(e) => setCustomLineDesc(e.target.value)}
                          placeholder="e.g. Brake pad replacement or 4L 10W-40 oil"
                          className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Qty</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0.1"
                          value={customLineQty}
                          onChange={(e) => setCustomLineQty(e.target.value)}
                          className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs font-mono"
                        />
                      </div>
                      <div className="sm:col-span-3 flex gap-1.5">
                        <div className="flex-1">
                          <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Unit Price</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={customLinePrice}
                            onChange={(e) => setCustomLinePrice(e.target.value)}
                            placeholder="0.00"
                            className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs font-mono"
                          />
                        </div>
                        <button
                          type="submit"
                          className="findora-btn-obsidian min-h-[40px] px-3 py-2 text-xs font-bold rounded-xl cursor-pointer shrink-0 self-end"
                        >
                          Add
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* Active Register Items Table */}
                  <div className="findora-glass rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-editorial font-bold text-[#31372B]">Active Bill Line Items ({posItems.length})</h3>
                      {posItems.length > 0 && (
                        <button
                          type="button"
                          onClick={resetPosRegister}
                          className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                        >
                          Clear Register
                        </button>
                      )}
                    </div>

                    {posItems.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[#5C6355]">
                        No items added yet. Select a service/part above or add a custom labor/part line.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {posItems.map((item) => (
                          <div
                            key={item.draftId}
                            className="p-3 glass-surface rounded-xl grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs"
                          >
                            <div className="sm:col-span-5 min-w-0">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#C93B2B] block">
                                {item.lineType === 'labor' ? 'Labor / Service' : 'Part / Material'}
                              </span>
                              <input
                                type="text"
                                value={item.description}
                                onChange={(e) =>
                                  setPosItems((prev) =>
                                    prev.map((x) => (x.draftId === item.draftId ? { ...x, description: e.target.value } : x))
                                  )
                                }
                                className="w-full mt-0.5 px-2 py-1 glass-input rounded-lg text-xs font-semibold"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <span className="text-[10px] text-[#5C6355] block">Qty</span>
                              <input
                                type="number"
                                step="0.5"
                                min="0.1"
                                value={item.quantity}
                                onChange={(e) => {
                                  const q = Math.max(0.1, Number(e.target.value || 1) || 1);
                                  setPosItems((prev) =>
                                    prev.map((x) => (x.draftId === item.draftId ? { ...x, quantity: q } : x))
                                  );
                                }}
                                className="w-full mt-0.5 px-2 py-1 glass-input rounded-lg text-xs font-mono"
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <span className="text-[10px] text-[#5C6355] block">Unit Price ({currency})</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={item.unitPrice}
                                onChange={(e) => {
                                  const p = Math.max(0, Number(e.target.value || 0) || 0);
                                  setPosItems((prev) =>
                                    prev.map((x) => (x.draftId === item.draftId ? { ...x, unitPrice: p } : x))
                                  );
                                }}
                                className="w-full mt-0.5 px-2 py-1 glass-input rounded-lg text-xs font-mono"
                              />
                            </div>

                            <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                              <span className="font-bold font-mono tabular-nums text-[#31372B]">
                                {formatCurrency(item.quantity * item.unitPrice, currency)}
                              </span>
                              <button
                                type="button"
                                aria-label={`Remove ${item.description}`}
                                onClick={() => setPosItems((prev) => prev.filter((x) => x.draftId !== item.draftId))}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer transition-colors"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Pane: Customer, Vehicle, Payment & Checkout */}
                <form onSubmit={handleSubmitRepairBill} className="xl:col-span-5 findora-glass rounded-2xl p-5 space-y-4">
                  <h2 className="text-sm font-editorial font-bold text-[#31372B]">2. Customer, Vehicle &amp; Settlement</h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Customer Name</label>
                      <input
                        type="text"
                        value={posCustomerName}
                        onChange={(e) => setPosCustomerName(e.target.value)}
                        placeholder="Walk-in Customer"
                        className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Phone (Optional)</label>
                      <input
                        type="text"
                        value={posCustomerPhone}
                        onChange={(e) => setPosCustomerPhone(e.target.value)}
                        placeholder="+94 77..."
                        className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs font-mono"
                      />
                    </div>
                  </div>

                  {posCustomerPhone.trim().length > 0 && (
                    <label className="flex items-start gap-2 text-[11px] text-[#5C6355] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={posCustomerConsent}
                        onChange={(e) => setPosCustomerConsent(e.target.checked)}
                        className="mt-0.5 accent-[#F95C4B]"
                      />
                      <span>Customer consented to storing contact phone on their workshop receipt &amp; service history.</span>
                    </label>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Vehicle Type</label>
                      <select
                        value={posVehicleType}
                        onChange={(e) => setPosVehicleType(e.target.value)}
                        className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs"
                      >
                        {VEHICLE_TYPE_OPTIONS.map((v) => (
                          <option key={v.value} value={v.value}>{v.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Make</label>
                      <input
                        type="text"
                        value={posVehicleMake}
                        onChange={(e) => setPosVehicleMake(e.target.value)}
                        placeholder="Toyota"
                        className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Model</label>
                      <input
                        type="text"
                        value={posVehicleModel}
                        onChange={(e) => setPosVehicleModel(e.target.value)}
                        placeholder="Axio"
                        className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Plate / Reg</label>
                      <input
                        type="text"
                        value={posVehiclePlate}
                        onChange={(e) => setPosVehiclePlate(e.target.value)}
                        placeholder="CAB-1234"
                        className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Year</label>
                      <input
                        type="text"
                        value={posVehicleYear}
                        onChange={(e) => setPosVehicleYear(e.target.value)}
                        placeholder="2018"
                        className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Odometer (km)</label>
                      <input
                        type="number"
                        min="0"
                        value={posOdometer}
                        onChange={(e) => setPosOdometer(e.target.value)}
                        placeholder="84500"
                        className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs font-mono"
                      />
                    </div>
                  </div>

                  {/* Discount & Tax */}
                  <div className="grid grid-cols-3 gap-2.5 text-xs pt-2">
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Discount Mode</label>
                      <select
                        value={posDiscountType}
                        onChange={(e) => setPosDiscountType(e.target.value as 'fixed' | 'percent')}
                        className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs"
                      >
                        <option value="fixed">Fixed ({currency})</option>
                        <option value="percent">Percent (%)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Discount</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={posDiscountValue}
                        onChange={(e) => setPosDiscountValue(e.target.value)}
                        className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Tax (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={posTaxPercent}
                        onChange={(e) => setPosTaxPercent(e.target.value)}
                        className="w-full min-h-[40px] px-2.5 py-2 glass-input rounded-xl text-xs font-mono"
                      />
                    </div>
                  </div>

                  {/* Payment Method & Amount */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Payment Method</label>
                      <select
                        value={posPaymentMethod}
                        onChange={(e) => setPosPaymentMethod(e.target.value as MechanicPaymentMethod)}
                        className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs"
                      >
                        {PAYMENT_METHOD_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Amount Received ({currency})</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={posAmountReceived}
                        onChange={(e) => setPosAmountReceived(e.target.value)}
                        placeholder={posTotals.finalTotal.toFixed(2)}
                        className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#31372B] mb-1">Work / Warranty Notes</label>
                    <input
                      type="text"
                      value={posNotes}
                      onChange={(e) => setPosNotes(e.target.value)}
                      placeholder="Optional inspection notes or warranty terms"
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs"
                    />
                  </div>

                  {posBookingId && (
                    <label className="flex items-center gap-2 text-xs text-[#31372B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={posMarkJobCompleted}
                        onChange={(e) => setPosMarkJobCompleted(e.target.checked)}
                        className="accent-[#F95C4B]"
                      />
                      <span>Mark linked booking #{posBookingId.slice(0, 8)} as completed</span>
                    </label>
                  )}

                  {/* Totals Summary */}
                  <div className="p-3.5 glass-surface rounded-xl space-y-1.5 text-xs font-mono tabular-nums">
                    <div className="flex justify-between text-[#5C6355]">
                      <span>Labor Subtotal</span>
                      <span>{formatCurrency(posTotals.laborTotal, currency)}</span>
                    </div>
                    <div className="flex justify-between text-[#5C6355]">
                      <span>Parts Subtotal</span>
                      <span>{formatCurrency(posTotals.partsTotal, currency)}</span>
                    </div>
                    {posTotals.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Discount</span>
                        <span>-{formatCurrency(posTotals.discountAmount, currency)}</span>
                      </div>
                    )}
                    {posTotals.taxAmount > 0 && (
                      <div className="flex justify-between text-[#5C6355]">
                        <span>Tax ({posTaxPercent}%)</span>
                        <span>{formatCurrency(posTotals.taxAmount, currency)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-bold text-[#31372B] pt-1.5">
                      <span>Final Total</span>
                      <span>{formatCurrency(posTotals.finalTotal, currency)}</span>
                    </div>
                    {posTotals.changeDue > 0 && (
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Change Due</span>
                        <span>{formatCurrency(posTotals.changeDue, currency)}</span>
                      </div>
                    )}
                    {posTotals.balanceDue > 0 && (
                      <div className="flex justify-between text-amber-700 font-semibold">
                        <span>Balance Due</span>
                        <span>{formatCurrency(posTotals.balanceDue, currency)}</span>
                      </div>
                    )}
                  </div>

                  {posSaveError && (
                    <div role="alert" className="p-3 bg-red-500/10 rounded-xl text-xs text-red-800 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{posSaveError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmittingBill || posItems.length === 0}
                    className="findora-btn-coral w-full min-h-[46px] py-3 disabled:opacity-50 text-xs font-bold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSubmittingBill && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{isSubmittingBill ? 'Generating Repair Bill...' : 'Complete & Issue Repair Bill'}</span>
                  </button>
                </form>
              </div>

              {/* Bills History Table */}
              <section className="findora-glass rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-sm font-editorial font-bold text-[#31372B]">
                    Repair Bills ({fin.periodStart} – {fin.periodEnd})
                  </h3>
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={billSearch}
                      onChange={(e) => setBillSearch(e.target.value)}
                      placeholder="Search bill #, customer, plate..."
                      className="w-full min-h-[38px] pl-9 pr-3 py-1.5 glass-input rounded-xl text-xs"
                    />
                  </div>
                </div>

                {filteredBills.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#5C6355]">
                    No repair bills found for this period.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF7EE]/65 backdrop-blur-md text-[11px] uppercase tracking-wider text-[#5C6355]">
                        <tr>
                          <th className="py-2.5 pl-3 pr-3">Bill #</th>
                          <th className="py-2.5 pr-3">Customer &amp; Vehicle</th>
                          <th className="py-2.5 pr-3 text-right">Labor</th>
                          <th className="py-2.5 pr-3 text-right">Parts</th>
                          <th className="py-2.5 pr-3 text-right">Total</th>
                          <th className="py-2.5 pr-3">Status</th>
                          <th className="py-2.5 pr-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredBills.map((bill) => (
                          <tr key={bill.id} className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/55 transition-colors">
                            <td className="py-3 pl-3 pr-3 font-mono font-bold text-[#31372B] whitespace-nowrap">
                              {bill.billNumber}
                              <div className="text-[11px] font-normal text-[#5C6355]">
                                {new Date(bill.billedAt).toLocaleDateString()}
                              </div>
                            </td>
                            <td className="py-3 pr-3">
                              <div className="font-semibold text-[#31372B]">{bill.customerName}</div>
                              <div className="text-[11px] text-[#5C6355] font-mono">
                                {[bill.vehicleMake, bill.vehicleModel, bill.vehiclePlate].filter(Boolean).join(' ') || 'Walk-in'}
                              </div>
                            </td>
                            <td className="py-3 pr-3 text-right font-mono tabular-nums text-[#31372B]">
                              {formatCurrency(bill.laborTotal, bill.currency)}
                            </td>
                            <td className="py-3 pr-3 text-right font-mono tabular-nums text-[#31372B]">
                              {formatCurrency(bill.partsTotal, bill.currency)}
                            </td>
                            <td className="py-3 pr-3 text-right font-mono tabular-nums font-bold text-[#31372B]">
                              {formatCurrency(bill.totalAmount, bill.currency)}
                            </td>
                            <td className="py-3 pr-3">
                              <span
                                className={`font-bold capitalize ${
                                  bill.paymentStatus === 'paid'
                                    ? 'text-emerald-700'
                                    : bill.paymentStatus === 'partial'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                                }`}
                              >
                                {bill.paymentStatus}
                              </span>
                              {bill.balanceDue > 0 && (
                                <div className="text-[11px] font-mono text-amber-700">
                                  Due {formatCurrency(bill.balanceDue, bill.currency)}
                                </div>
                              )}
                            </td>
                            <td className="py-3 pr-3 text-right whitespace-nowrap space-x-1.5">
                              {bill.balanceDue > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPaymentTopupBill(bill);
                                    setTopupAmount(String(bill.balanceDue));
                                  }}
                                  className="min-h-[32px] px-2.5 py-1 bg-amber-500/12 hover:bg-amber-500/20 text-amber-900 rounded-xl text-[11px] font-semibold cursor-pointer transition-colors"
                                >
                                  Collect Balance
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setReceiptBill(bill)}
                                className="glass-btn-secondary min-h-[32px] px-2.5 py-1 rounded-xl text-[11px] font-semibold cursor-pointer"
                              >
                                Receipt
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 5: EXPENSES & FINANCIALS (P&L)                              */}
          {/* ============================================================== */}
          {activeTab === 'expenses' && (
            <div className="space-y-5">
              {/* P&L Calculation Period Statement */}
              <div className="findora-glass rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
                  <div>
                    <h2 className="text-base font-editorial font-bold text-[#31372B]">Workshop Profit &amp; Loss Statement</h2>
                    <p className="text-xs text-[#5C6355] font-mono tabular-nums">
                      Calculation period: {fin.periodStart} to {fin.periodEnd} · Based strictly on recorded repair bills &amp; recorded expenses
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openCreateExpenseModal}
                    className="findora-btn-coral min-h-[42px] px-4 py-2 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Record Expense</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs font-mono tabular-nums">
                  <div className="p-4 glass-surface rounded-2xl space-y-1">
                    <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#5C6355] block">
                      Gross Billed Revenue
                    </span>
                    <span className="text-lg font-editorial font-bold text-[#31372B] block">
                      {formatCurrency(fin.grossRevenue, currency)}
                    </span>
                    <span className="font-sans text-[11px] text-[#5C6355] block">
                      Labor {formatCurrency(fin.laborRevenue, currency)} · Parts {formatCurrency(fin.partsRevenue, currency)}
                    </span>
                  </div>

                  <div className="p-4 glass-surface rounded-2xl space-y-1">
                    <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#5C6355] block">
                      Cash / Payments Collected
                    </span>
                    <span className="text-lg font-editorial font-bold text-[#31372B] block">
                      {formatCurrency(fin.cashCollected, currency)}
                    </span>
                    <span className="font-sans text-[11px] text-[#5C6355] block">
                      Outstanding receivables: {formatCurrency(fin.outstandingReceivables, currency)}
                    </span>
                  </div>

                  <div className="p-4 glass-surface rounded-2xl space-y-1">
                    <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#5C6355] block">
                      Recorded Business Expenses
                    </span>
                    <span className="text-lg font-editorial font-bold text-[#31372B] block">
                      {formatCurrency(fin.recordedExpenses, currency)}
                    </span>
                    <span className="font-sans text-[11px] text-[#5C6355] block">
                      {fin.expenseCount} expense entry/entries logged
                    </span>
                  </div>

                  <div className="p-4 glass-surface rounded-2xl space-y-1">
                    <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#5C6355] block">
                      Net Operating Profit / Loss
                    </span>
                    <span className={`text-lg font-editorial font-bold block ${fin.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                      {formatCurrency(fin.netProfit, currency)}
                    </span>
                    <span className="font-sans text-[11px] text-[#5C6355] block">
                      Cash Net Position: {formatCurrency(fin.cashNetPosition, currency)}
                    </span>
                  </div>
                </div>

                {fin.expensesByCategory.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <div className="text-xs font-bold text-[#31372B]">Expense Breakdown by Category</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                      {fin.expensesByCategory.map((cat) => (
                        <div key={cat.category} className="p-3 glass-surface rounded-xl flex items-center justify-between">
                          <span className="font-medium text-[#31372B]">{formatExpenseCat(cat.category)} ({cat.count})</span>
                          <span className="font-mono tabular-nums font-bold text-[#31372B]">{formatCurrency(cat.total, currency)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Expense Ledger */}
              <div className="findora-glass rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-sm font-editorial font-bold text-[#31372B]">Recorded Expenses Ledger</h3>
                  <select
                    aria-label="Filter expenses by category"
                    value={expenseCategoryFilter}
                    onChange={(e) => setExpenseCategoryFilter(e.target.value as any)}
                    className="min-h-[38px] px-3 py-1.5 glass-input rounded-xl text-xs font-semibold"
                  >
                    <option value="all">All Categories</option>
                    {EXPENSE_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                {sectionErrors.expenses && (
                  <SectionLoadError
                    compact
                    title="Expenses unavailable"
                    message={sectionErrors.expenses}
                    onRetry={() => void loadPortal({ silent: true })}
                  />
                )}

                {filteredExpenses.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#5C6355]">
                    No expenses recorded for {fin.periodStart} to {fin.periodEnd}. Record parts invoices, consumables, rent, utilities, or subcontract costs so profit &amp; loss stays accurate.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF7EE]/65 backdrop-blur-md text-[11px] uppercase tracking-wider text-[#5C6355]">
                        <tr>
                          <th className="py-2.5 pl-3 pr-3">Date</th>
                          <th className="py-2.5 pr-3">Category</th>
                          <th className="py-2.5 pr-3">Description &amp; Vendor</th>
                          <th className="py-2.5 pr-3 text-right">Amount</th>
                          <th className="py-2.5 pr-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredExpenses.map((exp) => (
                          <tr key={exp.id} className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/55 transition-colors">
                            <td className="py-3 pl-3 pr-3 font-mono tabular-nums whitespace-nowrap text-[#31372B]">{exp.expenseDate}</td>
                            <td className="py-3 pr-3 text-[#C93B2B] font-semibold">{formatExpenseCat(exp.category)}</td>
                            <td className="py-3 pr-3">
                              <div className="font-semibold text-[#31372B]">{exp.description}</div>
                              {(exp.vendorName || exp.referenceNo) && (
                                <div className="text-[11px] text-[#5C6355] font-mono">
                                  {[exp.vendorName, exp.referenceNo ? `Ref: ${exp.referenceNo}` : null].filter(Boolean).join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="py-3 pr-3 text-right font-mono tabular-nums font-bold text-[#31372B] whitespace-nowrap">
                              {formatCurrency(exp.amount, exp.currency)}
                            </td>
                            <td className="py-3 pr-3 text-right whitespace-nowrap space-x-1.5">
                              <button
                                type="button"
                                onClick={() => openEditExpenseModal(exp)}
                                className="glass-btn-secondary min-h-[32px] px-2.5 py-1 rounded-xl text-[11px] font-semibold cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteExpense(exp)}
                                className="min-h-[32px] px-2.5 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-700 rounded-xl text-[11px] font-semibold cursor-pointer transition-colors"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 6: PARTS INVENTORY & WORKSHOP SETTINGS                      */}
          {/* ============================================================== */}
          {activeTab === 'workshop' && (
            <div className="space-y-6">
              {/* Parts & Consumables Catalog */}
              <section className="findora-glass rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
                  <div>
                    <h2 className="text-sm font-editorial font-bold text-[#31372B]">Parts &amp; Workshop Materials Catalog</h2>
                    <p className="text-xs text-[#5C6355]">
                      Add parts you bill in Repair POS. Enable stock tracking only on items whose inventory count you want decremented on billing.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openCreatePartModal}
                    className="findora-btn-coral min-h-[42px] px-4 py-2 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Part / Material</span>
                  </button>
                </div>

                {sectionErrors.parts && (
                  <SectionLoadError
                    compact
                    title="Parts catalog unavailable"
                    message={sectionErrors.parts}
                    onRetry={() => void loadPortal({ silent: true })}
                  />
                )}

                {(portalData?.parts || []).length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#5C6355]">
                    No parts saved yet. You can still enter custom part lines directly in Repair POS, or save common parts here for 1-tap billing.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF7EE]/65 backdrop-blur-md text-[11px] uppercase tracking-wider text-[#5C6355]">
                        <tr>
                          <th className="py-2.5 pl-3 pr-3">Part / SKU</th>
                          <th className="py-2.5 pr-3 text-right">Cost</th>
                          <th className="py-2.5 pr-3 text-right">Selling Price</th>
                          <th className="py-2.5 pr-3">Stock</th>
                          <th className="py-2.5 pr-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(portalData?.parts || []).map((part) => {
                          const low = part.trackStock && part.stockQuantity <= part.lowStockThreshold;
                          return (
                            <tr key={part.id} className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/55 transition-colors">
                              <td className="py-3 pl-3 pr-3">
                                <div className="font-semibold text-[#31372B]">{part.name}</div>
                                <div className="text-[11px] text-[#5C6355] font-mono">
                                  {[part.sku ? `SKU: ${part.sku}` : null, part.brand, part.unit].filter(Boolean).join(' · ')}
                                </div>
                              </td>
                              <td className="py-3 pr-3 text-right font-mono tabular-nums text-[#5C6355]">
                                {formatCurrency(part.unitCost, part.currency)}
                              </td>
                              <td className="py-3 pr-3 text-right font-mono tabular-nums font-bold text-[#31372B]">
                                {formatCurrency(part.sellingPrice, part.currency)}
                              </td>
                              <td className="py-3 pr-3 font-mono tabular-nums">
                                {part.trackStock ? (
                                  <span className={low ? 'text-amber-700 font-bold' : 'text-[#31372B]'}>
                                    {part.stockQuantity} {part.unit}
                                    {low ? ' (Low)' : ''}
                                  </span>
                                ) : (
                                  <span className="text-[#5C6355] font-sans">Untracked</span>
                                )}
                              </td>
                              <td className="py-3 pr-3 text-right whitespace-nowrap space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditPartModal(part)}
                                  className="glass-btn-secondary min-h-[32px] px-2.5 py-1 rounded-xl text-[11px] font-semibold cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeletePart(part)}
                                  className="min-h-[32px] px-2.5 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-700 rounded-xl text-[11px] font-semibold cursor-pointer transition-colors"
                                >
                                  Archive
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Workshop Details Form */}
              <form onSubmit={handleSaveWorkshop} className="findora-glass rounded-2xl p-5 space-y-4">
                <div className="pb-2">
                  <h2 className="text-sm font-editorial font-bold text-[#31372B]">Workshop Profile &amp; Operating Capabilities</h2>
                  <p className="text-xs text-[#5C6355]">
                    These details appear on your public service listings and pre-fill Repair POS defaults.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Workshop / Garage Name</label>
                    <input
                      type="text"
                      value={wsBusinessName}
                      onChange={(e) => setWsBusinessName(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Contact Phone</label>
                    <input
                      type="text"
                      value={wsPhone}
                      onChange={(e) => setWsPhone(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">WhatsApp Number</label>
                    <input
                      type="text"
                      value={wsWhatsapp}
                      onChange={(e) => setWsWhatsapp(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[#31372B] mb-1">Workshop Address</label>
                    <input
                      type="text"
                      value={wsAddress}
                      onChange={(e) => setWsAddress(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">City</label>
                    <input
                      type="text"
                      value={wsCity}
                      onChange={(e) => setWsCity(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Vehicle Specialties</label>
                    <input
                      type="text"
                      value={wsSpecialties}
                      onChange={(e) => setWsSpecialties(e.target.value)}
                      placeholder="e.g. Japanese Hybrids, European Diagnostics, Diesel"
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Operating Hours</label>
                    <input
                      type="text"
                      value={wsWorkingHours}
                      onChange={(e) => setWsWorkingHours(e.target.value)}
                      placeholder="Mon–Sat 08:00 – 18:00"
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Workshop Bays</label>
                    <input
                      type="number"
                      min="1"
                      value={wsBays}
                      onChange={(e) => setWsBays(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Standard Hourly Labor Rate ({currency})</label>
                    <input
                      type="number"
                      min="0"
                      value={wsHourlyRate}
                      onChange={(e) => setWsHourlyRate(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Default POS Tax (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={wsTaxPercent}
                      onChange={(e) => setWsTaxPercent(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Emergency Callout Surcharge ({currency})</label>
                    <input
                      type="number"
                      min="0"
                      value={wsEmergencySurcharge}
                      onChange={(e) => setWsEmergencySurcharge(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Coverage Radius (km)</label>
                    <input
                      type="number"
                      min="1"
                      value={wsServiceRadius}
                      onChange={(e) => setWsServiceRadius(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[#31372B] mb-1">Repair Warranty Policy</label>
                    <input
                      type="text"
                      value={wsWarrantyPolicy}
                      onChange={(e) => setWsWarrantyPolicy(e.target.value)}
                      placeholder="e.g. 30-day workmanship guarantee on mechanical repairs"
                      className="w-full min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <span className="font-semibold text-[#31372B] block">Accepted Vehicle Types</span>
                  <div className="flex flex-wrap gap-2">
                    {VEHICLE_TYPE_OPTIONS.map((vt) => {
                      const active = wsAcceptedVehicles.includes(vt.value);
                      return (
                        <button
                          key={vt.value}
                          type="button"
                          onClick={() =>
                            setWsAcceptedVehicles((prev) =>
                              prev.includes(vt.value) ? prev.filter((x) => x !== vt.value) : [...prev, vt.value]
                            )
                          }
                          className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                            active
                              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                              : 'bg-[#FAF7EE]/60 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                          }`}
                        >
                          {vt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={wsRoadside} onChange={(e) => setWsRoadside(e.target.checked)} className="accent-[#F95C4B]" />
                    <span>Mobile Roadside Assistance</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={wsDiagnostics} onChange={(e) => setWsDiagnostics(e.target.checked)} className="accent-[#F95C4B]" />
                    <span>Computer / OBD Diagnostics</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={wsTowing} onChange={(e) => setWsTowing(e.target.checked)} className="accent-[#F95C4B]" />
                    <span>Breakdown Towing Available</span>
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#31372B] mb-1">Workshop Overview Description</label>
                  <textarea
                    rows={3}
                    value={wsDescription}
                    onChange={(e) => setWsDescription(e.target.value)}
                    className="w-full px-3 py-2 glass-input rounded-xl text-xs"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingWorkshop}
                    className="findora-btn-coral min-h-[44px] px-5 py-2.5 disabled:opacity-50 text-xs font-bold rounded-xl inline-flex items-center gap-2 cursor-pointer"
                  >
                    {isSavingWorkshop && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Save Workshop Settings</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* ================================================================== */}
      {/* MODAL: CREATE / EDIT MECHANIC SERVICE                               */}
      {/* ================================================================== */}
      {isServiceModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="sticky top-0 bg-[#FAF7EE]/85 backdrop-blur-xl z-10 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 pt-5 sm:pt-6 pb-3.5 flex items-center justify-between rounded-t-3xl">
              <h2 className="font-editorial text-lg font-bold text-[#31372B]">
                {editingService ? 'Edit Repair Service' : 'Create Repair Service Offering'}
              </h2>
              <button
                type="button"
                onClick={() => void closeServiceModal()}
                className="p-2 hover:bg-[#E8DEC8]/45 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-4 h-4 text-[#5C6355]" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#31372B] mb-1">
                    Service Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={svcTitle}
                    onChange={(e) => setSvcTitle(e.target.value)}
                    placeholder="e.g. Full Synthetic Oil & Filter Service, Hybrid Battery Health Check"
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Repair Category</label>
                  <select
                    value={svcRepairCategory}
                    onChange={(e) => setSvcRepairCategory(e.target.value as MechanicRepairCategory)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                  >
                    {REPAIR_CATEGORY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Pricing Method</label>
                  <select
                    value={svcPriceType}
                    onChange={(e) => setSvcPriceType(e.target.value as ServicePriceType)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                  >
                    <option value="fixed">Fixed Labor / Package Rate</option>
                    <option value="hourly">Hourly Labor Rate</option>
                    <option value="range">Starting From / Price Estimate</option>
                    <option value="quote">Quote After Inspection</option>
                  </select>
                </div>

                {svcPriceType !== 'quote' && (
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">
                      Labor / Service Charge ({currency}) <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      value={svcBasePrice}
                      onChange={(e) => setSvcBasePrice(e.target.value)}
                      placeholder="4500"
                      className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono tabular-nums"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Estimated Duration (minutes)</label>
                  <input
                    type="number"
                    min="5"
                    value={svcDurationMins}
                    onChange={(e) => setSvcDurationMins(e.target.value)}
                    placeholder="60"
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <span className="block font-semibold text-[#31372B] mb-1.5">Supported Vehicle Types</span>
                <div className="flex flex-wrap gap-1.5">
                  {VEHICLE_TYPE_OPTIONS.map((vt) => {
                    const active = svcVehicleTypes.includes(vt.value);
                    return (
                      <button
                        key={vt.value}
                        type="button"
                        onClick={() =>
                          setSvcVehicleTypes((prev) =>
                            prev.includes(vt.value) ? prev.filter((x) => x !== vt.value) : [...prev, vt.value]
                          )
                        }
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                            : 'bg-[#FAF7EE]/60 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                        }`}
                      >
                        {vt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Service Description</label>
                <textarea
                  rows={3}
                  value={svcDescription}
                  onChange={(e) => setSvcDescription(e.target.value)}
                  placeholder="Describe inspections, checks, and workshop scope included..."
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Parts / Materials Included (Optional)</label>
                  <input
                    type="text"
                    value={svcPartsNote}
                    onChange={(e) => setSvcPartsNote(e.target.value)}
                    placeholder="e.g. Genuine oil filter + drain washer included; engine oil billed by grade"
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Booking Requirements (Optional)</label>
                  <input
                    type="text"
                    value={svcBookingReqs}
                    onChange={(e) => setSvcBookingReqs(e.target.value)}
                    placeholder="e.g. Please provide vehicle make, year & fault warning lights"
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-[#31372B]">
                {svcPriceType !== 'quote' && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={svcInstantBooking}
                      onChange={(e) => setSvcInstantBooking(e.target.checked)}
                      className="accent-[#F95C4B]"
                    />
                    <span>Allow Direct Slot Booking</span>
                  </label>
                )}
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={svcEmergency}
                    onChange={(e) => setSvcEmergency(e.target.checked)}
                    className="accent-[#F95C4B]"
                  />
                  <span>Emergency / Roadside Dispatch Eligible</span>
                </label>
              </div>

              <ServiceImageUpload
                uploadType="mechanic_service"
                providerId={providerId}
                value={svcImage}
                label="Service Photo (Optional)"
                onUploadComplete={(asset) => {
                  if (asset.fileId) {
                    svcTempUploadsRef.current.push(asset.fileId);
                  }
                  setSvcImage(asset);
                }}
                onRemove={() => setSvcImage(null)}
              />

              {serviceFormError && (
                <div role="alert" className="p-3 bg-red-500/10 rounded-xl text-xs text-red-800">
                  {serviceFormError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => void closeServiceModal()}
                  className="glass-btn-secondary min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingService}
                  className="findora-btn-coral min-h-[42px] px-5 py-2 disabled:opacity-50 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSavingService && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingService ? 'Save Changes' : 'Publish Service'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: UPDATE REPAIR JOB / BOOKING                                  */}
      {/* ================================================================== */}
      {editingJob && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="sticky top-0 bg-[#FAF7EE]/85 backdrop-blur-xl z-10 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 pt-5 sm:pt-6 pb-3.5 flex items-center justify-between rounded-t-3xl">
              <h2 className="font-editorial text-lg font-bold text-[#31372B]">Update Job · {editingJob.customerName}</h2>
              <button type="button" onClick={() => setEditingJob(null)} className="p-2 hover:bg-[#E8DEC8]/45 rounded-xl transition-colors cursor-pointer">
                <X className="w-4 h-4 text-[#5C6355]" />
              </button>
            </div>

            <form onSubmit={handleSaveJob} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Job Status</label>
                <select
                  value={jobEditStatus}
                  onChange={(e) => setJobEditStatus(e.target.value as MechanicJobStatus)}
                  className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                >
                  {JOB_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Scheduled Date</label>
                  <input
                    type="date"
                    value={jobEditDate}
                    onChange={(e) => setJobEditDate(e.target.value)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Time Slot</label>
                  <input
                    type="text"
                    value={jobEditTime}
                    onChange={(e) => setJobEditTime(e.target.value)}
                    placeholder="10:00 AM"
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Vehicle Make</label>
                  <input
                    type="text"
                    value={jobEditMake}
                    onChange={(e) => setJobEditMake(e.target.value)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Vehicle Model</label>
                  <input
                    type="text"
                    value={jobEditModel}
                    onChange={(e) => setJobEditModel(e.target.value)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Plate / Reg</label>
                  <input
                    type="text"
                    value={jobEditPlate}
                    onChange={(e) => setJobEditPlate(e.target.value)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Odometer (km)</label>
                  <input
                    type="number"
                    min="0"
                    value={jobEditOdometer}
                    onChange={(e) => setJobEditOdometer(e.target.value)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Inspection &amp; Diagnostic Notes</label>
                <textarea
                  rows={2}
                  value={jobEditDiagnostics}
                  onChange={(e) => setJobEditDiagnostics(e.target.value)}
                  placeholder="Fault codes found, worn components, parts needed..."
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Customer Response / Workshop Notes</label>
                <textarea
                  rows={2}
                  value={jobEditNotes}
                  onChange={(e) => setJobEditNotes(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingJob(null)}
                  className="glass-btn-secondary min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingJob}
                  className="findora-btn-coral min-h-[40px] px-5 py-2 disabled:opacity-50 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSavingJob && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Job Update</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: RECORD / EDIT EXPENSE                                        */}
      {/* ================================================================== */}
      {isExpenseModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="sticky top-0 bg-[#FAF7EE]/85 backdrop-blur-xl z-10 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 pt-5 sm:pt-6 pb-3.5 flex items-center justify-between rounded-t-3xl">
              <h2 className="font-editorial text-lg font-bold text-[#31372B]">
                {editingExpense ? 'Edit Workshop Expense' : 'Record Workshop Expense'}
              </h2>
              <button type="button" onClick={() => setIsExpenseModalOpen(false)} className="p-2 hover:bg-[#E8DEC8]/45 rounded-xl transition-colors cursor-pointer">
                <X className="w-4 h-4 text-[#5C6355]" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Amount ({currency})</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="0.00"
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Category</label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as MechanicExpenseCategory)}
                  className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                >
                  {EXPENSE_CATEGORY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Description <span className="text-red-600">*</span></label>
                <input
                  type="text"
                  required
                  value={expDescription}
                  onChange={(e) => setExpDescription(e.target.value)}
                  placeholder="e.g. Denso spark plugs & brake fluid restock"
                  className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Supplier / Vendor</label>
                  <input
                    type="text"
                    value={expVendor}
                    onChange={(e) => setExpVendor(e.target.value)}
                    placeholder="Panchikawatta Auto Spares"
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Invoice / Receipt #</label>
                  <input
                    type="text"
                    value={expRef}
                    onChange={(e) => setExpRef(e.target.value)}
                    placeholder="INV-2041"
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              {expenseFormError && (
                <div role="alert" className="p-2.5 bg-red-500/10 rounded-xl text-xs text-red-800">
                  {expenseFormError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsExpenseModalOpen(false)}
                  className="glass-btn-secondary min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingExpense}
                  className="findora-btn-coral min-h-[40px] px-5 py-2 disabled:opacity-50 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSavingExpense && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Expense</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: ADD / EDIT PART                                              */}
      {/* ================================================================== */}
      {isPartModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="sticky top-0 bg-[#FAF7EE]/85 backdrop-blur-xl z-10 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 pt-5 sm:pt-6 pb-3.5 flex items-center justify-between rounded-t-3xl">
              <h2 className="font-editorial text-lg font-bold text-[#31372B]">
                {editingPart ? 'Edit Part / Material' : 'Add Part / Material'}
              </h2>
              <button type="button" onClick={() => setIsPartModalOpen(false)} className="p-2 hover:bg-[#E8DEC8]/45 rounded-xl transition-colors cursor-pointer">
                <X className="w-4 h-4 text-[#5C6355]" />
              </button>
            </div>

            <form onSubmit={handleSavePart} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Part / Material Name <span className="text-red-600">*</span></label>
                <input
                  type="text"
                  required
                  value={partName}
                  onChange={(e) => setPartName(e.target.value)}
                  placeholder="e.g. Front Ceramic Brake Pad Set"
                  className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">SKU / Part #</label>
                  <input
                    type="text"
                    value={partSku}
                    onChange={(e) => setPartSku(e.target.value)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Brand</label>
                  <input
                    type="text"
                    value={partBrand}
                    onChange={(e) => setPartBrand(e.target.value)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Unit Cost ({currency})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={partUnitCost}
                    onChange={(e) => setPartUnitCost(e.target.value)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Selling Price ({currency})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={partSellingPrice}
                    onChange={(e) => setPartSellingPrice(e.target.value)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Unit</label>
                  <input
                    type="text"
                    value={partUnit}
                    onChange={(e) => setPartUnit(e.target.value)}
                    placeholder="piece / litre / set"
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Category</label>
                  <input
                    type="text"
                    value={partCategory}
                    onChange={(e) => setPartCategory(e.target.value)}
                    className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-[#31372B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={partTrackStock}
                  onChange={(e) => setPartTrackStock(e.target.checked)}
                  className="accent-[#F95C4B]"
                />
                <span>Track stock quantity (decrement automatically when billed in Repair POS)</span>
              </label>

              {partTrackStock && (
                <div className="glass-surface grid grid-cols-2 gap-3 p-3 rounded-xl">
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Stock On Hand</label>
                    <input
                      type="number"
                      min="0"
                      value={partStockQty}
                      onChange={(e) => setPartStockQty(e.target.value)}
                      className="glass-input w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Low Stock Alert At</label>
                    <input
                      type="number"
                      min="0"
                      value={partLowStockThreshold}
                      onChange={(e) => setPartLowStockThreshold(e.target.value)}
                      className="glass-input w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>
              )}

              {partFormError && (
                <div role="alert" className="p-2.5 bg-red-500/10 rounded-xl text-xs text-red-800">
                  {partFormError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsPartModalOpen(false)}
                  className="glass-btn-secondary min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPart}
                  className="findora-btn-coral min-h-[40px] px-5 py-2 disabled:opacity-50 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSavingPart && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Part</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: COLLECT REMAINING BALANCE ON BILL                            */}
      {/* ================================================================== */}
      {paymentTopupBill && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-sm p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-2">
              <h2 className="font-editorial text-base font-bold text-[#31372B]">Collect Payment · {paymentTopupBill.billNumber}</h2>
              <button type="button" onClick={() => setPaymentTopupBill(null)} className="p-1.5 hover:bg-[#E8DEC8]/45 rounded-lg transition-colors cursor-pointer">
                <X className="w-4 h-4 text-[#5C6355]" />
              </button>
            </div>
            <form onSubmit={handleSavePaymentTopup} className="space-y-3 text-xs">
              <p className="text-[#5C6355] font-mono tabular-nums">
                Balance due: <strong className="text-[#31372B]">{formatCurrency(paymentTopupBill.balanceDue, paymentTopupBill.currency)}</strong>
              </p>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Additional Payment ({paymentTopupBill.currency})</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-mono tabular-nums"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentTopupBill(null)}
                  className="glass-btn-secondary min-h-[38px] px-3.5 py-1.5 rounded-xl font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingTopup}
                  className="findora-btn-coral min-h-[38px] px-4 py-1.5 disabled:opacity-50 rounded-xl font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSavingTopup && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Record Payment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: PRINTABLE / SHAREABLE REPAIR RECEIPT                         */}
      {/* ================================================================== */}
      {receiptBill && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-6 space-y-4">
            <div className="sticky top-0 bg-[#FAF7EE]/85 backdrop-blur-xl z-10 -mx-6 -mt-6 px-6 pt-6 pb-3.5 flex items-start justify-between rounded-t-3xl">
              <div>
                <h2 className="font-editorial text-lg font-bold text-[#31372B]">{workshopName}</h2>
                <p className="text-xs text-[#5C6355] font-mono tabular-nums">
                  {receiptBill.billNumber} · {new Date(receiptBill.billedAt).toLocaleString()}
                </p>
              </div>
              <button type="button" onClick={() => setReceiptBill(null)} className="p-1.5 hover:bg-[#E8DEC8]/45 rounded-lg transition-colors cursor-pointer">
                <X className="w-4 h-4 text-[#5C6355]" />
              </button>
            </div>

            <div className="text-xs space-y-1 text-[#31372B]">
              <div>
                <span className="text-[#5C6355]">Customer: </span>
                <strong>{receiptBill.customerName}</strong>
                {receiptBill.customerPhone ? ` · ${receiptBill.customerPhone}` : ''}
              </div>
              {(receiptBill.vehicleMake || receiptBill.vehicleModel || receiptBill.vehiclePlate) && (
                <div className="font-mono tabular-nums">
                  <span className="font-sans text-[#5C6355]">Vehicle: </span>
                  {[receiptBill.vehicleYear, receiptBill.vehicleMake, receiptBill.vehicleModel, receiptBill.vehiclePlate].filter(Boolean).join(' ')}
                  {receiptBill.odometerKm != null ? ` · ${receiptBill.odometerKm.toLocaleString()} km` : ''}
                </div>
              )}
            </div>

            <div className="glass-surface rounded-2xl p-3.5 space-y-2 text-xs">
              {receiptBill.items.map((it) => (
                <div key={it.id} className="flex justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#31372B]">
                      [{it.lineType === 'labor' ? 'Labor' : 'Part'}] {it.description}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#5C6355]">
                      {it.quantity} × {formatCurrency(it.unitPrice, receiptBill.currency)}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-bold text-[#31372B] shrink-0">
                    {formatCurrency(it.lineTotal, receiptBill.currency)}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-[#5C6355]">
                <span>Labor Total</span>
                <span>{formatCurrency(receiptBill.laborTotal, receiptBill.currency)}</span>
              </div>
              <div className="flex justify-between text-[#5C6355]">
                <span>Parts Total</span>
                <span>{formatCurrency(receiptBill.partsTotal, receiptBill.currency)}</span>
              </div>
              {receiptBill.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>-{formatCurrency(receiptBill.discountAmount, receiptBill.currency)}</span>
                </div>
              )}
              {receiptBill.taxAmount > 0 && (
                <div className="flex justify-between text-[#5C6355]">
                  <span>Tax ({receiptBill.taxPercent}%)</span>
                  <span>{formatCurrency(receiptBill.taxAmount, receiptBill.currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-[#31372B] pt-2">
                <span className="font-editorial">Total Amount</span>
                <span>{formatCurrency(receiptBill.totalAmount, receiptBill.currency)}</span>
              </div>
              <div className="flex justify-between text-[#5C6355]">
                <span>Paid ({receiptBill.paymentMethod.replace(/_/g, ' ')})</span>
                <span>{formatCurrency(receiptBill.amountReceived, receiptBill.currency)}</span>
              </div>
              {receiptBill.changeDue > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Change Given</span>
                  <span>{formatCurrency(receiptBill.changeDue, receiptBill.currency)}</span>
                </div>
              )}
              {receiptBill.balanceDue > 0 && (
                <div className="flex justify-between text-amber-800 font-bold">
                  <span>Balance Due</span>
                  <span>{formatCurrency(receiptBill.balanceDue, receiptBill.currency)}</span>
                </div>
              )}
            </div>

            {receiptBill.notes && (
              <p className="glass-surface text-[11px] text-[#5C6355] p-2.5 rounded-xl">
                Notes: {receiptBill.notes}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => void handleCopyReceiptSummary(receiptBill)}
                className="glass-btn-secondary min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#C93B2B]" />
                <span>{copiedReceipt ? 'Copied' : 'Copy Summary'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="findora-btn-coral min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MechanicDashboard;
