export type UserRole = 'customer' | 'admin' | 'driver' | 'platform_approver' | 'master_admin';

export type ProductCategory =
  | 'furniture'
  | 'electronics'
  | 'hardware_tools'
  | 'clothing'
  | 'home_kitchen'
  | 'groceries';

export type ConfidenceTier = 'high' | 'medium' | 'low' | 'uncertain';

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'preparing'
  | 'in_transit'
  | 'dispatched'
  | 'ready_for_pickup'
  | 'delivered'
  | 'completed'
  | 'cancelled';

export type PaymentMethod = 'card' | 'apple_pay' | 'cash_on_delivery' | 'bank_transfer';

export type ActiveView =
  | 'home'
  | 'catalog'
  | 'services'
  | 'education'
  | 'jobs'
  | 'trip_planner'
  | 'ayurveda'
  | 'crop_health'
  | 'mental_wellbeing'
  | 'video_analysis'
  | 'video_ai'
  | 'store_comparison'
  | 'comparison'
  | 'checkout'
  | 'orders'
  | 'order_tracking'
  | 'profile'
  | 'admin'
  | 'platform_approvals'
  | 'pending_approval'
  | 'auth'
  | 'sign_in'
  | 'sign_up'
  | 'recovery'
  | 'basket'
  | 'cart'
  | 'rides'
  | 'ride_booking'
  | 'driver'
  | 'driver_dashboard'
  | 'product_detail'
  | 'service_detail'
  | 'account_settings'
  | 'lost_found'
  | 'rentals'
  | 'sign_language'
  | 'first_aid'
  | 'streaming';

export type CatalogSortOption = 'recommended' | 'price_asc' | 'price_desc' | 'distance' | 'rating_desc';

export type ReviewListingType = 'product' | 'service';

export interface ListingReview {
  id: string;
  listingType: ReviewListingType;
  listingId: string;
  userId: string;
  reviewerName: string;
  rating: number;
  title?: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewSummary {
  averageRating: number | null;
  reviewCount: number;
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

export type AccountType =
  | 'customer'
  | 'store_admin'
  | 'service_provider'
  | 'driver'
  | 'educational_provider'
  | 'employer'
  | 'job_seeker'
  | 'platform_approver'
  | 'master_admin';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  accountType: AccountType;
  providerType?: ServiceProviderType;
  retailCategory?: ProductCategory | 'all';
  providerId?: string;
  approvalStatus: ApprovalStatus;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  isPlatformApprover?: boolean;
  isMasterAdmin?: boolean;
  isDriver?: boolean;
  isAmbiguousRole?: boolean;
  requestedStoreName?: string;
  requestedStoreCity?: string;
  requestedProviderName?: string;
  requestedProviderType?: ServiceProviderType;
  serviceRadiusKm?: number;
  qualifications?: string;
  categoryDetails?: Record<string, any>;
  storeId?: string;
  phone?: string;
  latitude?: number;
  longitude?: number;
  formattedAddress?: string;
  placeId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MaintenanceModeConfig {
  isEnabled: boolean;
  message: string;
  estimatedReturnTime: string | null;
  updatedAt?: string;
  updatedBy?: string;
  updatedByEmail?: string;
  auditTrail?: any[];
}

export interface MaintenanceState extends MaintenanceModeConfig {
  isLoading: boolean;
  error: string | null;
  lastCheckedAt: number;
}

export type AuthMode = 'sign_in' | 'sign_up' | 'verify_otp' | 'recovery';

export interface StoreAdminApplication {
  applicant_id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  requested_store_name: string | null;
  requested_store_city: string | null;
  submitted_at: string;
}

export interface ProviderApplication {
  applicant_id: string;
  user_id?: string;
  account_type: AccountType;
  provider_type: ServiceProviderType;
  email: string;
  full_name: string | null;
  phone: string | null;
  requested_name: string | null;
  requested_city: string | null;
  qualifications: string | null;
  service_radius_km: number;
  submitted_at: string;
}

export interface UserLocation {
  country: string;
  countryCode: string;
  city: string;
  region: string;
  postalCode: string;
  currency: string;
  latitude?: number;
  longitude?: number;
  formattedAddress?: string;
  placeId?: string;
  locality?: string;
  hasPinLocation?: boolean;
  hasStores?: boolean;
  storeBadge?: string;
  province?: string;
  district?: string;
  dsDivision?: string;
  gnDivision?: string;
  provinceId?: string;
  districtId?: string;
  dsDivisionId?: string;
  gnDivisionId?: string;
  locationId?: string;
  suburb?: string;
  isVerifiedPostal?: boolean;
  isManualEntry?: boolean;
}

export interface CustomerPreferences {
  preferredStoreIds?: string[];
  dietaryRestrictions?: string[];
  dietaryFlags?: string[];
  allergenAlerts?: string[];
  savedAddresses?: any[];
  maxDeliveryFee?: number;
  currency?: string;
  displayCurrency?: string;
  unitSystem?: 'metric' | 'imperial';
}

export interface SupportedRegion {
  city: string;
  postal: string;
  regionName: string;
  note: string;
  hasActiveStores: boolean;
}

export interface SupportedCountry {
  name: string;
  code: string;
  defaultCurrency: string;
  hasStores: boolean;
  storeCount: number;
  statusNote: string;
  regions: SupportedRegion[];
}

export interface SupportedCurrency {
  code: string;
  name: string;
  symbol: string;
  country: string;
}

export interface CategoryAttributeField {
  key: string;
  label: string;
  type: 'select' | 'text' | 'number';
  options?: string[];
}

export interface CategoryDefinition {
  id: ProductCategory;
  name: string;
  description: string;
  attributeFields: CategoryAttributeField[];
}

export interface CurrencyRate {
  baseCurrency: string;
  targetCurrency: string;
  rate: number;
  source: string;
  updatedAt: string;
}

export interface StoreLocation {
  id: string;
  storeId: string;
  physicalAddress: string;
  formattedAddress?: string;
  placeId?: string;
  latitude?: number;
  longitude?: number;
  serviceRadiusKm?: number;
  city: string;
  postalCode: string;
  country: string;
  province?: string;
  district?: string;
  dsDivision?: string;
  gnDivision?: string;
  provinceId?: string;
  districtId?: string;
  dsDivisionId?: string;
  gnDivisionId?: string;
  locationId?: string;
  openingHours: string;
  geoCoords?: { lat: number; lng: number } | null;
  serviceArea: {
    type: 'postal_list' | 'radius';
    postalPrefixes?: string[];
    radiusKm?: number;
  };
  deliveryFeeRules: {
    baseFee: number;
    minOrder?: number;
    freeDeliveryThreshold?: number;
  };
  pickupEnabled: boolean;
}

export interface Store {
  id: string;
  ownerUserId?: string;
  name: string;
  slug: string;
  description: string;
  retailCategory?: ProductCategory | 'all';
  nativeCurrency: string;
  contactEmail: string;
  contactPhone: string;
  taxId: string;
  status: 'pending' | 'approved' | 'suspended';
  createdAt: string;
  location: StoreLocation;
  serviceRadiusKm?: number;
  latitude?: number;
  longitude?: number;
  formattedAddress?: string;
  placeId?: string;
}

export interface ProductImage {
  id: string;
  url: string;
  fileId?: string;
  filePath?: string;
  thumbnailUrl?: string;
  isPrimary: boolean;
  sortOrder: number;
  altText: string;
}

export interface Product {
  id: string;
  storeId: string;
  categoryId: ProductCategory;
  category?: ProductCategory;
  title: string;
  description?: string;
  brand?: string;
  aliases?: string[];
  attributes: Record<string, string>;
  unitSpec?: string;
  sku?: string;
  basePrice: number;
  currency: string;
  stockState: 'in_stock' | 'low_stock' | 'out_of_stock' | 'backorder';
  quantityAvailable: number;
  images: ProductImage[];
  image?: string;
  isPrimaryImageIndex?: number;
  isPublished?: boolean;
  isArchived?: boolean;
  provenance?: string;
  hasCustomImages?: boolean;
  lastUpdatedAt: string;
  deliveryEligible?: boolean;
  deliveryAvailable?: boolean;
  averageRating?: number | null;
  reviewCount?: number;
}

export interface PosOrderItem {
  productId: string;
  title: string;
  sku?: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  currency: string;
  imageUrl?: string;
}

export interface PosOrder {
  id: string;
  storeId: string;
  cashierId?: string;
  cashierName?: string;
  items: PosOrderItem[];
  subtotal: number;
  discountAmount?: number;
  taxAmount?: number;
  totalAmount: number;
  currency: string;
  paymentMethod: 'cash' | 'card' | 'qr' | 'split';
  amountTendered: number;
  changeDue: number;
  notes?: string;
  customerName?: string;
  customerPhone?: string;
  idempotencyKey?: string;
  createdAt: string;
}

export interface BasketItem {
  productId: string;
  product?: Product;
  productSnapshot?: any;
  quantity: number;
  unitPrice: number;
  totalPrice?: number;
  currency: string;
  storeId: string;
  selectedAttributes?: Record<string, string>;
}

export interface OrderItem {
  productId: string;
  title?: string;
  productTitle?: string;
  unitPrice: number;
  totalPrice?: number;
  quantity: number;
  currency: string;
  sku?: string;
}

export interface OrderStatusHistoryItem {
  status: OrderStatus;
  timestamp: string;
  note?: string;
  actor?: string;
}

export interface Order {
  id: string;
  storeId: string;
  storeName?: string;
  customerId?: string;
  items: OrderItem[];
  subtotal?: number;
  itemSubtotal?: number;
  deliveryFee: number;
  serviceFee?: number;
  total?: number;
  totalAmount?: number;
  currency: string;
  paymentStatus?: 'paid' | 'pending' | 'failed' | string;
  fulfilmentType: 'delivery' | 'pickup';
  pickupSlot?: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  statusHistory?: OrderStatusHistoryItem[];
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: {
    street: string;
    city: string;
    postalCode: string;
    country: string;
    instructions?: string;
    latitude?: number;
    longitude?: number;
    formattedAddress?: string;
    placeId?: string;
  };
  createdAt?: string;
  placedAt?: string;
  estimatedDeliveryDate?: string;
  estimatedWindow?: string;
}

export interface PriceStockAuditEntry {
  id: string;
  productId: string;
  productTitle?: string;
  storeId: string;
  storeName?: string;
  oldPrice?: number;
  newPrice?: number;
  oldStockState?: Product['stockState'];
  newStockState?: Product['stockState'];
  oldQuantity?: number;
  newQuantity?: number;
  currency: string;
  changedBy?: string;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  fieldChanged?: string;
  oldValue?: any;
  newValue?: any;
  timestamp: string;
  reason?: string;
}

export interface StoreMatchOption {
  productId: string;
  productTitle: string;
  storeId: string;
  storeName: string;
  packSize?: string;
  packNumericQty?: number;
  unitPrice: number;
  currency: string;
  availability: any;
  deliveryFee?: number;
  packsToBuy?: number;
  lineCost?: number;
  distanceKm?: number | null;
  distanceFormatted?: string;
  matchReason?: string;
  matchType?: string;
  isOutOfStock?: boolean;
  isOutOfRange?: boolean;
}

export interface VideoDetectionMatch {
  id: string;
  label: string;
  canonicalName?: string;
  alternateNames?: string[];
  nameSi?: string;
  nameTa?: string;
  visualEvidence?: string;
  isQuantityEstimated?: boolean;
  category: ProductCategory;
  confidenceScore: number;
  confidenceTier: ConfidenceTier;
  frameTimestamp: string;
  bbox?: { x: number; y: number; width: number; height: number };
  requiredQuantity: number;
  requiredUnit: string;
  notes?: string;
  matchedProductId?: string;
  matchedProductTitle?: string;
  matchedStoreId?: string;
  matchedStoreName?: string;
  matchedPackSize?: string;
  matchedPackNumericQty?: number;
  matchedUnitPrice?: number;
  matchedCurrency?: string;
  matchedAvailability?: string;
  packsToBuy?: number;
  lineCheckoutCost: number;
  estimatedUsedCost: number;
  matchReason?: string;
  nextStep?: string;
  matchConfidence?: 'high' | 'medium' | 'uncertain' | 'none';
  matchType?: string;
  distanceKm?: number | null;
  distanceFormatted?: string;
  isAiSuggested?: boolean;
  needsUserConfirmation?: boolean;
  userConfirmed?: boolean;
  userEditedQuery?: string;
  candidateStoreIds?: string[];
  alreadyOwned?: boolean;
  isDuplicateMatch?: boolean;
  duplicateGroupIds?: string[];
  isOutOfStock?: boolean;
  isOutOfRange?: boolean;
  availableStoreMatches?: StoreMatchOption[];
}

export interface ParticipatingStoreEstimate {
  storeId: string;
  storeName: string;
  currency: string;
  subtotal: number;
  deliveryFee: number;
  isDeliveryKnown: boolean;
}

export interface VideoShoppingEstimateSummary {
  totalItemsCount: number;
  matchedItemsCount: number;
  unmatchedItemsCount: number;
  uncertainItemsCount: number;
  fullCheckoutTotal: number;
  estimatedUsedPortionTotal: number;
  knownDeliveryFee: number;
  isDeliveryFeeKnown: boolean;
  deliveryFeeExplanation: string;
  grandCheckoutTotalWithDelivery: number;
  primaryCurrency: string;
  participatingStores: ParticipatingStoreEstimate[];
  singleStoreOptions?: any[];
  multiStoreOption?: any;
  jobId?: string;
  totalEstimatedCheckoutCost?: number;
  totalEstimatedUsedCost?: number;
  currency?: string;
}

export interface VideoFrame {
  id?: string;
  timestamp: string;
  imageUrl?: string;
  label: string;
  svgPreview?: string;
}

export interface VideoAnalysisJob {
  id: string;
  title?: string;
  videoTitle?: string;
  status:
    | 'queued'
    | 'processing'
    | 'extracting_frames'
    | 'detecting_objects'
    | 'matching_catalog'
    | 'calculating_estimate'
    | 'completed'
    | 'failed';
  statusMessage?: string;
  videoFileName?: string;
  videoUrl?: string;
  durationSeconds?: number;
  frameCount?: number;
  progressPercent?: number;
  progressPercentage?: number;
  submittedAt?: string;
  createdAt?: string;
  completedAt?: string;
  sourceType: 'file_upload' | 'public_url';
  retentionHours: number;
  detections: VideoDetectionMatch[];
  extractedFrames?: VideoFrame[];
  estimateSummary?: VideoShoppingEstimateSummary;
  customerId?: string;
  consentTimestamp?: string;
  samplingRate?: string;
  coverageNotice?: string;
  isYouTube?: boolean;
  errorCategory?: 'overload' | 'rate_limit' | 'quota_exhausted' | 'auth' | 'invalid_input' | 'not_found' | 'general';
  isRetryable?: boolean;
}

export interface ReportedDataIssue {
  id: string;
  storeId?: string;
  storeName?: string;
  productId?: string;
  productTitle?: string;
  reportedBy?: string;
  reporterEmail?: string;
  userEmail?: string;
  issueType: 'incorrect_price' | 'out_of_stock' | 'wrong_specification' | 'store_closed' | 'other';
  description?: string;
  notes?: string;
  submittedAt: string;
  status: 'pending' | 'resolved' | 'dismissed';
}

export type DataIssueReport = ReportedDataIssue;

// Additional UI & Theme types
export type AppRole = 'customer' | 'admin';
export type CustomerView = 'discover' | 'catalog' | 'saved' | 'chat';
export type AdminView = 'overview' | 'knowledge' | 'rules' | 'audit';
export type GlassThemeMode = 'luminous' | 'olive';

export interface CatalogItem {
  id: string;
  title: string;
  category: string;
  description: string;
  semanticSummary: string;
  price: number;
  tags: string[];
  matchScore: number;
  inStock: boolean;
  rating: number;
  specs: Record<string, string>;
  bookmarked: boolean;
}

export interface IngestedDocument {
  id: string;
  title: string;
  category: string;
  sourceType: 'API' | 'PDF' | 'Database' | 'Markdown' | 'CSV';
  tokenCount: number;
  status: 'indexed' | 'syncing' | 'queued';
  lastSync: string;
  url?: string;
}

export interface AuditLog {
  id: string;
  query: string;
  userType: 'Guest' | 'Pro Member' | 'Enterprise Client';
  latencyMs: number;
  confidence: number;
  intent: string;
  timestamp: string;
  feedback: 'positive' | 'negative' | 'none';
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  recommendedItemIds?: string[];
}

export interface ModelRuleConfig {
  temperature: number;
  retrievalTopK: number;
  confidenceThreshold: number;
  systemPrompt: string;
  semanticRerank: boolean;
  filterLowConfidence: boolean;
}

// =========================================================================
// SERVICES & HYBRID AI MARKETPLACE TYPES
// =========================================================================

export type ServiceProviderType =
  | 'store'
  | 'driver'
  | 'delivery'
  | 'mechanic'
  | 'guide'
  | 'ayurvedic'
  | 'pharmacy'
  | 'hospitality'
  | 'carpenter'
  | 'architect'
  | 'engineer'
  | 'labour'
  | 'beauty_parlour'
  | 'salon'
  | 'trades'
  | 'beauty'
  | 'tutor'
  | 'institute'
  | 'employer'
  | 'other';

export type ServiceCategory =
  | 'driver'
  | 'delivery'
  | 'mechanic'
  | 'guide'
  | 'ayurvedic'
  | 'pharmacy'
  | 'hospitality'
  | 'carpenter'
  | 'architect'
  | 'engineer'
  | 'labour'
  | 'beauty_parlour'
  | 'salon'
  | 'trades'
  | 'beauty'
  | 'tutor'
  | 'institute'
  | 'employer'
  | 'other';

export type ServicePriceType = 'fixed' | 'range' | 'hourly' | 'quote';
export type ServiceAvailability = 'available' | 'busy' | 'on_call' | 'appointment_only' | 'closed';

export interface ServiceBooking {
  id: string;
  providerId: string;
  serviceId?: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  bookingType: 'service_booking' | 'delivery_task' | 'quote_request' | 'reservation' | 'appointment';
  status: 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
  scheduledDate?: string;
  scheduledTime?: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  pickupLatitude?: number;
  pickupLongitude?: number;
  dropoffLatitude?: number;
  dropoffLongitude?: number;
  totalAmount: number;
  currency: string;
  notes?: string;
  proofOfDelivery?: string;
  vehicleDetails?: string;
  categoryDetails?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceProvider {
  id: string;
  userId?: string;
  providerType: ServiceProviderType;
  provider_type?: string;
  name: string;
  business_name?: string;
  businessName?: string;
  slug?: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  phone?: string;
  physicalAddress?: string;
  formattedAddress?: string;
  address?: string;
  city: string;
  postalCode?: string;
  country: string;
  latitude?: number;
  longitude?: number;
  placeId?: string;
  serviceRadiusKm: number;
  operatingHours: string;
  nativeCurrency: string;
  status: ApprovalStatus;
  pricingModel: ServicePriceType;
  rating?: number;
  verifiedBadge?: boolean;
  isOnline?: boolean;
  is_online?: boolean;
  categoryDetails?: Record<string, any>;
  category_details?: Record<string, any>;
  domainDetails?: Record<string, any>;
  qualifications?: string;
  profileImageUrl?: string;
  coverImageUrl?: string;
  createdAt: string;
  updatedAt?: string;
  distanceKm?: number | null;
}

export interface ServiceListing {
  id: string;
  providerId: string;
  provider_id?: string;
  providerName?: string;
  providerType?: ServiceProviderType;
  title: string;
  description: string;
  category: ServiceCategory;
  priceType: ServicePriceType;
  basePrice: number;
  price?: number;
  minPrice?: number;
  maxPrice?: number;
  currency: string;
  availabilityStatus?: ServiceAvailability;
  durationMinutes?: number;
  images?: ProductImage[];
  imageUrl?: string;
  image_url?: string;
  image_urls?: string[];
  imagekitFileId?: string;
  imagekit_file_id?: string | null;
  imagekitFilePath?: string;
  imagekit_file_path?: string | null;
  emergency_service?: boolean;
  instant_booking?: boolean;
  emergencyService?: boolean;
  instantBooking?: boolean;
  unit?: string | null;
  pricing_type?: string;
  subcategory?: string | null;
  service_area?: string | null;
  serviceAreaText?: string | null;
  estimatedDurationText?: string | null;
  pricingNotes?: string | null;
  listingKind?: string;
  serviceArea?: {
    type: 'radius' | 'postal_list';
    radiusKm?: number;
    postalPrefixes?: string[];
  };
  attributes?: Record<string, any>;
  categoryDetails?: any;
  isPublished?: boolean;
  isArchived?: boolean;
  isAvailable?: boolean;
  is_available?: boolean;
  homeServiceAvailable?: boolean;
  home_service_available?: boolean;
  suitableFor?: string | null;
  suitable_for?: string | null;
  preparationNotes?: string | null;
  preparation_notes?: string | null;
  repairCategory?: string | null;
  vehicleTypes?: string[] | null;
  partsMaterialsNote?: string | null;
  bookingRequirements?: string | null;
  createdAt?: string;
  updatedAt?: string;
  // Computed location metadata relative to customer
  distanceKm?: number | null;
  distanceFormatted?: string;
  provider?: ServiceProvider;
  averageRating?: number | null;
  reviewCount?: number;
}

export interface ServiceDeliveryDetails {
  serviceId: string;
  vehicleType: string;
  basePickupFee: number;
  perKmRate: number;
  maxLoadKg: number;
  coldStorage: boolean;
  trackingSupported: boolean;
}

export interface ServiceMechanicDetails {
  serviceId: string;
  vehicleCategories: string[]; // 'motorcycle' | 'car' | 'van' | 'three_wheeler' | 'truck'
  emergencyMobileRoadside: boolean;
  workshopAddress?: string;
  specialties: string[];
}

export interface ServiceGuideDetails {
  serviceId: string;
  languages: string[];
  licenseNumber?: string;
  tourTypes: string[];
  vehicleProvided: boolean;
  customItinerary: boolean;
  perDayRate?: number;
}

export interface ServiceAyurvedicDetails {
  serviceId: string;
  practitionerRegNo?: string;
  traditionalLineage?: string;
  remedyTypes: string[];
  wellnessFocus: string[];
  consultationAvailable: boolean;
  disclaimer: string;
}

export interface ServiceHospitalityDetails {
  serviceId: string;
  establishmentType: 'restaurant' | 'hotel' | 'guesthouse' | 'cafe';
  cuisineTypes: string[];
  roomTypes?: string[];
  dineIn: boolean;
  takeaway: boolean;
  tableReservation: boolean;
}

export interface ServiceTradeDetails {
  serviceId: string;
  tradeSpecialty: 'carpenter' | 'architect' | 'engineer' | 'electrician' | 'plumber' | 'general_labour';
  certifications?: string[];
  emergencyCallout: boolean;
  minServiceHours: number;
  toolsProvided: boolean;
}

export interface ServiceBeautyDetails {
  serviceId: string;
  salonGender: 'women' | 'men' | 'unisex';
  homeVisitAvailable: boolean;
  bridalPackage: boolean;
  sessionDurationMinutes: number;
}

export type DiscoveryItemType = 'product' | 'service' | 'education' | 'job';
export type DiscoveryFilterType = 'all' | 'product' | 'service' | 'education' | 'job';

export interface UnifiedDiscoveryItem {
  id: string;
  type: DiscoveryItemType;
  title: string;
  description: string;
  category: string;
  displayCategory: string;
  price: number;
  priceFormatted?: string;
  priceType?: ServicePriceType;
  currency: string;
  imageUrl?: string;
  images?: ProductImage[];
  providerId?: string;
  providerName?: string;
  providerType?: string;
  providerPhone?: string;
  storeId?: string;
  storeName?: string;
  distanceKm?: number | null;
  distanceFormatted?: string;
  availability?: string;
  rating?: number;
  averageRating?: number | null;
  reviewCount?: number;
  matchConfidence?: number;
  // Product-specific
  product?: Product;
  stockState?: Product['stockState'];
  quantityAvailable?: number;
  deliveryAvailable?: boolean;
  unitSpec?: string;
  // Service-specific
  service?: ServiceListing;
  serviceCategory?: ServiceCategory;
  serviceRadiusKm?: number;
  operatingHours?: string;
  categoryDetails?: any;
  // Education-specific
  education?: EducationClass;
  // Job-specific
  job?: JobPosting;
}

// =========================================================================
// TAXONOMY, JOBS & EDUCATION MARKETPLACE TYPES
// =========================================================================

export interface TaxonomyCategory {
  id: string;
  parent_id?: string | null;
  slug: string;
  name: string;
  name_si?: string | null;
  name_ta?: string | null;
  group_name: 'Services' | 'Education' | 'Jobs & Work' | 'Jobs & Hiring' | 'Retail' | 'Logistics' | 'Healthcare' | 'Trades' | 'Trades & Construction' | 'Hospitality' | 'Personal Care' | 'Technical' | string;
  icon?: string;
  is_enabled: boolean;
  sort_order: number;
  allowed_roles?: string[];
  description?: string;
  provider_count?: number;
  listing_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface CategorySuggestion {
  id: string;
  user_id?: string;
  user_email?: string;
  suggested_name: string;
  parent_group: string;
  description?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by?: string;
  review_notes?: string;
  created_at: string;
  updated_at?: string;
}

export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'freelance' | 'internship' | 'temporary';
export type RemoteType = 'on_site' | 'remote' | 'hybrid';
export type PayPeriod = 'hour' | 'day' | 'week' | 'month' | 'year' | 'project';
export type JobStatus = 'draft' | 'published' | 'closed' | 'archived';
export type JobApplicationStatus = 'submitted' | 'under_review' | 'shortlisted' | 'rejected' | 'hired';

export interface JobPosting {
  id: string;
  employer_id: string;
  company_name: string;
  title: string;
  role_category: string;
  employment_type: EmploymentType;
  remote_type: RemoteType;
  city?: string;
  country?: string;
  currency: string;
  pay_min?: number;
  pay_max?: number;
  pay_period: PayPeriod;
  description: string;
  requirements?: string;
  benefits?: string;
  contact_email?: string;
  contact_phone?: string;
  status: JobStatus;
  applicant_count?: number;
  created_at: string;
  updated_at?: string;
}

export interface JobApplication {
  id: string;
  job_id: string;
  employer_id?: string;
  applicant_id?: string;
  applicant_name: string;
  applicant_email: string;
  applicant_phone?: string;
  cover_note?: string;
  experience_summary?: string;
  portfolio_url?: string;
  resume_url?: string;
  status: JobApplicationStatus;
  employer_notes?: string;
  interview_details?: string;
  job?: JobPosting;
  created_at: string;
  updated_at?: string;
}

export interface JobSeekerProfile {
  id: string;
  full_name: string;
  headline?: string;
  skills: string[];
  years_of_experience: number;
  preferred_categories: string[];
  preferred_employment_types: EmploymentType[];
  expected_pay?: number;
  currency: string;
  city?: string;
  is_actively_looking: boolean;
  bio?: string;
  resume_summary?: string;
  contact_phone?: string;
  contact_email?: string;
  created_at?: string;
  updated_at?: string;
}

export type EducationLevel = 'Primary' | 'Secondary' | 'O/L' | 'A/L' | 'Undergraduate' | 'Postgraduate' | 'Vocational' | 'Language' | 'Professional' | 'General';
export type EducationFormat = 'online' | 'in_person' | 'hybrid' | 'one_on_one' | 'group';
export type EducationFeeType = 'per_class' | 'monthly' | 'per_course' | 'free';
export type EnrollmentStatus = 'pending' | 'accepted' | 'waitlisted' | 'declined' | 'completed';

export interface EducationClass {
  id: string;
  provider_id: string;
  teacher_name: string;
  institution_name?: string;
  title: string;
  subject: string;
  level: EducationLevel;
  format: EducationFormat;
  schedule?: string;
  schedule_details?: string;
  fee: number;
  fee_type: EducationFeeType;
  currency: string;
  max_students?: number;
  enrolled_count: number;
  syllabus?: string;
  prerequisites?: string;
  qualifications?: string;
  image_url?: string;
  imagekit_file_id?: string | null;
  imagekit_file_path?: string | null;
  imagekitFileId?: string;
  imagekitFilePath?: string;
  city?: string;
  status: 'active' | 'paused' | 'archived';
  provider?: ServiceProvider;
  created_at?: string;
  updated_at?: string;
}

export interface EducationEnrollment {
  id: string;
  class_id: string;
  provider_id?: string;
  student_id?: string;
  student_name: string;
  guardian_name?: string;
  student_email?: string;
  student_phone: string;
  notes?: string;
  provider_response?: string;
  status: EnrollmentStatus;
  class?: EducationClass;
  created_at: string;
  updated_at?: string;
}

export type AiCostTier = 'zero_cost_db' | 'local_ocr_ffmpeg' | 'vector_retrieval' | 'gemini_semantic';
export type AiJobStatus = 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface AiJobRecord {
  id: string;
  jobType: 'video_analysis' | 'visual_search' | 'voice_transcription' | 'ayurvedic_reasoning' | 'trip_plan';
  status: AiJobStatus;
  progressPercentage: number;
  costTier: AiCostTier;
  inputMeta: Record<string, any>;
  result?: any;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VoiceTranscriptionResult {
  success: boolean;
  transcript: string;
  detectedLanguage: 'en' | 'si' | 'ta' | 'mixed' | string;
  languageName: string;
  translatedEnglish?: string;
  confidence?: number;
  isLowConfidence?: boolean;
  alternatives?: string[];
  isSilent?: boolean;
  costTier: string;
  error?: string;
}

export interface VoiceSearchResult {
  rawTranscript: string;
  detectedLanguage: string;
  translatedEnglish?: string;
  confidenceScore: number;
  confidenceTier: ConfidenceTier;
  extractedKeywords: string[];
  detectedCategory?: string;
  queryIntent: 'product_search' | 'service_search' | 'education_search' | 'ayurvedic_consult' | 'trip_request';
  matchedItems: UnifiedDiscoveryItem[];
  matchedEducationClasses?: any[];
  categoryContext?: {
    selectedCategory?: string;
    categoryGroup?: string;
    categoryLabel?: string;
    serviceCategoryKey?: string;
  };
  costTier: AiCostTier;
  alternatives?: string[];
  needsClarification?: boolean;
}


export interface HumanDiseaseMasterRecord {
  id: string;
  disease_name: string;
  scientific_name?: string;
  alternate_names?: string[];
  sinhala_name?: string;
  tamil_name?: string;
  common_names?: string;
  symptoms: string[];
  symptom_description?: string;
  treatment_summary?: string;
  safety_cautions?: string;
  is_acute_emergency?: boolean;
  emergency_warning?: string;
  verification_status: string;
  medical_advice_allowed: boolean;
  source_citation: string;
  created_at?: string;
  updated_at?: string;
}

export interface TraditionalMedicineKnowledgeRecord {
  id: string;
  title: string;
  record_type: 'botanical' | 'formulation' | 'dietary_use' | 'traditional_practice' | 'general_record';
  traditional_use: string;
  botanical_name?: string;
  sinhala_name?: string;
  tamil_name?: string;
  common_names?: string;
  document_title: string;
  source_reference: string;
  page_number?: number | string;
  verification_level: string; // e.g., 'V0 - Claim-level source verification pending'
  caution?: string;
  is_approved: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface HealthConsultAnalysisData {
  detectedLanguage: string;
  languageName: string;
  statedConcern: string;
  searchKeywords: string[];
  mentionedDiseases?: string[];
  extractedSymptoms?: string[];
  uncertaintyNotes?: string[];
  recordTypes?: string[];
  isAcuteEmergency: boolean;
}

export interface HealthConsultResponse {
  success: boolean;
  originalQuery: string;
  detectedLanguage: string;
  languageName: string;
  statedConcern: string;
  searchKeywords: string[];
  extractedSymptoms?: string[];
  mentionedDiseases?: string[];
  uncertaintyNotes?: string[];
  isAcuteEmergency: boolean;
  emergencyNotice?: string | null;
  database: {
    tableQueried: string;
    status: 'connected' | 'missing_table' | 'empty_table' | 'error' | 'no_match';
    message: string;
    recordsCount: number;
    records?: TraditionalMedicineKnowledgeRecord[];
    diseaseRecords: HumanDiseaseMasterRecord[];
    medicineRecords?: TraditionalMedicineKnowledgeRecord[];
    schemaReference?: string;
  };
  synthesis: {
    empatheticAcknowledgement: string;
    diseaseFindingSummary?: string;
    traditionalUseSummary?: string;
    verificationNotice: string;
    safetyCautions: string;
    nextStepGuidance: string;
    spokenExplanation?: string;
    groundedInRecords?: boolean;
    treatmentDetailsOmittedNotice?: string;
  };
  audio?: {
    available: boolean;
    audioBase64?: string;
    mimeType?: string;
    voiceName?: string;
    durationEstimateSec?: number;
    notice?: string;
    fallbackToBrowser?: boolean;
    spokenText?: string;
  };
  marketplaceListings?: Array<{
    id: string;
    name: string;
    providerType: string;
    address: string;
    city: string;
    phone?: string;
    isVerified: boolean;
  }>;
  marketplaceDisclaimer: string;
  safetyDisclaimer: string;
  error?: string;
}

export interface ApprovedResearchRecord {
  id: string;
  title: string;
  botanical_name?: string;
  traditional_name?: string;
  sinhala_name?: string;
  tamil_name?: string;
  document_title: string;
  page_number?: number | string;
  source_reference: string;
  approved_passage: string;
  is_approved: boolean;
  status: 'approved' | 'pending_review' | 'archived';
  category?: string;
  confidence_rating?: number;
  created_at?: string;
  updated_at?: string;
}

export interface AyurvedaPageSearchResult {
  searchQuery: string;
  isUrgentCareNeeded: boolean;
  urgentCareNotice?: string | null;
  dataSourceStatus: 'configured_with_data' | 'unconfigured' | 'no_approved_data';
  dataSourceMessage: string;
  approvedPassages: ApprovedResearchRecord[];
  researchSummary?: string | null;
  hasConflictingSources: boolean;
  abstainExplanation?: string | null;
  practitioners: Array<{
    id: string;
    name: string;
    providerType: string;
    specialization?: string;
    address: string;
    city: string;
    phone?: string;
    latitude?: number;
    longitude?: number;
    distanceKm?: number;
    rating?: number;
    isVerified: boolean;
    consultationFee?: number;
  }>;
  medicineShops: Array<{
    id: string;
    name: string;
    address: string;
    city: string;
    phone?: string;
    latitude?: number;
    longitude?: number;
    distanceKm?: number;
    isVerified: boolean;
  }>;
  products: Array<{
    id: string;
    title: string;
    storeName: string;
    price: number | null;
    currency: string;
    inStock: boolean;
    imageUrl?: string;
    latitude?: number;
    longitude?: number;
    distanceKm?: number;
    deliveryAvailable: boolean;
  }>;
  disclaimer: string;
}

export interface AyurvedicSearchResult {
  searchQuery: string;
  intent: string;
  wellnessFocus: string[];
  symptomContextOnly: boolean;
  clinicalAdvisory: string;
  urgentCareNotice?: string | null;
  isUrgentCareNeeded: boolean;
  matchedRemedies: Array<{
    title: string;
    description: string;
    category: 'ayurvedic_practitioner' | 'traditional_medicine_shop' | 'herbal_product';
    providerName: string;
    providerPhone?: string;
    distanceFormatted?: string;
    confidence: ConfidenceTier;
  }>;
  evidence: string[];
  disclaimer: string;
}

export interface TripPlanDay {
  dayNumber: number;
  title: string;
  area: string;
  activities: Array<{
    timeSlot: string;
    activityTitle: string;
    description: string;
    serviceCategory: ServiceCategory;
    providerId?: string;
    providerName?: string;
    contactPhone?: string;
    estimatedCost?: number;
    currency?: string;
    distanceFormatted?: string;
  }>;
}

export interface TripPlanResult {
  destination: string;
  durationDays: number;
  travelerType: string;
  itinerary: TripPlanDay[];
  groundedProvidersCount: number;
  participatingProviders: Array<{
    id: string;
    name: string;
    category: string;
    phone?: string;
  }>;
  totalEstimatedCost: number;
  currency: string;
  groundedNotice: string;
}

// =========================================================================
// RIDE-HAILING SERVICE TYPES
// =========================================================================

export type CanonicalVehicleCategory = 'tuktuk' | 'bike' | 'compact' | 'sedan' | 'van';

export type VehicleCategory = CanonicalVehicleCategory | 'tuk_tuk' | 'motorbike';

export type DriverLocationStatus =
  | 'sharing'
  | 'permission_denied'
  | 'unavailable'
  | 'paused'
  | 'stopped'
  | 'unknown';

export type RideStatus = 
  | 'requested'
  | 'accepted'
  | 'driver_arriving'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface VehicleDetails {
  category: VehicleCategory;
  make: string;
  model: string;
  plate?: string;
  licensePlate?: string;
  color: string;
  year?: string;
  capacity?: number;
}

export interface DriverProfile {
  id: string;
  driverId: string;
  driverCode?: string;
  driverName?: string;
  driverPhone?: string;
  driverEmail?: string;
  isOnline: boolean;
  isAvailable: boolean;
  vehicleCategory?: VehicleCategory;
  vehicleMake?: string;
  vehicleModel?: string;
  vehiclePlate?: string;
  vehicleColor?: string;
  vehicleDetails?: Partial<VehicleDetails>;
  currentLocation?: { lat: number; lng: number };
  currentLat?: number | null;
  currentLng?: number | null;
  currentBearing?: number;
  currentSpeed?: number;
  locationStatus?: DriverLocationStatus;
  lastLocationUpdate?: string;
  rating: number | null;
  totalTrips: number;
}

export interface RideBooking {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  driverId?: string;
  driverCode?: string;
  driverName?: string;
  driverPhone?: string;
  vehicleCategory: VehicleCategory;
  vehicleDetails?: Partial<VehicleDetails>;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  dropoffAddress: string;
  estimatedDistanceKm: number;
  estimatedDurationMins: number;
  estimatedFare: number;
  actualFare?: number;
  currency: string;
  paymentMethod: string;
  paymentStatus: 'pending' | 'paid' | 'cancelled';
  status: RideStatus;
  driverLat?: number;
  driverLng?: number;
  driverBearing?: number;
  driverSpeed?: number;
  driverLocationUpdatedAt?: string;
  driverLocationStatus?: DriverLocationStatus;
  driverLocationError?: string;
  driverLocationFreshnessSeconds?: number | null;
  customerLiveLat?: number;
  customerLiveLng?: number;
  customerShareLocation?: boolean;
  customerLocationUpdatedAt?: string;
  calculatedEtaMins?: number;
  declinedDriverIds?: string[];
  distanceToPickupKm?: number;
  cancellationReason?: string;
  cancelledBy?: 'customer' | 'driver' | 'system';
  createdAt: string;
  acceptedAt?: string;
  arrivedAt?: string;
  startedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  updatedAt?: string;
}

export interface RideFareEstimate {
  category: VehicleCategory;
  name: string;
  tagline: string;
  capacity: number;
  estimatedFare: number;
  currency: string;
  estimatedDistanceKm: number;
  estimatedDurationMins: number;
  availableDriversCount: number;
  baseFare: number;
  perKmRate: number;
  perMinRate: number;
}

// =============================================================
// CROP HEALTH & VERIFIED AGRICULTURAL EXTENSION TYPES
// =============================================================

export type CropConditionType =
  | 'fungal'
  | 'bacterial'
  | 'viral'
  | 'pest'
  | 'nutrient_deficiency'
  | 'environmental_stress';

export interface CropDiseaseReference {
  id: string;
  slug: string;
  cropName: string;
  cropAliases: string[];
  conditionName: string;
  scientificOrCausalAgent?: string | null;
  conditionType: CropConditionType;
  affectedParts: string[];
  symptomKeywords: string[];
  diagnosticIndicators: string;
  culturalAndIpmPractices: string[];
  verifiedActiveIngredients: string[];
  verifiedSupplyCategories: string[];
  safetyAndPpeNotes: string;
  extensionReferralNote: string;
  sourceCitation: string;
  sourceUrl?: string | null;
  verificationStatus: 'verified_extension' | 'pending_review' | 'deprecated';
  isVerifiedReference: boolean;
  matchScore?: number;
  matchedOn?: string[];
}

export interface CropVisualConditionCandidate {
  name: string;
  category: 'disease' | 'pest' | 'nutrient_deficiency' | 'environmental_stress' | 'inconclusive';
  likelihood: 'high' | 'moderate' | 'low';
  visualReasoning: string;
  searchKeywords: string[];
}

export interface CropVisualAssessment {
  isImageClear: boolean;
  imageQualitySummary: string;
  needsBetterPhoto: boolean;
  photoGuidance: string[];
  likelyCrop: string | null;
  cropConfidence: 'high' | 'medium' | 'low' | 'unknown';
  affectedPlantPart: string | null;
  observedSymptoms: string[];
  possibleConditions: CropVisualConditionCandidate[];
  additionalQuestions: string[];
  weatherImpactNote?: string | null;
  assessmentUncertaintyNote: string;
  modelUsed?: string;
}

export interface CropProductMatch {
  productId: string;
  storeId: string;
  storeName: string;
  storeCity?: string;
  distanceKm: number | null;
  distanceFormatted: string | null;
  price: number | null;
  currency: string;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  quantityAvailable: number | null;
  deliveryAvailable: boolean;
  pickupEnabled: boolean;
  fulfilmentStatus: 'delivery_and_pickup' | 'delivery_only' | 'pickup_only' | 'unavailable';
  matchedVerifiedIngredient: string;
  matchedReferenceCondition: string;
  matchReason: string;
  product: Product;
}

export interface LiveAgriWeatherSnapshot {
  available: boolean;
  source: 'open-meteo' | 'fallback';
  locationName: string;
  latitude: number;
  longitude: number;
  temperatureC: number | null;
  humidityPercent: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  windSpeedKmh: number | null;
  soilMoisture0To1cm: number | null;
  weatherCode: number | null;
  weatherCondition: string;
  sprayingStatus: 'optimal' | 'caution' | 'delay';
  sprayingHeadline: string;
  sprayingAdvisory: string;
  fungalRiskLevel: 'high' | 'moderate' | 'low';
  observedAt: string;
  cached?: boolean;
}

export interface CropHealthAnalysisResponse {
  success: boolean;
  isInconclusive: boolean;
  diagnosis?: CropVisualAssessment;
  visualAssessment: CropVisualAssessment;
  liveWeather?: LiveAgriWeatherSnapshot;
  referenceStatus: 'matched' | 'crop_reference_only' | 'no_verified_match' | 'inconclusive_image';
  verifiedReferences: CropDiseaseReference[];
  locationSummary: {
    hasConfirmedLocation: boolean;
    latitude?: number | null;
    longitude?: number | null;
    city?: string | null;
    nearbyApprovedStoresCount: number;
    totalApprovedStoresCount: number;
    message: string;
  };
  productMatches: CropProductMatch[];
  disclaimers: {
    aiVsVerifiedNotice: string;
    privacyNotice: string;
    extensionAdviceNotice: string;
  };
  assessmentSaved?: boolean;
  error?: string;
}

export type CropHealthLanguageCode = 'en' | 'si' | 'ta';

export interface CropHealthLanguageCapability {
  code: CropHealthLanguageCode;
  name: string;
  nativeName: string;
  bcp47: string;
  translationSupported: boolean;
  speechSupported: boolean;
}

export interface CropHealthCapabilitiesResponse {
  success: boolean;
  translationConfigured: boolean;
  ttsConfigured: boolean;
  browserSpeechFallbackAvailable: boolean;
  supportedLanguages: CropHealthLanguageCapability[];
  notice: string;
}

export interface CropHealthTranslatedPayload {
  language: CropHealthLanguageCode;
  languageName: string;
  nativeName: string;
  isTranslated: boolean;
  translatedAt: string;
  modelUsed?: string;
  visualAssessment: {
    imageQualitySummary: string;
    photoGuidance: string[];
    likelyCrop: string | null;
    cropConfidenceLabel: string;
    affectedPlantPart: string | null;
    observedSymptoms: string[];
    possibleConditions: Array<{
      name: string;
      categoryLabel: string;
      likelihoodLabel: string;
      visualReasoning: string;
    }>;
    additionalQuestions: string[];
    assessmentUncertaintyNote: string;
  };
  verifiedReferences: Array<{
    id: string;
    cropName: string;
    conditionName: string;
    conditionTypeLabel: string;
    diagnosticIndicators: string;
    culturalAndIpmPractices: string[];
    safetyAndPpeNotes: string;
    extensionReferralNote: string;
  }>;
  locationSummaryMessage: string;
  productMatchReasons: Record<string, string>;
  disclaimers: {
    aiVsVerifiedNotice: string;
    privacyNotice: string;
    extensionAdviceNotice: string;
  };
  inconclusiveHeadline: string;
  spokenScript: string;
}

export interface CropHealthSpeechResponse {
  success: boolean;
  audioAvailable: boolean;
  audioBase64?: string;
  mimeType?: string;
  voiceName?: string;
  language: CropHealthLanguageCode;
  spokenText: string;
  fallbackToBrowser?: boolean;
  notice?: string;
  error?: string;
}

// =============================================================
// Mental Wellbeing Support Types
// =============================================================
export type MentalWellbeingLanguageCode = 'en' | 'si' | 'ta';

export type MentalWellbeingRiskLevel = 'low' | 'moderate_distress' | 'high_risk';

export interface MentalWellbeingLanguageCapability {
  code: MentalWellbeingLanguageCode;
  name: string;
  nativeName: string;
  bcp47: string;
  transcriptionSupported: boolean;
  supportResponseSupported: boolean;
  speechSupported: boolean;
  notes?: string;
}

export interface MentalWellbeingCapabilitiesResponse {
  success: boolean;
  aiConfigured: boolean;
  transcriptionConfigured: boolean;
  ttsConfigured: boolean;
  browserSpeechFallbackAvailable: boolean;
  verifiedCountries: Array<{ code: string; name: string }>;
  supportedLanguages: MentalWellbeingLanguageCapability[];
  unsupportedLanguagePolicy: string;
  privacySummary: string;
}

export interface MentalWellbeingVerifiedContact {
  id: string;
  slug: string;
  countryCode: string;
  countryName: string;
  category: string;
  title: string;
  summary: string;
  phoneNumber: string;
  availabilityHours: string;
  languagesSupported: string[];
  isEmergencyLine: boolean;
  whenToSeekCare: string;
  sourceName: string;
  sourceUrl: string | null;
}

export interface MentalWellbeingVerifiedGuide {
  id: string;
  slug: string;
  category: string;
  title: string;
  summary: string;
  guidanceSteps: string[];
  whenToSeekCare: string;
  sourceName: string;
  sourceUrl: string | null;
  lastVerifiedAt: string;
}

export interface MentalWellbeingConversationMessage {
  id: string;
  role: 'user' | 'assistant' | 'system_note';
  inputMode?: 'text' | 'voice';
  language: MentalWellbeingLanguageCode;
  text: string;
  createdAt: string;
  replyTo?: {
    messageId: string;
    role: 'user' | 'assistant';
    excerpt: string;
  };
  supportResponse?: MentalWellbeingSupportResponse;
}

export interface MentalWellbeingSupportResponse {
  success: boolean;
  conversationId?: string;
  turnCount?: number;
  riskLevel: MentalWellbeingRiskLevel;
  riskCategoryTags: string[];
  requiresImmediateSafetyAttention: boolean;
  responseLanguage: MentalWellbeingLanguageCode;
  detectedInputLanguage: string;
  acknowledgedEmotions: string[];
  compassionateMessage: string;
  gentleClarifyingQuestions: string[];
  practicalCopingSteps: string[];
  professionalCareGuidance: string;
  aiLimitationNotice: string;
  crisisGuidanceText: string | null;
  verifiedGuides: MentalWellbeingVerifiedGuide[];
  verifiedGuideNotice: string;
  countryContext: {
    confirmedCountryCode: string | null;
    confirmedCountryName: string | null;
    hasVerifiedContacts: boolean;
    contacts: MentalWellbeingVerifiedContact[];
    fallbackGuidance: string;
  };
  spokenScript: string;
  privacyNotice: string;
  savedSessionId: string | null;
  sessionSaved: boolean;
  saveNotice?: string | null;
}

export interface MentalWellbeingSpeechResponse {
  success: boolean;
  audioAvailable: boolean;
  audioBase64?: string;
  mimeType?: string;
  voiceName?: string;
  language: MentalWellbeingLanguageCode;
  spokenText: string;
  audioDisclosure: string;
  fallbackToBrowser?: boolean;
  notice?: string;
  error?: string;
}

export interface MentalWellbeingSavedSession {
  id: string;
  conversationId?: string | null;
  sessionStatus?: 'active' | 'ended';
  inputMode: 'text' | 'voice';
  responseLanguage: MentalWellbeingLanguageCode;
  confirmedCountryCode: string | null;
  riskLevel: MentalWellbeingRiskLevel;
  userReflection: string;
  supportResponse: MentalWellbeingSupportResponse;
  conversationMessages?: MentalWellbeingConversationMessage[];
  createdAt: string;
  updatedAt?: string;
}

// =============================================================
// Hospitality (Hotel / Restaurant) Dashboard & POS Types
// =============================================================

export type HospitalityServiceMode = 'dine_in' | 'takeaway' | 'room_service' | 'event_dining' | 'catering';
export type HospitalityPosPaymentMethod = 'cash' | 'card' | 'qr' | 'split';

export interface HospitalityMenuItem {
  id: string;
  providerId: string;
  name: string;
  description: string;
  category: string;
  price: number;
  currency: string;
  isAvailable: boolean;
  trackStock: boolean;
  stockQuantity: number | null;
  dietaryTags: string[];
  servingSize?: string | null;
  prepTimeMinutes?: number | null;
  sku?: string | null;
  imageUrl?: string | null;
  imagekitFileId?: string | null;
  imagekitFilePath?: string | null;
  isArchived: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface HospitalityDetails {
  providerId: string;
  venueType: string;
  cuisineOrRoomTypes: string;
  seatingOrRoomCapacity: number | null;
  dineIn: boolean;
  takeaway: boolean;
  tableReservationEnabled: boolean;
  halalCertified: boolean;
  cateringAvailable: boolean;
  roomServiceAvailable: boolean;
  eventDiningAvailable: boolean;
  deliveryAvailable: boolean;
  minOrderAmount: number;
  serviceChargePercent: number;
  taxPercent: number;
  nativeCurrency: string;
  averagePrepTimeMinutes: number;
}

export interface HospitalityPosOrderItem {
  menuItemId: string;
  name: string;
  category?: string;
  sku?: string;
  servingSize?: string | null;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  currency: string;
  imageUrl?: string | null;
}

export interface HospitalityPosOrder {
  id: string;
  orderNumber: string;
  providerId: string;
  cashierId?: string;
  cashierName?: string;
  serviceMode: HospitalityServiceMode;
  tableOrRoom?: string | null;
  items: HospitalityPosOrderItem[];
  subtotal: number;
  discountType?: 'percent' | 'fixed';
  discountValue?: number;
  discountAmount: number;
  serviceChargeAmount: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  paymentMethod: HospitalityPosPaymentMethod;
  amountTendered: number;
  changeDue: number;
  customerName?: string | null;
  customerPhone?: string | null;
  notes?: string | null;
  idempotencyKey?: string;
  createdAt: string;
}

export interface HospitalityOrderBooking {
  id: string;
  source: 'booking' | 'order';
  referenceCode: string;
  providerId: string;
  serviceId?: string | null;
  serviceTitle?: string | null;
  bookingType: string;
  serviceMode?: string | null;
  tableOrRoom?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  address?: string | null;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  status: string;
  totalAmount: number;
  currency: string;
  paymentMethod?: string | null;
  notes?: string | null;
  providerNotes?: string | null;
  items?: Array<{
    id: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  createdAt: string;
  updatedAt?: string;
}

export type CarpenterQuoteLineCategory =
  | 'material'
  | 'labour'
  | 'finish'
  | 'hardware'
  | 'visit'
  | 'other';

export type CarpenterQuoteStatus =
  | 'draft'
  | 'sent'
  | 'accepted'
  | 'declined'
  | 'revised'
  | 'expired';

export type CarpenterJobStatus =
  | 'requested'
  | 'quoted'
  | 'accepted'
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface CarpenterPortfolioItem {
  id: string;
  providerId: string;
  serviceListingId?: string | null;
  serviceTitle?: string | null;
  title: string;
  description: string;
  woodType?: string | null;
  dimensions?: string | null;
  completionDate?: string | null;
  imageUrl: string;
  imagekitFileId?: string | null;
  imagekitFilePath?: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CarpenterQuoteLineItem {
  id: string;
  category: CarpenterQuoteLineCategory;
  description: string;
  specification?: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  lineTotal: number;
}

export interface CarpenterQuote {
  id: string;
  bookingId: string;
  providerId: string;
  serviceListingId?: string | null;
  customerUserId?: string | null;
  quoteNumber: string;
  title: string;
  dimensions?: string | null;
  materialsSummary?: string | null;
  lineItems: CarpenterQuoteLineItem[];
  materialsSubtotal: number;
  labourSubtotal: number;
  otherSubtotal: number;
  totalAmount: number;
  currency: string;
  isFinalPrice: boolean;
  validUntil?: string | null;
  estimatedDuration?: string | null;
  quoteNotes?: string | null;
  status: CarpenterQuoteStatus;
  sentAt?: string | null;
  customerRespondedAt?: string | null;
  customerDecisionNote?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface CarpenterJobMessage {
  id: string;
  bookingId: string;
  providerId: string;
  customerUserId?: string | null;
  senderUserId?: string | null;
  senderRole: 'carpenter' | 'customer' | 'admin';
  senderName: string;
  message: string;
  createdAt: string;
}

export interface CarpenterEnquiryJob {
  id: string;
  providerId: string;
  providerName?: string | null;
  providerPhone?: string | null;
  serviceId?: string | null;
  serviceTitle?: string | null;
  servicePriceType?: string | null;
  customerUserId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  bookingType: string;
  status: string;
  workflowStatus: CarpenterJobStatus;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  siteVisitDate?: string | null;
  siteVisitTime?: string | null;
  projectStartDate?: string | null;
  projectEndDate?: string | null;
  address?: string | null;
  dimensions?: string | null;
  materialsPreference?: string | null;
  estimatedBudget?: number | null;
  totalAmount: number;
  currency: string;
  notes?: string | null;
  providerNotes?: string | null;
  customerResponse?: string | null;
  quoteId?: string | null;
  quote?: CarpenterQuote | null;
  quotes?: CarpenterQuote[];
  messages: CarpenterJobMessage[];
  createdAt: string;
  updatedAt?: string;
}

export interface CarpenterTradeProfile {
  providerId: string;
  professionalRegistrationNo: string;
  tradeSpecialty: string;
  skills: string[];
  woodSpecialties: string;
  serviceAreas: string;
  workingHours: string;
  contactPreference: 'phone_and_app' | 'phone' | 'whatsapp' | 'email' | 'app_messages';
  siteInspectionFee: number | null;
  teamSize: number;
  portfolioNotes: string;
  warrantyOffered: string;
  siteVisitAvailable: boolean;
  customQuotesEnabled: boolean;
  nativeCurrency: string;
}

export interface CarpenterReviewItem {
  id: string;
  listingId: string;
  listingTitle: string;
  reviewerName: string;
  rating: number;
  title?: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
}

export interface CarpenterPortalData {
  provider: ServiceProvider;
  tradeDetails: CarpenterTradeProfile;
  services: ServiceListing[];
  portfolio: CarpenterPortfolioItem[];
  enquiries: CarpenterEnquiryJob[];
  reviews: CarpenterReviewItem[];
  sectionErrors?: Record<string, string>;
  metrics: {
    newEnquiries: number;
    pendingQuotations: number;
    confirmedProjects: number;
    upcomingVisits: number;
    workInProgress: number;
    completedJobs: number;
    activeServices: number;
    portfolioCount: number;
    averageRating: number | null;
    reviewCount: number;
  };
}

// =============================================================
// Chartered Architect & Design Dashboard Types
// =============================================================

export type ArchitectPortfolioItemType =
  | 'photo'
  | 'drawing'
  | 'concept_render'
  | 'floor_plan'
  | 'elevation'
  | 'interior_sample';

export type ArchitectConsultationMode = 'video' | 'in_person' | 'site_visit' | 'phone';

export type ArchitectConsultationStatus =
  | 'requested'
  | 'confirmed'
  | 'rescheduled'
  | 'completed'
  | 'cancelled';

export type ArchitectProposalStatus =
  | 'draft'
  | 'sent'
  | 'revised'
  | 'accepted'
  | 'declined'
  | 'expired';

export type ArchitectProjectStatus =
  | 'requested'
  | 'proposed'
  | 'accepted'
  | 'in_progress'
  | 'awaiting_client_feedback'
  | 'completed'
  | 'cancelled';

export type ArchitectMilestoneStatus =
  | 'pending'
  | 'in_progress'
  | 'awaiting_client_feedback'
  | 'completed';

export type ArchitectDocumentType =
  | 'drawing'
  | 'floor_plan'
  | 'permit_pack'
  | 'specification'
  | 'proposal_pdf'
  | 'contract'
  | 'site_photo'
  | 'other';

export interface ArchitectAvailabilitySlot {
  day: string;
  enabled: boolean;
  startTime: string;
  endTime: string;
}

export interface ArchitectTradeProfile {
  providerId: string;
  professionalRegistrationNo: string;
  studioCredentialsNote: string;
  tradeSpecialty: string;
  designSpecialties: string[];
  architecturalStages: string[];
  serviceAreas: string;
  workingHours: string;
  consultationFee: number | null;
  consultationDurationMinutes: number;
  consultationModes: ArchitectConsultationMode[];
  consultationAvailability: {
    weeklySlots: ArchitectAvailabilitySlot[];
    advanceNoticeDays?: number;
    bookingNotes?: string;
    acceptingNewConsultations?: boolean;
  };
  permitAssistanceScope: string;
  contactPreference: 'phone_and_app' | 'phone' | 'whatsapp' | 'email' | 'app_messages';
  teamSize: number;
  portfolioNotes: string;
  siteVisitAvailable: boolean;
  nativeCurrency: string;
}

export interface ArchitectPortfolioItem {
  id: string;
  providerId: string;
  serviceListingId?: string | null;
  serviceTitle?: string | null;
  title: string;
  description: string;
  projectCategory: string;
  itemType: ArchitectPortfolioItemType;
  locationLabel?: string | null;
  areaSqm?: number | null;
  completionYear?: string | null;
  designNotes?: string | null;
  imageUrl: string;
  imagekitFileId?: string | null;
  imagekitFilePath?: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ArchitectProposalFeeItem {
  id: string;
  phase: string;
  description: string;
  amount: number;
}

export interface ArchitectProposal {
  id: string;
  bookingId: string;
  providerId: string;
  serviceListingId?: string | null;
  customerUserId?: string | null;
  proposalNumber: string;
  title: string;
  scopeOfWork: string;
  deliverables: string[];
  feeBreakdown: ArchitectProposalFeeItem[];
  feeEstimate: number;
  currency: string;
  estimatedTimeline?: string | null;
  termsAndConditions?: string | null;
  validUntil?: string | null;
  isBindingContract: boolean;
  contractAcceptedAt?: string | null;
  status: ArchitectProposalStatus;
  sentAt?: string | null;
  customerRespondedAt?: string | null;
  customerDecisionNote?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ArchitectConsultation {
  id: string;
  bookingId?: string | null;
  providerId: string;
  serviceListingId?: string | null;
  serviceTitle?: string | null;
  customerUserId?: string | null;
  clientName: string;
  clientPhone?: string | null;
  clientEmail?: string | null;
  consultationMode: ArchitectConsultationMode;
  scheduledDate: string;
  scheduledTime: string;
  durationMinutes: number;
  locationOrLink?: string | null;
  agenda?: string | null;
  providerNotes?: string | null;
  status: ArchitectConsultationStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface ArchitectEnquiryMessage {
  id: string;
  bookingId: string;
  providerId: string;
  customerUserId?: string | null;
  senderUserId?: string | null;
  senderRole: 'architect' | 'customer' | 'admin';
  senderName: string;
  message: string;
  createdAt: string;
}

export interface ArchitectProjectMilestone {
  id: string;
  bookingId: string;
  providerId: string;
  customerUserId?: string | null;
  title: string;
  description?: string | null;
  stageName?: string | null;
  dueDate?: string | null;
  sortOrder: number;
  status: ArchitectMilestoneStatus;
  completedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ArchitectProjectDocument {
  id: string;
  bookingId: string;
  providerId: string;
  customerUserId?: string | null;
  uploadedByUserId?: string | null;
  title: string;
  documentType: ArchitectDocumentType;
  versionLabel?: string | null;
  notes?: string | null;
  fileName: string;
  fileUrl: string;
  imagekitFileId?: string | null;
  imagekitFilePath?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
  isSharedWithClient: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ArchitectEnquiryProject {
  id: string;
  providerId: string;
  providerName?: string | null;
  providerPhone?: string | null;
  serviceId?: string | null;
  serviceTitle?: string | null;
  servicePriceType?: string | null;
  customerUserId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  bookingType: string;
  status: string;
  workflowStatus: ArchitectProjectStatus;
  projectTitle?: string | null;
  projectType?: string | null;
  plotAreaOrSize?: string | null;
  preferredConsultationTime?: string | null;
  siteVisitDate?: string | null;
  siteVisitTime?: string | null;
  projectStartDate?: string | null;
  projectEndDate?: string | null;
  address?: string | null;
  estimatedBudget?: number | null;
  totalAmount: number;
  currency: string;
  notes?: string | null;
  providerNotes?: string | null;
  customerResponse?: string | null;
  activeProposalId?: string | null;
  proposal?: ArchitectProposal | null;
  proposals: ArchitectProposal[];
  consultations: ArchitectConsultation[];
  milestones: ArchitectProjectMilestone[];
  documents: ArchitectProjectDocument[];
  messages: ArchitectEnquiryMessage[];
  createdAt: string;
  updatedAt?: string;
}

export interface ArchitectPortalData {
  provider: ServiceProvider;
  tradeDetails: ArchitectTradeProfile;
  services: ServiceListing[];
  portfolio: ArchitectPortfolioItem[];
  enquiries: ArchitectEnquiryProject[];
  consultations: ArchitectConsultation[];
  proposals: ArchitectProposal[];
  milestones: ArchitectProjectMilestone[];
  documents: ArchitectProjectDocument[];
  sectionErrors?: Record<string, string>;
  metrics: {
    openEnquiries: number;
    upcomingConsultations: number;
    proposalsAwaitingResponse: number;
    activeProjects: number;
    completedProjects: number;
    activeServices: number;
    publicPortfolioCount: number;
    privatePortfolioCount: number;
    sharedDocumentsCount: number;
  };
}

// =============================================================
// Beauty Parlour & Bridal Dressing Dashboard Types
// =============================================================

export type BeautyPackageCategory =
  | 'bridal'
  | 'pre_bridal'
  | 'party'
  | 'skin_hair'
  | 'mehndi'
  | 'custom';

export type BeautyPortfolioCategory =
  | 'bridal'
  | 'makeup'
  | 'hair'
  | 'mehndi'
  | 'facial_skin'
  | 'nails_other';

export type BeautyServiceMode = 'in_parlour' | 'home_visit' | 'event_venue';

export type BeautyAppointmentStatus =
  | 'pending'
  | 'requested'
  | 'confirmed'
  | 'scheduled'
  | 'rescheduled'
  | 'in_progress'
  | 'completed'
  | 'declined'
  | 'cancelled';

export interface BeautyScheduleSlot {
  day: string;
  enabled: boolean;
  startTime: string;
  endTime: string;
}

export interface BeautyParlourProfile {
  providerId: string;
  genderFocus: 'all' | 'women' | 'men' | 'unisex';
  bridalPackagesAvailable: boolean;
  homeVisitAvailable: boolean;
  appointmentLeadHours: number;
  stylistsCount: number;
  appointmentCapacity: number;
  workingHours: string;
  weeklySchedule: BeautyScheduleSlot[];
  specialties: string[];
  homeServiceAreas: string;
  homeServiceRadiusKm: number;
  homeVisitTravelFee: number | null;
  homeVisitNotes: string;
  bridalConsultationRequired: boolean;
  bridalTrialIncluded: boolean;
  bridalAdvanceBookingDays: number;
  whatsappNumber: string;
  contactPreference: 'phone_and_app' | 'phone' | 'whatsapp' | 'email' | 'app_messages';
  portfolioNotes: string;
  nativeCurrency: string;
}

export interface BeautyServicePackage {
  id: string;
  providerId: string;
  title: string;
  description: string;
  packageCategory: BeautyPackageCategory;
  inclusions: string[];
  durationMinutes: number | null;
  pricingType: 'fixed' | 'quote' | 'hourly' | 'range';
  price: number;
  currency: string;
  homeServiceAvailable: boolean;
  isAvailable: boolean;
  imageUrl?: string | null;
  imagekitFileId?: string | null;
  imagekitFilePath?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface BeautyStaffMember {
  id: string;
  providerId: string;
  name: string;
  roleTitle: string;
  specialties: string[];
  weeklySchedule: BeautyScheduleSlot[];
  homeVisitEligible: boolean;
  isActive: boolean;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface BeautyBridalMilestone {
  id: string;
  key: 'consultation' | 'trial' | 'fitting_or_mehndi' | 'event_day_prep' | string;
  title: string;
  scheduledDate?: string | null;
  status: 'pending' | 'scheduled' | 'completed' | 'skipped';
  notes?: string | null;
}

export interface BeautyBridalWorkflow {
  id: string;
  bookingId: string;
  providerId: string;
  customerUserId?: string | null;
  packageId?: string | null;
  assignedStaffId?: string | null;
  brideOrClientName?: string | null;
  eventType: string;
  consultationStatus: 'pending' | 'scheduled' | 'completed' | 'not_required' | 'cancelled';
  consultationDate?: string | null;
  consultationTime?: string | null;
  trialStatus: 'pending' | 'scheduled' | 'completed' | 'not_required' | 'cancelled';
  trialDate?: string | null;
  trialTime?: string | null;
  trialNotes?: string | null;
  eventDate?: string | null;
  eventTime?: string | null;
  eventVenue?: string | null;
  milestones: BeautyBridalMilestone[];
  workflowStatus:
    | 'enquiry'
    | 'consultation_scheduled'
    | 'trial_scheduled'
    | 'confirmed'
    | 'in_progress'
    | 'completed'
    | 'declined'
    | 'cancelled';
  createdAt: string;
  updatedAt?: string;
}

export interface BeautyClientPreferences {
  id: string;
  bookingId: string;
  providerId: string;
  customerUserId?: string | null;
  skinType?: string | null;
  skinNotes?: string | null;
  allergiesOrSensitivities?: string | null;
  styleOrShadePreferences?: string | null;
  hairTypeOrNotes?: string | null;
  privacyConsentGiven: boolean;
  consentRecordedAt?: string | null;
  sensitiveAccessRestricted: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface BeautyPortfolioItem {
  id: string;
  providerId: string;
  serviceListingId?: string | null;
  title: string;
  description: string;
  category: BeautyPortfolioCategory;
  tags: string[];
  imageUrl: string;
  imagekitFileId?: string | null;
  imagekitFilePath?: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface BeautyAppointmentMessage {
  id: string;
  bookingId: string;
  providerId: string;
  customerUserId?: string | null;
  senderUserId?: string | null;
  senderRole: 'beauty_provider' | 'customer' | 'admin';
  senderName: string;
  message: string;
  createdAt: string;
}

export interface BeautyAppointmentRecord {
  id: string;
  providerId: string;
  providerName?: string | null;
  serviceId?: string | null;
  serviceTitle?: string | null;
  packageId?: string | null;
  packageTitle?: string | null;
  customerUserId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  bookingType: string;
  serviceMode: BeautyServiceMode;
  status: string;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  eventDate?: string | null;
  staffMemberId?: string | null;
  staffMemberName?: string | null;
  address?: string | null;
  totalAmount: number;
  currency: string;
  notes?: string | null;
  providerNotes?: string | null;
  customerResponse?: string | null;
  isBridalBooking: boolean;
  isHomeServiceRequest: boolean;
  bridalWorkflow?: BeautyBridalWorkflow | null;
  clientPreferences?: BeautyClientPreferences | null;
  messages: BeautyAppointmentMessage[];
  createdAt: string;
  updatedAt?: string;
}

export interface BeautyPortalData {
  provider: ServiceProvider;
  beautyDetails: BeautyParlourProfile;
  services: ServiceListing[];
  packages: BeautyServicePackage[];
  staff: BeautyStaffMember[];
  appointments: BeautyAppointmentRecord[];
  portfolio: BeautyPortfolioItem[];
  sectionErrors?: Record<string, string>;
  metrics: {
    upcomingAppointments: number;
    newEnquiries: number;
    bridalBookings: number;
    homeServiceRequests: number;
    servicesNeedingAttention: number;
    activeServices: number;
    activePackages: number;
    publicPortfolioCount: number;
    privatePortfolioCount: number;
    activeStaffCount: number;
  };
}

// =============================================================
// Hair & Grooming Salon Dashboard Types
// =============================================================

export type SalonServiceSubcategory =
  | 'haircut'
  | 'styling'
  | 'grooming'
  | 'beard_shave'
  | 'coloring'
  | 'treatment'
  | 'other';

export type SalonPackageCategory =
  | 'haircut_styling'
  | 'beard_grooming'
  | 'coloring_highlights'
  | 'hair_treatment'
  | 'combo_package'
  | 'custom';

export type SalonPortfolioCategory =
  | 'haircut'
  | 'styling'
  | 'beard_grooming'
  | 'coloring'
  | 'treatment'
  | 'salon_space';

export type SalonAppointmentStatus =
  | 'pending'
  | 'requested'
  | 'confirmed'
  | 'scheduled'
  | 'rescheduled'
  | 'in_progress'
  | 'completed'
  | 'declined'
  | 'cancelled';

export interface SalonScheduleSlot {
  day: string;
  enabled: boolean;
  startTime: string;
  endTime: string;
}

export interface SalonProfile {
  providerId: string;
  genderFocus: 'all' | 'women' | 'men' | 'unisex';
  workingHours: string;
  weeklySchedule: SalonScheduleSlot[];
  slotDurationMinutes: number;
  bookingBufferMinutes: number;
  appointmentLeadHours: number;
  appointmentCapacity: number;
  stylistsCount: number;
  walkInsAccepted: boolean;
  advanceBookingDays: number;
  specialties: string[];
  whatsappNumber: string;
  contactPreference: 'phone_and_app' | 'phone' | 'whatsapp' | 'email' | 'app_messages';
  portfolioNotes: string;
  nativeCurrency: string;
}

export interface SalonServicePackage {
  id: string;
  providerId: string;
  title: string;
  description: string;
  packageCategory: SalonPackageCategory;
  inclusions: string[];
  durationMinutes: number | null;
  pricingType: 'fixed' | 'quote' | 'hourly' | 'range';
  price: number;
  currency: string;
  isAvailable: boolean;
  imageUrl?: string | null;
  imagekitFileId?: string | null;
  imagekitFilePath?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface SalonStaffMember {
  id: string;
  providerId: string;
  name: string;
  roleTitle: string;
  specialties: string[];
  weeklySchedule: SalonScheduleSlot[];
  isActive: boolean;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface SalonPortfolioItem {
  id: string;
  providerId: string;
  serviceListingId?: string | null;
  title: string;
  description: string;
  category: SalonPortfolioCategory;
  tags: string[];
  imageUrl: string;
  imagekitFileId?: string | null;
  imagekitFilePath?: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface SalonAppointmentMessage {
  id: string;
  bookingId: string;
  providerId: string;
  customerUserId?: string | null;
  senderUserId?: string | null;
  senderRole: 'salon_provider' | 'customer' | 'admin';
  senderName: string;
  message: string;
  createdAt: string;
}

export interface SalonAppointmentRecord {
  id: string;
  providerId: string;
  providerName?: string | null;
  serviceId?: string | null;
  serviceTitle?: string | null;
  packageId?: string | null;
  packageTitle?: string | null;
  customerUserId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  bookingType: string;
  status: string;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  staffMemberId?: string | null;
  staffMemberName?: string | null;
  address?: string | null;
  totalAmount: number;
  currency: string;
  notes?: string | null;
  providerNotes?: string | null;
  customerResponse?: string | null;
  messages: SalonAppointmentMessage[];
  createdAt: string;
  updatedAt?: string;
}

export interface SalonPortalData {
  provider: ServiceProvider;
  salonDetails: SalonProfile;
  services: ServiceListing[];
  packages: SalonServicePackage[];
  staff: SalonStaffMember[];
  appointments: SalonAppointmentRecord[];
  portfolio: SalonPortfolioItem[];
  sectionErrors?: Record<string, string>;
  metrics: {
    todayScheduleCount: number;
    upcomingAppointments: number;
    newRequests: number;
    servicesNeedingAttention: number;
    activeServices: number;
    activePackages: number;
    publicPortfolioCount: number;
    privatePortfolioCount: number;
    activeStaffCount: number;
  };
}

// =============================================================
// Other Professional Services & Trades Dashboard Types
// =============================================================

export type OtherServiceJobStatus =
  | 'requested'
  | 'quoted'
  | 'accepted'
  | 'confirmed'
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type OtherServiceQuoteStatus =
  | 'draft'
  | 'sent'
  | 'revised'
  | 'accepted'
  | 'declined'
  | 'expired';

export interface OtherServiceWeeklySlot {
  day: string;
  enabled: boolean;
  startTime: string;
  endTime: string;
}

export interface OtherServiceProfile {
  providerId: string;
  professionTitle: string;
  serviceCategories: string[];
  skills: string[];
  qualificationsSummary: string;
  credentialReference: string;
  credentialsVerifiedByPlatform: boolean;
  languagesSpoken: string[];
  serviceAreas: string;
  workingHours: string;
  weeklySchedule: OtherServiceWeeklySlot[];
  availabilityNotes: string;
  contactPreference: 'phone_and_app' | 'phone' | 'whatsapp' | 'email' | 'app_messages';
  whatsappNumber: string;
  siteVisitAvailable: boolean;
  remoteConsultationAvailable: boolean;
  quoteTurnaroundNote: string;
  nativeCurrency: string;
}

export interface OtherServicePortfolioItem {
  id: string;
  providerId: string;
  serviceListingId?: string | null;
  serviceTitle?: string | null;
  title: string;
  description: string;
  categoryLabel?: string | null;
  tags: string[];
  completionDate?: string | null;
  locationLabel?: string | null;
  imageUrl: string;
  imagekitFileId?: string | null;
  imagekitFilePath?: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface OtherServiceQuoteLineItem {
  id: string;
  category: string;
  description: string;
  specification?: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

export interface OtherServiceQuote {
  id: string;
  bookingId: string;
  providerId: string;
  serviceListingId?: string | null;
  customerUserId?: string | null;
  quoteNumber: string;
  title: string;
  scopeSummary?: string | null;
  lineItems: OtherServiceQuoteLineItem[];
  subtotal: number;
  totalAmount: number;
  currency: string;
  isFinalPrice: boolean;
  validUntil?: string | null;
  estimatedDuration?: string | null;
  quoteNotes?: string | null;
  status: OtherServiceQuoteStatus;
  sentAt?: string | null;
  customerRespondedAt?: string | null;
  customerDecisionNote?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface OtherServiceJobMessage {
  id: string;
  bookingId: string;
  providerId: string;
  customerUserId?: string | null;
  senderUserId?: string | null;
  senderRole: 'provider' | 'customer' | 'admin';
  senderName: string;
  message: string;
  createdAt: string;
}

export interface OtherServiceEnquiryJob {
  id: string;
  providerId: string;
  providerName?: string | null;
  providerPhone?: string | null;
  serviceId?: string | null;
  serviceTitle?: string | null;
  servicePriceType?: string | null;
  customerUserId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  bookingType: string;
  status: string;
  workflowStatus: OtherServiceJobStatus;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  siteVisitDate?: string | null;
  siteVisitTime?: string | null;
  projectStartDate?: string | null;
  projectEndDate?: string | null;
  address?: string | null;
  estimatedBudget?: number | null;
  totalAmount: number;
  currency: string;
  notes?: string | null;
  providerNotes?: string | null;
  customerResponse?: string | null;
  quoteId?: string | null;
  quote?: OtherServiceQuote | null;
  quotes: OtherServiceQuote[];
  messages: OtherServiceJobMessage[];
  createdAt: string;
  updatedAt?: string;
}

export interface OtherServiceReviewItem {
  id: string;
  listingId: string;
  listingTitle: string;
  reviewerName: string;
  rating: number;
  title?: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  completedBookingId?: string | null;
  completedBookingDate?: string | null;
  createdAt: string;
}

export interface OtherServicePortalData {
  provider: ServiceProvider;
  otherDetails: OtherServiceProfile;
  services: ServiceListing[];
  portfolio: OtherServicePortfolioItem[];
  enquiries: OtherServiceEnquiryJob[];
  reviews: OtherServiceReviewItem[];
  sectionErrors?: Record<string, string>;
  metrics: {
    openEnquiries: number;
    pendingQuotes: number;
    confirmedBookings: number;
    upcomingWork: number;
    inProgressJobs: number;
    completedJobs: number;
    activeListings: number;
    pausedListings: number;
    archivedListings: number;
    portfolioCount: number;
    averageRating: number | null;
    reviewCount: number;
  };
}

// =============================================================
// Motor Mechanic & Vehicle Repair Dashboard Types
// =============================================================

export type MechanicRepairCategory =
  | 'engine_drivetrain'
  | 'brakes_suspension'
  | 'electrical_diagnostics'
  | 'oil_lube_service'
  | 'tires_alignment'
  | 'ac_cooling'
  | 'body_paint'
  | 'roadside_recovery'
  | 'general_maintenance';

export type MechanicVehicleType =
  | 'car'
  | 'motorcycle'
  | 'three_wheeler'
  | 'suv'
  | 'van'
  | 'light_truck'
  | 'heavy_commercial'
  | 'hybrid_ev';

export type MechanicJobStatus =
  | 'pending'
  | 'requested'
  | 'quoted'
  | 'accepted'
  | 'confirmed'
  | 'scheduled'
  | 'in_progress'
  | 'awaiting_parts'
  | 'ready_for_pickup'
  | 'completed'
  | 'cancelled';

export type MechanicExpenseCategory =
  | 'parts_purchase'
  | 'consumables'
  | 'tools_equipment'
  | 'workshop_rent'
  | 'utilities'
  | 'subcontract_labor'
  | 'towing_transport'
  | 'marketing_admin'
  | 'other';

export type MechanicPaymentMethod = 'cash' | 'card' | 'qr' | 'bank_transfer' | 'split';

export interface MechanicScheduleSlot {
  day: string;
  enabled: boolean;
  startTime: string;
  endTime: string;
}

export interface MechanicProfile {
  providerId: string;
  vehicleSpecialties: string;
  workshopBays: number;
  mobileRoadsideAssistance: boolean;
  diagnosticsSupported: boolean;
  towingAvailable: boolean;
  emergencySurcharge: number | null;
  nativeCurrency: string;
  laborHourlyRate: number | null;
  taxPercent: number;
  warrantyPolicy: string;
  acceptedVehicleTypes: MechanicVehicleType[] | string[];
  paymentMethods: MechanicPaymentMethod[] | string[];
  workingHours: string;
  weeklySchedule: MechanicScheduleSlot[];
  whatsappNumber: string;
  contactPreference: 'phone_and_app' | 'phone' | 'whatsapp' | 'email' | 'app_messages';
}

export interface MechanicPart {
  id: string;
  providerId: string;
  sku?: string | null;
  name: string;
  category: string;
  brand?: string | null;
  unit: string;
  unitCost: number;
  sellingPrice: number;
  currency: string;
  trackStock: boolean;
  stockQuantity: number;
  lowStockThreshold: number;
  isActive: boolean;
  isArchived?: boolean;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface MechanicRepairBillItem {
  id: string;
  billId?: string;
  providerId?: string;
  lineType: 'labor' | 'part';
  serviceListingId?: string | null;
  partId?: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  unitCostSnapshot?: number | null;
  lineTotal: number;
  stockDecremented?: boolean;
}

export interface MechanicRepairBill {
  id: string;
  providerId: string;
  billNumber: string;
  bookingId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  customerConsent: boolean;
  vehicleType?: string | null;
  vehicleMake?: string | null;
  vehicleModel?: string | null;
  vehicleYear?: string | null;
  vehiclePlate?: string | null;
  odometerKm?: number | null;
  laborTotal: number;
  partsTotal: number;
  subtotal: number;
  discountType: 'fixed' | 'percent';
  discountValue: number;
  discountAmount: number;
  taxPercent: number;
  taxAmount: number;
  totalAmount: number;
  amountReceived: number;
  changeDue: number;
  balanceDue: number;
  currency: string;
  paymentMethod: MechanicPaymentMethod;
  paymentStatus: 'paid' | 'partial' | 'unpaid' | 'void';
  idempotencyKey?: string | null;
  notes?: string | null;
  items: MechanicRepairBillItem[];
  billedAt: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MechanicExpense {
  id: string;
  providerId: string;
  expenseDate: string;
  category: MechanicExpenseCategory;
  vendorName?: string | null;
  description: string;
  referenceNo?: string | null;
  amount: number;
  currency: string;
  billId?: string | null;
  partId?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface MechanicJobRecord {
  id: string;
  providerId: string;
  serviceId?: string | null;
  serviceTitle?: string | null;
  customerUserId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  bookingType: string;
  status: MechanicJobStatus;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  address?: string | null;
  vehicleDetails?: string | null;
  vehicleMake?: string | null;
  vehicleModel?: string | null;
  vehicleYear?: string | null;
  vehiclePlate?: string | null;
  odometerKm?: number | null;
  estimatedCompletion?: string | null;
  totalAmount: number;
  currency: string;
  notes?: string | null;
  providerNotes?: string | null;
  diagnosticNotes?: string | null;
  linkedBillId?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface MechanicFinancialSummary {
  periodStart: string;
  periodEnd: string;
  currency: string;
  billCount: number;
  paidBillCount: number;
  partialOrUnpaidBillCount: number;
  grossRevenue: number;
  laborRevenue: number;
  partsRevenue: number;
  taxCollected: number;
  discountsGiven: number;
  cashCollected: number;
  outstandingReceivables: number;
  expenseCount: number;
  recordedExpenses: number;
  expensesByCategory: Array<{ category: MechanicExpenseCategory; total: number; count: number }>;
  netProfit: number;
  cashNetPosition: number;
}

export interface MechanicPortalData {
  provider: ServiceProvider;
  mechanicDetails: MechanicProfile;
  services: ServiceListing[];
  jobs: MechanicJobRecord[];
  parts: MechanicPart[];
  bills: MechanicRepairBill[];
  expenses: MechanicExpense[];
  financialSummary: MechanicFinancialSummary;
  sectionErrors?: Record<string, string>;
  metrics: {
    periodBookingsCount: number;
    periodEnquiriesCount: number;
    periodCompletedJobsCount: number;
    activeJobsCount: number;
    upcomingAppointmentsCount: number;
    pendingCount: number;
    confirmedCount: number;
    inProgressCount: number;
    awaitingPartsCount: number;
    readyForPickupCount: number;
    completedCount: number;
    cancelledCount: number;
    activeListingsCount: number;
    pausedListingsCount: number;
    archivedListingsCount: number;
    lowStockPartsCount: number;
  };
}

export interface AccountDeletionBlocker {
  category:
    | 'customer_orders'
    | 'store_orders'
    | 'customer_rides'
    | 'driver_rides'
    | 'customer_service_bookings'
    | 'provider_service_bookings'
    | 'unpaid_repair_bills';
  count: number;
  title: string;
  description: string;
  resolutionAction: string;
  targetView: 'orders' | 'rides' | 'driver' | 'profile' | 'admin';
}

export interface AccountDeletionPreview {
  eligible: boolean;
  accountSummary: {
    email: string;
    accountType: string;
    approvalStatus: string;
    providerType: string | null;
    ownedStores: Array<{ id: string; name: string }>;
    ownedProviders: Array<{ id: string; name: string; providerType: string }>;
    imagekitAssetCount: number;
  };
  blockers: AccountDeletionBlocker[];
  resumableJob: {
    id: string;
    status: string;
    pendingAssetCount: number;
    lastError: string | null;
    updatedAt: string;
  } | null;
  disclosures: {
    confirmPhrase: string;
    willDelete: string[];
    willRetainAnonymized: string[];
  };
}

export interface AccountDeletionOutcome {
  success: boolean;
  complete: boolean;
  accountDeleted: boolean;
  retryable?: boolean;
  jobId?: string;
  jobStatus?: string;
  pendingAssetCount?: number;
  imagekitDeletedCount?: number;
  retainedCategories?: string[];
  retainedSummaries?: string[];
  message?: string;
  error?: string;
  blockers?: AccountDeletionBlocker[];
}
