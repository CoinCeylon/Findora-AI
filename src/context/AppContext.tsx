import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { 
  UserRole, 
  ProductCategory, 
  Store, 
  Product, 
  ProductImage, 
  BasketItem, 
  Order, 
  OrderStatus, 
  PriceStockAuditEntry, 
  CurrencyRate, 
  VideoAnalysisJob, 
  VideoDetectionMatch, 
  VideoShoppingEstimateSummary,
  UserLocation, 
  CustomerPreferences, 
  ReportedDataIssue,
  CategoryDefinition,
  ActiveView,
  AuthUser,
  PaymentMethod,
  PosOrder,
  PosOrderItem,
  AccountType,
  ApprovalStatus,
  StoreAdminApplication,
  MaintenanceState,
  MaintenanceModeConfig,
  ServiceProvider,
  ServiceProviderType,
  ServiceListing,
  UnifiedDiscoveryItem,
  DiscoveryFilterType,
  TaxonomyCategory,
  CatalogSortOption,
  AccountDeletionPreview,
  AccountDeletionOutcome
} from '../types';
import { ProductService } from '../services/productService';
import { MarketplaceService } from '../services/marketplaceService';
import { supabase, isSupabaseConfigured } from '../utils/supabaseClient';
import {
  sanitizeUserErrorMessage,
  FRIENDLY_LISTINGS_ERROR,
  FRIENDLY_SERVICE_UNAVAILABLE_ERROR
} from '../utils/safeErrorMessages';
import {
  GlobalCurrencySettings,
  ExchangeRateData,
  INITIAL_EXCHANGE_DATA,
  fetchLiveExchangeRates,
  convertCurrency,
  formatCurrencyAmount,
} from '../utils/currencyService';
import {
  calculateDistanceKm,
  formatDistance,
  getStoreDistanceToCustomer,
  isStoreServingLocation
} from '../utils/geoUtils';
import { extractOptimizedVideoPreviewFrames } from '../utils/videoFrameExtractor';
import {
  MAX_DISCOVERY_RADIUS_KM,
  getApprovedStoresWithin3km,
  getCandidateProductsWithin3km,
  matchDetectionAgainstCandidate,
  explainUnmatchedReason
} from '../utils/productMatching';
import { 
  CATEGORIES, 
  INITIAL_CURRENCY_RATES 
} from '../data/referenceData';

interface AppContextType {
  // Authentication & Session
  currentUser: AuthUser | null;
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  isPasswordRecovery: boolean;
  setIsPasswordRecovery: (val: boolean) => void;
  verificationNotice: {
    type: 'success' | 'expired' | 'unconfirmed';
    message: string;
    email?: string;
  } | null;
  setVerificationNotice: (notice: {
    type: 'success' | 'expired' | 'unconfirmed';
    message: string;
    email?: string;
  } | null) => void;
  resendVerificationEmail: (email: string) => Promise<{
    success: boolean;
    error?: string;
    message?: string;
    rateLimited?: boolean;
    cooldownSeconds?: number;
    alreadyConfirmed?: boolean;
    deliveryStatus?: string;
    deliveryNotice?: string;
  }>;
  verifyOtp: (email: string, token: string) => Promise<{
    success: boolean;
    error?: string;
    isRateLimited?: boolean;
    isExpired?: boolean;
    isNetworkError?: boolean;
  }>;
  signIn: (email: string, password: string, role?: UserRole) => Promise<{ 
    success: boolean; 
    error?: string; 
    isEmailUnconfirmed?: boolean; 
    unconfirmedEmail?: string; 
  }>;
  signUp: (userData: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    phoneNumber?: string;
    accountType?: AccountType;
    providerType?: ServiceProviderType;
    retailCategory?: ProductCategory | 'all';
    providerName?: string;
    serviceRadiusKm?: number;
    qualifications?: string;
    categoryDetails?: Record<string, any>;
    pricingModel?: string;
    basePrice?: number;
    operatingHours?: string;
    profileImageUrl?: string;
    storeName?: string;
    storeCity?: string;
    storeAddress?: string;
    storeLocation?: {
      province?: string;
      district?: string;
      dsDivision?: string;
      gnDivision?: string;
      city?: string;
      postalCode?: string;
      provinceId?: string;
      districtId?: string;
      dsDivisionId?: string;
      gnDivisionId?: string;
      locationId?: string;
    };
    latitude?: number;
    longitude?: number;
    formattedAddress?: string;
    placeId?: string;
  }) => Promise<{ 
    success: boolean; 
    error?: string; 
    requiresEmailConfirmation?: boolean; 
    isPendingMerchant?: boolean;
    email?: string;
    isExistingUser?: boolean;
    isRateLimited?: boolean;
    isDatabaseError?: boolean;
    isNetworkError?: boolean;
    deliveryStatus?: string;
    deliveryNotice?: string;
  }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  updateUserPassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  updateUserProfile: (updates: { full_name?: string; phone?: string }) => Promise<{ success: boolean; error?: string }>;
  refreshUserProfile: () => Promise<AuthUser | null>;
  getAccountDeletionPreview: () => Promise<{ success: boolean; preview?: AccountDeletionPreview; error?: string; code?: string }>;
  reauthenticateForAccountDeletion: (password: string) => Promise<{ success: boolean; reauthToken?: string; expiresAt?: string; error?: string }>;
  deleteOwnAccount: (params: { reauthToken: string; confirmPhrase: string; explicitConfirmed: boolean }) => Promise<AccountDeletionOutcome>;
  retryAccountDeletionCleanup: () => Promise<AccountDeletionOutcome>;
  authUsers: AuthUser[];

  // Auth & Roles
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  currentStoreAdminStoreId: string;
  setCurrentStoreAdminStoreId: (storeId: string) => void;
  authorizedStoresForAdmin: Store[];

  // Location & FX
  location: UserLocation;
  setLocation: (loc: UserLocation) => void;
  customerPreferences: CustomerPreferences;
  setCustomerPreferences: React.Dispatch<React.SetStateAction<CustomerPreferences>>;
  currencyRates: CurrencyRate[];
  globalCurrency: GlobalCurrencySettings;
  setGlobalCurrency: (settings: Partial<GlobalCurrencySettings>) => void;
  exchangeData: ExchangeRateData;
  refreshExchangeRates: () => Promise<void>;
  formatPrice: (amount: number, currency: string) => string;
  formatDisplayPrice: (amount: number, fromCurrency: string) => {
    convertedAmount: number;
    formatted: string;
    originalFormatted: string;
    rate: number;
    fromCurrency: string;
    toCurrency: string;
    source: string;
    updatedAt: string;
    isSameCurrency: boolean;
  };
  getConvertedEstimate: (amount: number, fromCurrency: string, toCurrency: string) => {
    convertedAmount: number;
    formatted: string;
    rate: number;
    source: string;
    updatedAt: string;
  } | null;

  // Catalog & Stores
  categories: CategoryDefinition[];
  stores: Store[];
  products: Product[];
  isProductsLoading: boolean;
  productsError: string | null;
  isStoresLoading: boolean;
  storesError: string | null;
  loadProducts: () => Promise<void>;
  loadStores: () => Promise<void>;
  relinkApprovedStore: () => Promise<{ success: boolean; storeId?: string; error?: string }>;
  activeStoresInLocation: Store[];
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedCategory: ProductCategory | 'all';
  setSelectedCategory: (cat: ProductCategory | 'all') => void;
  filterAttributes: Record<string, string>;
  setFilterAttribute: (key: string, val: string) => void;
  clearFilterAttributes: () => void;
  onlyInStock: boolean;
  setOnlyInStock: (val: boolean) => void;
  onlyLocalDelivery: boolean;
  setOnlyLocalDelivery: (val: boolean) => void;
  priceRange: [number, number];
  setPriceRange: (range: [number, number]) => void;
  sortOption: CatalogSortOption;
  setSortOption: (opt: CatalogSortOption) => void;
  filteredProducts: Product[];

  // Video AI Pipeline & Shopping Estimate
  videoJobs: VideoAnalysisJob[];
  activeVideoJob: VideoAnalysisJob | null;
  activeVideoJobEstimateSummary: VideoShoppingEstimateSummary | null;
  setActiveVideoJobId: (id: string | null) => void;
  startVideoAnalysis: (params: {
    videoFile?: File;
    videoUrl?: string;
    videoTitle?: string;
    sourceType: 'file_upload' | 'public_url';
    retentionHours: number;
    consentGiven: boolean;
  }) => Promise<string>;
  cancelVideoAnalysis: (jobId: string) => void;
  retryVideoAnalysis: (jobId: string) => void;
  confirmDetectionMatch: (jobId: string, detectionId: string, matchedProductId?: string) => void;
  refineDetectionQuery: (jobId: string, detectionId: string, newQuery: string) => void;
  deleteVideoJob: (jobId: string) => void;
  updateDetectionQuantity: (jobId: string, detectionId: string, newQty: number, newUnit?: string) => void;
  updateDetectionDetails: (jobId: string, detectionId: string, updates: Partial<{
    label: string;
    requiredQuantity: number;
    requiredUnit: string;
    category: ProductCategory;
    notes: string;
    matchedProductId: string;
  }>) => void;
  toggleDetectionAlreadyOwned: (jobId: string, detectionId: string) => void;
  updateDetectionMatchProduct: (jobId: string, detectionId: string, productId: string) => void;
  addCustomDetectionItem: (jobId: string, item: {
    label: string;
    category: ProductCategory;
    requiredQuantity: number;
    requiredUnit: string;
    notes?: string;
  }) => void;
  removeDetectionItem: (jobId: string, detectionId: string) => void;
  addEstimateToBasket: (jobId: string, onlyUnowned?: boolean) => void;

  // Basket & Checkout
  basket: BasketItem[];
  addToBasket: (product: Product, quantity?: number) => void;
  updateBasketItemQty: (productId: string, quantity: number) => void;
  removeFromBasket: (productId: string) => void;
  clearBasket: () => void;
  isStoreEligibleForAddress: (store: Store, postalCode?: string) => boolean;
  getStoreDistance: (store: Store) => number | null;
  isStoreServingCustomer: (store: Store) => { isEligible: boolean; distanceKm: number | null; radiusKm: number; reason: string; explanation: string };
  calculateStoreDeliveryFee: (store: Store, subtotal: number, postalCode?: string) => number;
  placeOrder: (params: any) => Promise<Order>;
  createOrder?: any;

  // Orders
  orders: Order[];
  isOrdersLoading: boolean;
  ordersError: string | null;
  loadOrders: () => Promise<void>;
  activeOrder: Order | null;
  setActiveOrderId: (id: string | null) => void;
  updateOrderStatus: (orderId: string, newStatus: OrderStatus, note?: string) => void;

  // Store Admin Operations
  updateStoreProfile: (storeId: string, updates: Partial<Store>) => Promise<void>;
  deleteStore: (storeId: string) => Promise<{ success: boolean; error?: string; message?: string }>;
  createProduct: (productData: Omit<Product, 'id' | 'lastUpdatedAt'> & { id?: string }) => Promise<Product>;
  updateProduct: (productId: string, updates: Partial<Product>) => Promise<void>;
  updateProductPriceAndStock: (
    productId: string, 
    newPrice: number, 
    newStockState: Product['stockState'], 
    newQuantity: number
  ) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  auditLogs: PriceStockAuditEntry[];
  auditLogsError: string | null;
  loadAuditLogs: (storeId?: string) => Promise<void>;

  // POS (Point of Sale) Operations
  posOrders: PosOrder[];
  isPosOrdersLoading: boolean;
  posOrdersError: string | null;
  loadPosOrders: (storeId?: string) => Promise<void>;
  recordPosSale: (order: PosOrder) => Promise<{ success: boolean; error?: string }>;
  fetchStorePosOrders: (storeId: string) => Promise<PosOrder[]>;

  // Platform Admin Governance
  setStoreStatus: (storeId: string, status: 'pending' | 'approved' | 'suspended') => void;
  listPendingStoreAdminApplications: (status?: string) => Promise<{ success: boolean; applications: any[]; counts?: any; error?: string }>;
  reviewStoreAdminApplication: (applicantId: string, decision: 'approved' | 'rejected' | 'suspended' | 'pending', rejectionReason?: string) => Promise<{ success: boolean; confirmed?: boolean; error?: string; failingStage?: string; failingOperation?: string; pgCode?: string; storeId?: string; providerId?: string | null; store?: any }>;
  listAllPlatformApplications: (status?: string) => Promise<{ success: boolean; applications: any[]; counts?: any; error?: string }>;
  reviewPlatformApplication: (applicantId: string, decision: 'approved' | 'rejected' | 'suspended' | 'pending', rejectionReason?: string) => Promise<{ success: boolean; confirmed?: boolean; error?: string; storeId?: string; providerId?: string | null; store?: any }>;
  reportedIssues: ReportedDataIssue[];
  submitDataIssue: (issue: Omit<ReportedDataIssue, 'id' | 'submittedAt' | 'status'>) => void;
  resolveDataIssue: (issueId: string, resolution: 'resolved' | 'dismissed') => void;

  // Maintenance Mode (Master Admin only)
  maintenanceState: MaintenanceState;
  refreshMaintenanceState: () => Promise<MaintenanceState>;
  setMaintenanceMode: (config: { isEnabled: boolean; message?: string; estimatedReturnTime?: string | null }) => Promise<{ success: boolean; error?: string; maintenance?: any }>;

  // Saved Items & Recipes (Available for authenticated users)
  savedProductIds: string[];
  savedRecipeJobIds: string[];
  toggleSaveProduct: (productId: string) => { success: boolean; requiresAuth?: boolean };
  toggleSaveRecipe: (jobId: string) => { success: boolean; requiresAuth?: boolean };
  isProductSaved: (productId: string) => boolean;
  isRecipeSaved: (jobId: string) => boolean;

  // Modals & Navigation Helpers
  isLocationModalOpen: boolean;
  setIsLocationModalOpen: (open: boolean) => void;
  isCurrencyModalOpen: boolean;
  setIsCurrencyModalOpen: (open: boolean) => void;
  selectedDetailProductId: string | null;
  selectedDetailServiceId: string | null;
  selectedDetailService: ServiceListing | null;
  detailReturnView: ActiveView;
  openProductDetail: (productId: string) => void;
  openServiceDetail: (serviceOrId: ServiceListing | string) => void;
  goBackFromDetail: () => void;
  updateListingRatingSummary: (
    listingType: 'product' | 'service',
    listingId: string,
    summary: { averageRating: number | null; reviewCount: number }
  ) => void;
  isBasketOpen: boolean;
  setIsBasketOpen: (open: boolean) => void;
  cartNotification: { message: string; timestamp: number } | null;
  clearCartNotification: () => void;
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;

  // Services & Unified Marketplace
  serviceProviders: ServiceProvider[];
  serviceListings: ServiceListing[];
  isServicesLoading: boolean;
  servicesError: string | null;
  providersError: string | null;
  unifiedDiscoveryItems: UnifiedDiscoveryItem[];
  isDiscoveryLoading: boolean;
  discoveryError: string | null;
  discoveryFilterType: DiscoveryFilterType;
  setDiscoveryFilterType: (type: DiscoveryFilterType) => void;
  discoveryCategory: string;
  setDiscoveryCategory: (cat: string) => void;
  loadDiscoveryItems: () => Promise<void>;
  loadServiceProviders: () => Promise<void>;
  loadServiceListings: () => Promise<void>;
  registerServiceProvider: (data: Partial<ServiceProvider>) => Promise<{ success: boolean; provider?: ServiceProvider; error?: string }>;
  createServiceListing: (data: Partial<ServiceListing>) => Promise<{ success: boolean; listing?: ServiceListing; error?: string }>;
  updateServiceListing: (id: string, data: Partial<ServiceListing>) => Promise<{ success: boolean; listing?: ServiceListing; error?: string }>;
  deleteServiceListing: (id: string) => Promise<{ success: boolean; error?: string }>;
  fetchMyProviderProfile: () => Promise<{ success: boolean; provider?: ServiceProvider; listings?: ServiceListing[]; bookings?: any[]; stats?: any; sectionErrors?: Record<string, string>; error?: string }>;
  saveProviderProfile: (data: Partial<ServiceProvider>) => Promise<{ success: boolean; provider?: ServiceProvider; error?: string }>;
  fetchProviderBookings: (filter?: { providerId?: string; customerId?: string; status?: string }) => Promise<any[]>;
  updateBookingStatus: (id: string, status: string, details?: { proofOfDelivery?: string; notes?: string; vehicleDetails?: string }) => Promise<{ success: boolean; booking?: any; error?: string }>;
  bookService: (payload: any) => Promise<{ success: boolean; booking?: any; error?: string }>;
  // Shared Database-backed Taxonomy Categories
  taxonomyCategories: TaxonomyCategory[];
  isTaxonomyLoading: boolean;
  loadTaxonomyCategories: () => Promise<TaxonomyCategory[]>;
}

export const INITIAL_AUTH_USERS: AuthUser[] = [];

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Authentication & Session
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.location.hash.includes('type=recovery') || window.location.search.includes('type=recovery');
    }
    return false;
  });
  const [verificationNotice, setVerificationNotice] = useState<{
    type: 'success' | 'expired' | 'unconfirmed';
    message: string;
    email?: string;
  } | null>(null);

  // Backward-compatible authUsers array
  const authUsers: AuthUser[] = useMemo(() => currentUser ? [currentUser] : [], [currentUser]);

  // Purge deprecated fake localStorage auth data & stale marketplace caches while preserving user cart/prefs/auth session
  useEffect(() => {
    try {
      const legacyMarketplaceKeys = [
        'findora_auth_users',
        'findora_passwords_map',
        'findora_mock_cache',
        'findora_products',
        'findora_stores',
        'findora_orders',
        'findora_pos_orders',
        'findora_catalog_cache',
        'findora_discovery_cache',
        'findora_services_cache',
        'findora_providers_cache',
        'findora_demo_seeded'
      ];
      legacyMarketplaceKeys.forEach((k) => localStorage.removeItem(k));
      if (typeof window !== 'undefined' && 'caches' in window) {
        window.caches.keys().then((keys) => {
          keys.forEach((key) => {
            if (key.includes('api') || key.includes('discovery') || key.includes('products') || key.includes('stores')) {
              window.caches.delete(key).catch(() => {});
            }
          });
        }).catch(() => {});
      }
    } catch (e) {}
  }, []);

  // Helper to fetch profile from public.profiles with authenticated Bearer token & retry backoff
  const fetchProfile = async (userId: string, retries = 3): Promise<any | null> => {
    for (let attempt = 0; attempt < retries; attempt++) {
      // 1. Try authenticated server endpoint first (merges auth.users metadata + public.profiles + collections)
      try {
        let authHeader: Record<string, string> = {};
        if (supabase) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) {
            authHeader['Authorization'] = `Bearer ${session.access_token}`;
          }
        }
        if (authHeader['Authorization']) {
          const res = await fetch(`/api/auth/profile/${encodeURIComponent(userId)}`, {
            headers: authHeader,
            cache: 'no-store'
          });
          if (res.ok) {
            const json = await res.json();
            if (json.success && json.profile) {
              return json.profile;
            }
          }
        }
      } catch (_e) {}

      // 2. Direct Supabase query as fallback
      if (supabase) {
        try {
          // 1. Try querying with user_id first (matching target schema)
          let { data, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('user_id', userId)
            .maybeSingle();

          // 2. Fallback to id when user_id column is missing OR no row matched user_id
          if (!data && (!error || error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('does not exist'))) {
            const fallbackRes = await supabase
              .from('profiles')
              .select('*')
              .eq('id', userId)
              .maybeSingle();
            if (fallbackRes.data || !error) {
              data = fallbackRes.data;
              error = fallbackRes.error;
            }
          }

          if (data) {
            return data;
          }
          if (error) {
            console.warn('Direct profile fetch from Supabase returned error:', error.message);
          }
        } catch (e) {
          console.warn('Profile fetch exception:', e);
        }
      }

      if (attempt < retries - 1) {
        await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
      }
    }
    return null;
  };

  const classifySupabaseAuthEmailError = (err: any) => {
    const rawMessage = String(err?.message || err?.error_description || 'Authentication email request failed.');
    const msg = rawMessage.toLowerCase();
    const status = Number(err?.status || err?.statusCode || 0);
    const code = String(err?.code || '').toLowerCase();

    if (
      msg.includes('already registered') ||
      msg.includes('already exists') ||
      msg.includes('user already registered') ||
      status === 422
    ) {
      return {
        isExistingUser: true,
        isRateLimited: false,
        isAlreadyConfirmed: false,
        isNetworkError: false,
        deliveryStatus: 'existing_user',
        message: 'An account with this email address already exists. Please sign in or resend your verification code if unconfirmed.'
      };
    }

    if (
      status === 429 ||
      code === 'over_email_send_rate_limit' ||
      msg.includes('rate limit') ||
      msg.includes('too many requests') ||
      msg.includes('only request this after') ||
      msg.includes('421')
    ) {
      const secMatch = rawMessage.match(/(\d+)\s*seconds?/i);
      const cooldownSeconds = secMatch ? Math.max(1, parseInt(secMatch[1], 10)) : 60;
      return {
        isExistingUser: false,
        isRateLimited: true,
        isAlreadyConfirmed: false,
        isNetworkError: false,
        cooldownSeconds,
        deliveryStatus: 'rate_limited',
        message: `Verification email rate limit reached. Please wait ${cooldownSeconds} seconds before trying again.`
      };
    }

    if (msg.includes('already confirmed') || msg.includes('already verified')) {
      return {
        isExistingUser: false,
        isRateLimited: false,
        isAlreadyConfirmed: true,
        isNetworkError: false,
        deliveryStatus: 'already_confirmed',
        message: 'This email address is already verified. Please sign in.'
      };
    }

    if (
      msg.includes('535') ||
      msg.includes('534') ||
      msg.includes('badcredentials') ||
      msg.includes('authentication failed') ||
      msg.includes('username and password not accepted') ||
      msg.includes('invalid login')
    ) {
      return {
        isExistingUser: false,
        isRateLimited: false,
        isAlreadyConfirmed: false,
        isNetworkError: false,
        deliveryStatus: 'provider_error',
        message: 'SMTP authentication failed at the configured email provider. Please check Supabase Auth SMTP settings and Auth logs.'
      };
    }

    if (
      msg.includes('unverified') ||
      msg.includes('sender') ||
      msg.includes('from address') ||
      msg.includes('550 5.7.1') ||
      msg.includes('not authorized to send')
    ) {
      return {
        isExistingUser: false,
        isRateLimited: false,
        isAlreadyConfirmed: false,
        isNetworkError: false,
        deliveryStatus: 'provider_error',
        message: 'The configured SMTP sender address was rejected or is unverified. Check Supabase Auth SMTP sender settings and provider logs.'
      };
    }

    if (
      msg.includes('550 5.1.1') ||
      msg.includes('recipient') ||
      msg.includes('user unknown') ||
      msg.includes('mailbox unavailable') ||
      msg.includes('invalid address')
    ) {
      return {
        isExistingUser: false,
        isRateLimited: false,
        isAlreadyConfirmed: false,
        isNetworkError: false,
        deliveryStatus: 'provider_error',
        message: 'The recipient email address was rejected by the mail provider. Please check the email address for typos.'
      };
    }

    if (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('network request failed') ||
      msg.includes('load failed')
    ) {
      return {
        isExistingUser: false,
        isRateLimited: false,
        isAlreadyConfirmed: false,
        isNetworkError: true,
        deliveryStatus: 'network_error',
        message: 'Network connection error while contacting authentication service. Please check your connection and try again.'
      };
    }

    if (
      status >= 500 ||
      msg.includes('error sending confirmation email') ||
      msg.includes('error sending') ||
      msg.includes('smtp') ||
      msg.includes('dial tcp') ||
      msg.includes('connection refused') ||
      msg.includes('timeout') ||
      msg.includes('tls')
    ) {
      return {
        isExistingUser: false,
        isRateLimited: false,
        isAlreadyConfirmed: false,
        isNetworkError: false,
        deliveryStatus: 'provider_error',
        message: `Supabase Auth could not send the confirmation email via Custom SMTP (${rawMessage}). Inspect Supabase Auth logs and your SMTP provider logs before retrying.`
      };
    }

    return {
      isExistingUser: false,
      isRateLimited: false,
      isAlreadyConfirmed: false,
      isNetworkError: false,
      deliveryStatus: 'provider_error',
      message: rawMessage
    };
  };

  const profileToAuthUser = (authUser: any, profile: any | null): AuthUser => {
    const rawMeta = authUser.user_metadata || {};
    const appMeta = authUser.app_metadata || {};
    const isConfirmed = Boolean(authUser.email_confirmed_at || authUser.confirmed_at);
    const userEmail = String(profile?.email || authUser.email || '').trim().toLowerCase();

    // STRICT MASTER ADMIN RULE: ONLY confirmed ffahamra@gmail.com is Master Admin
    const isMasterAdmin = Boolean(isConfirmed && userEmail === 'ffahamra@gmail.com');

    const isPlatformApprover = Boolean(
      !isMasterAdmin &&
      isConfirmed &&
      (profile?.is_platform_approver === true || appMeta.is_platform_approver === true)
    );

    const normalizeClientProviderType = (raw: any): ServiceProviderType | undefined => {
      const s = String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
      if (!s) return undefined;
      if (
        s === 'beauty' ||
        s === 'beauty_parlour' ||
        s === 'beauty_parlor' ||
        s === 'beauty_salon' ||
        s === 'beauty_&_bridal' ||
        s === 'beauty_and_bridal' ||
        s === 'bridal' ||
        s === 'bridal_dressing' ||
        s === 'bridal_studio' ||
        s === 'parlour' ||
        s === 'parlor'
      ) {
        return 'beauty_parlour';
      }
      if (s === 'hair_salon' || s === 'hair_and_grooming_salon' || s === 'hair_&_grooming_salon' || s === 'barber') return 'salon';
      if (s === 'delivery_courier' || s === 'courier') return 'delivery';
      if (s === 'ayurvedic_shop' || s === 'ayurveda') return 'ayurvedic';
      if (s === 'carpentry' || s === 'woodwork') return 'carpenter';
      if (s === 'architecture') return 'architect';
      if (s === 'auto_mechanic' || s === 'auto_repair' || s === 'vehicle_repair' || s === 'motor_mechanic' || s === 'garage') return 'mechanic';
      return s as ServiceProviderType;
    };

    // The server exposes the trusted provider specialty as `provider_type`, while
    // older profile rows may only have `requested_provider_type`. Use that
    // server-returned field to select the correct workspace; approval and access
    // still come exclusively from the trusted profile/app metadata below.
    const providerType = normalizeClientProviderType(
      profile?.provider_type ||
      profile?.requested_provider_type ||
      profile?.requestedProviderType ||
      profile?.category_details?.provider_type ||
      appMeta.provider_type ||
      // The signup metadata may supply the selected specialty when an older
      // profile row lacks the new column. It is used only for UI specialization;
      // approval and every privileged API remain server-verified.
      rawMeta.requested_provider_type
    ) || undefined;
    const rawAccountType = profile?.account_type || appMeta.account_type || (profile?.role === 'admin' ? 'store_admin' : 'customer');
    const knownAccountTypes: AccountType[] = [
      'customer',
      'store_admin',
      'service_provider',
      'driver',
      'educational_provider',
      'employer',
      'job_seeker',
      'platform_approver',
      'master_admin'
    ];
    const hasRecognizedAccountType = knownAccountTypes.includes(rawAccountType as AccountType);
    const normalizedBaseAccountType: AccountType = isMasterAdmin
      ? 'master_admin'
      : isPlatformApprover
      ? 'platform_approver'
      : (hasRecognizedAccountType ? (rawAccountType as AccountType) : 'customer');

    // Normalize service_provider accounts with specialized account-level providerType slugs cleanly
    const accountType: AccountType =
      normalizedBaseAccountType === 'service_provider' && providerType === 'driver'
        ? 'driver'
        : normalizedBaseAccountType === 'service_provider' && (providerType === 'tutor' || providerType === 'institute')
        ? 'educational_provider'
        : normalizedBaseAccountType === 'service_provider' && providerType === 'employer'
        ? 'employer'
        : normalizedBaseAccountType;

    const retailCategory = (profile?.retail_category || appMeta.retail_category || 'all') as ProductCategory | 'all';
    const isDriverAccount = Boolean(
      !isMasterAdmin &&
      !isPlatformApprover &&
      (accountType === 'driver' ||
        (accountType === 'service_provider' && String(providerType || '').toLowerCase() === 'driver'))
    );
    const isPartnerOrDriver = Boolean(
      !isMasterAdmin &&
      !isPlatformApprover &&
      (isDriverAccount ||
        accountType === 'store_admin' ||
        accountType === 'service_provider' ||
        accountType === 'educational_provider' ||
        accountType === 'employer')
    );

    const resolvedRawApproval = approvalStatusCheck(profile?.approval_status || appMeta.approval_status);
    const isAmbiguousRole = Boolean(
      !isMasterAdmin &&
      !isPlatformApprover &&
      (!hasRecognizedAccountType ||
        // A stale ambiguity flag must not override a specialty that the trusted
        // profile endpoint has resolved. Keep the guard only when type is absent.
        (profile?.is_ambiguous_role === true && accountType !== 'store_admin' && !providerType) ||
        (accountType === 'service_provider' &&
          resolvedRawApproval === 'approved' &&
          !providerType))
    );

    function approvalStatusCheck(raw: any): ApprovalStatus {
      return raw === 'approved' || raw === 'rejected' || raw === 'suspended' || raw === 'pending'
        ? raw
        : (isPartnerOrDriver ? 'pending' : 'approved');
    }

    // Never trust browser-submitted user_metadata for approval status or privileged roles
    const approvalStatus: ApprovalStatus = isMasterAdmin
      ? 'approved'
      : approvalStatusCheck(profile?.approval_status || appMeta.approval_status);

    const rejectionReason = profile?.rejection_reason || appMeta.rejection_reason || undefined;
    const reviewedBy = profile?.reviewed_by || appMeta.reviewed_by || undefined;
    const reviewedAt = profile?.reviewed_at || appMeta.reviewed_at || undefined;

    const requestedStoreName = profile?.requested_store_name || rawMeta.requested_store_name || undefined;
    const requestedStoreCity = profile?.requested_store_city || rawMeta.requested_store_city || undefined;
    const providerId = profile?.provider_id || appMeta.provider_id || undefined;
    const requestedProviderName = profile?.requested_provider_name || rawMeta.requested_provider_name || undefined;
    const requestedProviderType = normalizeClientProviderType(
      profile?.requested_provider_type || profile?.requestedProviderType || profile?.provider_type || rawMeta.requested_provider_type
    ) || undefined;
    const serviceRadiusKm = profile?.service_radius_km != null ? Number(profile.service_radius_km) : (rawMeta.service_radius_km != null ? Number(rawMeta.service_radius_km) : undefined);
    const qualifications = profile?.qualifications || rawMeta.qualifications || undefined;
    const categoryDetails = profile?.category_details || rawMeta.category_details || undefined;

    const isApprovedPartner = Boolean(
      isPartnerOrDriver &&
      isConfirmed &&
      approvalStatus === 'approved'
    );
    const isApprovedDriver = Boolean(isDriverAccount && isApprovedPartner);

    const resolvedRole: UserRole = isMasterAdmin
      ? 'master_admin'
      : isPlatformApprover
      ? 'platform_approver'
      : isApprovedDriver
      ? 'driver'
      : isApprovedPartner
      ? 'admin'
      : 'customer';

    return {
      id: authUser.id,
      name: profile?.display_name || profile?.full_name || rawMeta.display_name || rawMeta.full_name || authUser.email?.split('@')[0] || 'User',
      email: profile?.email || authUser.email || '',
      role: resolvedRole,
      accountType,
      providerType,
      retailCategory,
      providerId,
      approvalStatus,
      rejectionReason,
      reviewedBy,
      reviewedAt,
      isPlatformApprover,
      isMasterAdmin,
      isDriver: isApprovedDriver,
      isAmbiguousRole,
      requestedStoreName,
      requestedStoreCity,
      requestedProviderName,
      requestedProviderType,
      serviceRadiusKm,
      qualifications,
      categoryDetails,
      storeId: !isMasterAdmin ? (profile?.store_id || appMeta.store_id || undefined) : undefined,
      phone: profile?.phone || rawMeta.phone || undefined,
      latitude: profile?.latitude !== undefined && profile?.latitude !== null ? Number(profile.latitude) : (rawMeta.latitude !== undefined && rawMeta.latitude !== null ? Number(rawMeta.latitude) : undefined),
      longitude: profile?.longitude !== undefined && profile?.longitude !== null ? Number(profile.longitude) : (rawMeta.longitude !== undefined && rawMeta.longitude !== null ? Number(rawMeta.longitude) : undefined),
      formattedAddress: profile?.formatted_address || rawMeta.formatted_address || undefined,
      placeId: profile?.place_id || rawMeta.place_id || undefined,
      createdAt: profile?.created_at || authUser.created_at || new Date().toISOString(),
      updatedAt: profile?.updated_at || undefined
    };
  };

  // Current user role
  const [currentRole, setCurrentRole] = useState<UserRole>('customer');
  const [currentStoreAdminStoreId, setCurrentStoreAdminStoreId] = useState<string>('');

  // Active view with bidirectional URL hash & browser history (popstate/hashchange) sync
  const parseUrlHashRoute = (): {
    view: AppContextType['activeView'];
    productId: string | null;
    serviceId: string | null;
  } => {
    try {
      if (typeof window !== 'undefined') {
        const rawHash = window.location.hash.replace(/^#/, '').trim();
        const hash = rawHash.toLowerCase();
        const search = window.location.search ? window.location.search.toLowerCase() : '';

        // Critical Auth recovery and verification callbacks must always be honored
        const isAuthCallback =
          hash === 'recovery' || hash === 'forgot_password' || hash === 'reset_password' ||
          search.includes('type=recovery') || search.includes('type=signup') || search.includes('error_code');

        if (isAuthCallback) {
          if (hash === 'sign_up' || hash === 'signup' || hash === 'register' || hash === 'create_account') return { view: 'sign_up', productId: null, serviceId: null };
          if (hash === 'recovery' || hash === 'forgot_password' || hash === 'reset_password') return { view: 'recovery', productId: null, serviceId: null };
          return { view: 'sign_in', productId: null, serviceId: null };
        }

        // Parameterized full-page detail deep links (#product/<id>, #service/<id>)
        if (hash.startsWith('product/')) {
          const pid = decodeURIComponent(rawHash.slice('product/'.length)).trim();
          if (pid) return { view: 'product_detail', productId: pid, serviceId: null };
        }
        if (hash.startsWith('service/')) {
          const sid = decodeURIComponent(rawHash.slice('service/'.length)).trim();
          if (sid) return { view: 'service_detail', productId: null, serviceId: sid };
        }

        if (hash.startsWith('qr-tag/')) {
          return { view: 'lost_found', productId: null, serviceId: null };
        }

        // Detect mobile device or installed PWA
        const isMobileDevice = window.innerWidth < 768 || /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
        const isStandalonePWA = (
          window.matchMedia('(display-mode: standalone)').matches ||
          (window.navigator as any).standalone === true ||
          document.referrer.includes('android-app://') ||
          search.includes('source=pwa')
        );
        const pwaSessionKey = 'findora_pwa_session_active';
        const isFreshLaunch = (isStandalonePWA || isMobileDevice) && !sessionStorage.getItem(pwaSessionKey);

        const isNotificationTargetHash = ['admin', 'platform_approvals', 'driver', 'orders', 'order_tracking', 'lost_found'].includes(hash);
        if (isFreshLaunch) {
          sessionStorage.setItem(pwaSessionKey, 'true');
          if (isNotificationTargetHash) {
            return { view: hash as ActiveView, productId: null, serviceId: null };
          }
          if (hash && hash !== 'home') {
            try {
              window.history.replaceState(null, '', window.location.pathname + '#home');
            } catch (e) {}
          }
          return { view: 'home', productId: null, serviceId: null };
        }

        // Normal navigation parsing
        if (hash === 'sign_up' || hash === 'signup' || hash === 'register' || hash === 'create_account') return { view: 'sign_up', productId: null, serviceId: null };
        if (hash === 'sign_in' || hash === 'signin' || hash === 'login') return { view: 'sign_in', productId: null, serviceId: null };
        if (hash === 'recovery' || hash === 'forgot_password' || hash === 'reset_password') return { view: 'recovery', productId: null, serviceId: null };
        if (hash === 'auth') return { view: 'sign_in', productId: null, serviceId: null };
        if (['home', 'catalog', 'education', 'jobs', 'video_analysis', 'video_ai', 'store_comparison', 'comparison', 'checkout', 'orders', 'order_tracking', 'profile', 'admin', 'platform_approvals', 'pending_approval', 'basket', 'trip_planner', 'ayurveda', 'crop_health', 'mental_wellbeing', 'rides', 'driver', 'lost_found', 'rentals', 'sign_language'].includes(hash)) {
          return { view: hash as ActiveView, productId: null, serviceId: null };
        }
      }
    } catch (e) {}
    return { view: 'home', productId: null, serviceId: null };
  };

  const initialRoute = useMemo(() => parseUrlHashRoute(), []);
  const [activeView, setActiveViewState] = useState<AppContextType['activeView']>(initialRoute.view);
  const [selectedDetailProductId, setSelectedDetailProductId] = useState<string | null>(initialRoute.productId);
  const [selectedDetailServiceId, setSelectedDetailServiceId] = useState<string | null>(initialRoute.serviceId);
  const [selectedDetailService, setSelectedDetailService] = useState<ServiceListing | null>(null);
  const [detailReturnView, setDetailReturnView] = useState<ActiveView>('catalog');
  const detailReturnScrollYRef = React.useRef<number>(0);

  const setActiveView = (view: AppContextType['activeView']) => {
    setActiveViewState(view);
    if (view !== 'product_detail') setSelectedDetailProductId(null);
    if (view !== 'service_detail') {
      setSelectedDetailServiceId(null);
      setSelectedDetailService(null);
    }
    try {
      if (typeof window !== 'undefined') {
        const targetHash = `#${view}`;
        if (window.location.hash !== targetHash) {
          window.history.pushState({ view }, '', targetHash);
        }
      }
    } catch (e) {}
  };

  const openProductDetail = (productId: string) => {
    if (!productId) return;
    if (activeView !== 'product_detail' && activeView !== 'service_detail') {
      setDetailReturnView(activeView);
      if (typeof window !== 'undefined') {
        detailReturnScrollYRef.current = window.scrollY || 0;
      }
    }
    setSelectedDetailServiceId(null);
    setSelectedDetailService(null);
    setSelectedDetailProductId(productId);
    setActiveViewState('product_detail');
    try {
      if (typeof window !== 'undefined') {
        const targetHash = `#product/${encodeURIComponent(productId)}`;
        if (window.location.hash !== targetHash) {
          window.history.pushState({ view: 'product_detail', productId }, '', targetHash);
        }
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    } catch (e) {}
  };

  const openServiceDetail = (serviceOrId: ServiceListing | string) => {
    const sid = typeof serviceOrId === 'string' ? serviceOrId : serviceOrId?.id;
    if (!sid) return;
    if (activeView !== 'product_detail' && activeView !== 'service_detail') {
      setDetailReturnView(activeView);
      if (typeof window !== 'undefined') {
        detailReturnScrollYRef.current = window.scrollY || 0;
      }
    }
    setSelectedDetailProductId(null);
    setSelectedDetailServiceId(sid);
    setSelectedDetailService(typeof serviceOrId === 'string' ? null : serviceOrId);
    setActiveViewState('service_detail');
    try {
      if (typeof window !== 'undefined') {
        const targetHash = `#service/${encodeURIComponent(sid)}`;
        if (window.location.hash !== targetHash) {
          window.history.pushState({ view: 'service_detail', serviceId: sid }, '', targetHash);
        }
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    } catch (e) {}
  };

  const goBackFromDetail = () => {
    const target = detailReturnView && detailReturnView !== 'product_detail' && detailReturnView !== 'service_detail'
      ? detailReturnView
      : 'catalog';
    const savedScrollY = detailReturnScrollYRef.current;
    setActiveView(target);
    if (typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedScrollY, behavior: 'auto' });
      });
    }
  };

  const updateListingRatingSummary = (
    listingType: 'product' | 'service',
    listingId: string,
    summary: { averageRating: number | null; reviewCount: number }
  ) => {
    if (listingType === 'product') {
      setProducts(prev => prev.map(p =>
        p.id === listingId
          ? { ...p, averageRating: summary.averageRating, reviewCount: summary.reviewCount }
          : p
      ));
    } else {
      setServiceListings(prev => prev.map(s =>
        s.id === listingId
          ? { ...s, averageRating: summary.averageRating, reviewCount: summary.reviewCount }
          : s
      ));
      setSelectedDetailService(prev =>
        prev && prev.id === listingId
          ? { ...prev, averageRating: summary.averageRating, reviewCount: summary.reviewCount }
          : prev
      );
    }
    setUnifiedDiscoveryItems(prev => prev.map(item => {
      if (item.type === listingType && (item.id === listingId || item.id === `${listingType === 'product' ? 'prod' : 'srv'}_${listingId}`)) {
        return {
          ...item,
          averageRating: summary.averageRating,
          reviewCount: summary.reviewCount,
          rating: summary.averageRating ?? undefined
        };
      }
      return item;
    }));
  };

  // Browser back/forward (popstate/hashchange) listener to preserve intended views across navigation
  useEffect(() => {
    const handleNavigationEvent = () => {
      const parsed = parseUrlHashRoute();
      setActiveViewState(parsed.view);
      setSelectedDetailProductId(parsed.productId);
      setSelectedDetailServiceId(parsed.serviceId);
      if (parsed.view !== 'service_detail') {
        setSelectedDetailService(null);
      }
    };

    window.addEventListener('popstate', handleNavigationEvent);
    window.addEventListener('hashchange', handleNavigationEvent);
    return () => {
      window.removeEventListener('popstate', handleNavigationEvent);
      window.removeEventListener('hashchange', handleNavigationEvent);
    };
  }, []);

  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isCurrencyModalOpen, setIsCurrencyModalOpen] = useState(false);

  // Restore Supabase Auth session on app startup and listen to auth state changes
  useEffect(() => {
    let isMounted = true;
    if (!supabase) {
      setIsAuthLoading(false);
      return;
    }

    // Parse URL hash and query string for Supabase auth callbacks & error codes
    const parseUrlParams = () => {
      const params: Record<string, string> = {};
      try {
        if (typeof window !== 'undefined') {
          // Parse search query (?...)
          const search = window.location.search ? window.location.search.substring(1) : '';
          new URLSearchParams(search).forEach((v, k) => { params[k] = v; });

          // Parse hash fragment (#...)
          const hash = window.location.hash ? window.location.hash.substring(1) : '';
          new URLSearchParams(hash).forEach((v, k) => { params[k] = v; });
        }
      } catch (e) {
        console.warn('Error parsing URL parameters:', e);
      }
      return params;
    };

    const urlParams = parseUrlParams();

    // Check for expired or invalid verification tokens
    if (
      urlParams.error_code === 'otp_expired' ||
      urlParams.error === 'access_denied' ||
      (urlParams.error_description && urlParams.error_description.toLowerCase().includes('expired')) ||
      (urlParams.error_description && urlParams.error_description.toLowerCase().includes('invalid'))
    ) {
      setVerificationNotice({
        type: 'expired',
        message: 'Your verification code has expired or has already been used. Please request a new code below.'
      });
      setActiveView('auth');
      try {
        window.history.replaceState(null, '', window.location.pathname);
      } catch (e) {}
    } else if (urlParams.type === 'signup' || urlParams.type === 'email_change') {
      // Email verification callback
      setVerificationNotice({
        type: 'success',
        message: 'Email address verified successfully! Your account is active. You can now sign in.'
      });
      setActiveView('auth');
      try {
        window.history.replaceState(null, '', window.location.pathname);
      } catch (e) {}
    } else if (urlParams.type === 'recovery') {
      setIsPasswordRecovery(true);
      setActiveView('auth');
    }

    supabase.auth.getSession().then(async ({ data: { session }, error }) => {
      if (!isMounted) return;
      if (error) {
        console.warn('Supabase session restoration error:', error.message);
        setIsAuthLoading(false);
        return;
      }
      if (session?.user) {
        // Enforce mandatory email verification: reject session if unconfirmed
        if (!session.user.email_confirmed_at) {
          await supabase.auth.signOut();
          if (isMounted) {
            setCurrentUser(null);
            setCurrentRole('customer');
          }
        } else {
          const profile = await fetchProfile(session.user.id);
          if (isMounted) {
            const user = profileToAuthUser(session.user, profile);
            setCurrentUser(user);
            setCurrentRole(user.role);
            if (user.storeId) {
              setCurrentStoreAdminStoreId(user.storeId);
            }
            if (user.approvalStatus === 'approved' && user.accountType !== 'customer') {
              setActiveViewState(curr =>
                curr === 'pending_approval'
                  ? (user.isDriver ? 'driver' : user.isPlatformApprover ? 'platform_approvals' : 'admin')
                  : curr
              );
            }
          }
        }
      }
      if (isMounted) {
        setIsAuthLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setActiveView('auth');
      } else if (event === 'SIGNED_IN' && session?.user) {
        // Enforce mandatory email verification: reject unconfirmed users
        if (!session.user.email_confirmed_at) {
          await supabase.auth.signOut();
          if (isMounted) {
            setCurrentUser(null);
            setCurrentRole('customer');
          }
          return;
        }
        const profile = await fetchProfile(session.user.id);
        if (isMounted) {
          const user = profileToAuthUser(session.user, profile);
          setCurrentUser(user);
          setCurrentRole(user.role);
          if (user.storeId) {
            setCurrentStoreAdminStoreId(user.storeId);
          }
          if (!user.isMasterAdmin && !user.isPlatformApprover && user.accountType !== 'customer' && user.approvalStatus !== 'approved') {
            setActiveViewState(currentView => {
              if (currentView === 'admin' || currentView === 'driver' || currentView === 'platform_approvals') {
                return 'pending_approval';
              }
              return currentView;
            });
          }
        }
      } else if (event === 'SIGNED_OUT') {
        setCurrentUser(null);
        setCurrentRole('customer');
        setCurrentStoreAdminStoreId('');
      } else if (event === 'USER_UPDATED' && session?.user) {
        if (!session.user.email_confirmed_at) {
          await supabase.auth.signOut();
          if (isMounted) {
            setCurrentUser(null);
          }
          return;
        }
        const profile = await fetchProfile(session.user.id);
        if (isMounted) {
          const user = profileToAuthUser(session.user, profile);
          setCurrentUser(user);
          setCurrentRole(user.role);
          if (user.approvalStatus === 'approved' && user.accountType !== 'customer') {
            setActiveViewState(curr => curr === 'pending_approval' ? (user.isDriver ? 'driver' : user.isPlatformApprover ? 'platform_approvals' : 'admin') : curr);
          }
        }
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Global Currency & Exchange Rates with Persistence
  const [globalCurrency, setGlobalCurrencyState] = useState<GlobalCurrencySettings>(() => {
    try {
      const saved = localStorage.getItem('findora_currency_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.displayCurrency) return parsed;
      }
    } catch (e) {
      console.error('Error loading currency settings from localStorage:', e);
    }
    return {
      displayCurrency: 'LKR',
      settlementMode: 'store_native',
      preferredSettlementCurrency: 'LKR',
    };
  });

  const [exchangeData, setExchangeData] = useState<ExchangeRateData>(INITIAL_EXCHANGE_DATA);

  // User location defaults (with Google Maps coordinate precision)
  const [location, setLocationState] = useState<UserLocation>(() => {
    try {
      const saved = localStorage.getItem('findora_location');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      country: 'Sri Lanka',
      countryCode: 'LK',
      region: '',
      province: '',
      district: '',
      city: '',
      postalCode: '',
      currency: 'LKR',
      hasPinLocation: false,
      isVerifiedPostal: false
    };
  });

  const setLocation = (loc: UserLocation) => {
    const updated: UserLocation = {
      ...loc,
      hasPinLocation: Number.isFinite(loc.latitude) && Number.isFinite(loc.longitude) && loc.latitude! >= -90 && loc.latitude! <= 90 && loc.longitude! >= -180 && loc.longitude! <= 180
    };
    setLocationState(updated);
    try {
      localStorage.setItem('findora_location', JSON.stringify(updated));
    } catch (e) {}

    // Persist to Supabase if authenticated
    if (currentUser?.id) {
      supabase?.auth.getSession().then(({ data }) => fetch('/api/user/location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {}) },
        body: JSON.stringify({ location: updated })
      })).catch(err => console.warn('User location Supabase persist error:', err));
    }
  };

  // Hydrate user location from authenticated profile if saved coordinates exist
  useEffect(() => {
    if (currentUser?.latitude && currentUser?.longitude) {
      setLocationState(prev => ({
        ...prev,
        latitude: currentUser.latitude,
        longitude: currentUser.longitude,
        formattedAddress: currentUser.formattedAddress || prev.formattedAddress,
        placeId: currentUser.placeId || prev.placeId,
        hasPinLocation: true
      }));
    }
  }, [currentUser?.id, currentUser?.latitude, currentUser?.longitude, currentUser?.formattedAddress, currentUser?.placeId]);

  const [customerPreferences, setCustomerPreferences] = useState<CustomerPreferences>({
    displayCurrency: 'LKR',
    unitSystem: 'metric',
    dietaryFlags: [],
    allergenAlerts: [],
    savedAddresses: []
  });

  // Synchronize customerPreferences.displayCurrency with globalCurrency
  useEffect(() => {
    setCustomerPreferences(prev => {
      if (prev.displayCurrency !== globalCurrency.displayCurrency) {
        return { ...prev, displayCurrency: globalCurrency.displayCurrency };
      }
      return prev;
    });
  }, [globalCurrency.displayCurrency]);

  // Fetch live exchange rates on initial load
  useEffect(() => {
    fetchLiveExchangeRates().then(live => {
      if (live) {
        setExchangeData(live);
      }
    });
  }, []);

  const setGlobalCurrency = (updates: Partial<GlobalCurrencySettings>) => {
    setGlobalCurrencyState(prev => {
      const next = { ...prev, ...updates };
      try {
        localStorage.setItem('findora_currency_settings', JSON.stringify(next));
      } catch (e) {
        console.error('Error saving currency settings to localStorage:', e);
      }
      return next;
    });
  };

  const refreshExchangeRates = async () => {
    const live = await fetchLiveExchangeRates();
    if (live) {
      setExchangeData(live);
    }
  };

  // Database states with persistent real storage
  // Helper for currency-aware default maximum price filter
  const getDefaultMaxPrice = (currency: string): number => {
    if (currency === 'LKR') return 500000;
    if (currency === 'JPY') return 200000;
    if (currency === 'INR') return 150000;
    return 2500;
  };

  // Database states with persistent real storage
  const [categories] = useState<CategoryDefinition[]>(CATEGORIES);
  const [stores, setStores] = useState<Store[]>([]);
  const [isStoresLoading, setIsStoresLoading] = useState<boolean>(true);
  const [storesError, setStoresError] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [isProductsLoading, setIsProductsLoading] = useState<boolean>(true);
  const [productsError, setProductsError] = useState<string | null>(null);

  const [currencyRates] = useState<CurrencyRate[]>(INITIAL_CURRENCY_RATES);
  const [auditLogs, setAuditLogs] = useState<PriceStockAuditEntry[]>([]);
  const [auditLogsError, setAuditLogsError] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isOrdersLoading, setIsOrdersLoading] = useState<boolean>(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [reportedIssues, setReportedIssues] = useState<ReportedDataIssue[]>([]);
  const [posOrders, setPosOrders] = useState<PosOrder[]>([]);
  const [isPosOrdersLoading, setIsPosOrdersLoading] = useState<boolean>(false);
  const [posOrdersError, setPosOrdersError] = useState<string | null>(null);

  // Load persistent reported issues from Supabase
  useEffect(() => {
    let isMounted = true;
    fetch('/api/reported-issues')
      .then(res => res.json())
      .then(data => {
        if (isMounted && data.success && Array.isArray(data.issues)) {
          setReportedIssues(data.issues);
        }
      })
      .catch(err => console.warn('Could not load reported issues from Supabase:', err));
    return () => { isMounted = false; };
  }, []);

  // Load verified stores from Supabase backend (plus signed-in merchant's owned store via owner_user_id)
  const loadStores = async () => {
    setIsStoresLoading(true);
    setStoresError(null);
    try {
      const [remoteResult, myStoreRes] = await Promise.all([
        ProductService.fetchStores().then(
          stores => ({ stores, error: undefined as string | undefined }),
          (err: any) => ({ stores: [] as Store[], error: err?.message || 'Failed to load marketplace stores.' })
        ),
        ProductService.fetchMyStores()
      ]);

      const mergedMap = new Map<string, Store>();
      if (Array.isArray(remoteResult.stores)) {
        for (const s of remoteResult.stores) {
          if (s?.id) mergedMap.set(s.id, s);
        }
      }
      if (Array.isArray(myStoreRes?.stores)) {
        for (const s of myStoreRes.stores) {
          if (s?.id) mergedMap.set(s.id, s);
        }
      }
      setStores(Array.from(mergedMap.values()));

      if (myStoreRes?.error) {
        setStoresError(sanitizeUserErrorMessage(myStoreRes.error, FRIENDLY_LISTINGS_ERROR));
      } else if (remoteResult.error) {
        setStoresError(sanitizeUserErrorMessage(remoteResult.error, FRIENDLY_LISTINGS_ERROR));
      }

      if (myStoreRes?.storeId) {
        setCurrentStoreAdminStoreId(prev => prev || myStoreRes.storeId!);
      }
    } catch (err: any) {
      setStores([]);
      setStoresError(sanitizeUserErrorMessage(err, FRIENDLY_LISTINGS_ERROR));
    } finally {
      setIsStoresLoading(false);
    }
  };

  const relinkApprovedStore = async (): Promise<{ success: boolean; storeId?: string; error?: string }> => {
    try {
      const res = await ProductService.relinkMyApprovedStore();
      if (res.success && res.store) {
        setStoresError(null);
        setStores(prev => {
          const rest = prev.filter(s => s.id !== res.store!.id);
          return [res.store!, ...rest];
        });
        if (res.storeId) {
          setCurrentStoreAdminStoreId(res.storeId);
        }
        await refreshUserProfile();
        await loadStores();
        return { success: true, storeId: res.storeId };
      }
      await refreshUserProfile();
      await loadStores();
      return { success: false, error: res.error || 'Could not link an approved store to this account.' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to verify and link merchant store.' };
    }
  };

  // Load real products from Supabase backend (shared source of truth)
  const loadProducts = async () => {
    setIsProductsLoading(true);
    setProductsError(null);
    try {
      const remoteProducts = await ProductService.fetchProducts();
      if (remoteProducts !== null) {
        setProducts(remoteProducts);
      }
    } catch (err: any) {
      setProducts([]);
      setProductsError(sanitizeUserErrorMessage(err, FRIENDLY_LISTINGS_ERROR));
    } finally {
      setIsProductsLoading(false);
    }
  };

  // Load authenticated audit logs strictly for approved Store Admins / Master Admin
  const loadAuditLogs = async (storeId?: string) => {
    const isStoreAdmin = Boolean(
      currentUser &&
      !currentUser.isMasterAdmin &&
      currentUser.accountType === 'store_admin' &&
      currentUser.approvalStatus === 'approved'
    );
    if (!currentUser?.id || (!currentUser.isMasterAdmin && !isStoreAdmin)) {
      setAuditLogs([]);
      setAuditLogsError(null);
      return;
    }
    setAuditLogsError(null);
    try {
      const headers: Record<string, string> = {};
      if (isSupabaseConfigured() && supabase) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          headers['Authorization'] = `Bearer ${session.access_token}`;
        }
      }
      if (!headers['Authorization']) {
        return;
      }
      const url = storeId ? `/api/audit-logs?storeId=${encodeURIComponent(storeId)}` : '/api/audit-logs';
      const res = await fetch(url, { headers, cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setAuditLogsError(sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR));
        return;
      }
      if (Array.isArray(data.logs)) {
        setAuditLogs(data.logs);
      }
    } catch (err: any) {
      setAuditLogsError(sanitizeUserErrorMessage(err, FRIENDLY_SERVICE_UNAVAILABLE_ERROR));
    }
  };

  // Load real orders for the signed-in user / authorized store admin
  const loadOrders = async () => {
    if (!currentUser?.id) {
      setOrders([]);
      setOrdersError(null);
      setIsOrdersLoading(false);
      return;
    }
    setIsOrdersLoading(true);
    setOrdersError(null);
    try {
      const remoteOrders = await ProductService.fetchOrders();
      if (remoteOrders && Array.isArray(remoteOrders)) {
        setOrders(remoteOrders);
      }
    } catch (err: any) {
      setOrders([]);
      setOrdersError(sanitizeUserErrorMessage(err, 'Unable to load orders right now. Please try again.'));
    } finally {
      setIsOrdersLoading(false);
    }
  };

  // Load real POS sales strictly for approved retail store admins owning their store
  const loadPosOrders = async (storeId?: string) => {
    const isApprovedRetailStoreAdmin = Boolean(
      currentUser?.id &&
      !currentUser.isMasterAdmin &&
      !currentUser.isPlatformApprover &&
      currentUser.accountType === 'store_admin' &&
      currentUser.approvalStatus === 'approved'
    );
    if (!isApprovedRetailStoreAdmin) {
      setPosOrders([]);
      setPosOrdersError(null);
      setIsPosOrdersLoading(false);
      return;
    }
    setIsPosOrdersLoading(true);
    setPosOrdersError(null);
    try {
      const remotePos = await ProductService.fetchPosOrders(storeId);
      if (remotePos && Array.isArray(remotePos)) {
        setPosOrders(remotePos);
      }
    } catch (err: any) {
      setPosOrdersError(sanitizeUserErrorMessage(err, 'Unable to load POS orders right now. Please try again.'));
    } finally {
      setIsPosOrdersLoading(false);
    }
  };

  // Hydrate public stores and products from Supabase backend on mount
  useEffect(() => {
    loadStores();
    loadProducts();
  }, []);

  // Re-load owner-scoped stores and authenticated orders whenever user session changes
  useEffect(() => {
    if (currentUser?.id) {
      void loadStores();
    }
    void loadOrders();
  }, [currentUser?.id, currentUser?.approvalStatus, currentUser?.storeId]);

  // Load merchant-scoped POS orders and audit logs only for authenticated store admins / Master Admin
  useEffect(() => {
    void loadPosOrders(currentStoreAdminStoreId || undefined);
    void loadAuditLogs(currentStoreAdminStoreId || undefined);
  }, [currentUser?.id, currentUser?.role, currentUser?.accountType, currentUser?.approvalStatus, currentUser?.isMasterAdmin, currentStoreAdminStoreId]);


  // Video AI - strictly initialized empty, real jobs added upon user video submission
  const [videoJobs, setVideoJobs] = useState<VideoAnalysisJob[]>([]);
  const [activeVideoJobId, setActiveVideoJobId] = useState<string | null>(null);

  // Search & Catalog Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'all'>('all');
  const [filterAttributes, setFilterAttributes] = useState<Record<string, string>>({});
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlyLocalDelivery, setOnlyLocalDelivery] = useState(false);
  const [priceRange, setPriceRange] = useState<[number, number]>(() => [0, getDefaultMaxPrice(globalCurrency.displayCurrency)]);
  const [sortOption, setSortOption] = useState<CatalogSortOption>('recommended');

  // Keep price range upper bound aligned with currency changes
  useEffect(() => {
    setPriceRange(([min]) => [min, getDefaultMaxPrice(globalCurrency.displayCurrency)]);
  }, [globalCurrency.displayCurrency]);

  // Basket with localStorage persistence across navigation and sessions
  const [basket, setBasket] = useState<BasketItem[]>(() => {
    try {
      const saved = localStorage.getItem('findora_basket');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error('Error loading basket from localStorage:', e);
    }
    return [];
  });

  const [isBasketOpen, setIsBasketOpen] = useState(false);
  const [cartNotification, setCartNotification] = useState<{ message: string; timestamp: number } | null>(null);
  const clearCartNotification = () => setCartNotification(null);

  useEffect(() => {
    try {
      localStorage.setItem('findora_basket', JSON.stringify(basket));
    } catch (e) {
      console.error('Error saving basket to localStorage:', e);
    }
  }, [basket]);

  // Saved items & recipes (Account features enabled upon sign-in)
  const [savedProductIds, setSavedProductIds] = useState<string[]>([]);
  const [savedRecipeJobIds, setSavedRecipeJobIds] = useState<string[]>([]);

  // Prune any stale/mock product IDs in localStorage basket and saved items against real Supabase products
  useEffect(() => {
    if (isProductsLoading || productsError || isStoresLoading || storesError) return;
    const validProductIds = new Set(products.filter(p => !p.isArchived).map(p => p.id));
    setBasket(prev => {
      const filtered = prev.filter(item => validProductIds.has(item.productId));
      return filtered.length === prev.length ? prev : filtered;
    });
    setSavedProductIds(prev => {
      const filtered = prev.filter(id => validProductIds.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [products, isProductsLoading, productsError, isStoresLoading, storesError]);

  const toggleSaveProduct = (productId: string): { success: boolean; requiresAuth?: boolean } => {
    if (!currentUser) {
      return { success: false, requiresAuth: true };
    }
    setSavedProductIds(prev =>
      prev.includes(productId) ? prev.filter(id => id !== productId) : [...prev, productId]
    );
    return { success: true };
  };

  const toggleSaveRecipe = (jobId: string): { success: boolean; requiresAuth?: boolean } => {
    if (!currentUser) {
      return { success: false, requiresAuth: true };
    }
    setSavedRecipeJobIds(prev =>
      prev.includes(jobId) ? prev.filter(id => id !== jobId) : [...prev, jobId]
    );
    return { success: true };
  };

  const isProductSaved = (productId: string) => savedProductIds.includes(productId);
  const isRecipeSaved = (jobId: string) => savedRecipeJobIds.includes(jobId);

  // -------------------------------------------------------------
  // SERVICES & UNIFIED MARKETPLACE STATE
  // -------------------------------------------------------------
  const [serviceProviders, setServiceProviders] = useState<ServiceProvider[]>([]);
  const [serviceListings, setServiceListings] = useState<ServiceListing[]>([]);
  const [isServicesLoading, setIsServicesLoading] = useState<boolean>(true);
  const [servicesError, setServicesError] = useState<string | null>(null);
  const [providersError, setProvidersError] = useState<string | null>(null);
  const [unifiedDiscoveryItems, setUnifiedDiscoveryItems] = useState<UnifiedDiscoveryItem[]>([]);
  const [isDiscoveryLoading, setIsDiscoveryLoading] = useState<boolean>(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [discoveryFilterType, setDiscoveryFilterType] = useState<DiscoveryFilterType>('all');
  const [discoveryCategory, setDiscoveryCategory] = useState<string>('all');

  // Shared database-backed taxonomy categories
  const [taxonomyCategories, setTaxonomyCategories] = useState<TaxonomyCategory[]>([]);
  const [isTaxonomyLoading, setIsTaxonomyLoading] = useState<boolean>(false);

  const loadTaxonomyCategories = async () => {
    setIsTaxonomyLoading(true);
    try {
      const cats = await MarketplaceService.fetchTaxonomyCategories();
      if (Array.isArray(cats) && cats.length > 0) {
        setTaxonomyCategories(cats);
        return cats;
      }
      return [];
    } catch (e) {
      console.warn('Error loading taxonomy categories:', e);
      return [];
    } finally {
      setIsTaxonomyLoading(false);
    }
  };

  const loadServiceProviders = async () => {
    setProvidersError(null);
    try {
      const provs = await MarketplaceService.fetchProviders();
      setServiceProviders(provs);
    } catch (e: any) {
      setServiceProviders([]);
      setProvidersError(sanitizeUserErrorMessage(e, FRIENDLY_LISTINGS_ERROR));
    }
  };

  const loadServiceListings = async () => {
    setIsServicesLoading(true);
    setServicesError(null);
    try {
      const srvs = await MarketplaceService.fetchServices();
      setServiceListings(srvs);
    } catch (e: any) {
      setServiceListings([]);
      setServicesError(sanitizeUserErrorMessage(e, FRIENDLY_LISTINGS_ERROR));
    } finally {
      setIsServicesLoading(false);
    }
  };

  const loadDiscoveryItems = async () => {
    setIsDiscoveryLoading(true);
    setDiscoveryError(null);
    try {
      const items = await MarketplaceService.fetchUnifiedDiscovery({
        query: searchQuery,
        category: discoveryCategory !== 'all' ? discoveryCategory : undefined,
        type: discoveryFilterType,
        lat: location.latitude,
        lng: location.longitude,
        maxDistanceKm: 15
      });
      setUnifiedDiscoveryItems(items);
    } catch (e: any) {
      setUnifiedDiscoveryItems([]);
      setDiscoveryError(sanitizeUserErrorMessage(e, FRIENDLY_LISTINGS_ERROR));
    } finally {
      setIsDiscoveryLoading(false);
    }
  };

  useEffect(() => {
    loadTaxonomyCategories();
  }, []);

  useEffect(() => {
    loadServiceProviders();
    loadServiceListings();
    loadDiscoveryItems();
  }, [location.latitude, location.longitude, discoveryFilterType, discoveryCategory, searchQuery]);

  const registerServiceProvider = async (data: Partial<ServiceProvider>) => {
    const res = await MarketplaceService.saveProvider(data);
    if (res.success && res.provider) {
      setServiceProviders(prev => [res.provider!, ...prev.filter(p => p.id !== res.provider!.id)]);
      loadDiscoveryItems();
    }
    return res;
  };

  const createServiceListing = async (data: Partial<ServiceListing>) => {
    const res = await MarketplaceService.saveServiceListing(data);
    if (res.success && res.listing) {
      setServiceListings(prev => [res.listing!, ...prev.filter(l => l.id !== res.listing!.id)]);
      loadDiscoveryItems();
    }
    return res;
  };

  const updateServiceListing = async (id: string, data: Partial<ServiceListing>) => {
    const res = await MarketplaceService.updateServiceListing(id, data);
    if (res.success && res.listing) {
      setServiceListings(prev => prev.map(l => l.id === id ? { ...l, ...res.listing! } : l));
      loadDiscoveryItems();
    }
    return res;
  };

  const deleteServiceListing = async (id: string) => {
    const res = await MarketplaceService.deleteServiceListing(id);
    if (res.success) {
      setServiceListings(prev => prev.filter(l => l.id !== id));
      loadDiscoveryItems();
    }
    return res;
  };

  // Format price helper with symbol & decimal standards
  const formatPrice = (amount: number, currency: string) => {
    return formatCurrencyAmount(amount, currency);
  };

  // Format with global display currency conversion
  const formatDisplayPrice = (amount: number, fromCurrency: string) => {
    const conv = convertCurrency(amount, fromCurrency, globalCurrency.displayCurrency, exchangeData);
    return {
      ...conv,
      originalFormatted: formatCurrencyAmount(amount, fromCurrency),
    };
  };

  // Currency conversion calculation with live rate provenance
  const getConvertedEstimate = (amount: number, fromCurrency: string, toCurrency: string) => {
    if (!fromCurrency || !toCurrency || fromCurrency === toCurrency) return null;
    const res = convertCurrency(amount, fromCurrency, toCurrency, exchangeData);
    return {
      convertedAmount: res.convertedAmount,
      formatted: res.formatted,
      rate: res.rate,
      source: res.source,
      updatedAt: res.updatedAt,
    };
  };

  // Service Area check using precise Google Maps coordinates & coverage radius
  const isStoreEligibleForAddress = (store: Store, postalCode?: string): boolean => {
    if (postalCode && postalCode !== location.postalCode) {
      const tempLoc: UserLocation = { ...location, postalCode };
      return isStoreServingLocation(store, tempLoc).isEligible;
    }
    return isStoreServingLocation(store, location).isEligible;
  };

  const getStoreDistance = (store: Store): number | null => {
    return getStoreDistanceToCustomer(store, location);
  };

  const isStoreServingCustomer = (store: Store) => {
    return isStoreServingLocation(store, location);
  };

  // Delivery fee calculator
  const calculateStoreDeliveryFee = (store: Store, subtotal: number, postalCode?: string) => {
    if (!isStoreEligibleForAddress(store, postalCode)) return 0;
    const rules = store.location.deliveryFeeRules;
    if (rules.freeDeliveryThreshold && subtotal >= rules.freeDeliveryThreshold) {
      return 0;
    }
    return rules.baseFee;
  };

  // Filtered Products for Catalog & Search
  const filteredProducts = useMemo(() => {
    return products.filter(product => {
      // 1. Hide archived products from catalog
      if (product.isArchived) return false;

      // 2. Hide draft / unpublished products from customer-facing catalog
      if (product.isPublished === false) return false;

      // 3. Category filter
      if (selectedCategory !== 'all' && product.categoryId !== selectedCategory) {
        return false;
      }

      // 4. Search query matching (supports phrases, individual terms & multilingual synonyms)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const pTitle = product.title.toLowerCase();
        const pBrand = (product.brand || '').toLowerCase();
        const pAliases = (product.aliases || []).map(a => a.toLowerCase());
        const pUnit = (product.unitSpec || '').toLowerCase();

        // Direct substring match
        const matchesDirect = pTitle.includes(q) ||
          pBrand.includes(q) ||
          pUnit.includes(q) ||
          pAliases.some(a => a.includes(q));

        if (matchesDirect) return true;

        // Multilingual synonym group matching (Sinhala, Tamil, English)
        const SYNONYMS: Record<string, string[]> = {
          'avocado': ['butter fruit', 'butterfruit', 'ali pera', 'අලි ගැටපේර', 'අලිගැටපේර', 'ඇවකාඩෝ', 'வெண்ணெய் பழம்', 'vennaipazham'],
          'cinnamon': ['ceylon cinnamon', 'alba cinnamon', 'quills', 'kurundu', 'කුරුඳු', 'கருவாப்பட்டை'],
          'tea': ['ceylon tea', 'black tea', 'orange pekoe', 'තේ', 'තේ කොළ', 'தேயிலை', 'the kola'],
          'coconut oil': ['pol thel', 'poltel', 'virgin coconut oil', 'පොල් තෙල්', 'தேங்காய் எண்ணெய்'],
          'chopping board': ['cutting board', 'teak board', 'hand-carved teak', 'කැපුම් ලෑල්ල', 'வெட்டும் பலகை']
        };

        let matchesSynonym = false;
        for (const [key, variants] of Object.entries(SYNONYMS)) {
          const queryHasKeyOrVariant = q.includes(key) || variants.some(v => q.includes(v));
          const productHasKeyOrVariant = pTitle.includes(key) || pBrand.includes(key) || pAliases.some(a => a.includes(key) || variants.some(v => a.includes(v))) || variants.some(v => pTitle.includes(v));
          if (queryHasKeyOrVariant && productHasKeyOrVariant) {
            matchesSynonym = true;
            break;
          }
        }
        if (matchesSynonym) return true;

        // Tokenized word matching (filtering small stop words)
        const stopWords = new Set(['i', 'want', 'to', 'buy', 'find', 'the', 'a', 'an', 'in', 'at', 'near', 'me', 'please', 'for', 'and']);
        const tokens = q.split(/\s+/).filter(w => w.length > 2 && !stopWords.has(w));
        const matchesToken = tokens.length > 0 && tokens.some(token => 
          pTitle.includes(token) ||
          pBrand.includes(token) ||
          pUnit.includes(token) ||
          pAliases.some(a => a.includes(token))
        );

        if (!matchesToken) return false;
      }

      // 5. Stock state
      if (onlyInStock && (product.stockState === 'out_of_stock' || product.quantityAvailable <= 0)) {
        return false;
      }

      // 6. Local delivery filter: only filter if explicitly checked AND store information exists
      if (onlyLocalDelivery) {
        const store = stores.find(s => s.id === product.storeId);
        if (store && !isStoreEligibleForAddress(store, location.postalCode)) {
          return false;
        }
      }

      // 7. Price filter: currency-converted price comparison
      const convertedPrice = convertCurrency(
        product.basePrice, 
        product.currency, 
        globalCurrency.displayCurrency, 
        exchangeData
      ).convertedAmount;

      const defaultMax = getDefaultMaxPrice(globalCurrency.displayCurrency);
      // Only filter by upper bound if user actively lowered it below default maximum
      if (priceRange[1] < defaultMax && convertedPrice > priceRange[1]) {
        return false;
      }
      if (convertedPrice < priceRange[0]) {
        return false;
      }

      // 8. Custom dynamic attributes
      for (const [attrKey, attrVal] of Object.entries(filterAttributes)) {
        if (!attrVal) continue;
        const prodAttr = product.attributes?.[attrKey];
        if (typeof prodAttr === 'string' && !prodAttr.toLowerCase().includes(attrVal.toLowerCase())) {
          return false;
        }
      }
      return true;
    }).sort((a, b) => {
      if (sortOption === 'rating_desc') {
        const aRated = (a.reviewCount ?? 0) > 0 && a.averageRating != null;
        const bRated = (b.reviewCount ?? 0) > 0 && b.averageRating != null;
        if (aRated !== bRated) return aRated ? -1 : 1;
        if (aRated && bRated) {
          const ratingDiff = (b.averageRating ?? 0) - (a.averageRating ?? 0);
          if (Math.abs(ratingDiff) > 0.001) return ratingDiff;
          const countDiff = (b.reviewCount ?? 0) - (a.reviewCount ?? 0);
          if (countDiff !== 0) return countDiff;
        }
        return 0;
      }
      if (sortOption === 'price_asc' || sortOption === 'price_desc') {
        const priceA = convertCurrency(a.basePrice, a.currency, globalCurrency.displayCurrency, exchangeData).convertedAmount;
        const priceB = convertCurrency(b.basePrice, b.currency, globalCurrency.displayCurrency, exchangeData).convertedAmount;
        return sortOption === 'price_asc' ? priceA - priceB : priceB - priceA;
      }
      if (sortOption === 'distance') {
        const storeA = stores.find(s => s.id === a.storeId);
        const storeB = stores.find(s => s.id === b.storeId);
        const distA = storeA ? (getStoreDistanceToCustomer(storeA, location) ?? 9999) : 9999;
        const distB = storeB ? (getStoreDistanceToCustomer(storeB, location) ?? 9999) : 9999;
        return distA - distB;
      }
      return 0;
    });
  }, [products, selectedCategory, searchQuery, onlyInStock, onlyLocalDelivery, priceRange, filterAttributes, sortOption, stores, location, globalCurrency.displayCurrency, exchangeData]);

  // Active stores within strictly 3 km of customer's selected location
  const activeStoresInLocation = useMemo(() => {
    return getApprovedStoresWithin3km(location, stores).map(i => i.store);
  }, [stores, location]);

  // Dynamic Location-Aware Video Job Computation strictly within 3 km of customer's Google Maps location
  const activeVideoJob = useMemo(() => {
    const rawJob = videoJobs.find(j => j.id === activeVideoJobId) || videoJobs[0] || null;
    if (!rawJob) return null;

    const hasValidLocation = Boolean(
      location.hasPinLocation &&
      typeof location.latitude === 'number' &&
      typeof location.longitude === 'number' &&
      !isNaN(location.latitude) &&
      !isNaN(location.longitude)
    );

    // If customer has not selected a pinned map location, prompt them to choose/enter one on Google Maps
    if (!hasValidLocation) {
      const unlocatedDetections = rawJob.detections.map(det => ({
        ...det,
        matchedProductId: undefined,
        matchedProductTitle: undefined,
        matchedStoreId: undefined,
        matchedStoreName: undefined,
        matchedPackSize: undefined,
        matchedPackNumericQty: 1,
        matchedUnitPrice: 0,
        matchedCurrency: location.currency,
        matchedAvailability: undefined,
        availableStoreMatches: [],
        packsToBuy: 0,
        lineCheckoutCost: 0,
        estimatedUsedCost: 0,
        matchReason: 'Please select or enter your delivery location on Google Maps to find matching products from partner stores within 3 km.',
        matchConfidence: 'none' as const,
        needsUserConfirmation: false,
        isAiSuggested: false,
        isOutOfRange: true,
        isOutOfStock: false,
        isDuplicateMatch: false,
        duplicateGroupIds: []
      }));

      return {
        ...rawJob,
        detections: unlocatedDetections
      };
    }

    // Customer has confirmed location pin - filter candidate products strictly within 3 km from approved stores
    const candidateItems = getCandidateProductsWithin3km(location, stores, products);

    // Track matched products across detections to identify duplicate terms referring to the same catalog item
    const matchedProductToDetectionIds = new Map<string, string[]>();

    // First pass: evaluate matches for each detection
    const evaluatedDetections = rawJob.detections.map(det => {
      // Find candidate matches with scores
      const matchedCandidates: {
        item: (typeof candidateItems)[0];
        matchResult: ReturnType<typeof matchDetectionAgainstCandidate>;
      }[] = [];

      for (const item of candidateItems) {
        const matchResult = matchDetectionAgainstCandidate(det, item);
        if (matchResult.score >= 50) {
          matchedCandidates.push({ item, matchResult });
        }
      }

      // Sort candidate matches:
      // 1. User confirmed product match first
      // 2. In-stock products first
      // 3. Highest match score
      // 4. Closest distance
      matchedCandidates.sort((a, b) => {
        if (det.userConfirmed && det.matchedProductId === a.item.id) return -1;
        if (det.userConfirmed && det.matchedProductId === b.item.id) return 1;

        const aInStock = a.item.stockState !== 'out_of_stock' && a.item.quantityAvailable > 0;
        const bInStock = b.item.stockState !== 'out_of_stock' && b.item.quantityAvailable > 0;
        if (aInStock && !bInStock) return -1;
        if (!aInStock && bInStock) return 1;

        if (b.matchResult.score !== a.matchResult.score) {
          return b.matchResult.score - a.matchResult.score;
        }

        return a.item.distanceKm - b.item.distanceKm;
      });

      // Build availableStoreMatches list
      const availableStoreMatches = matchedCandidates.map(({ item, matchResult }) => {
        let cPackQty = 1;
        if (item.attributes?.volume) {
          const parsed = parseInt(item.attributes.volume);
          if (!isNaN(parsed) && parsed > 0) cPackQty = parsed;
        } else if (item.attributes?.netWeight) {
          const parsed = parseInt(item.attributes.netWeight);
          if (!isNaN(parsed) && parsed > 0) cPackQty = parsed;
        } else if (item.attributes?.packSize) {
          const matchDigits = item.attributes.packSize.match(/\d+/);
          if (matchDigits) cPackQty = parseInt(matchDigits[0]);
        }
        const packs = Math.max(1, Math.ceil(det.requiredQuantity / cPackQty));
        const lineCost = packs * item.basePrice;
        const isOutOfStock = item.stockState === 'out_of_stock' || item.quantityAvailable <= 0;
        return {
          productId: item.id,
          productTitle: item.title,
          storeId: item.storeId,
          storeName: item.storeName,
          packSize: item.attributes?.packSize || item.unitSpec || 'Single Unit',
          packNumericQty: cPackQty,
          unitPrice: item.basePrice,
          currency: item.currency,
          availability: item.stockState as any,
          packsToBuy: packs,
          lineCost,
          distanceKm: item.distanceKm,
          distanceFormatted: item.distanceFormatted,
          matchType: matchResult.matchType,
          isOutOfStock,
          isOutOfRange: false
        };
      });

      // Active match selection:
      // If user manually chose or confirmed a match, keep it if it's available within 3 km
      let activeMatch = det.matchedProductId 
        ? availableStoreMatches.find(m => m.productId === det.matchedProductId)
        : undefined;

      // Otherwise pick top in-stock candidate
      if (!activeMatch && availableStoreMatches.length > 0) {
        activeMatch = availableStoreMatches.find(m => !m.isOutOfStock) || availableStoreMatches[0];
      }

      if (activeMatch) {
        const topCandidate = matchedCandidates.find(mc => mc.item.id === activeMatch!.productId);
        const packsToBuy = Math.max(1, Math.ceil(det.requiredQuantity / activeMatch.packNumericQty));
        const lineCheckoutCost = det.alreadyOwned ? 0 : (packsToBuy * activeMatch.unitPrice);
        const estimatedUsedCost = (det.requiredQuantity / activeMatch.packNumericQty) * activeMatch.unitPrice;

        let matchReason = det.matchReason;
        let matchConfidence: 'high' | 'medium' | 'uncertain' | 'none' = (['high', 'medium', 'uncertain', 'none'].includes(det.matchConfidence as any) ? det.matchConfidence : 'medium') as any;
        let needsConfirmation = det.needsUserConfirmation;

        if (det.userConfirmed) {
          matchConfidence = 'high';
          needsConfirmation = false;
          matchReason = `User-confirmed match with "${activeMatch.productTitle}" at ${activeMatch.storeName} (${activeMatch.distanceFormatted || 'within 3 km'}).`;
        } else if (topCandidate) {
          matchReason = `${topCandidate.matchResult.matchReason} (${activeMatch.distanceFormatted || 'within 3 km'} away).`;
          matchConfidence = topCandidate.matchResult.matchConfidence;
          needsConfirmation = matchConfidence === 'uncertain';
        }

        // Record for deduplication tracking
        const currentIds = matchedProductToDetectionIds.get(activeMatch.productId) || [];
        currentIds.push(det.id);
        matchedProductToDetectionIds.set(activeMatch.productId, currentIds);

        return {
          ...det,
          matchedProductId: activeMatch.productId,
          matchedProductTitle: activeMatch.productTitle,
          matchedStoreId: activeMatch.storeId,
          matchedStoreName: activeMatch.storeName,
          matchedPackSize: activeMatch.packSize,
          matchedPackNumericQty: activeMatch.packNumericQty,
          matchedUnitPrice: activeMatch.unitPrice,
          matchedCurrency: activeMatch.currency,
          matchedAvailability: activeMatch.availability,
          availableStoreMatches,
          packsToBuy,
          lineCheckoutCost,
          estimatedUsedCost,
          distanceKm: activeMatch.distanceKm,
          distanceFormatted: activeMatch.distanceFormatted,
          matchType: activeMatch.matchType,
          isOutOfStock: activeMatch.isOutOfStock,
          isOutOfRange: false,
          matchReason,
          matchConfidence,
          needsUserConfirmation: Boolean(needsConfirmation),
          isAiSuggested: Boolean(det.isAiSuggested || needsConfirmation)
        };
      }

      // No in-range match found
      return {
        ...det,
        matchedProductId: undefined,
        matchedProductTitle: undefined,
        matchedStoreId: undefined,
        matchedStoreName: undefined,
        matchedPackSize: undefined,
        matchedPackNumericQty: 1,
        matchedUnitPrice: 0,
        matchedCurrency: location.currency,
        matchedAvailability: undefined,
        availableStoreMatches: [],
        packsToBuy: 0,
        lineCheckoutCost: 0,
        estimatedUsedCost: 0,
        distanceKm: undefined,
        distanceFormatted: undefined,
        isOutOfRange: false,
        isOutOfStock: false,
        matchReason: explainUnmatchedReason(det, location, stores, products).reason,
        nextStep: explainUnmatchedReason(det, location, stores, products).nextStep,
        matchConfidence: 'none' as const,
        needsUserConfirmation: false,
        isAiSuggested: false,
        isDuplicateMatch: false,
        duplicateGroupIds: []
      };
    });

    // Second pass: apply deduplication flags when multiple detections resolve to the same catalog item
    const deduplicatedDetections = evaluatedDetections.map(det => {
      if (!det.matchedProductId) return det;
      const matchingDetectionIds = matchedProductToDetectionIds.get(det.matchedProductId) || [];
      const isDuplicate = matchingDetectionIds.length > 1;
      const otherIds = matchingDetectionIds.filter(id => id !== det.id);
      
      let matchReason = det.matchReason;
      if (isDuplicate && otherIds.length > 0) {
        const otherDets = rawJob.detections.filter(d => otherIds.includes(d.id));
        const otherLabels = otherDets.map(d => `"${d.label}"`).join(', ');
        matchReason = `${det.matchReason} (Consolidated with video mention ${otherLabels}).`;
      }

      return {
        ...det,
        isDuplicateMatch: isDuplicate,
        duplicateGroupIds: isDuplicate ? matchingDetectionIds : undefined,
        matchReason
      };
    });

    return {
      ...rawJob,
      detections: deduplicatedDetections
    };
  }, [videoJobs, activeVideoJobId, location, stores, products]);

  // Video Shopping Estimate Summary calculation
  const activeVideoJobEstimateSummary = useMemo<VideoShoppingEstimateSummary | null>(() => {
    if (!activeVideoJob || activeVideoJob.detections.length === 0) return null;

    const matchedDetections = activeVideoJob.detections.filter(d => d.matchedProductId);
    const unmatchedCount = activeVideoJob.detections.filter(d => !d.matchedProductId).length;
    const uncertainCount = activeVideoJob.detections.filter(d => d.confidenceTier === 'uncertain').length;

    // Full checkout total (sum of line costs of items not marked as already owned)
    const fullCheckoutTotal = matchedDetections
      .filter(d => !d.alreadyOwned)
      .reduce((sum, d) => sum + d.lineCheckoutCost, 0);

    // Estimated used portion total (pro-rata portion of used ingredients/materials)
    const estimatedUsedPortionTotal = matchedDetections
      .reduce((sum, d) => sum + d.estimatedUsedCost, 0);

    // Group items by store to compute exact known delivery fees per store
    const storeMap = new Map<string, { store: Store; subtotal: number }>();
    matchedDetections
      .filter(d => !d.alreadyOwned && d.matchedStoreId)
      .forEach(d => {
        const s = stores.find(st => st.id === d.matchedStoreId);
        if (s) {
          const current = storeMap.get(s.id) || { store: s, subtotal: 0 };
          current.subtotal += d.lineCheckoutCost;
          storeMap.set(s.id, current);
        }
      });

    let knownDeliveryFee = 0;
    const participatingStores: VideoShoppingEstimateSummary['participatingStores'] = [];
    let isDeliveryFeeKnown = activeStoresInLocation.length > 0 && storeMap.size > 0;

    storeMap.forEach(({ store: s, subtotal }) => {
      const isEligible = isStoreEligibleForAddress(s, location.postalCode);
      const fee = isEligible ? calculateStoreDeliveryFee(s, subtotal, location.postalCode) : 0;
      if (!isEligible) {
        isDeliveryFeeKnown = false;
      } else {
        knownDeliveryFee += fee;
      }

      participatingStores.push({
        storeId: s.id,
        storeName: s.name,
        currency: s.nativeCurrency,
        subtotal,
        deliveryFee: fee,
        isDeliveryKnown: isEligible
      });
    });

    if (activeStoresInLocation.length === 0) {
      isDeliveryFeeKnown = false;
      knownDeliveryFee = 0;
    }

    const primaryCurrency = participatingStores[0]?.currency || location.currency;
    const grandCheckoutTotalWithDelivery = fullCheckoutTotal + (isDeliveryFeeKnown ? knownDeliveryFee : 0);

    const deliveryFeeExplanation = isDeliveryFeeKnown
      ? `Calculated from verified local delivery rules for ${location.postalCode}`
      : (activeStoresInLocation.length === 0
          ? `No local stores serve ${location.city} (${location.postalCode}). Local delivery fees unknown.`
          : `Delivery charge unverified for participating merchants; store pickup available.`
        );

    return {
      totalItemsCount: activeVideoJob.detections.length,
      matchedItemsCount: matchedDetections.length,
      unmatchedItemsCount: unmatchedCount,
      uncertainItemsCount: uncertainCount,
      fullCheckoutTotal,
      estimatedUsedPortionTotal,
      knownDeliveryFee,
      isDeliveryFeeKnown,
      deliveryFeeExplanation,
      grandCheckoutTotalWithDelivery,
      primaryCurrency,
      participatingStores
    };
  }, [activeVideoJob, location, stores, activeStoresInLocation]);

  // Video AI Actions
  const startVideoAnalysis = async (params: {
    videoFile?: File;
    videoUrl?: string;
    videoTitle?: string;
    sourceType: 'file_upload' | 'public_url';
    retentionHours: number;
    consentGiven: boolean;
  }): Promise<string> => {
    const rawName = params.videoFile ? params.videoFile.name : (params.videoUrl || 'submitted_video.mp4');
    const explicitTitle = params.videoTitle?.trim();
    const cleanTitle = explicitTitle
      ? explicitTitle
      : params.videoFile 
        ? params.videoFile.name.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ")
        : (params.videoUrl ? params.videoUrl.split('/').pop()?.split('?')[0]?.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ") || 'Public Video Stream' : 'Live Submitted Media Stream');
    
    const formattedTitle = explicitTitle ? explicitTitle : (cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1));
    const tempJobId = `JOB-${Math.floor(1000 + Math.random() * 9000)}`;

    const newJob: VideoAnalysisJob = {
      id: tempJobId,
      customerId: currentUser?.id || '',
      videoFileName: rawName,
      videoTitle: formattedTitle,
      videoUrl: params.videoUrl,
      sourceType: params.sourceType,
      status: 'queued',
      statusMessage: 'Sending video to Gemini Multimodal Vision API...',
      progressPercentage: 15,
      consentTimestamp: new Date().toISOString(),
      retentionHours: params.retentionHours,
      frameCount: 16,
      extractedFrames: [],
      detections: [],
      createdAt: new Date().toISOString()
    };

    setVideoJobs(prev => [newJob, ...prev]);
    setActiveVideoJobId(tempJobId);

    try {
      let res: globalThis.Response;
      let clientPreviewFrames: { id: string; timestamp: string; imageUrl: string; label: string; svgPreview: string }[] = [];

      const fetchWithTimeout = async (url: string, init: RequestInit, timeoutMs = 30000): Promise<globalThis.Response> => {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), timeoutMs);
        try {
          return await fetch(url, { ...init, signal: controller.signal });
        } catch (err: any) {
          if (err?.name === 'AbortError') {
            throw new Error('Video analysis request timed out after 30 seconds. Please try a shorter clip or check your connection.');
          }
          throw err;
        } finally {
          window.clearTimeout(timer);
        }
      };

      if (params.videoFile) {
        setVideoJobs(prev => prev.map(j => j.id === tempJobId ? {
          ...j,
          status: 'extracting_frames',
          progressPercentage: 30,
          statusMessage: 'Extracting optimized preview keyframes...'
        } : j));

        // Non-blocking rAF-throttled client preview extraction (<= 640px width, 0.75 JPEG quality)
        const previewPromise = extractOptimizedVideoPreviewFrames(params.videoFile, 6, 640, 0.75)
          .then((frames) => {
            if (!frames.length) return;
            clientPreviewFrames = frames.map((f, idx) => {
              const mins = Math.floor(f.timestampSec / 60);
              const secs = Math.floor(f.timestampSec % 60);
              const ts = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
              return {
                id: `client-frame-${idx}`,
                timestamp: ts,
                imageUrl: f.dataUrl,
                svgPreview: f.dataUrl,
                label: `Keyframe ${idx + 1} (${ts})`
              };
            });
            setVideoJobs(prev => prev.map(j => j.id === tempJobId && (!j.extractedFrames || j.extractedFrames.length === 0) ? {
              ...j,
              extractedFrames: clientPreviewFrames
            } : j));
          })
          .catch(() => {
            // Optional client preview extraction failed silently; server pipeline continues
          });

        const formData = new FormData();
        formData.append('videoFile', params.videoFile);
        formData.append('consentGiven', String(params.consentGiven));
        formData.append('retentionHours', String(params.retentionHours));
        formData.append('sourceType', 'file_upload');

        setVideoJobs(prev => prev.map(j => j.id === tempJobId ? {
          ...j,
          status: 'detecting_objects',
          progressPercentage: 55,
          statusMessage: 'Uploading and analyzing video frames with Gemini Vision...'
        } : j));

        res = await fetchWithTimeout('/api/ai/analyze-video', {
          method: 'POST',
          body: formData
        }, 30000);
        void previewPromise;
      } else if (params.videoUrl) {
        setVideoJobs(prev => prev.map(j => j.id === tempJobId ? {
          ...j,
          status: 'extracting_frames',
          progressPercentage: 35,
          statusMessage: 'Validating stream and fetching video content on server...'
        } : j));

        setVideoJobs(prev => prev.map(j => j.id === tempJobId ? {
          ...j,
          status: 'detecting_objects',
          progressPercentage: 60,
          statusMessage: 'Analyzing video frames with Gemini Vision...'
        } : j));

        res = await fetchWithTimeout('/api/ai/analyze-video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            videoUrl: params.videoUrl,
            consentGiven: params.consentGiven,
            retentionHours: params.retentionHours,
            sourceType: 'public_url'
          })
        }, 30000);
      } else {
        throw new Error('No video file or public URL provided for analysis.');
      }

      const rawText = await res.text().catch(() => '');
      let data: any = null;
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }
      if (!res.ok || !data?.success) {
        const errMsg = sanitizeUserErrorMessage(
          data?.error || data?.message,
          res.status === 413
            ? 'Video file exceeds server upload limits. Please select a smaller clip or paste a public YouTube link.'
            : 'Video analysis failed. Please verify the video and try again.'
        );
        setVideoJobs(prev => prev.map(j => j.id === tempJobId ? {
          ...j,
          status: 'failed',
          progressPercentage: 0,
          statusMessage: errMsg
        } : j));
        throw new Error(errMsg);
      }

      const serverJob = data.job;
      const assignedId = serverJob.id || tempJobId;

      setVideoJobs(prev => prev.map(j => j.id === tempJobId ? {
        ...j,
        id: assignedId,
        videoTitle: serverJob.videoTitle || j.videoTitle,
        status: serverJob.status,
        progressPercentage: serverJob.progressPercentage,
        statusMessage: serverJob.statusMessage,
        samplingRate: serverJob.samplingRate,
        coverageNotice: serverJob.coverageNotice,
        durationSeconds: serverJob.durationSeconds,
        frameCount: serverJob.frameCount || 16,
        extractedFrames:
          Array.isArray(serverJob.extractedFrames) && serverJob.extractedFrames.length > 0
            ? serverJob.extractedFrames
            : (j.extractedFrames && j.extractedFrames.length > 0 ? j.extractedFrames : clientPreviewFrames),
        detections: serverJob.detections || []
      } : j));

      setActiveVideoJobId(assignedId);

      // Poll background processing status until completion, failure, or bounded timeout (~90s)
      let currentJob = serverJob;
      let pollAttempts = 0;
      const MAX_POLL_ATTEMPTS = 60;
      while (currentJob.status !== 'completed' && currentJob.status !== 'failed' && pollAttempts < MAX_POLL_ATTEMPTS) {
        pollAttempts += 1;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        try {
          const pollController = new AbortController();
          const pollTimer = window.setTimeout(() => pollController.abort(), 10000);
          const pollRes = await fetch(`/api/video/jobs/${assignedId}`, { signal: pollController.signal })
            .finally(() => window.clearTimeout(pollTimer));
          if (pollRes.ok) {
            const pollData = await pollRes.json();
            if (pollData.success && pollData.job) {
              currentJob = pollData.job;
              setVideoJobs(prev => prev.map(j => (j.id === assignedId || j.id === tempJobId) ? {
                ...j,
                id: assignedId,
                videoTitle: currentJob.videoTitle || j.videoTitle,
                status: currentJob.status,
                progressPercentage: currentJob.progressPercentage,
                statusMessage: currentJob.statusMessage,
                errorCategory: currentJob.errorCategory,
                isRetryable: currentJob.isRetryable,
                samplingRate: currentJob.samplingRate,
                coverageNotice: currentJob.coverageNotice,
                durationSeconds: currentJob.durationSeconds,
                frameCount: currentJob.frameCount || j.frameCount,
                extractedFrames:
                  Array.isArray(currentJob.extractedFrames) && currentJob.extractedFrames.length > 0
                    ? currentJob.extractedFrames
                    : (j.extractedFrames && j.extractedFrames.length > 0 ? j.extractedFrames : clientPreviewFrames),
                detections: currentJob.detections || []
              } : j));
            }
          }
        } catch (_pollErr) {
          // Transient poll error, continue polling
        }
      }

      if (currentJob.status !== 'completed' && currentJob.status !== 'failed') {
        const timeoutMsg = 'Video analysis took longer than expected. Please try a shorter video clip.';
        setVideoJobs(prev => prev.map(j => (j.id === assignedId || j.id === tempJobId) ? {
          ...j,
          status: 'failed',
          progressPercentage: 0,
          statusMessage: timeoutMsg,
          isRetryable: true
        } : j));
        throw new Error(timeoutMsg);
      }

      if (currentJob.status === 'failed') {
        const failureMsg = currentJob.statusMessage || 'Video analysis failed.';
        throw new Error(failureMsg);
      }

      // If completed with detections, invoke grounded AI catalog product matching
      if (currentJob.status === 'completed' && Array.isArray(currentJob.detections) && currentJob.detections.length > 0) {
        try {
          const candidateItems = getCandidateProductsWithin3km(location, stores, products);
          const matchRes = await fetch('/api/match-products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              detections: currentJob.detections,
              candidateProducts: candidateItems,
              customerLocation: {
                latitude: location.latitude,
                longitude: location.longitude,
                hasPinLocation: location.hasPinLocation,
                formattedAddress: location.formattedAddress,
                city: location.city
              }
            })
          });
          if (matchRes.ok) {
            const matchData = await matchRes.json();
            if (matchData.success && Array.isArray(matchData.matches)) {
              const matchMap = new Map<string, any>(matchData.matches.map((m: any) => [m.detectionId, m]));
              setVideoJobs(prev => prev.map(j => {
                if (j.id !== assignedId) return j;
                return {
                  ...j,
                  detections: j.detections.map(det => {
                    const m = matchMap.get(det.id);
                    if (m && m.matchedProductId) {
                      return {
                        ...det,
                        matchedProductId: m.matchedProductId,
                        matchConfidence: m.matchConfidence,
                        needsUserConfirmation: m.needsUserConfirmation,
                        matchReason: m.matchReason,
                        isAiSuggested: true
                      };
                    } else if (m) {
                      return {
                        ...det,
                        matchedProductId: undefined,
                        matchConfidence: 'none',
                        needsUserConfirmation: false,
                        matchReason: m.matchReason || 'No matching product found in local store catalog.',
                        isAiSuggested: false
                      };
                    }
                    return det;
                  })
                };
              }));
            }
          }
        } catch (_matchErr) {
          // Fallback matching in useMemo will handle local resolution
        }
      }

      return assignedId;
    } catch (err: any) {
      const errMsg = err?.message || 'Video analysis encountered an error.';
      setVideoJobs(prev => prev.map(j => (j.id === tempJobId || j.id === activeVideoJobId) ? {
        ...j,
        status: 'failed',
        progressPercentage: 0,
        statusMessage: errMsg
      } : j));
      throw err;
    }
  };

  const cancelVideoAnalysis = (jobId: string) => {
    fetch(`/api/video/jobs/${jobId}/cancel`, { method: 'POST' }).catch(() => {});
    setVideoJobs(prev => prev.map(j => j.id === jobId ? {
      ...j,
      status: 'failed',
      statusMessage: 'Analysis cancelled by user.',
      progressPercentage: 0
    } : j));
  };

  const updateDetectionDetails = (jobId: string, detectionId: string, updates: Partial<{
    label: string;
    requiredQuantity: number;
    requiredUnit: string;
    category: ProductCategory;
    notes: string;
    matchedProductId: string;
  }>) => {
    setVideoJobs(prev => prev.map(job => {
      if (job.id !== jobId) return job;
      return {
        ...job,
        detections: job.detections.map(det => {
          if (det.id !== detectionId) return det;
          return {
            ...det,
            ...updates,
            userConfirmed: true
          };
        })
      };
    }));
  };

  const retryVideoAnalysis = async (jobId: string) => {
    const job = videoJobs.find(j => j.id === jobId);
    if (!job) return;

    try {
      setVideoJobs(prev => prev.map(j => j.id === jobId ? {
        ...j,
        status: 'queued',
        progressPercentage: 15,
        statusMessage: 'Retrying video analysis with Google Gemini API...'
      } : j));
      setActiveVideoJobId(jobId);

      const res = await fetch(`/api/video/jobs/${jobId}/retry`, {
        method: 'POST'
      });

      if (!res.ok) {
        // Fallback for upload jobs if server temp file is cleared
        if (job.videoUrl) {
          await startVideoAnalysis({
            videoUrl: job.videoUrl,
            sourceType: 'public_url',
            retentionHours: job.retentionHours || 24,
            consentGiven: true
          });
          return;
        }
        const rawErrText = await res.text().catch(() => '');
        let data: any = {};
        if (rawErrText) {
          try {
            data = JSON.parse(rawErrText);
          } catch {
            data = {};
          }
        }
        throw new Error(
          sanitizeUserErrorMessage(
            data?.error || data?.message,
            'Please re-select or re-upload your video file to run a fresh analysis.'
          )
        );
      }

      const retryRaw = await res.text().catch(() => '');
      let retryData: any = {};
      if (retryRaw) {
        try {
          retryData = JSON.parse(retryRaw);
        } catch {
          retryData = {};
        }
      }
      let currentJob = retryData.job || job;

      // Poll in-place until completed or failed
      while (currentJob.status !== 'completed' && currentJob.status !== 'failed') {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        try {
          const pollRes = await fetch(`/api/video/jobs/${jobId}`);
          if (pollRes.ok) {
            const pollData = await pollRes.json();
            if (pollData.success && pollData.job) {
              currentJob = pollData.job;
              setVideoJobs(prev => prev.map(j => j.id === jobId ? {
                ...j,
                status: currentJob.status,
                progressPercentage: currentJob.progressPercentage,
                statusMessage: currentJob.statusMessage,
                errorCategory: currentJob.errorCategory,
                isRetryable: currentJob.isRetryable,
                samplingRate: currentJob.samplingRate,
                coverageNotice: currentJob.coverageNotice,
                durationSeconds: currentJob.durationSeconds,
                frameCount: currentJob.frameCount || j.frameCount,
                extractedFrames: currentJob.extractedFrames || j.extractedFrames || [],
                detections: currentJob.detections || []
              } : j));
            }
          }
        } catch (_pollErr) {
          // Transient polling error, continue
        }
      }

      if (currentJob.status === 'failed') {
        throw new Error(currentJob.statusMessage || 'Video analysis failed.');
      }

      // Catalog matching upon completion
      if (currentJob.status === 'completed' && Array.isArray(currentJob.detections) && currentJob.detections.length > 0) {
        try {
          const candidateItems = getCandidateProductsWithin3km(location, stores, products);
          const matchRes = await fetch('/api/match-products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              detections: currentJob.detections,
              candidateProducts: candidateItems,
              customerLocation: {
                latitude: location.latitude,
                longitude: location.longitude,
                hasPinLocation: location.hasPinLocation,
                formattedAddress: location.formattedAddress,
                city: location.city
              }
            })
          });
          if (matchRes.ok) {
            const matchData = await matchRes.json();
            if (matchData.success && Array.isArray(matchData.matches)) {
              const matchMap = new Map<string, any>(matchData.matches.map((m: any) => [m.detectionId, m]));
              setVideoJobs(prev => prev.map(j => {
                if (j.id !== jobId) return j;
                return {
                  ...j,
                  detections: j.detections.map(det => {
                    const m = matchMap.get(det.id);
                    if (m && m.matchedProductId) {
                      return {
                        ...det,
                        matchedProductId: m.matchedProductId,
                        matchConfidence: m.matchConfidence,
                        needsUserConfirmation: m.needsUserConfirmation,
                        matchReason: m.matchReason,
                        isAiSuggested: true
                      };
                    } else if (m) {
                      return {
                        ...det,
                        matchedProductId: undefined,
                        matchConfidence: 'none',
                        needsUserConfirmation: false,
                        matchReason: m.matchReason || 'No matching product found in local store catalog.',
                        isAiSuggested: false
                      };
                    }
                    return det;
                  })
                };
              }));
            }
          }
        } catch (_matchErr) {
          // Local catalog resolution handles fallback
        }
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Video analysis retry failed.';
      setVideoJobs(prev => prev.map(j => j.id === jobId ? {
        ...j,
        status: 'failed',
        progressPercentage: 0,
        statusMessage: errMsg
      } : j));
    }
  };

  const confirmDetectionMatch = (jobId: string, detectionId: string, matchedProductId?: string) => {
    setVideoJobs(prev => prev.map(job => {
      if (job.id !== jobId) return job;
      return {
        ...job,
        detections: job.detections.map(det => {
          if (det.id !== detectionId) return det;
          return {
            ...det,
            userConfirmed: true,
            matchedProductId: matchedProductId || det.matchedProductId
          };
        })
      };
    }));
  };

  const refineDetectionQuery = (jobId: string, detectionId: string, newQuery: string) => {
    setVideoJobs(prev => prev.map(job => {
      if (job.id !== jobId) return job;
      return {
        ...job,
        detections: job.detections.map(det => {
          if (det.id !== detectionId) return det;
          const matched = products.find(p => 
            p.title.toLowerCase().includes(newQuery.toLowerCase()) ||
            p.aliases.some(a => a.toLowerCase().includes(newQuery.toLowerCase()))
          );
          return {
            ...det,
            userEditedQuery: newQuery,
            confidenceTier: 'high',
            confidenceScore: 0.88,
            matchedProductId: matched ? matched.id : det.matchedProductId,
            matchedProductTitle: matched ? matched.title : det.matchedProductTitle,
            userConfirmed: true
          };
        })
      };
    }));
  };

  const updateDetectionQuantity = (jobId: string, detectionId: string, newQty: number, newUnit?: string) => {
    setVideoJobs(prev => prev.map(job => {
      if (job.id !== jobId) return job;
      return {
        ...job,
        detections: job.detections.map(det => {
          if (det.id !== detectionId) return det;
          const qty = Math.max(0.1, newQty);
          const packQty = det.matchedPackNumericQty || 1;
          const packsToBuy = Math.max(1, Math.ceil(qty / packQty));
          const unitPrice = det.matchedUnitPrice || 0;
          return {
            ...det,
            requiredQuantity: qty,
            requiredUnit: newUnit || det.requiredUnit,
            packsToBuy,
            lineCheckoutCost: det.alreadyOwned ? 0 : packsToBuy * unitPrice,
            estimatedUsedCost: (qty / packQty) * unitPrice
          };
        })
      };
    }));
  };

  const toggleDetectionAlreadyOwned = (jobId: string, detectionId: string) => {
    setVideoJobs(prev => prev.map(job => {
      if (job.id !== jobId) return job;
      return {
        ...job,
        detections: job.detections.map(det => {
          if (det.id !== detectionId) return det;
          const isOwned = !det.alreadyOwned;
          return {
            ...det,
            alreadyOwned: isOwned,
            lineCheckoutCost: isOwned ? 0 : (det.packsToBuy * (det.matchedUnitPrice || 0))
          };
        })
      };
    }));
  };

  const updateDetectionMatchProduct = (jobId: string, detectionId: string, productId: string) => {
    const newProduct = products.find(p => p.id === productId);
    const newStore = newProduct ? stores.find(s => s.id === newProduct.storeId) : undefined;
    if (!newProduct || !newStore) return;

    setVideoJobs(prev => prev.map(job => {
      if (job.id !== jobId) return job;
      return {
        ...job,
        detections: job.detections.map(det => {
          if (det.id !== detectionId) return det;
          const packQty = 1;
          const packsToBuy = Math.max(1, Math.ceil(det.requiredQuantity / packQty));
          return {
            ...det,
            matchedProductId: newProduct.id,
            matchedProductTitle: newProduct.title,
            matchedStoreId: newStore.id,
            matchedStoreName: newStore.name,
            matchedPackSize: newProduct.unitSpec,
            matchedPackNumericQty: packQty,
            matchedUnitPrice: newProduct.basePrice,
            matchedCurrency: newProduct.currency,
            matchedAvailability: newProduct.stockState,
            packsToBuy,
            lineCheckoutCost: det.alreadyOwned ? 0 : packsToBuy * newProduct.basePrice,
            estimatedUsedCost: (det.requiredQuantity / packQty) * newProduct.basePrice,
            userConfirmed: true
          };
        })
      };
    }));
  };

  const addCustomDetectionItem = (jobId: string, item: {
    label: string;
    category: ProductCategory;
    requiredQuantity: number;
    requiredUnit: string;
    notes?: string;
  }) => {
    const newId = `det_${Date.now()}`;
    const matched = products.find(p => 
      p.categoryId === item.category && (
        p.title.toLowerCase().includes(item.label.toLowerCase()) ||
        p.aliases.some(a => a.toLowerCase().includes(item.label.toLowerCase()))
      )
    );
    const store = matched ? stores.find(s => s.id === matched.storeId) : undefined;
    const unitPrice = matched ? matched.basePrice : 0;
    const packsToBuy = matched ? 1 : 0;

    const newDetection: VideoDetectionMatch = {
      id: newId,
      label: item.label,
      category: item.category,
      confidenceScore: 1.0,
      confidenceTier: 'high',
      frameTimestamp: 'Manual Entry',
      requiredQuantity: item.requiredQuantity,
      requiredUnit: item.requiredUnit,
      notes: item.notes || 'Added manually by customer',
      matchedProductId: matched?.id,
      matchedProductTitle: matched?.title,
      matchedStoreId: store?.id,
      matchedStoreName: store?.name,
      matchedPackSize: matched?.unitSpec || 'Single Unit',
      matchedPackNumericQty: 1,
      matchedUnitPrice: unitPrice,
      matchedCurrency: store?.nativeCurrency || location.currency,
      matchedAvailability: matched?.stockState,
      packsToBuy,
      lineCheckoutCost: packsToBuy * unitPrice,
      estimatedUsedCost: unitPrice,
      userConfirmed: true,
      candidateStoreIds: store ? [store.id] : []
    };

    setVideoJobs(prev => prev.map(job => job.id === jobId ? {
      ...job,
      detections: [...job.detections, newDetection]
    } : job));
  };

  const removeDetectionItem = (jobId: string, detectionId: string) => {
    setVideoJobs(prev => prev.map(job => job.id === jobId ? {
      ...job,
      detections: job.detections.filter(d => d.id !== detectionId)
    } : job));
  };

  const addEstimateToBasket = (jobId: string, onlyUnowned = true) => {
    const job = videoJobs.find(j => j.id === jobId);
    if (!job) return;

    job.detections.forEach(det => {
      if (onlyUnowned && det.alreadyOwned) return;
      if (!det.matchedProductId) return;

      const product = products.find(p => p.id === det.matchedProductId);
      if (product) {
        addToBasket(product, det.packsToBuy || 1);
      }
    });

    setActiveView('basket');
  };

  const deleteVideoJob = (jobId: string) => {
    // Enforce immediate server purge
    fetch(`/api/video/jobs/${jobId}`, { method: 'DELETE' }).catch(() => {});
    setVideoJobs(prev => prev.filter(j => j.id !== jobId));
    if (activeVideoJobId === jobId) {
      setActiveVideoJobId(null);
    }
  };

  // Basket Actions
  const addToBasket = (product: Product, quantity = 1) => {
    if (!product || !product.id || product.isArchived) return;

    setBasket(prev => {
      const existing = prev.find(item => item.productId === product.id);
      if (existing) {
        return prev.map(item => item.productId === product.id ? {
          ...item,
          quantity: item.quantity + quantity
        } : item);
      }
      const newItem: BasketItem = {
        productId: product.id,
        storeId: product.storeId,
        quantity,
        unitPrice: product.basePrice,
        currency: product.currency,
        productSnapshot: {
          title: product.title,
          brand: product.brand,
          category: product.categoryId,
          image: product.images[product.isPrimaryImageIndex || 0]?.url || product.images[0]?.url || '',
          sku: product.sku,
          provenance: product.provenance,
          deliveryAvailable: product.deliveryAvailable !== false && product.deliveryEligible !== false,
          deliveryEligible: product.deliveryAvailable !== false && product.deliveryEligible !== false
        },
        product
      };
      return [...prev, newItem];
    });

    // Cart is now a dedicated page. Provide clean inline/toast confirmation with View Cart action
    setCartNotification({
      message: `Added "${product.title}" to cart`,
      timestamp: Date.now()
    });
  };

  const updateBasketItemQty = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromBasket(productId);
      return;
    }
    setBasket(prev => prev.map(item => item.productId === productId ? { ...item, quantity } : item));
  };

  const removeFromBasket = (productId: string) => {
    setBasket(prev => prev.filter(item => item.productId !== productId));
  };

  const clearBasket = () => {
    setBasket([]);
  };

  // Order Placement (Supports both direct and guest checkout params)
  const placeOrder = async (params: {
    storeId: string;
    fulfilmentType: 'delivery' | 'pickup';
    pickupSlot?: string;
    deliveryWindow?: string;
    paymentMethod: PaymentMethod;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    deliveryAddress?: {
      street?: string;
      city?: string;
      postalCode?: string;
      country?: string;
      instructions?: string;
    };
    recipient?: {
      name?: string;
      email?: string;
      phone?: string;
      addressLine?: string;
      city?: string;
      postalCode?: string;
      country?: string;
      instructions?: string;
    };
    items?: any[];
  }): Promise<Order> => {
    const store = stores.find(s => s.id === params.storeId);
    if (!store) throw new Error('Store not found');

    const customerName = (params.customerName || params.recipient?.name || currentUser?.name || '').trim();
    const customerEmail = (params.customerEmail || params.recipient?.email || currentUser?.email || '').trim();
    const customerPhone = (params.customerPhone || params.recipient?.phone || currentUser?.phone || '').trim();
    const street = (params.deliveryAddress?.street || params.recipient?.addressLine || '').trim();
    if (!customerName || !customerEmail || !customerPhone) {
      throw new Error('Customer name, email, and phone number are required to place an order.');
    }
    if (params.fulfilmentType === 'delivery' && !street) {
      throw new Error('Delivery street address is required.');
    }
    const city = params.deliveryAddress?.city || params.recipient?.city || location.city || '';
    const postalCode = params.deliveryAddress?.postalCode || params.recipient?.postalCode || location.postalCode || '';
    const country = params.deliveryAddress?.country || params.recipient?.country || location.country || '';
    const instructions = params.deliveryAddress?.instructions || params.recipient?.instructions || '';
    const latitude = (params.deliveryAddress as any)?.latitude ?? (params.recipient as any)?.latitude ?? location.latitude ?? null;
    const longitude = (params.deliveryAddress as any)?.longitude ?? (params.recipient as any)?.longitude ?? location.longitude ?? null;
    const formattedAddress = (params.deliveryAddress as any)?.formattedAddress ?? (params.recipient as any)?.formattedAddress ?? street;
    const placeId = (params.deliveryAddress as any)?.placeId ?? (params.recipient as any)?.placeId ?? location.placeId ?? null;

    const storeItems = basket.filter(item => item.storeId === params.storeId);
    if (storeItems.length === 0) {
      throw new Error('No items in basket for this merchant.');
    }

    // Client-side guard: check product-level delivery settings
    if (params.fulfilmentType === 'delivery') {
      const ineligibleItems = storeItems.filter(item => {
        const prod = item.product || products.find(p => p.id === item.productId);
        const allows = prod
          ? (prod.deliveryAvailable !== false && prod.deliveryEligible !== false)
          : (item.productSnapshot?.deliveryAvailable !== false && item.productSnapshot?.deliveryEligible !== false);
        return !allows;
      });

      if (ineligibleItems.length > 0) {
        const names = ineligibleItems.map(i => `"${i.productSnapshot?.title || 'Product'}"`).join(', ');
        throw new Error(`The following item(s) are pickup-only and cannot be delivered: ${names}. Please switch to In-Store Pickup or remove them to proceed with delivery.`);
      }
    }

    const itemSubtotal = storeItems.reduce((acc, item) => acc + (item.unitPrice * item.quantity), 0);
    const deliveryFee = params.fulfilmentType === 'delivery' 
      ? calculateStoreDeliveryFee(store, itemSubtotal, postalCode)
      : 0;
    const serviceFee = 2.50;
    const totalAmount = itemSubtotal + deliveryFee + serviceFee;

    let verifiedOrderId = '';
    // Server-side validation and persistence into Supabase orders & order_items
    const tokenRes = supabase ? await supabase.auth.getSession() : { data: { session: null } };
    const authHeader: Record<string, string> = tokenRes?.data?.session?.access_token
      ? { Authorization: `Bearer ${tokenRes.data.session.access_token}` }
      : {};
    const serverRes = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader },
      body: JSON.stringify({
        storeId: store.id,
        fulfilmentType: params.fulfilmentType,
        items: storeItems.map(i => ({
          productId: i.productId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          title: i.product?.title || i.productSnapshot?.title || 'Product'
        })),
        customerName,
        customerEmail,
        customerPhone,
        deliveryAddress: { street, city, postalCode, country, instructions, latitude, longitude, formattedAddress, placeId },
        subtotal: itemSubtotal,
        deliveryFee,
        total: totalAmount,
        currency: store.nativeCurrency || 'LKR',
        paymentMethod: params.paymentMethod
      })
    });

    if (!serverRes.ok) {
      const errJson = await serverRes.json().catch(() => ({}));
      throw new Error(errJson.error || `Server rejected order (HTTP ${serverRes.status})`);
    }

    const resData = await serverRes.json();
    verifiedOrderId = resData.orderId || resData.id;
    if (!verifiedOrderId) {
      throw new Error('Order could not be confirmed by the server.');
    }

    const newOrderId = verifiedOrderId;
    const now = new Date().toISOString().replace('T', ' ').substring(0, 16) + ' UTC';

    const newOrder: Order = {
      id: newOrderId,
      customerId: currentUser?.id || '',
      customerName,
      customerEmail,
      customerPhone,
      deliveryAddress: {
        street,
        city,
        postalCode,
        country,
        instructions,
        latitude: latitude ?? undefined,
        longitude: longitude ?? undefined,
        formattedAddress,
        placeId: placeId ?? undefined
      },
      storeId: store.id,
      storeName: store.name,
      fulfilmentType: params.fulfilmentType,
      pickupSlot: params.pickupSlot,
      items: storeItems.map(item => ({
        productId: item.productId,
        title: item.productSnapshot?.title || 'Product Item',
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.unitPrice * item.quantity,
        currency: item.currency,
        sku: item.productSnapshot?.sku
      })),
      itemSubtotal,
      deliveryFee,
      serviceFee,
      totalAmount,
      currency: store.nativeCurrency,
      paymentMethod: params.paymentMethod,
      paymentStatus: 'confirmed',
      status: 'placed',
      statusHistory: [
        {
          status: 'placed',
          timestamp: now,
          actor: `Customer ${customerName}`,
          note: `Payment confirmed via ${params.paymentMethod.replace('_', ' ').toUpperCase()}`
        }
      ],
      placedAt: now,
      estimatedWindow: params.deliveryWindow || (params.fulfilmentType === 'delivery' ? 'Tomorrow, 14:00 - 18:00' : 'Today 15:00 - 18:00')
    };

    setOrders(prev => [newOrder, ...prev]);
    setActiveOrderId(newOrderId);
    // Remove ordered items from basket
    setBasket(prev => prev.filter(item => item.storeId !== params.storeId));

    return newOrder;
  };

  const activeOrder = useMemo(() => {
    if (!activeOrderId) return null;
    return orders.find(o => o.id === activeOrderId) || null;
  }, [orders, activeOrderId]);

  // Order status transition with immutable timestamps
  const updateOrderStatus = (orderId: string, newStatus: OrderStatus, note?: string) => {
    const now = new Date().toISOString().replace('T', ' ').substring(0, 16) + ' UTC';
    setOrders(prev => prev.map(order => {
      if (order.id !== orderId) return order;
      return {
        ...order,
        status: newStatus,
        statusHistory: [
          ...order.statusHistory,
          {
            status: newStatus,
            timestamp: now,
            actor: currentRole === 'admin' ? 'Store Admin' : 'Customer',
            note
          }
        ]
      };
    }));
  };

  // Store Admin operations (strictly isolate retail store admins to stores owned by their Auth user UUID)
  const authorizedStoresForAdmin = useMemo(() => {
    if (
      !currentUser ||
      currentUser.isMasterAdmin ||
      currentUser.isPlatformApprover ||
      currentUser.accountType !== 'store_admin' ||
      currentUser.approvalStatus !== 'approved'
    ) {
      return [];
    }
    return stores.filter(s =>
      (s.ownerUserId && s.ownerUserId === currentUser.id) ||
      (currentUser.storeId && s.id === currentUser.storeId && (!s.ownerUserId || s.ownerUserId === currentUser.id))
    );
  }, [stores, currentUser]);

  // Keep active selected merchant store ID synchronized with authorizedStoresForAdmin
  useEffect(() => {
    if (!currentUser || currentUser.isMasterAdmin) return;
    if (authorizedStoresForAdmin.length > 0) {
      const hasCurrent = authorizedStoresForAdmin.some(s => s.id === currentStoreAdminStoreId);
      if (!hasCurrent) {
        setCurrentStoreAdminStoreId(authorizedStoresForAdmin[0].id);
      }
    } else if (currentStoreAdminStoreId) {
      setCurrentStoreAdminStoreId('');
    }
  }, [authorizedStoresForAdmin, currentUser, currentStoreAdminStoreId]);

  const updateStoreProfile = async (storeId: string, updates: Partial<Store>): Promise<void> => {
    if (
      !currentUser ||
      currentUser.isMasterAdmin ||
      currentUser.accountType !== 'store_admin' ||
      currentUser.approvalStatus !== 'approved'
    ) {
      throw new Error('Unauthorized: Only an approved store owner can update store settings.');
    }
    const store = stores.find(s => s.id === storeId);
    const ownsStore = Boolean(
      store &&
      ((store.ownerUserId && store.ownerUserId === currentUser.id) ||
        (currentUser.storeId === storeId && (!store.ownerUserId || store.ownerUserId === currentUser.id)))
    );
    if (!ownsStore) {
      throw new Error('Tenant isolation violation: You can only update your own approved store.');
    }
    if (store) {
      const merged = { ...store, ...updates };
      await ProductService.ensureStoreExists(merged);
    }
    setStores(prev => prev.map(s => s.id === storeId ? { ...s, ...updates } : s));
  };

  const deleteStore = async (storeId: string): Promise<{ success: boolean; error?: string; message?: string }> => {
    if (
      !currentUser ||
      currentUser.isMasterAdmin ||
      currentUser.accountType !== 'store_admin' ||
      currentUser.approvalStatus !== 'approved'
    ) {
      throw new Error('Unauthorized: Only an approved store owner can delete their store.');
    }
    const store = stores.find(s => s.id === storeId);
    const isOwner = Boolean(
      store &&
      ((store.ownerUserId && store.ownerUserId === currentUser.id) ||
        (currentUser.storeId === storeId && (!store.ownerUserId || store.ownerUserId === currentUser.id)))
    );
    if (!isOwner) {
      throw new Error('Unauthorized: You can only delete the store that you own and manage.');
    }

    let token = '';
    if (isSupabaseConfigured() && supabase) {
      const { data: { session } } = await supabase.auth.getSession();
      token = session?.access_token || '';
    }

    const res = await fetch(`/api/stores/${encodeURIComponent(storeId)}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to delete store. Please try again.');
    }

    // Clean up local state
    setStores(prev => prev.filter(s => s.id !== storeId));
    setProducts(prev => prev.filter(p => p.storeId !== storeId));
    
    setPosOrders(prev => prev.filter(order => order.storeId !== storeId));
    if (currentStoreAdminStoreId === storeId) {
      setCurrentStoreAdminStoreId('');
    }
    if (data.accountDeleted) {
      // The server has permanently removed this Supabase Auth user. Clear the local session immediately.
      if (supabase) {
        try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* server-side deletion already succeeded */ }
      }
      setCurrentUser(null);
      setActiveView('auth');
    } else {
      setActiveView('home');
    }

    return {
      success: true,
      message: data.message || 'Store and all associated data permanently deleted.'
    };
  };

  const createProduct = async (productData: Omit<Product, 'id' | 'lastUpdatedAt'> & { id?: string }): Promise<Product> => {
    const targetStore = stores.find(s => s.id === productData.storeId);
    const savedProduct = await ProductService.createProduct(productData, targetStore);

    // Update in-memory state with the confirmed saved row from the database
    setProducts(prev => [savedProduct, ...prev.filter(p => p.id !== savedProduct.id)]);

    // Write to audit log
    const auditEntry: PriceStockAuditEntry = {
      id: `audit_${Date.now()}`,
      timestamp: savedProduct.lastUpdatedAt,
      storeId: productData.storeId,
      productId: savedProduct.id,
      productTitle: productData.title,
      actorId: currentUser?.id || '',
      actorName: currentUser?.name || 'Store Admin',
      actorRole: 'Store Owner',
      fieldChanged: 'basePrice',
      oldValue: 'None (Created)',
      newValue: `${formatPrice(productData.basePrice, productData.currency)}`,
      currency: productData.currency
    };
    setAuditLogs(prev => [auditEntry, ...prev]);

    return savedProduct;
  };

  const updateProduct = async (productId: string, updates: Partial<Product>): Promise<void> => {
    // 1. Strictly await database confirmation first
    const updatedFromServer = await ProductService.updateProduct(productId, updates);
    const now = new Date().toISOString().replace('T', ' ').substring(0, 16) + ' UTC';
    // 2. Update state only after database confirms the update
    setProducts(prev =>
      prev.map(p =>
        p.id === productId
          ? (updatedFromServer ? { ...p, ...updatedFromServer } : { ...p, ...updates, lastUpdatedAt: now })
          : p
      )
    );
  };

  const updateProductPriceAndStock = async (
    productId: string, 
    newPrice: number, 
    newStockState: Product['stockState'], 
    newQuantity: number
  ): Promise<void> => {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    // 1. Persist to Supabase first
    await ProductService.updateProduct(productId, {
      basePrice: newPrice,
      stockState: newStockState,
      quantityAvailable: newQuantity
    });

    const now = new Date().toISOString().replace('T', ' ').substring(0, 16) + ' UTC';
    const changes: PriceStockAuditEntry[] = [];

    if (product.basePrice !== newPrice) {
      changes.push({
        id: `audit_${Date.now()}_price`,
        timestamp: now,
        storeId: product.storeId,
        productId: product.id,
        productTitle: product.title,
        actorId: currentUser?.id || '',
        actorName: currentUser?.name || 'Store Admin',
        actorRole: 'Store Owner',
        fieldChanged: 'basePrice',
        oldValue: formatPrice(product.basePrice, product.currency),
        newValue: formatPrice(newPrice, product.currency),
        currency: product.currency
      });
    }

    if (product.stockState !== newStockState) {
      changes.push({
        id: `audit_${Date.now()}_stock`,
        timestamp: now,
        storeId: product.storeId,
        productId: product.id,
        productTitle: product.title,
        actorId: currentUser?.id || '',
        actorName: currentUser?.name || 'Store Admin',
        actorRole: 'Store Owner',
        fieldChanged: 'stockState',
        oldValue: product.stockState,
        newValue: newStockState,
        currency: product.currency
      });
    }

    if (product.quantityAvailable !== newQuantity) {
      changes.push({
        id: `audit_${Date.now()}_qty`,
        timestamp: now,
        storeId: product.storeId,
        productId: product.id,
        productTitle: product.title,
        actorId: currentUser?.id || '',
        actorName: currentUser?.name || 'Store Admin',
        actorRole: 'Store Owner',
        fieldChanged: 'quantityAvailable',
        oldValue: `${product.quantityAvailable} units`,
        newValue: `${newQuantity} units`,
        currency: product.currency
      });
    }

    setProducts(prev => prev.map(p => p.id === productId ? {
      ...p,
      basePrice: newPrice,
      stockState: newStockState,
      quantityAvailable: newQuantity,
      lastUpdatedAt: now
    } : p));

    if (changes.length > 0) {
      setAuditLogs(prev => [...changes, ...prev]);
      if (isSupabaseConfigured() && supabase) {
        supabase.auth.getSession().then(async ({ data: { session } }) => {
          const token = session?.access_token;
          if (!token) return;
          for (const change of changes) {
            try {
              const res = await fetch('/api/audit-logs', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                  storeId: change.storeId,
                  productId: change.productId,
                  productTitle: change.productTitle,
                  action: 'update_price_stock',
                  entityType: 'products',
                  entityTable: 'products',
                  fieldChanged: change.fieldChanged,
                  oldValue: change.oldValue,
                  newValue: change.newValue,
                  oldPrice: change.fieldChanged === 'basePrice' ? product.basePrice : undefined,
                  newPrice: change.fieldChanged === 'basePrice' ? newPrice : undefined,
                  oldStock: change.fieldChanged === 'quantityAvailable' ? product.quantityAvailable : undefined,
                  newStock: change.fieldChanged === 'quantityAvailable' ? newQuantity : undefined,
                  actorName: change.actorName
                })
              });
              const payload = await res.json().catch(() => ({}));
              if (!res.ok || !payload.success) {
                setAuditLogsError(payload.error || `Failed to save audit log (HTTP ${res.status}).`);
              } else {
                setAuditLogsError(null);
              }
            } catch (auditErr: any) {
              setAuditLogsError(auditErr?.message || 'Network error while saving audit log.');
            }
          }
        }).catch(() => {});
      }
    }
  };

  const deleteProduct = async (productId: string): Promise<void> => {
    // 1. Strictly await database archive first
    await ProductService.archiveProduct(productId);
    // 2. Update state only after database confirms archive
    setProducts(prev => prev.map(p => p.id === productId ? { ...p, isArchived: true } : p));
  };

  // Point of Sale (POS) operations
  const recordPosSale = async (posOrder: PosOrder): Promise<{ success: boolean; error?: string }> => {
    // 1. Persist transaction and inventory decrement to server first
    const persistResult = await ProductService.recordPosSale(posOrder);
    if (!persistResult.success) {
      return persistResult;
    }

    // 2. Only record in state and decrement inventory if server confirmed the sale
    setPosOrders(prev => [posOrder, ...prev]);

    setProducts(prev => prev.map(p => {
      const soldItem = posOrder.items.find(item => item.productId === p.id);
      if (!soldItem) return p;
      const nextQty = Math.max(0, p.quantityAvailable - soldItem.quantity);
      const nextStockState: Product['stockState'] = nextQty <= 0 ? 'out_of_stock' : nextQty <= 3 ? 'low_stock' : 'in_stock';
      return {
        ...p,
        quantityAvailable: nextQty,
        stockState: nextStockState,
        lastUpdatedAt: new Date().toISOString().replace('T', ' ').substring(0, 16) + ' UTC'
      };
    }));

    return { success: true };
  };

  const fetchStorePosOrders = async (storeId: string): Promise<PosOrder[]> => {
    setIsPosOrdersLoading(true);
    setPosOrdersError(null);
    try {
      const remote = await ProductService.fetchPosOrders(storeId);
      setPosOrders(prev => {
        const remoteIds = new Set(remote.map(r => r.id));
        const remaining = prev.filter(p => p.storeId !== storeId && !remoteIds.has(p.id));
        return [...remote, ...remaining];
      });
      return remote;
    } catch (err: any) {
      const msg = err?.message || 'Failed to load POS orders.';
      setPosOrdersError(msg);
      throw err;
    } finally {
      setIsPosOrdersLoading(false);
    }
  };

  // Platform Admin Governance & Provider Operations
  const listPendingStoreAdminApplications = async (status?: string): Promise<{ success: boolean; applications: any[]; counts?: any; error?: string }> => {
    if (!currentUser?.isMasterAdmin) {
      return { success: false, applications: [], error: 'Master Admin authorization is required.' };
    }
    try {
      const apiRes = await MarketplaceService.listPlatformApplications(status);
      if (apiRes.success && Array.isArray(apiRes.applications)) {
        return apiRes;
      }
      if (!apiRes.success && apiRes.error) {
        return apiRes;
      }
    } catch (_e) {}

    return { success: false, applications: [], error: 'Could not load partner applications right now. Please try again.' };
  };

  const reviewStoreAdminApplication = async (
    applicantId: string,
    decision: 'approved' | 'rejected' | 'suspended' | 'pending',
    rejectionReason?: string
  ): Promise<{ success: boolean; confirmed?: boolean; error?: string; failingStage?: string; failingOperation?: string; pgCode?: string; storeId?: string; providerId?: string | null; store?: any }> => {
    if (!currentUser?.isMasterAdmin) {
      return { success: false, error: 'Access denied: Only Master Admin (ffahamra@gmail.com) may review applications.' };
    }
    const apiRes = await MarketplaceService.reviewPlatformApplication(applicantId, decision, rejectionReason);
    if (apiRes.success && apiRes.confirmed !== false) {
      // Non-fatal store refresh after confirmed DB approval so transient catalog refresh hiccups never overwrite confirmed success
      try {
        await loadStores();
      } catch (_e) {}
      if (applicantId === currentUser.id) {
        try {
          await refreshUserProfile();
        } catch (_e) {}
      }
      return {
        success: true,
        confirmed: true,
        storeId: apiRes.storeId,
        providerId: apiRes.providerId,
        store: apiRes.store
      };
    }

    // Do NOT fall back to incomplete SQL RPCs that bypass store/provider record provisioning & app_metadata sync.
    return {
      success: false,
      failingStage: apiRes.failingStage,
      failingOperation: apiRes.failingOperation,
      pgCode: apiRes.pgCode,
      error: apiRes.error || 'Could not update this application. Its status remains unchanged.'
    };
  };

  const listAllPlatformApplications = listPendingStoreAdminApplications;
  const reviewPlatformApplication = reviewStoreAdminApplication;

  const fetchMyProviderProfile = async () => {
    return await MarketplaceService.fetchMyProvider(currentUser?.id, currentUser?.providerId);
  };

  const saveProviderProfile = async (data: Partial<ServiceProvider>) => {
    return await MarketplaceService.saveMyProviderProfile(data as Record<string, any>);
  };

  const fetchProviderBookings = async (filter?: { providerId?: string; customerId?: string; status?: string }) => {
    return await MarketplaceService.fetchBookings({
      providerId: filter?.providerId || currentUser?.providerId,
      customerId: filter?.customerId,
      status: filter?.status
    });
  };

  const updateBookingStatus = async (
    id: string, 
    status: string, 
    details?: { proofOfDelivery?: string; notes?: string; vehicleDetails?: string }
  ) => {
    return await MarketplaceService.updateBookingStatus(id, status, details);
  };

  const bookService = async (payload: any) => {
    return await MarketplaceService.createBooking(payload);
  };

  const setStoreStatus = (storeId: string, status: 'pending' | 'approved' | 'suspended') => {
    setStores(prev => prev.map(s => s.id === storeId ? { ...s, status } : s));
  };

  const submitDataIssue = (issue: Omit<ReportedDataIssue, 'id' | 'submittedAt' | 'status'>) => {
    const newIssue: ReportedDataIssue = {
      ...issue,
      id: `rep_${Date.now()}`,
      submittedAt: new Date().toISOString().replace('T', ' ').substring(0, 16) + ' UTC',
      status: 'pending'
    };
    setReportedIssues(prev => [newIssue, ...prev]);
  };

  const resolveDataIssue = (issueId: string, resolution: 'resolved' | 'dismissed') => {
    setReportedIssues(prev => prev.map(i => i.id === issueId ? { ...i, status: resolution } : i));
  };

  // -------------------------------------------------------------
  // MAINTENANCE MODE REALTIME ENGINE (Persistent in Supabase)
  // -------------------------------------------------------------
  const [maintenanceState, setMaintenanceState] = useState<MaintenanceState>({
    isEnabled: false,
    message: 'We’re performing scheduled maintenance. Please try again soon.',
    estimatedReturnTime: null,
    updatedAt: undefined,
    updatedBy: undefined,
    updatedByEmail: undefined,
    isLoading: true,
    error: null,
    lastCheckedAt: 0,
  });

  // Fetch verified maintenance status from server/database
  const refreshMaintenanceState = async (): Promise<MaintenanceState> => {
    try {
      const { data: { session } } = supabase
        ? await supabase.auth.getSession()
        : { data: { session: null } };
      const res = await fetch('/api/system/maintenance', {
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
        cache: 'no-store'
      });
      const data = await res.json();
      if (data?.success && data.maintenance) {
        const next: MaintenanceState = {
          isEnabled: Boolean(data.maintenance.isEnabled),
          message: data.maintenance.message || 'We’re performing scheduled maintenance. Please try again soon.',
          estimatedReturnTime: data.maintenance.estimatedReturnTime || null,
          updatedAt: data.maintenance.updatedAt,
          updatedBy: data.maintenance.updatedBy,
          updatedByEmail: data.maintenance.updatedByEmail,
          isLoading: false,
          error: null,
          lastCheckedAt: Date.now(),
        };
        setMaintenanceState(next);
        return next;
      }
      throw new Error(data?.error || 'Could not verify maintenance mode status.');
    } catch (err: any) {
      console.warn('Failed to refresh maintenance status:', err);
      const errorMessage = err?.message || 'Connection failure verifying maintenance status.';
      const checkedAt = Date.now();
      setMaintenanceState(prev => ({
        ...prev,
        isLoading: false,
        error: errorMessage,
        lastCheckedAt: checkedAt
      }));
      return { ...maintenanceState, isLoading: false, error: errorMessage, lastCheckedAt: checkedAt };
    }
  };

  // Set Maintenance Mode (Master Admin only - protected with Bearer token & role check)
  const setMaintenanceMode = async (config: {
    isEnabled: boolean;
    message?: string;
    estimatedReturnTime?: string | null;
  }): Promise<{ success: boolean; error?: string; maintenance?: any }> => {
    if (!supabase) {
      return { success: false, error: 'Database service is unavailable.' };
    }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      return { success: false, error: 'Sign in with an authorized Master Administrator account.' };
    }

    try {
      const res = await fetch('/api/system/maintenance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          isEnabled: config.isEnabled,
          message: config.message,
          estimatedReturnTime: config.estimatedReturnTime
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || `Server responded with error status ${res.status}`
        };
      }

      if (data.maintenance) {
        setMaintenanceState({
          isEnabled: Boolean(data.maintenance.isEnabled),
          message: data.maintenance.message || 'We’re performing scheduled maintenance. Please try again soon.',
          estimatedReturnTime: data.maintenance.estimatedReturnTime || null,
          updatedAt: data.maintenance.updatedAt,
          updatedBy: data.maintenance.updatedBy,
          updatedByEmail: data.maintenance.updatedByEmail,
          isLoading: false,
          error: null,
          lastCheckedAt: Date.now()
        });
      }

      return { success: true, maintenance: data.maintenance };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Failed to update maintenance mode. Network request failed.'
      };
    }
  };

  // Initial load + Realtime Supabase channel + Polling fallback for real-time consistency
  useEffect(() => {
    let isMounted = true;
    void refreshMaintenanceState();

    // Subscribe to the dedicated, public-safe maintenance status row.
    let channel: any = null;
    if (supabase && isSupabaseConfigured()) {
      try {
        channel = supabase
          .channel('public:platform_maintenance:global')
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'platform_maintenance',
              filter: 'id=eq.global'
            },
            (payload: any) => {
              if (!isMounted) return;
              const newRow = payload.new;
              if (newRow && typeof newRow.is_enabled === 'boolean') {
                setMaintenanceState(prev => ({
                  isEnabled: newRow.is_enabled,
                  message: newRow.message || 'We’re performing scheduled maintenance. Please try again soon.',
                  estimatedReturnTime: newRow.estimated_return_time || null,
                  updatedAt: newRow.updated_at,
                  updatedBy: newRow.updated_by,
                  updatedByEmail: prev.updatedByEmail,
                  auditTrail: prev.auditTrail,
                  isLoading: false,
                  error: null,
                  lastCheckedAt: Date.now()
                }));
              } else {
                void refreshMaintenanceState();
              }
            }
          )
          .subscribe();
      } catch (err) {
        console.warn('Realtime maintenance subscription failed, using fallback polling:', err);
      }
    }

    // Realtime delivers changes immediately; polling is a recovery path for disconnected clients.
    const interval = setInterval(() => {
      if (isMounted) {
        void refreshMaintenanceState();
      }
    }, 10000);

    // Immediate re-check on app resume, tab focus, and network reconnect
    const handleRecheckOnResume = () => {
      if (isMounted) {
        void refreshMaintenanceState();
      }
    };

    window.addEventListener('focus', handleRecheckOnResume);
    document.addEventListener('visibilitychange', handleRecheckOnResume);
    window.addEventListener('online', handleRecheckOnResume);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener('focus', handleRecheckOnResume);
      document.removeEventListener('visibilitychange', handleRecheckOnResume);
      window.removeEventListener('online', handleRecheckOnResume);
      if (channel && supabase) {
        supabase.removeChannel(channel).catch(() => {});
      }
    };
  }, []);

  const setFilterAttribute = (key: string, val: string) => {
    setFilterAttributes(prev => {
      const copy = { ...prev };
      if (!val) {
        delete copy[key];
      } else {
        copy[key] = val;
      }
      return copy;
    });
  };

  const clearFilterAttributes = () => {
    setFilterAttributes({});
  };

  // Authentication & Session operations (Supabase Auth & public.profiles)
  const signIn = async (
    email: string, 
    password: string, 
    role?: UserRole
  ): Promise<{ 
    success: boolean; 
    error?: string; 
    isEmailUnconfirmed?: boolean; 
    unconfirmedEmail?: string; 
  }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'Please enter your account email address.' };
    }
    if (!password) {
      return { success: false, error: 'Please enter your account password.' };
    }

    if (!supabase || !isSupabaseConfigured()) {
      return { success: false, error: 'Supabase authentication service is not configured.' };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password
      });

      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes('email not confirmed')) {
          return { 
            success: false, 
            error: 'Your email address has not been confirmed yet. Please verify your email before signing in.',
            isEmailUnconfirmed: true,
            unconfirmedEmail: cleanEmail
          };
        }
        if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
          return { 
            success: false, 
            error: 'Invalid email or password. Please verify your credentials or reset your password.' 
          };
        }
        return { success: false, error: error.message };
      }

      if (!data.user) {
        return { success: false, error: 'Sign in succeeded but user session could not be established.' };
      }

      // Check if user email is confirmed before granting any access or role
      if (!data.user.email_confirmed_at) {
        await supabase.auth.signOut();
        return {
          success: false,
          error: 'Your email address has not been confirmed yet. Please verify your email before signing in.',
          isEmailUnconfirmed: true,
          unconfirmedEmail: cleanEmail
        };
      }

      // Load profile row merged with server-verified role/approval status
      let profile = await fetchProfile(data.user.id);
      if (!profile) {
        const rawMeta = data.user.user_metadata || {};
        const appMeta = data.user.app_metadata || {};
        const acctType = appMeta.account_type || 'customer';
        const isMerchant = ['store_admin', 'service_provider', 'driver', 'educational_provider', 'employer'].includes(acctType);
        profile = {
          id: data.user.id,
          email: data.user.email,
          display_name: rawMeta.full_name || rawMeta.display_name || data.user.email?.split('@')[0] || 'User',
          role: appMeta.role || 'customer',
          account_type: acctType,
          provider_type: appMeta.provider_type || undefined,
          provider_id: appMeta.provider_id || undefined,
          retail_category: appMeta.retail_category || 'all',
          approval_status: appMeta.approval_status || (isMerchant ? 'pending' : 'approved'),
          is_platform_approver: appMeta.is_platform_approver === true
        };
      }
      const user = profileToAuthUser(data.user, profile);

      // Verify requested portal role against trusted database records in public.profiles
      const isMasterAdmin = user.isMasterAdmin;
      const isPlatformAdmin = Boolean(
        !isMasterAdmin && (
          user.isPlatformApprover || 
          profile?.is_platform_approver === true
        )
      );
      const isDriverAccount = Boolean(
        !isMasterAdmin && !isPlatformAdmin && (
          user.isDriver ||
          user.accountType === 'driver' ||
          (user.accountType === 'service_provider' && String(user.providerType || '').toLowerCase() === 'driver')
        )
      );

      const isPartnerOrMerchant = Boolean(
        !isMasterAdmin &&
        !isPlatformAdmin &&
        (isDriverAccount ||
          user.accountType === 'store_admin' ||
          user.accountType === 'service_provider' ||
          user.accountType === 'educational_provider' ||
          user.accountType === 'employer')
      );

      // 1. Check if user is logging into customer portal
      if (!isMasterAdmin && (!role || role === 'customer')) {
        if (isPlatformAdmin) {
          await supabase.auth.signOut();
          return {
            success: false,
            error: 'Platform Approver accounts cannot sign in through the Customer Portal. Please switch to the Admin Portal.'
          };
        }
        if (isPartnerOrMerchant) {
          setCurrentUser(user);
          setCurrentRole(user.role);
          if (user.approvalStatus === 'approved') {
            if (isDriverAccount) {
              setActiveView('driver');
            } else {
              if (user.storeId && user.accountType === 'store_admin') {
                setCurrentStoreAdminStoreId(user.storeId);
              }
              setActiveView('admin');
            }
          } else {
            setActiveView('pending_approval');
          }
          return { success: true };
        }
      }

      // 2. Strictly block regular customer accounts from admin portal
      if (!isMasterAdmin && role === 'admin') {
        if (!isPlatformAdmin && !isPartnerOrMerchant) {
          await supabase.auth.signOut();
          return {
            success: false,
            error: 'This account does not have Partner or Store Administrator credentials. Please sign in via the Customer Portal.'
          };
        }
      }

      setCurrentUser(user);
      setCurrentRole(user.role);

      // Route to appropriate isolated view based on verified role
      if (isMasterAdmin) {
        setActiveView('admin');
      } else if (isPlatformAdmin) {
        setActiveView('platform_approvals');
      } else if (isDriverAccount) {
        setActiveView(user.approvalStatus === 'approved' ? 'driver' : 'pending_approval');
      } else if (isPartnerOrMerchant) {
        if (user.approvalStatus === 'approved') {
          if (user.storeId && user.accountType === 'store_admin') {
            setCurrentStoreAdminStoreId(user.storeId);
          }
          setActiveView('admin');
        } else {
          setActiveView('pending_approval');
        }
      } else {
        setActiveView('home');
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Authentication failed due to an unexpected error.' };
    }
  };

  const signUp = async (userData: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    phoneNumber?: string;
    accountType?: AccountType;
    providerType?: ServiceProviderType;
    retailCategory?: ProductCategory | 'all';
    providerName?: string;
    serviceRadiusKm?: number;
    qualifications?: string;
    categoryDetails?: Record<string, any>;
    pricingModel?: string;
    basePrice?: number;
    operatingHours?: string;
    profileImageUrl?: string;
    storeName?: string;
    storeCity?: string;
    storeAddress?: string;
    storeLocation?: {
      province?: string;
      district?: string;
      dsDivision?: string;
      gnDivision?: string;
      city?: string;
      postalCode?: string;
      provinceId?: string;
      districtId?: string;
      dsDivisionId?: string;
      gnDivisionId?: string;
      locationId?: string;
    };
    latitude?: number;
    longitude?: number;
    formattedAddress?: string;
    placeId?: string;
  }): Promise<{ 
    success: boolean; 
    error?: string; 
    requiresEmailConfirmation?: boolean; 
    isPendingMerchant?: boolean;
    email?: string;
    isExistingUser?: boolean;
    isRateLimited?: boolean;
    isDatabaseError?: boolean;
    isNetworkError?: boolean;
    deliveryStatus?: string;
    deliveryNotice?: string;
  }> => {
    if (maintenanceState.isLoading || maintenanceState.isEnabled || maintenanceState.error) {
      return {
        success: false,
        error: maintenanceState.error
          ? 'Account creation is paused while platform availability is being checked. Please retry shortly.'
          : 'Account creation is temporarily paused while Findora is under maintenance.'
      };
    }

    const cleanEmail = userData.email.trim().toLowerCase();
    const cleanName = userData.name.trim();

    if (!cleanName) {
      return { success: false, error: 'Please enter your full name.' };
    }
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    if (!userData.password || userData.password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    if (!supabase || !isSupabaseConfigured()) {
      return { success: false, error: 'Supabase authentication service is not configured.' };
    }

    const resolvedAccountType: AccountType = userData.accountType || (userData.role === 'admin' ? 'store_admin' : 'customer');
    const isStoreAdminRequest = resolvedAccountType === 'store_admin';
    const isServiceProviderRequest = resolvedAccountType === 'service_provider';
    const isDriverRequest = resolvedAccountType === 'driver';
    const isEducationalProviderRequest = resolvedAccountType === 'educational_provider';
    const isEmployerRequest = resolvedAccountType === 'employer';
    const isPendingMerchant = isStoreAdminRequest || isServiceProviderRequest || isDriverRequest || isEducationalProviderRequest || isEmployerRequest;

    // Primary: Direct Supabase Auth signUp() so Supabase triggers confirmation email, 6-digit signup OTP ({{ .Token }}), and DB profile trigger cleanly.
    // Never include privilege fields (role, requested_role, approval_status, is_platform_approver) in browser-submitted metadata.
    try {
      const metadataPayload: Record<string, any> = {
        full_name: cleanName,
        display_name: cleanName,
        phone: userData.phoneNumber?.trim() || undefined,
        account_type: resolvedAccountType,
        requested_store_name: isStoreAdminRequest ? userData.storeName?.trim() : undefined,
        requested_store_city: isStoreAdminRequest ? (userData.storeLocation?.city || userData.storeCity?.trim()) : undefined,
        retail_category: isStoreAdminRequest ? (userData.retailCategory || 'all') : undefined,
        provider_type: (isServiceProviderRequest || isEducationalProviderRequest || isEmployerRequest) ? (userData.providerType || 'other') : undefined,
        requested_provider_name: (isServiceProviderRequest || isEducationalProviderRequest || isEmployerRequest) ? (userData.providerName?.trim() || userData.storeName?.trim() || cleanName) : undefined,
        requested_provider_type: (isServiceProviderRequest || isEducationalProviderRequest || isEmployerRequest) ? (userData.providerType || 'other') : undefined,
        service_radius_km: userData.serviceRadiusKm != null ? Number(userData.serviceRadiusKm) : undefined,
        qualifications: userData.qualifications || undefined,
        category_details: userData.categoryDetails || undefined,
        pricing_model: userData.pricingModel || undefined,
        base_price: userData.basePrice != null ? Number(userData.basePrice) : undefined,
        operating_hours: userData.operatingHours || undefined,
        profile_image_url: userData.profileImageUrl || undefined,
        latitude: userData.latitude,
        longitude: userData.longitude,
        formatted_address: userData.formattedAddress,
        place_id: userData.placeId,
        district: userData.storeLocation?.district || undefined,
        province: userData.storeLocation?.province || undefined,
        postal_code: userData.storeLocation?.postalCode || undefined,
        country: (userData.storeLocation as any)?.country || 'Sri Lanka',
        currency: (userData.storeLocation as any)?.currency || globalCurrency.displayCurrency || 'LKR'
      };

      const cleanMetadata = Object.fromEntries(
        Object.entries(metadataPayload).filter(([, value]) => value !== undefined)
      );

      const redirectUrl = `${window.location.origin}/#type=signup`;
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: userData.password,
        options: {
          data: cleanMetadata,
          emailRedirectTo: redirectUrl
        }
      });

      if (error) {
        const classified = classifySupabaseAuthEmailError(error);
        if (classified.isExistingUser) {
          return {
            success: false,
            isExistingUser: true,
            email: cleanEmail,
            error: classified.message
          };
        }
        return {
          success: false,
          email: cleanEmail,
          isRateLimited: classified.isRateLimited,
          isNetworkError: classified.isNetworkError,
          deliveryStatus: classified.deliveryStatus,
          error: classified.message
        };
      }

      // Supabase returns an empty identities array when email enumeration protection is active for an existing user
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return {
          success: false,
          isExistingUser: true,
          email: cleanEmail,
          error: 'An account with this email address is already registered. Please sign in, reset your password, or resend your verification code if unconfirmed.'
        };
      }

      if (!data.user) {
        return {
          success: false,
          email: cleanEmail,
          error: 'Authentication provider did not return a user record. Please try again.'
        };
      }

      // Preserve email confirmation gate if Supabase returned a temporary unconfirmed session
      if (!data.user.email_confirmed_at && data.session) {
        await supabase.auth.signOut();
      }

      // Record pending store/service-provider application on server (always defaults to status: 'pending')
      if (isPendingMerchant) {
        try {
          await fetch('/api/auth/pending-application', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: data.user.id,
              email: cleanEmail,
              name: cleanName,
              accountType: resolvedAccountType,
              providerType: userData.providerType,
              retailCategory: userData.retailCategory || 'all',
              providerName: userData.providerName,
              serviceRadiusKm: userData.serviceRadiusKm,
              qualifications: userData.qualifications,
              categoryDetails: userData.categoryDetails,
              phoneNumber: userData.phoneNumber,
              storeName: userData.storeName,
              storeCity: userData.storeLocation?.city || userData.storeCity,
              storeLocation: userData.storeLocation,
              currency: (userData.storeLocation as any)?.currency || globalCurrency.displayCurrency || 'LKR',
              operatingHours: userData.operatingHours,
              latitude: userData.latitude,
              longitude: userData.longitude,
              formattedAddress: userData.formattedAddress,
              placeId: userData.placeId
            })
          });
        } catch (_appSyncErr) {}
      }

      return {
        success: true,
        requiresEmailConfirmation: !data.user.email_confirmed_at,
        email: cleanEmail,
        isPendingMerchant,
        deliveryStatus: 'accepted',
        deliveryNotice: `Supabase Auth accepted the verification request for ${cleanEmail}. Check your Inbox and Spam/Promotions folder for the 6-digit code.`
      };
    } catch (err: any) {
      const classified = classifySupabaseAuthEmailError(err);
      return {
        success: false,
        email: cleanEmail,
        isRateLimited: classified.isRateLimited,
        isNetworkError: classified.isNetworkError || true,
        deliveryStatus: classified.deliveryStatus,
        error: classified.message || 'Registration failed due to a network connection error.'
      };
    }
  };

  const resendVerificationEmail = async (
    email: string
  ): Promise<{ 
    success: boolean; 
    error?: string; 
    message?: string; 
    rateLimited?: boolean; 
    cooldownSeconds?: number;
    alreadyConfirmed?: boolean;
    deliveryStatus?: string;
    deliveryNotice?: string;
  }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    if (!supabase || !isSupabaseConfigured()) {
      return { success: false, error: 'Supabase authentication service is not configured.' };
    }

    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: cleanEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/#type=signup`
        }
      });

      if (!error) {
        return {
          success: true,
          deliveryStatus: 'accepted',
          deliveryNotice: `Supabase Auth accepted a new verification code request for ${cleanEmail}. Check your Inbox and Spam/Promotions folder.`,
          message: `Verification code request accepted for ${cleanEmail}. Check your inbox and Spam/Promotions folder.`
        };
      }

      const classified = classifySupabaseAuthEmailError(error);
      return {
        success: false,
        rateLimited: classified.isRateLimited,
        cooldownSeconds: classified.cooldownSeconds,
        alreadyConfirmed: classified.isAlreadyConfirmed,
        deliveryStatus: classified.deliveryStatus,
        deliveryNotice: classified.message,
        error: classified.message
      };
    } catch (err: any) {
      const classified = classifySupabaseAuthEmailError(err);
      return {
        success: false,
        rateLimited: classified.isRateLimited,
        cooldownSeconds: classified.cooldownSeconds,
        deliveryStatus: classified.deliveryStatus || 'provider_error',
        deliveryNotice: classified.message,
        error: classified.message || 'Network error while requesting a new verification code. Your email address was preserved so you can retry.'
      };
    }
  };

  const verifyOtp = async (
    email: string,
    token: string
  ): Promise<{
    success: boolean;
    error?: string;
    isRateLimited?: boolean;
    isExpired?: boolean;
    isNetworkError?: boolean;
  }> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = token.trim();

    if (!cleanEmail) {
      return { success: false, error: 'Please enter your account email address.' };
    }
    if (!cleanToken) {
      return { success: false, error: 'Please enter the 6-digit verification code sent to your email.' };
    }

    if (!supabase || !isSupabaseConfigured()) {
      return { success: false, error: 'Supabase authentication service is not configured.' };
    }

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: cleanToken,
        type: 'signup'
      });

      if (error) {
        const classified = classifySupabaseAuthEmailError(error);
        const msg = (error.message || '').toLowerCase();

        if (classified.isRateLimited) {
          return {
            success: false,
            isRateLimited: true,
            error: classified.message
          };
        }
        if (classified.isAlreadyConfirmed) {
          return {
            success: false,
            error: 'This email address has already been verified. Please sign in.'
          };
        }
        if (msg.includes('expired')) {
          return {
            success: false,
            isExpired: true,
            error: 'This verification code has expired. Please click "Resend Code" to request a fresh code.'
          };
        }
        if (msg.includes('invalid') || msg.includes('token') || msg.includes('otp')) {
          return {
            success: false,
            error: 'Invalid verification code. Please check the 6-digit code in your email or request a new code.'
          };
        }
        if (classified.isNetworkError) {
          return {
            success: false,
            isNetworkError: true,
            error: classified.message
          };
        }
        return { success: false, error: error.message };
      }

      const confirmedUser = data?.user;
      if (!confirmedUser || !confirmedUser.email_confirmed_at) {
        return {
          success: false,
          error: 'Email verification could not be confirmed by Supabase Auth. Please check your code or request a new one.'
        };
      }

      // Load profile merged with server-verified role & approval status (never create duplicate profile rows from client)
      let profile = await fetchProfile(confirmedUser.id);
      if (!profile) {
        const rawMeta = confirmedUser.user_metadata || {};
        const appMeta = confirmedUser.app_metadata || {};
        const acctType = appMeta.account_type || 'customer';
        const isMerchant = ['store_admin', 'service_provider', 'driver', 'educational_provider', 'employer'].includes(acctType);
        profile = {
          id: confirmedUser.id,
          email: confirmedUser.email,
          display_name: rawMeta.full_name || rawMeta.display_name || confirmedUser.email?.split('@')[0] || 'User',
          role: appMeta.role || 'customer',
          account_type: acctType,
          provider_type: appMeta.provider_type || undefined,
          provider_id: appMeta.provider_id || undefined,
          retail_category: appMeta.retail_category || 'all',
          approval_status: appMeta.approval_status || (isMerchant ? 'pending' : 'approved'),
          is_platform_approver: appMeta.is_platform_approver === true
        };
      }
      const user = profileToAuthUser(confirmedUser, profile);

      setCurrentUser(user);
      setCurrentRole(user.role);

      if (user.isMasterAdmin) {
        setActiveView('admin');
      } else if (user.isPlatformApprover) {
        setActiveView('platform_approvals');
      } else if (user.accountType !== 'customer') {
        if (user.approvalStatus === 'approved') {
          if (user.isDriver) {
            setActiveView('driver');
          } else {
            if (user.storeId && user.accountType === 'store_admin') {
              setCurrentStoreAdminStoreId(user.storeId);
            }
            setActiveView('admin');
          }
        } else {
          setActiveView('pending_approval');
        }
      } else {
        setActiveView('home');
      }

      return { success: true };
    } catch (err: any) {
      const classified = classifySupabaseAuthEmailError(err);
      return {
        success: false,
        isNetworkError: classified.isNetworkError || true,
        error: classified.message || 'Verification failed due to a network error. Please try again.'
      };
    }
  };

  const signOut = async (): Promise<void> => {
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch (e) {
        console.warn('Error during Supabase signOut:', e);
      }
    }
    setCurrentUser(null);
    setCurrentRole('customer');
    setCurrentStoreAdminStoreId('');
    setActiveView('home');
  };

  const purgeLocalSessionAndPrivateCache = async (): Promise<void> => {
    if (supabase) {
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch (e) {
        console.warn('Notice during local Supabase signOut:', e);
      }
    }

    try {
      const privateLocalKeys = [
        'findora_basket',
        'findora_last_active_ride_id',
        'findora_ayurveda_consent'
      ];
      privateLocalKeys.forEach((k) => localStorage.removeItem(k));
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && (/^sb-.*-auth-token/i.test(key) || key.startsWith('findora_private_'))) {
          localStorage.removeItem(key);
        }
      }
      const privateSessionKeys = [
        'findora_pending_verification_email',
        'findora_pending_role',
        'findora_pending_store_name',
        'findora_pending_account_type_id'
      ];
      privateSessionKeys.forEach((k) => sessionStorage.removeItem(k));
    } catch { /* ignore storage restrictions */ }

    setCurrentUser(null);
    setCurrentRole('customer');
    setCurrentStoreAdminStoreId('');
    setBasket([]);
    setSavedProductIds([]);
    setSavedRecipeJobIds([]);
    setOrders([]);
    setPosOrders([]);
    setAuditLogs([]);
    setVideoJobs([]);
    setActiveOrderId(null);
    setActiveVideoJobId(null);
    setIsBasketOpen(false);
    setCustomerPreferences({
      displayCurrency: globalCurrency.displayCurrency,
      unitSystem: 'metric',
      dietaryFlags: [],
      allergenAlerts: [],
      savedAddresses: []
    });
    setActiveView('home');
    void Promise.allSettled([
      loadStores(),
      loadProducts(),
      loadServiceProviders(),
      loadServiceListings()
    ]);
  };

  const getAuthTokenForAccountApi = async (): Promise<string> => {
    if (!isSupabaseConfigured() || !supabase) return '';
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token || '';
  };

  const getAccountDeletionPreview = async (): Promise<{
    success: boolean;
    preview?: AccountDeletionPreview;
    error?: string;
    code?: string;
  }> => {
    try {
      const token = await getAuthTokenForAccountApi();
      if (!token) {
        return { success: false, error: 'Sign in to view account deletion details.' };
      }
      const res = await fetch('/api/account/deletion-preview', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        return {
          success: false,
          code: json.code,
          error: json.error || `Unable to check account deletion eligibility (${res.status}).`
        };
      }
      return {
        success: true,
        preview: {
          eligible: Boolean(json.eligible),
          accountSummary: json.accountSummary,
          blockers: Array.isArray(json.blockers) ? json.blockers : [],
          resumableJob: json.resumableJob || null,
          disclosures: json.disclosures
        }
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unable to verify account deletion eligibility.' };
    }
  };

  const reauthenticateForAccountDeletion = async (
    password: string
  ): Promise<{ success: boolean; reauthToken?: string; expiresAt?: string; error?: string }> => {
    try {
      const token = await getAuthTokenForAccountApi();
      if (!token) {
        return { success: false, error: 'Your sign-in session expired. Please sign in again.' };
      }
      const res = await fetch('/api/account/reauthenticate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ password })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.reauthToken) {
        return { success: false, error: json.error || 'Password verification failed.' };
      }
      return { success: true, reauthToken: json.reauthToken, expiresAt: json.expiresAt };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unable to verify password right now.' };
    }
  };

  const deleteOwnAccount = async (params: {
    reauthToken: string;
    confirmPhrase: string;
    explicitConfirmed: boolean;
  }): Promise<AccountDeletionOutcome> => {
    try {
      const token = await getAuthTokenForAccountApi();
      if (!token) {
        return {
          success: false,
          complete: false,
          accountDeleted: false,
          error: 'Your sign-in session expired. Please sign in again.'
        };
      }
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          reauthToken: params.reauthToken,
          confirmPhrase: params.confirmPhrase,
          explicitConfirmed: params.explicitConfirmed
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.accountDeleted || !json.complete) {
        return {
          success: false,
          complete: Boolean(json.complete),
          accountDeleted: Boolean(json.accountDeleted),
          retryable: Boolean(json.retryable),
          jobId: json.jobId,
          jobStatus: json.jobStatus,
          pendingAssetCount: json.pendingAssetCount,
          imagekitDeletedCount: json.imagekitDeletedCount,
          blockers: Array.isArray(json.blockers) ? json.blockers : undefined,
          error: json.error || 'Account deletion could not be completed.'
        };
      }

      await purgeLocalSessionAndPrivateCache();
      return {
        success: true,
        complete: true,
        accountDeleted: true,
        imagekitDeletedCount: Number(json.imagekitDeletedCount || 0),
        retainedCategories: Array.isArray(json.retainedCategories) ? json.retainedCategories : [],
        retainedSummaries: Array.isArray(json.retainedSummaries) ? json.retainedSummaries : [],
        message: json.message || 'Your account has been permanently deleted.'
      };
    } catch (err: any) {
      return {
        success: false,
        complete: false,
        accountDeleted: false,
        error: err?.message || 'Account deletion request failed.'
      };
    }
  };

  const retryAccountDeletionCleanup = async (): Promise<AccountDeletionOutcome> => {
    try {
      const token = await getAuthTokenForAccountApi();
      if (!token) {
        return {
          success: false,
          complete: false,
          accountDeleted: false,
          error: 'Your sign-in session expired. Please sign in again.'
        };
      }
      const res = await fetch('/api/account/retry-cleanup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        }
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.accountDeleted || !json.complete) {
        return {
          success: false,
          complete: Boolean(json.complete),
          accountDeleted: Boolean(json.accountDeleted),
          retryable: Boolean(json.retryable),
          jobId: json.jobId,
          jobStatus: json.jobStatus,
          pendingAssetCount: json.pendingAssetCount,
          error: json.error || 'Cleanup retry did not complete yet.'
        };
      }

      await purgeLocalSessionAndPrivateCache();
      return {
        success: true,
        complete: true,
        accountDeleted: true,
        imagekitDeletedCount: Number(json.imagekitDeletedCount || 0),
        retainedCategories: Array.isArray(json.retainedCategories) ? json.retainedCategories : [],
        retainedSummaries: Array.isArray(json.retainedSummaries) ? json.retainedSummaries : [],
        message: json.message || 'Cleanup verified and account deleted.'
      };
    } catch (err: any) {
      return {
        success: false,
        complete: false,
        accountDeleted: false,
        error: err?.message || 'Unable to retry cleanup right now.'
      };
    }
  };

  const resetPassword = async (
    email: string
  ): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'Please enter your registered email address.' };
    }
    if (!supabase || !isSupabaseConfigured()) {
      return { success: false, error: 'Supabase authentication service is not configured.' };
    }
    try {
      const redirectUrl = `${window.location.origin}/#type=recovery`;
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: redirectUrl
      });
      if (error) {
        // Fallback to server-side password reset if client SMTP fails
        try {
          const res = await fetch('/api/auth/reset-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: cleanEmail })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            return { success: true };
          }
        } catch (_e) {}
        return { success: false, error: error.message };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to dispatch password recovery request.' };
    }
  };

  const updateUserPassword = async (
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters long.' };
    }
    if (!supabase || !isSupabaseConfigured()) {
      return { success: false, error: 'Supabase authentication service is not configured.' };
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { success: false, error: error.message };
      }
      setIsPasswordRecovery(false);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to update password.' };
    }
  };

  const updateUserProfile = async (
    updates: { full_name?: string; phone?: string }
  ): Promise<{ success: boolean; error?: string }> => {
    if (!currentUser) {
      return { success: false, error: 'User is not signed in.' };
    }
    if (!supabase || !isSupabaseConfigured()) {
      return { success: false, error: 'Supabase authentication service is not configured.' };
    }
    try {
      const cleanName = updates.full_name !== undefined ? updates.full_name.trim() : currentUser.name;
      const cleanPhone = updates.phone !== undefined ? updates.phone.trim() : currentUser.phone;

      // 1. Update via server endpoint with Bearer token
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          await fetch('/api/auth/profile', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.access_token}`
            },
            body: JSON.stringify({
              display_name: cleanName,
              full_name: cleanName,
              phone: cleanPhone
            })
          });
        }
      } catch (_e) {}

      // 2. Direct Supabase update with key fallback (id vs user_id)
      try {
        const updatePayload = {
          display_name: cleanName,
          phone: cleanPhone,
          updated_at: new Date().toISOString()
        };
        const { data: updatedByUserId, error: updUserIdErr } = await supabase
          .from('profiles')
          .update(updatePayload)
          .eq('user_id', currentUser.id)
          .select('id');
        if (updUserIdErr || !updatedByUserId || updatedByUserId.length === 0) {
          await supabase
            .from('profiles')
            .update(updatePayload)
            .eq('id', currentUser.id);
        }
      } catch (_e) {}

      // 3. Keep Supabase Auth metadata synchronized
      try {
        await supabase.auth.updateUser({
          data: {
            full_name: cleanName,
            display_name: cleanName,
            phone: cleanPhone
          }
        });
      } catch (_e) {}

      setCurrentUser(prev => prev ? {
        ...prev,
        name: cleanName,
        phone: cleanPhone
      } : null);

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to update user profile.' };
    }
  };

  const refreshUserProfile = async (): Promise<AuthUser | null> => {
    if (!supabase) return null;
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error || !session?.user) {
        return null;
      }
      const profile = await fetchProfile(session.user.id);
      const user = profileToAuthUser(session.user, profile);
      setCurrentUser(user);
      setCurrentRole(user.role);
      if (user.storeId) {
        setCurrentStoreAdminStoreId(user.storeId);
      }
      if (user.approvalStatus === 'approved' && user.accountType === 'store_admin') {
        void loadStores();
      }
      return user;
    } catch (e) {
      console.warn('Error refreshing user profile:', e);
      return null;
    }
  };

  // Re-sync signed-in partner accounts on focus/visibility or periodic check when pending or missing linked IDs
  const lastFocusSyncRef = React.useRef<number>(0);
  useEffect(() => {
    if (!currentUser?.id || currentUser.isMasterAdmin) return;
    const isPartnerAcct = ['store_admin', 'service_provider', 'driver', 'educational_provider', 'employer'].includes(currentUser.accountType);
    if (!isPartnerAcct) return;

    const needsSync =
      currentUser.approvalStatus !== 'approved' ||
      (currentUser.accountType === 'store_admin' && !currentUser.storeId) ||
      (['service_provider', 'educational_provider', 'employer', 'driver'].includes(currentUser.accountType) && !currentUser.providerId);

    if (!needsSync) return;

    const triggerSync = async () => {
      const now = Date.now();
      if (now - lastFocusSyncRef.current < 3000) return;
      lastFocusSyncRef.current = now;
      const updated = await refreshUserProfile();
      if (updated?.approvalStatus === 'approved') {
        setActiveViewState(curr =>
          curr === 'pending_approval'
            ? (updated.isDriver ? 'driver' : updated.isPlatformApprover ? 'platform_approvals' : 'admin')
            : curr
        );
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void triggerSync();
      }
    };

    window.addEventListener('focus', triggerSync);
    document.addEventListener('visibilitychange', handleVisibility);

    const interval = currentUser.approvalStatus === 'pending'
      ? setInterval(() => { void triggerSync(); }, 15000)
      : null;

    return () => {
      window.removeEventListener('focus', triggerSync);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (interval) clearInterval(interval);
    };
  }, [currentUser?.id, currentUser?.accountType, currentUser?.approvalStatus, currentUser?.storeId, currentUser?.providerId, currentUser?.isMasterAdmin]);

  return (
    <AppContext.Provider
      value={{
        currentUser,
        isAuthenticated: !!currentUser,
        isAuthLoading,
        isPasswordRecovery,
        setIsPasswordRecovery,
        verificationNotice,
        setVerificationNotice,
        resendVerificationEmail,
        verifyOtp,
        signIn,
        signUp,
        signOut,
        resetPassword,
        updateUserPassword,
        updateUserProfile,
        refreshUserProfile,
        authUsers,
        currentRole,
        setCurrentRole,
        currentStoreAdminStoreId,
        setCurrentStoreAdminStoreId,
        authorizedStoresForAdmin,
        location,
        setLocation,
        customerPreferences,
        setCustomerPreferences,
        currencyRates,
        globalCurrency,
        setGlobalCurrency,
        exchangeData,
        refreshExchangeRates,
        formatPrice,
        formatDisplayPrice,
        getConvertedEstimate,
        isCurrencyModalOpen,
        setIsCurrencyModalOpen,
        categories,
        stores,
        products,
        isProductsLoading,
        productsError,
        isStoresLoading,
        storesError,
        loadProducts,
        loadStores,
        relinkApprovedStore,
        activeStoresInLocation,
        searchQuery,
        setSearchQuery,
        selectedCategory,
        setSelectedCategory,
        filterAttributes,
        setFilterAttribute,
        clearFilterAttributes,
        onlyInStock,
        setOnlyInStock,
        onlyLocalDelivery,
        setOnlyLocalDelivery,
        priceRange,
        setPriceRange,
        sortOption,
        setSortOption,
        filteredProducts,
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
        basket,
        addToBasket,
        updateBasketItemQty,
        removeFromBasket,
        clearBasket,
        isStoreEligibleForAddress,
        getStoreDistance,
        isStoreServingCustomer,
        calculateStoreDeliveryFee,
        placeOrder,
        createOrder: placeOrder,
        orders,
        isOrdersLoading,
        ordersError,
        loadOrders,
        activeOrder,
        setActiveOrderId,
        updateOrderStatus,
        updateStoreProfile,
        deleteStore,
        createProduct,
        updateProduct,
        updateProductPriceAndStock,
        deleteProduct,
        auditLogs,
        auditLogsError,
        loadAuditLogs,
        posOrders,
        isPosOrdersLoading,
        posOrdersError,
        loadPosOrders,
        recordPosSale,
        fetchStorePosOrders,
        setStoreStatus,
        listPendingStoreAdminApplications,
        reviewStoreAdminApplication,
        reportedIssues,
        submitDataIssue,
        resolveDataIssue,
        maintenanceState,
        refreshMaintenanceState,
        setMaintenanceMode,
        isLocationModalOpen,
        setIsLocationModalOpen,
        selectedDetailProductId,
        selectedDetailServiceId,
        selectedDetailService,
        detailReturnView,
        openProductDetail,
        openServiceDetail,
        goBackFromDetail,
        updateListingRatingSummary,
        isBasketOpen,
        setIsBasketOpen,
        cartNotification,
        clearCartNotification,
        savedProductIds,
        savedRecipeJobIds,
        toggleSaveProduct,
        toggleSaveRecipe,
        isProductSaved,
        isRecipeSaved,
        activeView,
        setActiveView,
        serviceProviders,
        serviceListings,
        isServicesLoading,
        servicesError,
        providersError,
        unifiedDiscoveryItems,
        isDiscoveryLoading,
        discoveryError,
        discoveryFilterType,
        setDiscoveryFilterType,
        discoveryCategory,
        setDiscoveryCategory,
        loadDiscoveryItems,
        loadServiceProviders,
        loadServiceListings,
        registerServiceProvider,
        createServiceListing,
        updateServiceListing,
        deleteServiceListing,
        fetchMyProviderProfile,
        saveProviderProfile,
        fetchProviderBookings,
        updateBookingStatus,
        bookService,
        taxonomyCategories,
        isTaxonomyLoading,
        loadTaxonomyCategories,
        listAllPlatformApplications,
        reviewPlatformApplication,
        getAccountDeletionPreview,
        reauthenticateForAccountDeletion,
        deleteOwnAccount,
        retryAccountDeletionCleanup
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
