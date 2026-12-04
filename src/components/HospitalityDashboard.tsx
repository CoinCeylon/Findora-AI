import React, { useEffect, useMemo, useState } from 'react';
import {
  Utensils,
  Receipt,
  ConciergeBell,
  ClipboardList,
  Building2,
  Plus,
  Search,
  Edit,
  Trash2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Phone,
  Clock,
  Minus,
  Printer,
  X,
  CreditCard,
  Banknote,
  QrCode,
  Split,
  Loader2,
  Image as ImageIcon,
  ShieldCheck,
  Power
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import {
  HospitalityDetails,
  HospitalityMenuItem,
  HospitalityOrderBooking,
  HospitalityPosOrder,
  HospitalityPosPaymentMethod,
  HospitalityServiceMode,
  ServiceListing,
  ServiceProvider
} from '../types';
import { HospitalityService } from '../services/hospitalityService';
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

type HospitalityTab = 'pos' | 'menu' | 'services' | 'orders' | 'profile';

const MENU_CATEGORIES = [
  'Appetizer',
  'Main Course',
  'Rice & Curry',
  'Grill & BBQ',
  'Seafood',
  'Bakery & Pastry',
  'Beverage',
  'Dessert',
  'Combo / Platter',
  'Room & Amenity',
  'Other'
];

const DIETARY_TAG_OPTIONS = [
  'Halal',
  'Vegetarian',
  'Vegan',
  'Gluten-Free',
  'Dairy-Free',
  'Spicy',
  'Chef Special'
];

const HOSPITALITY_SERVICE_KINDS = [
  { value: 'dine_in', label: 'Dine-In Experience' },
  { value: 'takeaway', label: 'Takeaway & Express Pickup' },
  { value: 'catering', label: 'Catering Package' },
  { value: 'room_service', label: 'In-Room Dining / Room Service' },
  { value: 'event_dining', label: 'Private Dining & Banquet Events' },
  { value: 'reservation', label: 'Table or Room Reservation' }
];

const VENUE_TYPES = [
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'hotel', label: 'Hotel / Boutique Stay' },
  { value: 'cafe', label: 'Cafe & Bistro' },
  { value: 'resort', label: 'Resort & Villa' },
  { value: 'bakery', label: 'Bakery & Patisserie' },
  { value: 'catering', label: 'Event Catering Kitchen' }
];

const formatMoney = (amount: number, currency = 'LKR') => {
  const num = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `${currency} ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const createIdempotencyKey = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `hpos_${crypto.randomUUID()}`;
  }
  return `hpos_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};

const statusLabel = (s: string) => s.replace(/_/g, ' ');

const statusTextStyle = (s: string) => {
  const low = String(s || '').toLowerCase();
  if (low === 'completed' || low === 'delivered' || low === 'paid') {
    return 'text-emerald-700';
  }
  if (low === 'confirmed' || low === 'preparing' || low === 'ready_for_pickup' || low === 'in_progress') {
    return 'text-[#C93B2B]';
  }
  if (low === 'cancelled' || low === 'rejected') {
    return 'text-red-700';
  }
  return 'text-amber-800';
};

export const HospitalityDashboard: React.FC = () => {
  const { currentUser, signOut } = useApp();
  const { toast, confirm } = useFeedback();

  const [activeTab, setActiveTab] = useState<HospitalityTab>('pos');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<PortalSectionErrors>({});

  const [provider, setProvider] = useState<ServiceProvider | null>(null);
  const [details, setDetails] = useState<HospitalityDetails | null>(null);
  const [menuItems, setMenuItems] = useState<HospitalityMenuItem[]>([]);
  const [services, setServices] = useState<ServiceListing[]>([]);
  const [bookingsAndOrders, setBookingsAndOrders] = useState<HospitalityOrderBooking[]>([]);
  const [posOrders, setPosOrders] = useState<HospitalityPosOrder[]>([]);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Toggle Online status
  const [isTogglingOnline, setIsTogglingOnline] = useState(false);

  // ==================== POS STATE ====================
  const [posSearch, setPosSearch] = useState('');
  const [posCategory, setPosCategory] = useState('all');
  const [posCart, setPosCart] = useState<Array<{ item: HospitalityMenuItem; quantity: number }>>([]);
  const [posServiceMode, setPosServiceMode] = useState<HospitalityServiceMode>('dine_in');
  const [posTableOrRoom, setPosTableOrRoom] = useState('');
  const [posDiscountType, setPosDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [posDiscountValue, setPosDiscountValue] = useState<number>(0);
  const [posApplyServiceCharge, setPosApplyServiceCharge] = useState(true);
  const [posApplyTax, setPosApplyTax] = useState(true);
  const [posPaymentMethod, setPosPaymentMethod] = useState<HospitalityPosPaymentMethod>('cash');
  const [posAmountTendered, setPosAmountTendered] = useState<string>('');
  const [posCustomerName, setPosCustomerName] = useState('');
  const [posCustomerPhone, setPosCustomerPhone] = useState('');
  const [posNotes, setPosNotes] = useState('');
  const [posIdempotencyKey, setPosIdempotencyKey] = useState<string>(createIdempotencyKey);
  const [posSubmitting, setPosSubmitting] = useState(false);
  const [posError, setPosError] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<HospitalityPosOrder | null>(null);

  // ==================== MENU ITEM MODAL STATE ====================
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCatFilter, setMenuCatFilter] = useState('all');
  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [mName, setMName] = useState('');
  const [mCategory, setMCategory] = useState('Main Course');
  const [mDescription, setMDescription] = useState('');
  const [mPrice, setMPrice] = useState<string>('0');
  const [mAvailable, setMAvailable] = useState(true);
  const [mTrackStock, setMTrackStock] = useState(false);
  const [mStockQty, setMStockQty] = useState<string>('20');
  const [mDietaryTags, setMDietaryTags] = useState<string[]>([]);
  const [mServingSize, setMServingSize] = useState('');
  const [mPrepTime, setMPrepTime] = useState('');
  const [mSku, setMSku] = useState('');
  const [mImageUrl, setMImageUrl] = useState('');
  const [mImageFileId, setMImageFileId] = useState<string | null>(null);
  const [mImageFilePath, setMImageFilePath] = useState<string | null>(null);
  const [mSessionUploadedFileId, setMSessionUploadedFileId] = useState<string | null>(null);
  const [mPendingRemovedFileId, setMPendingRemovedFileId] = useState<string | null>(null);
  const [mUploadingImage, setMUploadingImage] = useState(false);
  const [mSaving, setMSaving] = useState(false);
  const [mError, setMError] = useState<string | null>(null);
  const [togglingMenuId, setTogglingMenuId] = useState<string | null>(null);

  // ==================== SERVICE MODAL STATE ====================
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [sTitle, setSTitle] = useState('');
  const [sKind, setSKind] = useState('dine_in');
  const [sDescription, setSDescription] = useState('');
  const [sPrice, setSPrice] = useState<string>('0');
  const [sPricingType, setSPricingType] = useState<'fixed' | 'hourly' | 'range' | 'quote'>('fixed');
  const [sUnit, setSUnit] = useState('');
  const [sServiceArea, setSServiceArea] = useState('');
  const [sAvailable, setSAvailable] = useState(true);
  const [sInstantBooking, setSInstantBooking] = useState(true);
  const [sImageUrl, setSImageUrl] = useState('');
  const [sImageFileId, setSImageFileId] = useState<string | null>(null);
  const [sImageFilePath, setSImageFilePath] = useState<string | null>(null);
  const [sSessionUploadedFileId, setSSessionUploadedFileId] = useState<string | null>(null);
  const [sPendingRemovedFileId, setSPendingRemovedFileId] = useState<string | null>(null);
  const [sUploadingImage, setSUploadingImage] = useState(false);
  const [sSaving, setSSaving] = useState(false);
  const [sError, setSError] = useState<string | null>(null);
  const [togglingServiceId, setTogglingServiceId] = useState<string | null>(null);

  // ==================== ORDERS & BOOKINGS STATE ====================
  const [orderFilter, setOrderFilter] = useState<'all' | 'open' | 'completed' | 'cancelled'>('all');
  const [selectedOrderRecord, setSelectedOrderRecord] = useState<HospitalityOrderBooking | null>(null);
  const [orderNextStatus, setOrderNextStatus] = useState('');
  const [orderResponseNote, setOrderResponseNote] = useState('');
  const [orderUpdating, setOrderUpdating] = useState(false);

  // ==================== BUSINESS PROFILE STATE ====================
  const [pName, setPName] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pHours, setPHours] = useState('');
  const [pCity, setPCity] = useState('');
  const [pAddress, setPAddress] = useState('');
  const [pLat, setPLat] = useState<number | null>(null);
  const [pLng, setPLng] = useState<number | null>(null);
  const [pRadius, setPRadius] = useState<number>(15);
  const [pDescription, setPDescription] = useState('');
  const [pCurrency, setPCurrency] = useState('LKR');
  const [pVenueType, setPVenueType] = useState('restaurant');
  const [pCuisinesOrRooms, setPCuisinesOrRooms] = useState('');
  const [pCapacity, setPCapacity] = useState('');
  const [pDineIn, setPDineIn] = useState(true);
  const [pTakeaway, setPTakeaway] = useState(true);
  const [pReservations, setPReservations] = useState(true);
  const [pHalal, setPHalal] = useState(false);
  const [pCatering, setPCatering] = useState(false);
  const [pRoomService, setPRoomService] = useState(false);
  const [pEventDining, setPEventDining] = useState(false);
  const [pDelivery, setPDelivery] = useState(false);
  const [pMinOrder, setPMinOrder] = useState('0');
  const [pServiceChargePct, setPServiceChargePct] = useState('0');
  const [pTaxPct, setPTaxPct] = useState('0');
  const [pPrepMins, setPPrepMins] = useState('20');
  const [pSaving, setPSaving] = useState(false);
  const [isMapOpen, setIsMapOpen] = useState(false);

  const effectiveProviderId = provider?.id || currentUser?.providerId || (currentUser?.id ? `sp_${currentUser.id}` : '');
  const activeCurrency = details?.nativeCurrency || provider?.nativeCurrency || 'LKR';

  const hydrateProfileForm = (prov?: ServiceProvider | null, hosp?: HospitalityDetails | null) => {
    if (prov) {
      setPName(prov.name || prov.businessName || prov.business_name || '');
      setPPhone(prov.contactPhone || prov.phone || '');
      setPHours(prov.operatingHours || '08:00 - 22:00');
      setPCity(prov.city || '');
      setPAddress(prov.physicalAddress || prov.formattedAddress || prov.address || '');
      setPLat(prov.latitude != null ? Number(prov.latitude) : null);
      setPLng(prov.longitude != null ? Number(prov.longitude) : null);
      setPRadius(Number(prov.serviceRadiusKm ?? 15));
      setPDescription(prov.description || '');
    }
    if (hosp) {
      setPCurrency(hosp.nativeCurrency || 'LKR');
      setPVenueType(hosp.venueType || 'restaurant');
      setPCuisinesOrRooms(hosp.cuisineOrRoomTypes || '');
      setPCapacity(hosp.seatingOrRoomCapacity != null ? String(hosp.seatingOrRoomCapacity) : '');
      setPDineIn(hosp.dineIn);
      setPTakeaway(hosp.takeaway);
      setPReservations(hosp.tableReservationEnabled);
      setPHalal(hosp.halalCertified);
      setPCatering(hosp.cateringAvailable);
      setPRoomService(hosp.roomServiceAvailable);
      setPEventDining(hosp.eventDiningAvailable);
      setPDelivery(hosp.deliveryAvailable);
      setPMinOrder(String(hosp.minOrderAmount ?? 0));
      setPServiceChargePct(String(hosp.serviceChargePercent ?? 0));
      setPTaxPct(String(hosp.taxPercent ?? 0));
      setPPrepMins(String(hosp.averagePrepTimeMinutes ?? 20));
    }
  };

  const loadPortal = async (silent = false) => {
    if (!silent) setIsLoading(true);
    setIsRefreshing(true);
    setLoadError(null);
    setSectionErrors({});

    const res = await HospitalityService.fetchPortal(currentUser?.providerId);
    if (!res.success) {
      setLoadError(
        sanitizeUserErrorMessage(res.error, FRIENDLY_LISTINGS_ERROR)
      );
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    setSectionErrors(sanitizeSectionErrors(res.sectionErrors) || {});
    setProvider(res.provider || null);
    setDetails(res.hospitalityDetails || null);
    setMenuItems(res.menuItems || []);
    setServices(res.services || []);
    setBookingsAndOrders(res.bookingsAndOrders || []);
    setPosOrders(res.posOrders || []);
    hydrateProfileForm(res.provider || null, res.hospitalityDetails || null);

    setIsLoading(false);
    setIsRefreshing(false);
  };

  useEffect(() => {
    void loadPortal();
  }, [currentUser?.id, currentUser?.providerId]);

  const handleToggleOnline = async () => {
    if (!provider || isTogglingOnline) return;
    setIsTogglingOnline(true);
    const nextOnline = !(provider.isOnline ?? provider.is_online ?? true);
    const res = await HospitalityService.updateProfile({
      providerId: provider.id,
      businessName: provider.businessName || provider.name,
      isOnline: nextOnline
    });
    setIsTogglingOnline(false);
    if (!res.success) {
      toast.error(res.error || 'Could not update venue status.');
      return;
    }
    if (res.provider) setProvider(res.provider);
    toast.success(nextOnline ? 'Venue is now Live & Open for Orders.' : 'Venue paused from public ordering.');
  };

  // ==================== POS LOGIC ====================
  const activePosMenuItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (!item.isAvailable || item.isArchived) return false;
      const matchesCat = posCategory === 'all' || item.category.toLowerCase() === posCategory.toLowerCase();
      const q = posSearch.trim().toLowerCase();
      const matchesQ =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.sku || '').toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [menuItems, posCategory, posSearch]);

  const menuCategoriesPresent = useMemo(() => {
    const set = new Set<string>();
    menuItems.forEach((m) => {
      if (m.category) set.add(m.category);
    });
    return Array.from(set);
  }, [menuItems]);

  const handlePosAdd = (item: HospitalityMenuItem) => {
    setPosError(null);
    if (item.trackStock && Number(item.stockQuantity ?? 0) <= 0) return;

    setPosCart((prev) => {
      const existing = prev.find((c) => c.item.id === item.id);
      if (existing) {
        if (item.trackStock && existing.quantity >= Number(item.stockQuantity ?? 0)) {
          return prev;
        }
        return prev.map((c) => (c.item.id === item.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { item, quantity: 1 }];
    });
  };

  const handlePosQty = (itemId: string, qty: number) => {
    setPosError(null);
    if (qty <= 0) {
      setPosCart((prev) => prev.filter((c) => c.item.id !== itemId));
      return;
    }
    setPosCart((prev) =>
      prev.map((c) => {
        if (c.item.id !== itemId) return c;
        const maxAllowed = c.item.trackStock ? Number(c.item.stockQuantity ?? 0) : 999;
        return { ...c, quantity: Math.min(qty, maxAllowed) };
      })
    );
  };

  const posTotals = useMemo(() => {
    const subtotal = posCart.reduce((acc, line) => acc + line.item.price * line.quantity, 0);
    const discountAmount =
      posDiscountType === 'percent'
        ? (subtotal * Math.min(100, Math.max(0, Number(posDiscountValue) || 0))) / 100
        : Math.min(subtotal, Math.max(0, Number(posDiscountValue) || 0));
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const serviceChargePct = posApplyServiceCharge ? Number(details?.serviceChargePercent || 0) : 0;
    const taxPct = posApplyTax ? Number(details?.taxPercent || 0) : 0;
    const serviceChargeAmount = (taxableBase * serviceChargePct) / 100;
    const taxAmount = (taxableBase * taxPct) / 100;
    const total = taxableBase + serviceChargeAmount + taxAmount;
    const tenderedNum = posAmountTendered.trim() ? Number(posAmountTendered) : total;
    const changeDue = posPaymentMethod === 'cash' && Number.isFinite(tenderedNum) ? Math.max(0, tenderedNum - total) : 0;

    return {
      subtotal: Number(subtotal.toFixed(2)),
      discountAmount: Number(discountAmount.toFixed(2)),
      serviceChargePct,
      serviceChargeAmount: Number(serviceChargeAmount.toFixed(2)),
      taxPct,
      taxAmount: Number(taxAmount.toFixed(2)),
      total: Number(total.toFixed(2)),
      tenderedNum: Number.isFinite(tenderedNum) ? Number(tenderedNum.toFixed(2)) : total,
      changeDue: Number(changeDue.toFixed(2))
    };
  }, [
    posCart,
    posDiscountType,
    posDiscountValue,
    posApplyServiceCharge,
    posApplyTax,
    details?.serviceChargePercent,
    details?.taxPercent,
    posPaymentMethod,
    posAmountTendered
  ]);

  const handleSubmitPosBill = async () => {
    if (posSubmitting || posCart.length === 0) return;
    setPosError(null);

    if (posPaymentMethod === 'cash' && posAmountTendered.trim() && posTotals.tenderedNum + 0.001 < posTotals.total) {
      setPosError('Cash tendered cannot be less than net bill total.');
      return;
    }

    setPosSubmitting(true);
    const res = await HospitalityService.createPosOrder({
      providerId: effectiveProviderId,
      items: posCart.map((c) => ({ menuItemId: c.item.id, quantity: c.quantity })),
      serviceMode: posServiceMode,
      tableOrRoom: posTableOrRoom.trim() || undefined,
      discountType: posDiscountType,
      discountValue: Number(posDiscountValue) || 0,
      applyServiceCharge: posApplyServiceCharge,
      applyTax: posApplyTax,
      serviceChargePercent: posTotals.serviceChargePct,
      taxPercent: posTotals.taxPct,
      paymentMethod: posPaymentMethod,
      amountTendered: posPaymentMethod === 'cash' ? posTotals.tenderedNum : posTotals.total,
      customerName: posCustomerName.trim() || undefined,
      customerPhone: posCustomerPhone.trim() || undefined,
      notes: posNotes.trim() || undefined,
      idempotencyKey: posIdempotencyKey
    });
    setPosSubmitting(false);

    if (!res.success || !res.order) {
      // Do NOT clear cart or deduct local stock on failure!
      setPosError(res.error || 'Failed to save POS bill. Your register items are preserved.');
      toast.error(res.error || 'Failed to complete POS bill.');
      return;
    }

    // Success: update local POS history, refresh tracked menu item quantities, reset cart & generate next idempotency key
    setPosOrders((prev) => {
      const exists = prev.some((o) => o.id === res.order!.id);
      return exists ? prev : [res.order!, ...prev];
    });
    setReceiptOrder(res.order);
    setPosCart([]);
    setPosDiscountValue(0);
    setPosAmountTendered('');
    setPosTableOrRoom('');
    setPosCustomerName('');
    setPosCustomerPhone('');
    setPosNotes('');
    setPosIdempotencyKey(createIdempotencyKey());
    toast.success(`POS Bill ${res.order.orderNumber} recorded.`);

    // Re-sync menu stock quantities cleanly from server
    void loadPortal(true);
  };

  // ==================== MENU ITEM CRUD ====================
  const openCreateMenuModal = () => {
    setEditingMenuId(null);
    setMName('');
    setMCategory('Main Course');
    setMDescription('');
    setMPrice('0');
    setMAvailable(true);
    setMTrackStock(false);
    setMStockQty('20');
    setMDietaryTags([]);
    setMServingSize('');
    setMPrepTime('');
    setMSku('');
    setMImageUrl('');
    setMImageFileId(null);
    setMImageFilePath(null);
    setMSessionUploadedFileId(null);
    setMPendingRemovedFileId(null);
    setMError(null);
    setIsMenuModalOpen(true);
  };

  const openEditMenuModal = (item: HospitalityMenuItem) => {
    setEditingMenuId(item.id);
    setMName(item.name);
    setMCategory(item.category || 'Main Course');
    setMDescription(item.description || '');
    setMPrice(String(item.price ?? 0));
    setMAvailable(item.isAvailable);
    setMTrackStock(item.trackStock);
    setMStockQty(String(item.stockQuantity ?? 20));
    setMDietaryTags(Array.isArray(item.dietaryTags) ? item.dietaryTags : []);
    setMServingSize(item.servingSize || '');
    setMPrepTime(item.prepTimeMinutes != null ? String(item.prepTimeMinutes) : '');
    setMSku(item.sku || '');
    setMImageUrl(item.imageUrl || '');
    setMImageFileId(item.imagekitFileId || null);
    setMImageFilePath(item.imagekitFilePath || null);
    setMSessionUploadedFileId(null);
    setMPendingRemovedFileId(null);
    setMError(null);
    setIsMenuModalOpen(true);
  };

  const closeMenuModalSafely = () => {
    if (mSessionUploadedFileId && effectiveProviderId) {
      void ImageKitService.deleteImage(mSessionUploadedFileId, { providerId: effectiveProviderId });
    }
    setMSessionUploadedFileId(null);
    setMPendingRemovedFileId(null);
    setIsMenuModalOpen(false);
  };

  const handleSaveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mSaving || mUploadingImage) return;
    setMError(null);

    const priceNum = Number(mPrice);
    if (!mName.trim()) {
      setMError('Item name is required.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setMError('Enter a valid non-negative price.');
      return;
    }
    const stockNum = mTrackStock ? Number(mStockQty) : null;
    if (mTrackStock && (stockNum === null || !Number.isFinite(stockNum) || stockNum < 0)) {
      setMError('Stock quantity must be zero or positive.');
      return;
    }

    setMSaving(true);
    const payload: Partial<HospitalityMenuItem> = {
      providerId: effectiveProviderId,
      name: mName.trim(),
      category: mCategory.trim() || 'Main Course',
      description: mDescription.trim(),
      price: Number(priceNum.toFixed(2)),
      currency: activeCurrency,
      isAvailable: mAvailable,
      trackStock: mTrackStock,
      stockQuantity: mTrackStock && stockNum != null ? Math.floor(stockNum) : null,
      dietaryTags: mDietaryTags,
      servingSize: mServingSize.trim() || null,
      prepTimeMinutes: mPrepTime.trim() ? Math.max(0, Math.floor(Number(mPrepTime))) : null,
      sku: mSku.trim() || null,
      imageUrl: mImageUrl.trim() || null,
      imagekitFileId: mImageUrl.trim() ? mImageFileId : null,
      imagekitFilePath: mImageUrl.trim() ? mImageFilePath : null
    };

    const res = editingMenuId
      ? await HospitalityService.updateMenuItem(editingMenuId, payload)
      : await HospitalityService.createMenuItem(payload);
    setMSaving(false);

    if (!res.success || !res.item) {
      setMError(res.error || 'Failed to save menu item.');
      return;
    }

    // Delete replaced old ImageKit file only after DB save succeeded
    if (mPendingRemovedFileId && mPendingRemovedFileId !== res.item.imagekitFileId && effectiveProviderId) {
      void ImageKitService.deleteImage(mPendingRemovedFileId, { providerId: effectiveProviderId });
    }

    setMSessionUploadedFileId(null);
    setMPendingRemovedFileId(null);
    setIsMenuModalOpen(false);
    setMenuItems((prev) =>
      editingMenuId
        ? prev.map((it) => (it.id === res.item!.id ? res.item! : it))
        : [res.item!, ...prev]
    );
    toast.success(editingMenuId ? 'Menu item updated.' : 'Menu item added.');
  };

  const handleToggleMenuAvailability = async (item: HospitalityMenuItem) => {
    setTogglingMenuId(item.id);
    const res = await HospitalityService.updateMenuItem(item.id, {
      providerId: effectiveProviderId,
      isAvailable: !item.isAvailable
    });
    setTogglingMenuId(null);
    if (!res.success || !res.item) {
      toast.error(res.error || 'Could not toggle availability.');
      return;
    }
    setMenuItems((prev) => prev.map((m) => (m.id === item.id ? res.item! : m)));
  };

  const handleDeleteMenuItem = async (item: HospitalityMenuItem) => {
    const ok = await confirm({
      title: `Remove "${item.name}"?`,
      description: 'This removes the dish/item from your active menu and customer discovery.',
      confirmLabel: 'Remove Item',
      tone: 'danger'
    });
    if (!ok) return;
    const res = await HospitalityService.deleteMenuItem(item.id, effectiveProviderId);
    if (!res.success) {
      toast.error(res.error || 'Could not remove menu item.');
      return;
    }
    setMenuItems((prev) => prev.filter((m) => m.id !== item.id));
    setPosCart((prev) => prev.filter((c) => c.item.id !== item.id));
    toast.success('Menu item removed.');
  };

  // ==================== SERVICE CRUD ====================
  const openCreateServiceModal = () => {
    setEditingServiceId(null);
    setSTitle('');
    setSKind('dine_in');
    setSDescription('');
    setSPrice('0');
    setSPricingType('fixed');
    setSUnit('');
    setSServiceArea(pCity || provider?.city || '');
    setSAvailable(true);
    setSInstantBooking(true);
    setSImageUrl('');
    setSImageFileId(null);
    setSImageFilePath(null);
    setSSessionUploadedFileId(null);
    setSPendingRemovedFileId(null);
    setSError(null);
    setIsServiceModalOpen(true);
  };

  const openEditServiceModal = (srv: ServiceListing) => {
    setEditingServiceId(srv.id);
    setSTitle(srv.title);
    setSKind(srv.subcategory || 'dine_in');
    setSDescription(srv.description || '');
    setSPrice(String(srv.basePrice ?? srv.price ?? 0));
    setSPricingType((srv.priceType || 'fixed') as any);
    setSUnit(srv.unit || '');
    setSServiceArea(srv.serviceAreaText || srv.service_area || provider?.city || '');
    setSAvailable(srv.is_available !== false && srv.isAvailable !== false);
    setSInstantBooking(Boolean(srv.instantBooking ?? srv.instant_booking));
    setSImageUrl(srv.imageUrl || srv.image_url || '');
    setSImageFileId(srv.imagekitFileId || srv.imagekit_file_id || null);
    setSImageFilePath(srv.imagekitFilePath || srv.imagekit_file_path || null);
    setSSessionUploadedFileId(null);
    setSPendingRemovedFileId(null);
    setSError(null);
    setIsServiceModalOpen(true);
  };

  const closeServiceModalSafely = () => {
    if (sSessionUploadedFileId && effectiveProviderId) {
      void ImageKitService.deleteImage(sSessionUploadedFileId, { providerId: effectiveProviderId });
    }
    setSSessionUploadedFileId(null);
    setSPendingRemovedFileId(null);
    setIsServiceModalOpen(false);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sSaving || sUploadingImage) return;
    setSError(null);
    if (!sTitle.trim()) {
      setSError('Service title is required.');
      return;
    }

    setSSaving(true);
    const payload = {
      providerId: effectiveProviderId,
      title: sTitle.trim(),
      subcategory: sKind,
      description: sDescription.trim(),
      price: Number(sPrice) || 0,
      pricingType: sPricingType,
      unit: sUnit.trim() || null,
      currency: activeCurrency,
      serviceAreaText: sServiceArea.trim() || null,
      isAvailable: sAvailable,
      instantBooking: sInstantBooking,
      imageUrl: sImageUrl.trim() || null,
      imagekitFileId: sImageUrl.trim() ? sImageFileId : null,
      imagekitFilePath: sImageUrl.trim() ? sImageFilePath : null
    };

    const res = editingServiceId
      ? await HospitalityService.updateService(editingServiceId, payload)
      : await HospitalityService.createService(payload);
    setSSaving(false);

    if (!res.success || !res.service) {
      setSError(res.error || 'Failed to save hospitality service.');
      return;
    }

    if (sPendingRemovedFileId && sPendingRemovedFileId !== res.service.imagekitFileId && effectiveProviderId) {
      void ImageKitService.deleteImage(sPendingRemovedFileId, { providerId: effectiveProviderId });
    }

    setSSessionUploadedFileId(null);
    setSPendingRemovedFileId(null);
    setIsServiceModalOpen(false);
    setServices((prev) =>
      editingServiceId
        ? prev.map((s) => (s.id === res.service!.id ? res.service! : s))
        : [res.service!, ...prev]
    );
    toast.success(editingServiceId ? 'Service updated.' : 'Hospitality service added.');
  };

  const handleToggleServiceAvailability = async (srv: ServiceListing) => {
    setTogglingServiceId(srv.id);
    const currentAvail = srv.is_available !== false && srv.isAvailable !== false;
    const res = await HospitalityService.updateService(srv.id, {
      providerId: effectiveProviderId,
      isAvailable: !currentAvail
    });
    setTogglingServiceId(null);
    if (!res.success || !res.service) {
      toast.error(res.error || 'Could not update service availability.');
      return;
    }
    setServices((prev) => prev.map((s) => (s.id === srv.id ? res.service! : s)));
  };

  const handleDeleteService = async (srv: ServiceListing) => {
    const ok = await confirm({
      title: `Delete "${srv.title}"?`,
      description: 'This permanently removes this hospitality service listing from discovery.',
      confirmLabel: 'Delete Service',
      tone: 'danger'
    });
    if (!ok) return;
    const res = await HospitalityService.deleteService(srv.id, effectiveProviderId);
    if (!res.success) {
      toast.error(res.error || 'Could not delete service.');
      return;
    }
    setServices((prev) => prev.filter((s) => s.id !== srv.id));
    toast.success('Service deleted.');
  };

  // ==================== ORDERS & BOOKINGS ====================
  const filteredOrdersBookings = useMemo(() => {
    return bookingsAndOrders.filter((rec) => {
      const s = String(rec.status || '').toLowerCase();
      if (orderFilter === 'open') {
        return ['pending', 'placed', 'confirmed', 'preparing', 'ready_for_pickup', 'in_progress'].includes(s);
      }
      if (orderFilter === 'completed') return s === 'completed' || s === 'delivered';
      if (orderFilter === 'cancelled') return s === 'cancelled' || s === 'rejected';
      return true;
    });
  }, [bookingsAndOrders, orderFilter]);

  const handleUpdateOrderBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderRecord || orderUpdating) return;
    setOrderUpdating(true);
    const res = await HospitalityService.updateOrderOrBookingStatus(selectedOrderRecord.id, {
      providerId: effectiveProviderId,
      source: selectedOrderRecord.source,
      status: orderNextStatus,
      providerNotes: orderResponseNote.trim()
    });
    setOrderUpdating(false);

    if (!res.success) {
      toast.error(res.error || 'Could not update booking/order.');
      return;
    }
    setBookingsAndOrders((prev) =>
      prev.map((rec) =>
        rec.id === selectedOrderRecord.id
          ? { ...rec, status: orderNextStatus, providerNotes: orderResponseNote.trim() }
          : rec
      )
    );
    setSelectedOrderRecord(null);
    toast.success('Status updated.');
  };

  // ==================== BUSINESS PROFILE ====================
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pSaving) return;
    setPSaving(true);
    const res = await HospitalityService.updateProfile({
      providerId: effectiveProviderId,
      businessName: pName.trim(),
      phone: pPhone.trim(),
      operatingHours: pHours.trim(),
      city: pCity.trim(),
      address: pAddress.trim(),
      latitude: pLat,
      longitude: pLng,
      serviceRadiusKm: pRadius,
      description: pDescription.trim(),
      nativeCurrency: pCurrency,
      venueType: pVenueType,
      cuisineOrRoomTypes: pCuisinesOrRooms.trim(),
      seatingOrRoomCapacity: pCapacity.trim() ? Number(pCapacity) : null,
      dineIn: pDineIn,
      takeaway: pTakeaway,
      tableReservationEnabled: pReservations,
      halalCertified: pHalal,
      cateringAvailable: pCatering,
      roomServiceAvailable: pRoomService,
      eventDiningAvailable: pEventDining,
      deliveryAvailable: pDelivery,
      minOrderAmount: Number(pMinOrder) || 0,
      serviceChargePercent: Number(pServiceChargePct) || 0,
      taxPercent: Number(pTaxPct) || 0,
      averagePrepTimeMinutes: Number(pPrepMins) || 20
    });
    setPSaving(false);

    if (!res.success) {
      toast.error(res.error || 'Could not save hospitality profile.');
      return;
    }
    if (res.provider) setProvider(res.provider);
    if (res.hospitalityDetails) setDetails(res.hospitalityDetails);
    toast.success('Hospitality profile & billing settings saved.');
  };

  const filteredMenuItems = useMemo(() => {
    return menuItems.filter((item) => {
      const catOk = menuCatFilter === 'all' || item.category.toLowerCase() === menuCatFilter.toLowerCase();
      const q = menuSearch.trim().toLowerCase();
      const qOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.sku || '').toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [menuItems, menuCatFilter, menuSearch]);

  const kpiStats = useMemo(() => {
    const activeMenu = menuItems.filter((m) => m.isAvailable && !m.isArchived).length;
    const activeServices = services.filter((s) => s.is_available !== false && s.isAvailable !== false).length;
    const openRequests = bookingsAndOrders.filter((b) =>
      ['pending', 'placed', 'confirmed', 'preparing', 'ready_for_pickup', 'in_progress'].includes(
        String(b.status || '').toLowerCase()
      )
    ).length;
    const posTotal = posOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
    return { activeMenu, activeServices, openRequests, posTotal };
  }, [menuItems, services, bookingsAndOrders, posOrders]);

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto py-16 px-4 text-center space-y-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#C93B2B] mx-auto" />
        <p className="text-xs font-medium text-[#5C6355]">Loading Hospitality &amp; Dining Console...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5 text-[#31372B] pb-16">
      {/* Header Bar */}
      <div className="findora-glass rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#F95C4B]/10 border border-[#F95C4B]/25 text-[#C93B2B] flex items-center justify-center shrink-0">
            <Utensils className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-editorial text-xl sm:text-2xl font-bold text-[#31372B] truncate">
                {provider?.businessName || provider?.name || currentUser?.requestedProviderName || 'Hospitality Console'}
              </h1>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" />
                Approved Hotel / Restaurant
              </span>
            </div>
            <p className="text-xs text-[#5C6355] mt-0.5 truncate">
              {VENUE_TYPES.find((v) => v.value === (details?.venueType || 'restaurant'))?.label}
              {provider?.city ? ` · ${provider.city}` : ''}
              {details?.cuisineOrRoomTypes ? ` · ${details.cuisineOrRoomTypes}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={isTogglingOnline || !provider}
            onClick={() => void handleToggleOnline()}
            className={`min-h-[38px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
              provider?.isOnline !== false
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-800 hover:bg-emerald-100/80'
                : 'glass-btn-secondary text-[#5C6355]'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{provider?.isOnline !== false ? 'Accepting Orders' : 'Paused'}</span>
          </button>

          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => void loadPortal(true)}
            className="min-h-[38px] px-3.5 py-2 glass-btn-secondary rounded-xl text-xs font-semibold text-[#31372B] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#C93B2B] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => void signOut()}
            className="min-h-[38px] px-3.5 py-2 glass-btn-secondary rounded-xl text-xs font-semibold text-[#5C6355] hover:text-[#31372B] cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="findora-glass rounded-2xl px-3 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {[
          { id: 'pos', label: 'POS / Billing', icon: Receipt },
          { id: 'menu', label: 'Food & Product Listings', icon: Utensils },
          { id: 'services', label: 'Services', icon: ConciergeBell },
          { id: 'orders', label: `Orders & Bookings (${bookingsAndOrders.length})`, icon: ClipboardList },
          { id: 'profile', label: 'Business Profile', icon: Building2 }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as HospitalityTab)}
              className={`min-h-[46px] px-3.5 py-3 border-b-2 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
          title="Hospitality Console Unavailable"
          message={loadError || FRIENDLY_LISTINGS_ERROR}
          onRetry={() => void loadPortal()}
          isRetrying={isLoading || isRefreshing}
        />
      ) : (
        <>
          {(sectionErrors.provider || sectionErrors.details) && (
            <div
              role="alert"
              className="findora-glass rounded-2xl border-amber-300/70 bg-amber-50/75 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Some venue profile details are temporarily unavailable.</span>{' '}
                  <span className="text-amber-800">{sectionErrors.provider || sectionErrors.details}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadPortal(true)}
                className="px-3 py-1.5 glass-btn-secondary rounded-lg text-[11px] font-semibold text-amber-900 shrink-0 cursor-pointer whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="glass-surface rounded-2xl p-4 sm:p-5">
              <div className="text-xs font-medium text-[#5C6355]">Active Menu Items</div>
              <div className="font-editorial text-2xl font-bold text-[#31372B] mt-1 tabular-nums">
                {sectionErrors.menu ? '—' : kpiStats.activeMenu}
              </div>
              <div className={`text-[11px] mt-1 tabular-nums ${sectionErrors.menu ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {sectionErrors.menu ? 'Unavailable' : `${menuItems.length} total dishes & items`}
              </div>
            </div>
            <div className="glass-surface rounded-2xl p-4 sm:p-5">
              <div className="text-xs font-medium text-[#5C6355]">Hospitality Services</div>
              <div className="font-editorial text-2xl font-bold text-[#31372B] mt-1 tabular-nums">
                {sectionErrors.services ? '—' : kpiStats.activeServices}
              </div>
              <div className={`text-[11px] mt-1 tabular-nums ${sectionErrors.services ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {sectionErrors.services ? 'Unavailable' : `${services.length} listed offerings`}
              </div>
            </div>
            <div className="glass-surface rounded-2xl p-4 sm:p-5">
              <div className="text-xs font-medium text-[#5C6355]">Open Orders &amp; Bookings</div>
              <div className="font-editorial text-2xl font-bold text-[#C93B2B] mt-1 tabular-nums">
                {(sectionErrors.bookings || sectionErrors.orders) ? '—' : kpiStats.openRequests}
              </div>
              <div className={`text-[11px] mt-1 tabular-nums ${(sectionErrors.bookings || sectionErrors.orders) ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {(sectionErrors.bookings || sectionErrors.orders) ? 'Unavailable' : `${bookingsAndOrders.length} total records`}
              </div>
            </div>
            <div className="glass-surface rounded-2xl p-4 sm:p-5">
              <div className="text-xs font-medium text-[#5C6355]">POS Register Total</div>
              <div className="text-xl sm:text-2xl font-bold text-[#31372B] mt-1 font-mono tabular-nums truncate">
                {(sectionErrors.pos || sectionErrors.orders) ? '—' : formatMoney(kpiStats.posTotal, activeCurrency)}
              </div>
              <div className={`text-[11px] mt-1 tabular-nums ${(sectionErrors.pos || sectionErrors.orders) ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
                {(sectionErrors.pos || sectionErrors.orders) ? 'Unavailable' : `${posOrders.length} bills completed`}
              </div>
            </div>
          </div>

      {/* ===================================================================== */}
      {/* TAB 1: POS / BILLING */}
      {/* ===================================================================== */}
      {activeTab === 'pos' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Menu Selection (7 cols) */}
            <div className="lg:col-span-7 space-y-3">
              <div className="findora-glass rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative grow">
                    <Search className="w-4 h-4 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={posSearch}
                      onChange={(e) => setPosSearch(e.target.value)}
                      placeholder="Search active menu items by name, category, or SKU..."
                      className="w-full pl-9 pr-3 py-2 glass-input rounded-xl text-xs text-[#31372B]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={openCreateMenuModal}
                    className="min-h-[38px] px-3.5 py-2 glass-btn-secondary text-[#31372B] rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C93B2B]" />
                    <span>Add Menu Item</span>
                  </button>
                </div>

                {/* Category Filter Row */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setPosCategory('all')}
                    className={`px-3 py-1.5 rounded-xl font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      posCategory === 'all'
                        ? 'bg-[#31372B] text-[#FAF7EE]'
                        : 'bg-[#FAF7EE]/65 border border-[#31372B]/12 text-[#31372B] hover:bg-[#E8DEC8]/45'
                    }`}
                  >
                    All Active ({menuItems.filter((m) => m.isAvailable).length})
                  </button>
                  {menuCategoriesPresent.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPosCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        posCategory === cat
                          ? 'bg-[#31372B] text-[#FAF7EE]'
                          : 'bg-[#FAF7EE]/65 border border-[#31372B]/12 text-[#31372B] hover:bg-[#E8DEC8]/45'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {sectionErrors.menu && menuItems.length === 0 ? (
                <SectionLoadError
                  title="Menu Items Unavailable"
                  message={sectionErrors.menu}
                  onRetry={() => void loadPortal(true)}
                />
              ) : activePosMenuItems.length === 0 ? (
                <div className="findora-glass rounded-3xl border border-dashed border-[#31372B]/20 p-10 text-center space-y-2.5">
                  <Utensils className="w-8 h-8 text-[#5C6355] mx-auto" />
                  <h3 className="font-editorial text-base font-bold text-[#31372B]">No Active Menu Items Ready for Billing</h3>
                  <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                    Add food dishes, drinks, or venue products under Food &amp; Product Listings to start creating in-person POS bills.
                  </p>
                  <button
                    type="button"
                    onClick={openCreateMenuModal}
                    className="mt-1 px-4 py-2 findora-btn-coral text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create First Menu Item</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[560px] overflow-y-auto pr-1">
                  {activePosMenuItems.map((item) => {
                    const outOfStock = item.trackStock && Number(item.stockQuantity ?? 0) <= 0;
                    const inCartQty = posCart.find((c) => c.item.id === item.id)?.quantity || 0;
                    const atLimit = item.trackStock && inCartQty >= Number(item.stockQuantity ?? 0);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={outOfStock || atLimit}
                        onClick={() => handlePosAdd(item)}
                        className={`text-left p-2.5 rounded-2xl border transition-all flex flex-col justify-between cursor-pointer ${
                          outOfStock
                            ? 'opacity-50 border-[#31372B]/10 bg-[#F6F4F1]/60 cursor-not-allowed'
                            : inCartQty > 0
                            ? 'findora-glass border-[#F95C4B] ring-1 ring-[#F95C4B]/40'
                            : 'findora-glass glass-card-hover'
                        }`}
                      >
                        <div className="aspect-4/3 rounded-xl overflow-hidden bg-gradient-to-br from-[#F6F4F1] to-[#E8DEC8]/50 relative mb-2 border border-[#31372B]/10">
                          {item.imageUrl && !brokenImages[item.id] ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              onError={() => setBrokenImages((prev) => ({ ...prev, [item.id]: true }))}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#5C6355]">
                              <Utensils className="w-6 h-6 opacity-45" />
                            </div>
                          )}
                          {inCartQty > 0 && (
                            <span className="absolute top-1.5 right-1.5 bg-[#F95C4B] text-[#FAF7EE] font-bold text-[10px] w-5 h-5 rounded-lg flex items-center justify-center tabular-nums shadow-xs">
                              {inCartQty}
                            </span>
                          )}
                        </div>

                        <div className="space-y-0.5">
                          <div className="font-bold text-xs text-[#31372B] line-clamp-1">{item.name}</div>
                          <div className="text-[10px] text-[#5C6355] flex items-center justify-between gap-1">
                            <span className="truncate">{item.category}</span>
                            {item.trackStock && (
                              <span className={`tabular-nums font-semibold ${Number(item.stockQuantity ?? 0) <= 3 ? 'text-amber-700' : ''}`}>
                                {item.stockQuantity ?? 0} left
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[#31372B]/10 mt-2 flex items-center justify-between">
                          <span className="font-mono font-bold text-xs text-[#31372B] tabular-nums">
                            {formatMoney(item.price, item.currency || activeCurrency)}
                          </span>
                          <span className="text-[10px] font-semibold text-[#C93B2B]">
                            {outOfStock ? 'Sold Out' : '+ Add'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Current Hospitality POS Bill (5 cols) */}
            <div className="lg:col-span-5">
              <div className="findora-glass rounded-3xl p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between border-b border-[#31372B]/10 pb-2.5">
                  <div className="font-editorial font-bold text-base text-[#31372B] flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[#C93B2B]" />
                    <span>Hospitality Bill Register</span>
                  </div>
                  <span className="text-xs font-mono font-semibold text-[#5C6355] tabular-nums">
                    {posCart.reduce((s, c) => s + c.quantity, 0)} items
                  </span>
                </div>

                {/* Order Mode & Table/Room */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Service Mode</label>
                    <select
                      value={posServiceMode}
                      onChange={(e) => setPosServiceMode(e.target.value as HospitalityServiceMode)}
                      className="w-full px-2.5 py-2 glass-input rounded-xl text-xs font-semibold text-[#31372B]"
                    >
                      <option value="dine_in">Dine-In</option>
                      <option value="takeaway">Takeaway</option>
                      <option value="room_service">Room Service</option>
                      <option value="event_dining">Event Dining</option>
                      <option value="catering">Catering</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Table / Room #</label>
                    <input
                      type="text"
                      value={posTableOrRoom}
                      onChange={(e) => setPosTableOrRoom(e.target.value)}
                      placeholder="e.g. Table 4 / Room 202"
                      className="w-full px-2.5 py-2 glass-input rounded-xl text-xs text-[#31372B]"
                    />
                  </div>
                </div>

                {/* Cart Lines */}
                <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                  {posCart.length === 0 ? (
                    <div className="py-7 text-center text-xs text-[#5C6355] glass-surface rounded-xl border border-dashed border-[#31372B]/20">
                      Select dishes or items from your menu to build an in-person bill.
                    </div>
                  ) : (
                    posCart.map(({ item, quantity }) => {
                      const maxAllowed = item.trackStock ? Number(item.stockQuantity ?? 0) : 999;
                      return (
                        <div key={item.id} className="p-2.5 glass-surface rounded-xl flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 grow">
                            <div className="font-bold text-[#31372B] truncate">{item.name}</div>
                            <div className="text-[10px] font-mono text-[#5C6355] tabular-nums">
                              {formatMoney(item.price, item.currency || activeCurrency)} &times; {quantity} = {formatMoney(item.price * quantity, item.currency || activeCurrency)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handlePosQty(item.id, quantity - 1)}
                              className="w-6 h-6 rounded-lg glass-btn-secondary flex items-center justify-center cursor-pointer"
                              aria-label={`Decrease quantity for ${item.name}`}
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-6 text-center font-mono font-bold tabular-nums">{quantity}</span>
                            <button
                              type="button"
                              disabled={quantity >= maxAllowed}
                              onClick={() => handlePosQty(item.id, quantity + 1)}
                              className="w-6 h-6 rounded-lg glass-btn-secondary disabled:opacity-40 flex items-center justify-center cursor-pointer"
                              aria-label={`Increase quantity for ${item.name}`}
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePosQty(item.id, 0)}
                              className="p-1 text-[#5C6355] hover:text-red-600 cursor-pointer"
                              aria-label={`Remove ${item.name} from bill`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Discount & Guest Inputs */}
                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#31372B]/10 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Discount</label>
                    <div className="flex gap-1">
                      <select
                        value={posDiscountType}
                        onChange={(e) => setPosDiscountType(e.target.value as 'percent' | 'fixed')}
                        className="px-2 py-1.5 glass-input rounded-xl text-xs font-semibold"
                      >
                        <option value="percent">%</option>
                        <option value="fixed">{activeCurrency}</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        max={posDiscountType === 'percent' ? 100 : undefined}
                        step="0.01"
                        value={posDiscountValue}
                        onChange={(e) => setPosDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 glass-input rounded-xl text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Guest Name</label>
                    <input
                      type="text"
                      value={posCustomerName}
                      onChange={(e) => setPosCustomerName(e.target.value)}
                      placeholder="Walk-in Guest"
                      className="w-full px-2.5 py-1.5 glass-input rounded-xl text-xs"
                    />
                  </div>
                </div>

                {/* Service charge / tax toggles if configured on Business Profile */}
                {(Number(details?.serviceChargePercent || 0) > 0 || Number(details?.taxPercent || 0) > 0) && (
                  <div className="flex items-center gap-4 text-[11px] text-[#5C6355]">
                    {Number(details?.serviceChargePercent || 0) > 0 && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={posApplyServiceCharge}
                          onChange={(e) => setPosApplyServiceCharge(e.target.checked)}
                          className="accent-[#F95C4B]"
                        />
                        <span>Service Charge ({details?.serviceChargePercent}%)</span>
                      </label>
                    )}
                    {Number(details?.taxPercent || 0) > 0 && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={posApplyTax}
                          onChange={(e) => setPosApplyTax(e.target.checked)}
                          className="accent-[#F95C4B]"
                        />
                        <span>Tax ({details?.taxPercent}%)</span>
                      </label>
                    )}
                  </div>
                )}

                {/* Totals Block */}
                <div className="glass-surface rounded-2xl p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#5C6355]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatMoney(posTotals.subtotal, activeCurrency)}</span>
                  </div>
                  {posTotals.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Discount</span>
                      <span className="font-mono tabular-nums">-{formatMoney(posTotals.discountAmount, activeCurrency)}</span>
                    </div>
                  )}
                  {posTotals.serviceChargeAmount > 0 && (
                    <div className="flex justify-between text-[#5C6355]">
                      <span>Service Charge ({posTotals.serviceChargePct}%)</span>
                      <span className="font-mono tabular-nums">{formatMoney(posTotals.serviceChargeAmount, activeCurrency)}</span>
                    </div>
                  )}
                  {posTotals.taxAmount > 0 && (
                    <div className="flex justify-between text-[#5C6355]">
                      <span>Tax ({posTotals.taxPct}%)</span>
                      <span className="font-mono tabular-nums">{formatMoney(posTotals.taxAmount, activeCurrency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold text-[#31372B] pt-2 border-t border-[#31372B]/12">
                    <span>Net Total</span>
                    <span className="font-mono text-[#C93B2B] tabular-nums">{formatMoney(posTotals.total, activeCurrency)}</span>
                  </div>
                </div>

                {/* Payment Method */}
                <div className="space-y-2 text-xs">
                  <label className="block text-[11px] font-semibold text-[#5C6355]">Payment Method</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'cash', label: 'Cash', icon: Banknote },
                      { id: 'card', label: 'Card', icon: CreditCard },
                      { id: 'qr', label: 'QR Pay', icon: QrCode },
                      { id: 'split', label: 'Split', icon: Split }
                    ].map((pm) => {
                      const PIcon = pm.icon;
                      const sel = posPaymentMethod === pm.id;
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => setPosPaymentMethod(pm.id as HospitalityPosPaymentMethod)}
                          className={`py-2 px-2 rounded-xl border text-[11px] font-semibold flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                            sel
                              ? 'bg-[#F95C4B]/12 border-[#F95C4B] text-[#C93B2B]'
                              : 'bg-[#FAF7EE]/65 border-[#31372B]/15 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45'
                          }`}
                        >
                          <PIcon className="w-3.5 h-3.5" />
                          <span>{pm.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {posPaymentMethod === 'cash' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Cash Tendered</label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={posAmountTendered}
                          onChange={(e) => setPosAmountTendered(e.target.value)}
                          placeholder={posTotals.total.toFixed(2)}
                          className="w-full px-2.5 py-1.5 glass-input rounded-xl text-xs font-mono tabular-nums"
                        />
                      </div>
                      <div className="glass-surface rounded-xl px-2.5 py-1.5 flex flex-col justify-center">
                        <span className="text-[10px] text-[#5C6355] font-semibold">Change Due</span>
                        <span className="font-mono font-bold text-xs text-emerald-700 tabular-nums">
                          {formatMoney(posTotals.changeDue, activeCurrency)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {posError && (
                  <div role="alert" className="p-2.5 rounded-xl bg-red-50/90 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{posError}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={posSubmitting || posCart.length === 0}
                  onClick={() => void handleSubmitPosBill()}
                  className="w-full min-h-[42px] px-4 py-2.5 findora-btn-coral text-xs font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {posSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>{posSubmitting ? 'Completing Bill...' : 'Complete & Save POS Bill'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Recent POS Sales Table */}
          <div className="findora-glass rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-base font-bold text-[#31372B]">Recent Hospitality POS Bills</h2>
              <span className="text-xs text-[#5C6355] tabular-nums">{posOrders.length} recorded</span>
            </div>
            {(sectionErrors.pos || sectionErrors.orders) && posOrders.length === 0 ? (
              <SectionLoadError
                compact
                title="POS History Unavailable"
                message={sectionErrors.pos || sectionErrors.orders}
                onRetry={() => void loadPortal(true)}
              />
            ) : posOrders.length === 0 ? (
              <p className="text-xs text-[#5C6355] py-4 text-center">No POS bills completed yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#31372B]/12 text-[#5C6355] font-semibold">
                    <tr>
                      <th className="py-2.5 pr-3">Bill #</th>
                      <th className="py-2.5 pr-3">Mode / Table</th>
                      <th className="py-2.5 pr-3">Items</th>
                      <th className="py-2.5 pr-3">Payment</th>
                      <th className="py-2.5 pr-3">Total</th>
                      <th className="py-2.5 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#31372B]/8">
                    {posOrders.slice(0, 15).map((ord) => (
                      <tr key={ord.id} className="hover:bg-[#FAF7EE]/60 transition-colors">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-[#31372B] tabular-nums">{ord.orderNumber}</td>
                        <td className="py-2.5 pr-3 capitalize">
                          {statusLabel(ord.serviceMode)}
                          {ord.tableOrRoom ? ` · ${ord.tableOrRoom}` : ''}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums">{ord.items.reduce((s, i) => s + i.quantity, 0)} items</td>
                        <td className="py-2.5 pr-3 capitalize font-mono text-[11px]">{ord.paymentMethod}</td>
                        <td className="py-2.5 pr-3 font-mono font-bold tabular-nums">{formatMoney(ord.totalAmount, ord.currency)}</td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setReceiptOrder(ord)}
                            className="px-2.5 py-1 glass-btn-secondary text-[#31372B] rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Printer className="w-3 h-3 text-[#C93B2B]" />
                            <span>View</span>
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

      {/* ===================================================================== */}
      {/* TAB 2: FOOD & PRODUCT LISTINGS */}
      {/* ===================================================================== */}
      {activeTab === 'menu' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row gap-2 grow">
              <div className="relative grow max-w-md">
                <Search className="w-4 h-4 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Search menu items, dishes, or SKU..."
                  className="w-full pl-9 pr-3 py-2 glass-input rounded-xl text-xs"
                />
              </div>
              <select
                value={menuCatFilter}
                onChange={(e) => setMenuCatFilter(e.target.value)}
                className="px-3 py-2 glass-input rounded-xl text-xs font-semibold"
              >
                <option value="all">All Categories</option>
                {MENU_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={openCreateMenuModal}
              className="min-h-[38px] px-4 py-2 findora-btn-coral text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Food / Product</span>
            </button>
          </div>

          {sectionErrors.menu && menuItems.length === 0 ? (
            <SectionLoadError
              title="Unable to Load Menu Items"
              message={sectionErrors.menu}
              onRetry={() => void loadPortal(true)}
            />
          ) : filteredMenuItems.length === 0 ? (
            <div className="findora-glass rounded-3xl border border-dashed border-[#31372B]/20 p-12 text-center space-y-2.5">
              <Utensils className="w-8 h-8 text-[#5C6355] mx-auto" />
              <h3 className="font-editorial text-base font-bold text-[#31372B]">No Menu Items Yet</h3>
              <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                Add dishes, drinks, desserts, or packaged products sold by your hotel or restaurant. Active items immediately become available in your POS register and customer discovery.
              </p>
              <button
                type="button"
                onClick={openCreateMenuModal}
                className="mt-1 px-4 py-2 findora-btn-coral text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add First Dish / Item</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredMenuItems.map((item) => (
                <div key={item.id} className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="aspect-16/9 bg-gradient-to-br from-[#F6F4F1] to-[#E8DEC8]/60 relative overflow-hidden border-b border-[#31372B]/10">
                      {item.imageUrl && !brokenImages[item.id] ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenImages((prev) => ({ ...prev, [item.id]: true }))}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-[#5C6355] gap-1 text-xs">
                          <ImageIcon className="w-5 h-5 opacity-45" />
                          <span>{item.name}</span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#C93B2B] flex items-center gap-1.5 flex-wrap">
                            <span>{item.category}</span>
                            <span className="text-[#31372B]/30" aria-hidden="true">·</span>
                            <span className={item.isAvailable ? 'text-emerald-700' : 'text-amber-800'}>
                              {item.isAvailable ? 'Available' : 'Paused'}
                            </span>
                          </div>
                          <h3 className="font-bold text-sm text-[#31372B] truncate mt-0.5">{item.name}</h3>
                        </div>
                      </div>

                      {item.description && (
                        <p className="text-xs text-[#5C6355] line-clamp-2">{item.description}</p>
                      )}

                      <div className="text-[11px] text-[#5C6355] space-y-0.5">
                        {item.servingSize && <div>Serving: {item.servingSize}</div>}
                        {item.prepTimeMinutes != null && <div className="tabular-nums">Prep time: {item.prepTimeMinutes} mins</div>}
                        {item.dietaryTags.length > 0 && <div>Dietary: {item.dietaryTags.join(', ')}</div>}
                        {item.trackStock && (
                          <div className="tabular-nums font-medium text-[#31372B]">
                            Stock Remaining: {item.stockQuantity ?? 0}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-[#FAF7EE]/45 border-t border-[#31372B]/10 flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sm text-[#31372B] tabular-nums">
                      {formatMoney(item.price, item.currency)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={togglingMenuId === item.id}
                        onClick={() => void handleToggleMenuAvailability(item)}
                        className="px-2.5 py-1 glass-btn-secondary rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {item.isAvailable ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditMenuModal(item)}
                        className="p-1.5 glass-btn-secondary rounded-lg text-[#31372B] cursor-pointer"
                        aria-label={`Edit ${item.name}`}
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMenuItem(item)}
                        className="p-1.5 glass-btn-secondary hover:bg-red-50 hover:text-red-700 rounded-lg text-[#5C6355] cursor-pointer"
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: HOSPITALITY SERVICES */}
      {/* ===================================================================== */}
      {activeTab === 'services' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-base font-bold text-[#31372B]">Hospitality Services &amp; Packages</h2>
              <p className="text-xs text-[#5C6355]">
                Publish dine-in packages, takeaway, catering, room service, banquet events, or table/room booking options.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateServiceModal}
              className="min-h-[38px] px-4 py-2 findora-btn-coral text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Hospitality Service</span>
            </button>
          </div>

          {sectionErrors.services && services.length === 0 ? (
            <SectionLoadError
              title="Unable to Load Hospitality Services"
              message={sectionErrors.services}
              onRetry={() => void loadPortal(true)}
            />
          ) : services.length === 0 ? (
            <div className="findora-glass rounded-3xl border border-dashed border-[#31372B]/20 p-12 text-center space-y-2.5">
              <ConciergeBell className="w-8 h-8 text-[#5C6355] mx-auto" />
              <h3 className="font-editorial text-base font-bold text-[#31372B]">No Hospitality Services Published</h3>
              <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                Create real offerings like Catering Packages, Room Service, Private Dining, or Table Reservations so customers can discover and book you.
              </p>
              <button
                type="button"
                onClick={openCreateServiceModal}
                className="mt-1 px-4 py-2 findora-btn-coral text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Service</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {services.map((srv) => {
                const isAvail = srv.is_available !== false && srv.isAvailable !== false;
                const imgSrc = srv.imageUrl || srv.image_url;
                const kindLabel = HOSPITALITY_SERVICE_KINDS.find((k) => k.value === srv.subcategory)?.label || 'Hospitality Service';

                return (
                  <div key={srv.id} className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col justify-between">
                    <div>
                      <div className="aspect-16/9 bg-gradient-to-br from-[#F6F4F1] to-[#E8DEC8]/60 border-b border-[#31372B]/10 overflow-hidden">
                        {imgSrc && !brokenImages[srv.id] ? (
                          <img
                            src={imgSrc}
                            alt={srv.title}
                            referrerPolicy="no-referrer"
                            onError={() => setBrokenImages((prev) => ({ ...prev, [srv.id]: true }))}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-[#5C6355] gap-1 text-xs">
                            <ConciergeBell className="w-5 h-5 opacity-45" />
                            <span>{srv.title}</span>
                          </div>
                        )}
                      </div>

                      <div className="p-4 space-y-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#C93B2B] flex items-center gap-1.5 flex-wrap">
                            <span>{kindLabel}</span>
                            <span className="text-[#31372B]/30" aria-hidden="true">·</span>
                            <span className={isAvail ? 'text-emerald-700' : 'text-amber-800'}>
                              {isAvail ? 'Active' : 'Paused'}
                            </span>
                          </div>
                          <h3 className="font-bold text-sm text-[#31372B] truncate mt-0.5">{srv.title}</h3>
                        </div>
                        {srv.description && <p className="text-xs text-[#5C6355] line-clamp-2">{srv.description}</p>}
                        {(srv.serviceAreaText || srv.service_area) && (
                          <div className="text-[11px] text-[#5C6355] flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#C93B2B]" />
                            <span className="truncate">Area: {srv.serviceAreaText || srv.service_area}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="px-4 py-3 bg-[#FAF7EE]/45 border-t border-[#31372B]/10 flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-sm text-[#31372B] tabular-nums">
                        {srv.priceType === 'quote'
                          ? 'Custom Quote'
                          : `${formatMoney(srv.basePrice ?? srv.price ?? 0, srv.currency || activeCurrency)}${srv.unit ? ` / ${srv.unit}` : ''}`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={togglingServiceId === srv.id}
                          onClick={() => void handleToggleServiceAvailability(srv)}
                          className="px-2.5 py-1 glass-btn-secondary rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {isAvail ? 'Pause' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditServiceModal(srv)}
                          className="p-1.5 glass-btn-secondary rounded-lg cursor-pointer"
                          aria-label={`Edit ${srv.title}`}
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteService(srv)}
                          className="p-1.5 glass-btn-secondary hover:bg-red-50 hover:text-red-700 rounded-lg text-[#5C6355] cursor-pointer"
                          aria-label={`Delete ${srv.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* ===================================================================== */}
      {/* TAB 4: ORDERS & BOOKINGS */}
      {/* ===================================================================== */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-base font-bold text-[#31372B]">Customer Orders &amp; Reservations</h2>
              <p className="text-xs text-[#5C6355]">
                Manage dining reservations, catering inquiries, room bookings, and customer food orders for your venue.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              {[
                { id: 'all', label: 'All' },
                { id: 'open', label: 'Active' },
                { id: 'completed', label: 'Completed' },
                { id: 'cancelled', label: 'Cancelled' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    orderFilter === f.id
                      ? 'bg-[#31372B] text-[#FAF7EE]'
                      : 'bg-[#FAF7EE]/65 border border-[#31372B]/12 text-[#31372B] hover:bg-[#E8DEC8]/45'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {(sectionErrors.orders || sectionErrors.bookings) && bookingsAndOrders.length === 0 ? (
            <SectionLoadError
              title="Unable to Load Orders &amp; Bookings"
              message={sectionErrors.orders || sectionErrors.bookings}
              onRetry={() => void loadPortal(true)}
            />
          ) : filteredOrdersBookings.length === 0 ? (
            <div className="findora-glass rounded-3xl border border-dashed border-[#31372B]/20 p-12 text-center space-y-2">
              <ClipboardList className="w-8 h-8 text-[#5C6355] mx-auto" />
              <h3 className="font-editorial text-base font-bold text-[#31372B]">No Matching Orders or Bookings</h3>
              <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                Customer table reservations, service inquiries, and online menu orders for this venue appear here in real time.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrdersBookings.map((rec) => (
                <div key={`${rec.source}-${rec.id}`} className="findora-glass rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span className="font-mono font-bold text-[#31372B] tabular-nums">{rec.referenceCode}</span>
                      <span className="text-[#31372B]/30" aria-hidden="true">·</span>
                      <span className={`font-semibold capitalize ${statusTextStyle(rec.status)}`}>
                        {statusLabel(rec.status)}
                      </span>
                      <span className="text-[#31372B]/30" aria-hidden="true">·</span>
                      <span className="font-semibold text-[#5C6355] capitalize">
                        {statusLabel(rec.source === 'order' ? (rec.serviceMode || 'Online Order') : (rec.serviceTitle || rec.bookingType))}
                      </span>
                    </div>

                    <div className="text-xs text-[#31372B] font-semibold">
                      {rec.customerName}
                      {rec.customerPhone ? <span className="text-[#5C6355] font-normal"> · {rec.customerPhone}</span> : null}
                      {rec.tableOrRoom ? <span className="text-[#5C6355] font-normal"> · {rec.tableOrRoom}</span> : null}
                    </div>

                    {rec.items && rec.items.length > 0 && (
                      <div className="text-xs text-[#5C6355]">
                        Items: {rec.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                      </div>
                    )}

                    {(rec.scheduledDate || rec.address) && (
                      <div className="text-[11px] text-[#5C6355] flex flex-wrap gap-3">
                        {rec.scheduledDate && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3" />
                            {rec.scheduledDate}{rec.scheduledTime ? ` at ${rec.scheduledTime}` : ''}
                          </span>
                        )}
                        {rec.address && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {rec.address}
                          </span>
                        )}
                      </div>
                    )}

                    {rec.notes && <p className="text-xs text-[#5C6355]">Guest Note: {rec.notes}</p>}
                    {rec.providerNotes && <p className="text-xs text-[#C93B2B]">Venue Response: {rec.providerNotes}</p>}
                  </div>

                  <div className="flex items-center md:flex-col md:items-end justify-between gap-2 shrink-0">
                    <div className="text-right">
                      {rec.totalAmount > 0 && (
                        <div className="font-mono font-bold text-sm text-[#31372B] tabular-nums">
                          {formatMoney(rec.totalAmount, rec.currency)}
                        </div>
                      )}
                      <div className="text-[10px] text-[#5C6355] tabular-nums">
                        {new Date(rec.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOrderRecord(rec);
                        setOrderNextStatus(rec.status || 'confirmed');
                        setOrderResponseNote(rec.providerNotes || '');
                      }}
                      className="min-h-[34px] px-3.5 py-1.5 findora-btn-coral text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      Manage Status
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: BUSINESS PROFILE */}
      {/* ===================================================================== */}
      {activeTab === 'profile' && (
        <form onSubmit={(e) => void handleSaveProfile(e)} className="findora-glass rounded-3xl p-5 sm:p-6 space-y-6">
          <div className="border-b border-[#31372B]/10 pb-3.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-base font-bold text-[#31372B]">Hotel / Restaurant Business Profile</h2>
              <p className="text-xs text-[#5C6355]">Configure venue details, dining capabilities, map coordinates, and default POS tax/service charge rates.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Venue / Business Name *</label>
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                className="w-full px-3 py-2 glass-input rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Establishment Type</label>
              <select
                value={pVenueType}
                onChange={(e) => setPVenueType(e.target.value)}
                className="w-full px-3 py-2 glass-input rounded-xl font-semibold"
              >
                {VENUE_TYPES.map((v) => (
                  <option key={v.value} value={v.value}>{v.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Contact Phone</label>
              <input
                type="tel"
                value={pPhone}
                onChange={(e) => setPPhone(e.target.value)}
                placeholder="+94 77 000 0000"
                className="w-full px-3 py-2 glass-input rounded-xl font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Opening Hours</label>
              <input
                type="text"
                value={pHours}
                onChange={(e) => setPHours(e.target.value)}
                placeholder="07:00 - 23:00 Daily"
                className="w-full px-3 py-2 glass-input rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Cuisines or Room Categories</label>
              <input
                type="text"
                value={pCuisinesOrRooms}
                onChange={(e) => setPCuisinesOrRooms(e.target.value)}
                placeholder="e.g. Sri Lankan, Seafood, Deluxe Rooms"
                className="w-full px-3 py-2 glass-input rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Seating / Room Capacity</label>
                <input
                  type="number"
                  min={0}
                  value={pCapacity}
                  onChange={(e) => setPCapacity(e.target.value)}
                  placeholder="60"
                  className="w-full px-3 py-2 glass-input rounded-xl font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Billing Currency</label>
                <select
                  value={pCurrency}
                  onChange={(e) => setPCurrency(e.target.value)}
                  className="w-full px-3 py-2 glass-input rounded-xl font-semibold"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold text-[#31372B] mb-1">Venue Description</label>
              <textarea
                rows={3}
                value={pDescription}
                onChange={(e) => setPDescription(e.target.value)}
                placeholder="Describe your kitchen specialties, atmosphere, dining experience, or hotel hospitality..."
                className="w-full px-3 py-2 glass-input rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">City</label>
              <input
                type="text"
                value={pCity}
                onChange={(e) => setPCity(e.target.value)}
                className="w-full px-3 py-2 glass-input rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1 tabular-nums">Service Radius ({pRadius} km)</label>
              <input
                type="range"
                min={1}
                max={100}
                value={pRadius}
                onChange={(e) => setPRadius(Number(e.target.value))}
                className="w-full accent-[#F95C4B] mt-2"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold text-[#31372B] mb-1">Address &amp; Map Location</label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={pAddress}
                  onChange={(e) => setPAddress(e.target.value)}
                  placeholder="Street address"
                  className="grow px-3 py-2 glass-input rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => setIsMapOpen(true)}
                  className="px-3.5 py-2 glass-btn-secondary text-[#31372B] font-semibold rounded-xl inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                >
                  <MapPin className="w-4 h-4 text-[#C93B2B]" />
                  <span>{pLat && pLng ? 'Update Map Pin' : 'Pick Map Pin'}</span>
                </button>
              </div>
              {pLat != null && pLng != null && (
                <p className="text-[11px] font-mono text-[#5C6355] mt-1 tabular-nums">
                  GPS Pin: {pLat.toFixed(5)}, {pLng.toFixed(5)}
                </p>
              )}
            </div>
          </div>

          {/* Service Options Checkboxes */}
          <div className="pt-3 border-t border-[#31372B]/10 space-y-2.5 text-xs">
            <div className="font-bold text-[#31372B]">Supported Venue Services</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { label: 'Dine-In', checked: pDineIn, set: setPDineIn },
                { label: 'Takeaway', checked: pTakeaway, set: setPTakeaway },
                { label: 'Table / Room Booking', checked: pReservations, set: setPReservations },
                { label: 'Halal Certified', checked: pHalal, set: setPHalal },
                { label: 'Catering', checked: pCatering, set: setPCatering },
                { label: 'Room Service', checked: pRoomService, set: setPRoomService },
                { label: 'Event Dining', checked: pEventDining, set: setPEventDining },
                { label: 'Delivery Available', checked: pDelivery, set: setPDelivery }
              ].map((opt) => (
                <label key={opt.label} className="flex items-center gap-2 p-2.5 rounded-xl glass-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={opt.checked}
                    onChange={(e) => opt.set(e.target.checked)}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-medium text-[#31372B]">{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Billing Defaults */}
          <div className="pt-3 border-t border-[#31372B]/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Service Charge (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={pServiceChargePct}
                onChange={(e) => setPServiceChargePct(e.target.value)}
                className="w-full px-3 py-2 glass-input rounded-xl font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Tax / VAT (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={pTaxPct}
                onChange={(e) => setPTaxPct(e.target.value)}
                className="w-full px-3 py-2 glass-input rounded-xl font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Min Order ({pCurrency})</label>
              <input
                type="number"
                min={0}
                step="1"
                value={pMinOrder}
                onChange={(e) => setPMinOrder(e.target.value)}
                className="w-full px-3 py-2 glass-input rounded-xl font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Avg Prep Time (mins)</label>
              <input
                type="number"
                min={0}
                value={pPrepMins}
                onChange={(e) => setPPrepMins(e.target.value)}
                className="w-full px-3 py-2 glass-input rounded-xl font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={pSaving}
              className="min-h-[40px] px-5 py-2 findora-btn-coral text-xs font-bold rounded-xl inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {pSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{pSaving ? 'Saving Profile...' : 'Save Business Profile'}</span>
            </button>
          </div>
        </form>
      )}
        </>
      )}

      {/* ===================================================================== */}
      {/* MODAL: ADD / EDIT MENU ITEM */}
      {/* ===================================================================== */}
      {isMenuModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-[#31372B]/10 flex items-center justify-between sticky top-0 bg-[#FAF7EE]/95 backdrop-blur-md z-10">
              <h3 className="font-editorial text-base font-bold text-[#31372B]">
                {editingMenuId ? 'Edit Food / Product Listing' : 'Add Food / Product Listing'}
              </h3>
              <button type="button" onClick={closeMenuModalSafely} className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveMenuItem(e)} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Item Name *</label>
                  <input
                    type="text"
                    required
                    value={mName}
                    onChange={(e) => setMName(e.target.value)}
                    placeholder="e.g. Grilled Lagoon Prawns"
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Menu Category</label>
                  <select
                    value={mCategory}
                    onChange={(e) => setMCategory(e.target.value)}
                    className="w-full px-3 py-2 glass-input rounded-xl font-semibold"
                  >
                    {MENU_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Price ({activeCurrency}) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={mPrice}
                    onChange={(e) => setMPrice(e.target.value)}
                    className="w-full px-3 py-2 glass-input rounded-xl font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Serving Size / Portion</label>
                  <input
                    type="text"
                    value={mServingSize}
                    onChange={(e) => setMServingSize(e.target.value)}
                    placeholder="e.g. Regular · 350g / Serves 2"
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Prep Time (minutes)</label>
                  <input
                    type="number"
                    min={0}
                    value={mPrepTime}
                    onChange={(e) => setMPrepTime(e.target.value)}
                    placeholder="15"
                    className="w-full px-3 py-2 glass-input rounded-xl font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Item SKU / Code (Optional)</label>
                  <input
                    type="text"
                    value={mSku}
                    onChange={(e) => setMSku(e.target.value)}
                    placeholder="e.g. MN-104"
                    className="w-full px-3 py-2 glass-input rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={mDescription}
                  onChange={(e) => setMDescription(e.target.value)}
                  placeholder="Ingredients, sides included, or serving notes..."
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>

              {/* Availability & Stock tracking */}
              <div className="p-3.5 glass-surface rounded-2xl space-y-2.5">
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mAvailable}
                      onChange={(e) => setMAvailable(e.target.checked)}
                      className="accent-[#F95C4B]"
                    />
                    <span>Available for POS &amp; Discovery</span>
                  </label>
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mTrackStock}
                      onChange={(e) => setMTrackStock(e.target.checked)}
                      className="accent-[#F95C4B]"
                    />
                    <span>Track Available Portions / Stock</span>
                  </label>
                </div>
                {mTrackStock && (
                  <div className="max-w-[200px]">
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Stock Quantity</label>
                    <input
                      type="number"
                      min={0}
                      value={mStockQty}
                      onChange={(e) => setMStockQty(e.target.value)}
                      className="w-full px-3 py-1.5 glass-input rounded-xl font-mono tabular-nums"
                    />
                  </div>
                )}
              </div>

              {/* Dietary tags */}
              <div className="space-y-1.5">
                <label className="block font-semibold text-[#31372B]">Dietary &amp; Menu Attributes</label>
                <div className="flex flex-wrap gap-2">
                  {DIETARY_TAG_OPTIONS.map((tag) => {
                    const active = mDietaryTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setMDietaryTags((prev) =>
                            prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#31372B] border-[#31372B] text-[#FAF7EE]'
                            : 'bg-[#FAF7EE]/70 border-[#31372B]/15 text-[#5C6355] hover:text-[#31372B]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ImageKit Upload */}
              <ServiceImageUpload
                uploadType="hospitality_menu"
                providerId={effectiveProviderId}
                label="Dish / Product Photo (ImageKit)"
                value={mImageUrl ? { url: mImageUrl, fileId: mImageFileId || undefined, filePath: mImageFilePath || undefined } : null}
                onUploadStart={() => setMUploadingImage(true)}
                onUploadComplete={(asset) => {
                  setMUploadingImage(false);
                  if (mSessionUploadedFileId && mSessionUploadedFileId !== asset.fileId && effectiveProviderId) {
                    void ImageKitService.deleteImage(mSessionUploadedFileId, { providerId: effectiveProviderId });
                  } else if (mImageFileId && mImageFileId !== mSessionUploadedFileId) {
                    setMPendingRemovedFileId(mImageFileId);
                  }
                  setMSessionUploadedFileId(asset.fileId || null);
                  setMImageUrl(asset.url);
                  setMImageFileId(asset.fileId || null);
                  setMImageFilePath(asset.filePath || null);
                }}
                onRemove={() => {
                  if (mSessionUploadedFileId && effectiveProviderId) {
                    void ImageKitService.deleteImage(mSessionUploadedFileId, { providerId: effectiveProviderId });
                    setMSessionUploadedFileId(null);
                  } else if (mImageFileId) {
                    setMPendingRemovedFileId(mImageFileId);
                  }
                  setMImageUrl('');
                  setMImageFileId(null);
                  setMImageFilePath(null);
                }}
              />

              {mError && (
                <div role="alert" className="p-2.5 rounded-xl bg-red-50/90 border border-red-200 text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{mError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#31372B]/10">
                <button
                  type="button"
                  onClick={closeMenuModalSafely}
                  className="px-4 py-2 glass-btn-secondary rounded-xl font-semibold text-[#5C6355] cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={mSaving || mUploadingImage}
                  className="px-4 py-2 findora-btn-coral font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {mSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingMenuId ? 'Save Changes' : 'Create Menu Item'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: ADD / EDIT HOSPITALITY SERVICE */}
      {/* ===================================================================== */}
      {isServiceModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-[#31372B]/10 flex items-center justify-between sticky top-0 bg-[#FAF7EE]/95 backdrop-blur-md z-10">
              <h3 className="font-editorial text-base font-bold text-[#31372B]">
                {editingServiceId ? 'Edit Hospitality Service' : 'Add Hospitality Service'}
              </h3>
              <button type="button" onClick={closeServiceModalSafely} className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveService(e)} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Service Title *</label>
                  <input
                    type="text"
                    required
                    value={sTitle}
                    onChange={(e) => setSTitle(e.target.value)}
                    placeholder="e.g. Corporate Event Catering"
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Service Type</label>
                  <select
                    value={sKind}
                    onChange={(e) => setSKind(e.target.value)}
                    className="w-full px-3 py-2 glass-input rounded-xl font-semibold"
                  >
                    {HOSPITALITY_SERVICE_KINDS.map((k) => (
                      <option key={k.value} value={k.value}>{k.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Pricing Mode</label>
                  <select
                    value={sPricingType}
                    onChange={(e) => setSPricingType(e.target.value as any)}
                    className="w-full px-3 py-2 glass-input rounded-xl font-semibold"
                  >
                    <option value="fixed">Fixed Price</option>
                    <option value="hourly">Hourly Rate</option>
                    <option value="range">Starting From / Range</option>
                    <option value="quote">Custom Quote on Inquiry</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Price ({activeCurrency})</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={sPrice}
                    onChange={(e) => setSPrice(e.target.value)}
                    disabled={sPricingType === 'quote'}
                    className="w-full px-3 py-2 glass-input rounded-xl font-mono tabular-nums disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Billing Unit (Optional)</label>
                  <input
                    type="text"
                    value={sUnit}
                    onChange={(e) => setSUnit(e.target.value)}
                    placeholder="e.g. per guest / per night / per event"
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Service Area</label>
                  <input
                    type="text"
                    value={sServiceArea}
                    onChange={(e) => setSServiceArea(e.target.value)}
                    placeholder="e.g. Colombo & Negombo"
                    className="w-full px-3 py-2 glass-input rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={sDescription}
                  onChange={(e) => setSDescription(e.target.value)}
                  placeholder="Describe what is included, guest capacity, lead time, and booking terms..."
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>

              <div className="flex flex-wrap gap-4 p-3.5 glass-surface rounded-2xl">
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sAvailable}
                    onChange={(e) => setSAvailable(e.target.checked)}
                    className="accent-[#F95C4B]"
                  />
                  <span>Published &amp; Available for Customers</span>
                </label>
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sInstantBooking}
                    onChange={(e) => setSInstantBooking(e.target.checked)}
                    className="accent-[#F95C4B]"
                  />
                  <span>Allow Instant Booking Inquiries</span>
                </label>
              </div>

              <ServiceImageUpload
                uploadType="hospitality_service"
                providerId={effectiveProviderId}
                label="Service Showcase Image (ImageKit)"
                value={sImageUrl ? { url: sImageUrl, fileId: sImageFileId || undefined, filePath: sImageFilePath || undefined } : null}
                onUploadStart={() => setSUploadingImage(true)}
                onUploadComplete={(asset) => {
                  setSUploadingImage(false);
                  if (sSessionUploadedFileId && sSessionUploadedFileId !== asset.fileId && effectiveProviderId) {
                    void ImageKitService.deleteImage(sSessionUploadedFileId, { providerId: effectiveProviderId });
                  } else if (sImageFileId && sImageFileId !== sSessionUploadedFileId) {
                    setSPendingRemovedFileId(sImageFileId);
                  }
                  setSSessionUploadedFileId(asset.fileId || null);
                  setSImageUrl(asset.url);
                  setSImageFileId(asset.fileId || null);
                  setSImageFilePath(asset.filePath || null);
                }}
                onRemove={() => {
                  if (sSessionUploadedFileId && effectiveProviderId) {
                    void ImageKitService.deleteImage(sSessionUploadedFileId, { providerId: effectiveProviderId });
                    setSSessionUploadedFileId(null);
                  } else if (sImageFileId) {
                    setSPendingRemovedFileId(sImageFileId);
                  }
                  setSImageUrl('');
                  setSImageFileId(null);
                  setSImageFilePath(null);
                }}
              />

              {sError && (
                <div role="alert" className="p-2.5 rounded-xl bg-red-50/90 border border-red-200 text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{sError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#31372B]/10">
                <button
                  type="button"
                  onClick={closeServiceModalSafely}
                  className="px-4 py-2 glass-btn-secondary rounded-xl font-semibold text-[#5C6355] cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sSaving || sUploadingImage}
                  className="px-4 py-2 findora-btn-coral font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {sSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingServiceId ? 'Save Changes' : 'Create Service'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: MANAGE ORDER / BOOKING STATUS */}
      {/* ===================================================================== */}
      {selectedOrderRecord && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-[#31372B]/10 flex items-center justify-between">
              <h3 className="font-editorial text-base font-bold text-[#31372B]">Update {selectedOrderRecord.referenceCode}</h3>
              <button type="button" onClick={() => setSelectedOrderRecord(null)} className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleUpdateOrderBooking(e)} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Status</label>
                <select
                  value={orderNextStatus}
                  onChange={(e) => setOrderNextStatus(e.target.value)}
                  className="w-full px-3 py-2 glass-input rounded-xl font-semibold"
                >
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  {selectedOrderRecord.source === 'order' && <option value="preparing">Preparing in Kitchen</option>}
                  {selectedOrderRecord.source === 'order' && <option value="ready_for_pickup">Ready for Pickup / Dispatch</option>}
                  {selectedOrderRecord.source === 'booking' && <option value="in_progress">In Progress / Seated</option>}
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Venue Response / Kitchen Note</label>
                <textarea
                  rows={3}
                  value={orderResponseNote}
                  onChange={(e) => setOrderResponseNote(e.target.value)}
                  placeholder="Optional confirmation note, table assignment, or prep update..."
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#31372B]/10">
                <button
                  type="button"
                  onClick={() => setSelectedOrderRecord(null)}
                  className="px-4 py-2 glass-btn-secondary rounded-xl font-semibold text-[#5C6355] cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={orderUpdating}
                  className="px-4 py-2 findora-btn-coral font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {orderUpdating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Update</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: POS RECEIPT */}
      {/* ===================================================================== */}
      {receiptOrder && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-[#31372B]/10 flex items-center justify-between">
              <div className="font-editorial font-bold text-base text-[#31372B] flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#C93B2B]" />
                <span>POS Bill Receipt</span>
              </div>
              <button type="button" onClick={() => setReceiptOrder(null)} className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-xs">
              <div className="text-center border-b border-dashed border-[#31372B]/20 pb-3 space-y-0.5">
                <div className="font-editorial font-bold text-base text-[#31372B]">{provider?.businessName || provider?.name}</div>
                {provider?.address && <div className="text-[#5C6355]">{provider.address}</div>}
                {provider?.phone && (
                  <div className="text-[#5C6355] inline-flex items-center gap-1 justify-center font-mono">
                    <Phone className="w-3 h-3" /> {provider.phone}
                  </div>
                )}
              </div>

              <div className="flex justify-between text-[#5C6355] font-mono tabular-nums">
                <span>Bill: {receiptOrder.orderNumber}</span>
                <span>{new Date(receiptOrder.createdAt).toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-[#31372B]">
                <span className="capitalize">{statusLabel(receiptOrder.serviceMode)}{receiptOrder.tableOrRoom ? ` (${receiptOrder.tableOrRoom})` : ''}</span>
                <span>{receiptOrder.customerName || 'Walk-in Guest'}</span>
              </div>

              <div className="border-y border-dashed border-[#31372B]/20 py-2.5 space-y-1.5">
                {receiptOrder.items.map((it, idx) => (
                  <div key={`${it.menuItemId}-${idx}`} className="flex justify-between gap-2">
                    <span className="truncate">{it.quantity} &times; {it.name}</span>
                    <span className="font-mono tabular-nums shrink-0">{formatMoney(it.totalPrice, receiptOrder.currency)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[#5C6355]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatMoney(receiptOrder.subtotal, receiptOrder.currency)}</span>
                </div>
                {receiptOrder.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="font-mono tabular-nums">-{formatMoney(receiptOrder.discountAmount, receiptOrder.currency)}</span>
                  </div>
                )}
                {receiptOrder.serviceChargeAmount > 0 && (
                  <div className="flex justify-between text-[#5C6355]">
                    <span>Service Charge</span>
                    <span className="font-mono tabular-nums">{formatMoney(receiptOrder.serviceChargeAmount, receiptOrder.currency)}</span>
                  </div>
                )}
                {receiptOrder.taxAmount > 0 && (
                  <div className="flex justify-between text-[#5C6355]">
                    <span>Tax</span>
                    <span className="font-mono tabular-nums">{formatMoney(receiptOrder.taxAmount, receiptOrder.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm text-[#31372B] pt-1.5 border-t border-[#31372B]/12">
                  <span>Total Paid ({receiptOrder.paymentMethod.toUpperCase()})</span>
                  <span className="font-mono text-[#C93B2B] tabular-nums">{formatMoney(receiptOrder.totalAmount, receiptOrder.currency)}</span>
                </div>
                {receiptOrder.paymentMethod === 'cash' && (
                  <div className="flex justify-between text-[#5C6355] text-[11px] font-mono tabular-nums">
                    <span>Tendered: {formatMoney(receiptOrder.amountTendered, receiptOrder.currency)}</span>
                    <span>Change: {formatMoney(receiptOrder.changeDue, receiptOrder.currency)}</span>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 glass-btn-secondary text-[#31372B] font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5 text-[#C93B2B]" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptOrder(null)}
                  className="px-4 py-2 findora-btn-coral font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: GOOGLE MAP PIN PICKER */}
      {/* ===================================================================== */}
      {isMapOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#31372B]/10 flex items-center justify-between">
              <h3 className="font-editorial text-base font-bold text-[#31372B]">Set Venue GPS Location</h3>
              <button type="button" onClick={() => setIsMapOpen(false)} className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5">
              <GoogleMapPinPicker
                initialLat={pLat ?? undefined}
                initialLng={pLng ?? undefined}
                initialAddress={pAddress}
                onConfirm={(coords) => {
                  setPLat(coords.latitude);
                  setPLng(coords.longitude);
                  if (coords.formattedAddress) setPAddress(coords.formattedAddress);
                  if (coords.city) setPCity(coords.city);
                  setIsMapOpen(false);
                }}
                onCancel={() => setIsMapOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HospitalityDashboard;
