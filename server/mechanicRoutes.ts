import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';

export interface MechanicRoutesDeps {
  getSupabaseAdmin: () => any;
  getImageKitClient: () => any;
  authenticateBearerToken: (supabaseAdmin: any, req: Request) => Promise<{ ok: boolean; user?: any; error?: string }>;
  getProfileByUserId: (supabaseAdmin: any, userId: string) => Promise<any>;
  resolveTrustedAccountAccess: (supabaseAdmin: any, userId: string, user: any, profile: any) => Promise<any>;
  ensureApprovedProviderRecord: (supabaseAdmin: any, opts: any) => Promise<any>;
  normalizeProviderTypeSlug: (raw: any) => string | null;
  isSafePortalFilterId: (tableName: string, columnName: string, value: string) => Promise<boolean>;
  runPortalSection: <T>(opts: {
    sectionKey: string;
    tableName: string;
    fn: () => Promise<T>;
    fallbackValue: T;
    sectionErrors: Record<string, string>;
    safeMessage?: string;
  }) => Promise<T>;
  runPortalQuerySection: <T = any>(opts: {
    sectionKey: string;
    tableName: string;
    query: PromiseLike<{ data: T[] | null; error: any }> | { data: T[] | null; error: any };
    sectionErrors: Record<string, string>;
    safeMessage?: string;
  }) => Promise<T[]>;
  getServicesData: (supabaseAdmin: any, filter?: any, options?: { strict?: boolean }) => Promise<any[]>;
  saveServiceData: (supabaseAdmin: any, service: any) => Promise<any>;
  getBookingsData: (supabaseAdmin: any, filter?: any, options?: { strict?: boolean }) => Promise<any[]>;
  saveBookingData: (supabaseAdmin: any, booking: any) => Promise<any>;
  saveProviderData: (supabaseAdmin: any, provider: any) => Promise<any>;
  readProviderDomainDetails: (
    supabaseAdmin: any,
    providerId: string,
    providerType?: string | null,
    options?: { strict?: boolean }
  ) => Promise<Record<string, any>>;
  saveProviderDomainDetails: (
    supabaseAdmin: any,
    providerId: string,
    providerType: string | null | undefined,
    details: Record<string, any>
  ) => Promise<Record<string, any>>;
  normalizeServiceRow: (row: any, provider?: any, ratingSummary?: any) => any;
  verifyImageKitFileOwnershipForProvider: (
    ik: any,
    supabase: any,
    fileId: string,
    providerId: string,
    userId?: string,
    isMasterAdmin?: boolean
  ) => Promise<boolean>;
  safeDeleteImageKitFile: (ik: any, fileId: string) => Promise<boolean | void>;
  classifySupabaseError: (err: any, defaultTable: string) => {
    status: number;
    code: string;
    errorType: string;
    error: string;
  };
  executeSchemaAwareMutation: (
    tableName: string,
    payload: Record<string, any>,
    fn: (filteredPayload: Record<string, any>) => Promise<any>
  ) => Promise<any>;
  SAFE_PUBLIC_LISTINGS_ERROR: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isUuidString = (value: any): boolean => UUID_REGEX.test(String(value || '').trim());

const DEFAULT_MECHANIC_WEEKLY_SCHEDULE = [
  { day: 'Monday', enabled: true, startTime: '08:00', endTime: '18:00' },
  { day: 'Tuesday', enabled: true, startTime: '08:00', endTime: '18:00' },
  { day: 'Wednesday', enabled: true, startTime: '08:00', endTime: '18:00' },
  { day: 'Thursday', enabled: true, startTime: '08:00', endTime: '18:00' },
  { day: 'Friday', enabled: true, startTime: '08:00', endTime: '18:00' },
  { day: 'Saturday', enabled: true, startTime: '08:30', endTime: '17:00' },
  { day: 'Sunday', enabled: false, startTime: '09:00', endTime: '14:00' }
];

const VALID_REPAIR_CATEGORIES = new Set([
  'engine_drivetrain',
  'brakes_suspension',
  'electrical_diagnostics',
  'oil_lube_service',
  'tires_alignment',
  'ac_cooling',
  'body_paint',
  'roadside_recovery',
  'general_maintenance'
]);

const VALID_VEHICLE_TYPES = new Set([
  'car',
  'motorcycle',
  'three_wheeler',
  'suv',
  'van',
  'light_truck',
  'heavy_commercial',
  'hybrid_ev'
]);

const VALID_JOB_STATUSES = new Set([
  'pending',
  'requested',
  'quoted',
  'accepted',
  'confirmed',
  'scheduled',
  'in_progress',
  'awaiting_parts',
  'ready_for_pickup',
  'completed',
  'cancelled'
]);

const VALID_EXPENSE_CATEGORIES = new Set([
  'parts_purchase',
  'consumables',
  'tools_equipment',
  'workshop_rent',
  'utilities',
  'subcontract_labor',
  'towing_transport',
  'marketing_admin',
  'other'
]);

const VALID_PAYMENT_METHODS = new Set(['cash', 'card', 'qr', 'bank_transfer', 'split']);

const roundMoney = (val: number): number => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;

const toIsoDateOnly = (raw: any): string | null => {
  if (!raw) return null;
  const s = String(raw).trim();
  if (DATE_REGEX.test(s)) return s;
  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
};

const resolveDateRange = (fromRaw: any, toRaw: any): { periodStart: string; periodEnd: string } => {
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const thirtyAgo = new Date(today.getTime() - 29 * 86400000).toISOString().slice(0, 10);

  let start = DATE_REGEX.test(String(fromRaw || '').trim()) ? String(fromRaw).trim() : thirtyAgo;
  let end = DATE_REGEX.test(String(toRaw || '').trim()) ? String(toRaw).trim() : todayStr;
  if (start > end) {
    const tmp = start;
    start = end;
    end = tmp;
  }
  return { periodStart: start, periodEnd: end };
};

export function normalizeMechanicDetailsRow(row: any, providerId: string, provider?: any) {
  const cd = provider?.category_details && typeof provider.category_details === 'object' ? provider.category_details : {};
  const rawSchedule = Array.isArray(row?.weekly_schedule) && row.weekly_schedule.length > 0
    ? row.weekly_schedule
    : (Array.isArray(cd.weeklySchedule) && cd.weeklySchedule.length > 0
        ? cd.weeklySchedule
        : DEFAULT_MECHANIC_WEEKLY_SCHEDULE);

  const acceptedVehicles = Array.isArray(row?.accepted_vehicle_types) && row.accepted_vehicle_types.length > 0
    ? row.accepted_vehicle_types.map((v: any) => String(v))
    : Array.isArray(cd.acceptedVehicleTypes) && cd.acceptedVehicleTypes.length > 0
      ? cd.acceptedVehicleTypes.map((v: any) => String(v))
      : ['car', 'motorcycle', 'three_wheeler', 'suv', 'van'];

  const paymentMethods = Array.isArray(row?.payment_methods) && row.payment_methods.length > 0
    ? row.payment_methods.map((m: any) => String(m))
    : ['cash', 'card', 'qr', 'bank_transfer'];

  return {
    providerId,
    vehicleSpecialties: String(row?.vehicle_specialties ?? cd.vehicleSpecialties ?? ''),
    workshopBays: Math.max(1, Number(row?.workshop_bays ?? cd.workshopBays ?? 1) || 1),
    mobileRoadsideAssistance: Boolean(row?.mobile_roadside_assistance ?? cd.mobileRoadsideAssistance ?? false),
    diagnosticsSupported: Boolean(row?.diagnostics_supported ?? cd.diagnosticsSupported ?? false),
    towingAvailable: Boolean(row?.towing_available ?? cd.towingAvailable ?? false),
    emergencySurcharge: row?.emergency_surcharge != null
      ? Number(row.emergency_surcharge)
      : (cd.emergencySurcharge != null ? Number(cd.emergencySurcharge) : null),
    nativeCurrency: String(row?.native_currency || provider?.native_currency || provider?.nativeCurrency || 'LKR')
      .toUpperCase()
      .slice(0, 3),
    laborHourlyRate: row?.labor_hourly_rate != null ? Number(row.labor_hourly_rate) : null,
    taxPercent: Math.max(0, Math.min(100, Number(row?.tax_percent ?? 0) || 0)),
    warrantyPolicy: String(row?.warranty_policy ?? cd.warrantyPolicy ?? ''),
    acceptedVehicleTypes: acceptedVehicles,
    paymentMethods,
    workingHours: String(row?.working_hours || provider?.operating_hours || provider?.operatingHours || '08:00 - 18:00'),
    weeklySchedule: rawSchedule.map((slot: any) => ({
      day: String(slot?.day || ''),
      enabled: Boolean(slot?.enabled),
      startTime: String(slot?.startTime || '08:00'),
      endTime: String(slot?.endTime || '18:00')
    })),
    whatsappNumber: String(row?.whatsapp_number || provider?.whatsapp_number || provider?.whatsapp || ''),
    contactPreference: (['phone', 'whatsapp', 'email', 'app_messages', 'phone_and_app'].includes(String(row?.contact_preference || ''))
      ? String(row.contact_preference)
      : 'phone_and_app') as 'phone_and_app' | 'phone' | 'whatsapp' | 'email' | 'app_messages'
  };
}

function normalizeMechanicPartRow(row: any) {
  return {
    id: String(row.id),
    providerId: String(row.provider_id || ''),
    sku: row.sku ? String(row.sku) : null,
    name: String(row.name || ''),
    category: String(row.category || 'general_parts'),
    brand: row.brand ? String(row.brand) : null,
    unit: String(row.unit || 'piece'),
    unitCost: Number(row.unit_cost ?? 0) || 0,
    sellingPrice: Number(row.selling_price ?? 0) || 0,
    currency: String(row.currency || 'LKR').toUpperCase().slice(0, 3),
    trackStock: Boolean(row.track_stock),
    stockQuantity: Number(row.stock_quantity ?? 0) || 0,
    lowStockThreshold: Number(row.low_stock_threshold ?? 3) || 0,
    isActive: row.is_active !== false,
    isArchived: Boolean(row.is_archived),
    notes: row.notes ? String(row.notes) : null,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString()
  };
}

function normalizeMechanicBillItemRow(row: any) {
  return {
    id: String(row.id),
    billId: row.bill_id ? String(row.bill_id) : undefined,
    providerId: row.provider_id ? String(row.provider_id) : undefined,
    lineType: (row.line_type === 'part' ? 'part' : 'labor') as 'labor' | 'part',
    serviceListingId: row.service_listing_id ? String(row.service_listing_id) : null,
    partId: row.part_id ? String(row.part_id) : null,
    description: String(row.description || ''),
    quantity: Number(row.quantity ?? 1) || 1,
    unitPrice: Number(row.unit_price ?? 0) || 0,
    unitCostSnapshot: row.unit_cost_snapshot != null ? Number(row.unit_cost_snapshot) : null,
    lineTotal: Number(row.line_total ?? 0) || 0,
    stockDecremented: Boolean(row.stock_decremented)
  };
}

function normalizeMechanicBillRow(row: any, items: any[] = []) {
  return {
    id: String(row.id),
    providerId: String(row.provider_id || ''),
    billNumber: String(row.bill_number || ''),
    bookingId: row.booking_id ? String(row.booking_id) : null,
    customerName: String(row.customer_name || 'Walk-in Customer'),
    customerPhone: row.customer_phone ? String(row.customer_phone) : null,
    customerEmail: row.customer_email ? String(row.customer_email) : null,
    customerConsent: Boolean(row.customer_consent),
    vehicleType: row.vehicle_type ? String(row.vehicle_type) : null,
    vehicleMake: row.vehicle_make ? String(row.vehicle_make) : null,
    vehicleModel: row.vehicle_model ? String(row.vehicle_model) : null,
    vehicleYear: row.vehicle_year ? String(row.vehicle_year) : null,
    vehiclePlate: row.vehicle_plate ? String(row.vehicle_plate) : null,
    odometerKm: row.odometer_km != null ? Number(row.odometer_km) : null,
    laborTotal: Number(row.labor_total ?? 0) || 0,
    partsTotal: Number(row.parts_total ?? 0) || 0,
    subtotal: Number(row.subtotal ?? 0) || 0,
    discountType: (row.discount_type === 'percent' ? 'percent' : 'fixed') as 'fixed' | 'percent',
    discountValue: Number(row.discount_value ?? 0) || 0,
    discountAmount: Number(row.discount_amount ?? 0) || 0,
    taxPercent: Number(row.tax_percent ?? 0) || 0,
    taxAmount: Number(row.tax_amount ?? 0) || 0,
    totalAmount: Number(row.total_amount ?? 0) || 0,
    amountReceived: Number(row.amount_received ?? 0) || 0,
    changeDue: Number(row.change_due ?? 0) || 0,
    balanceDue: Number(row.balance_due ?? 0) || 0,
    currency: String(row.currency || 'LKR').toUpperCase().slice(0, 3),
    paymentMethod: (VALID_PAYMENT_METHODS.has(String(row.payment_method || ''))
      ? String(row.payment_method)
      : 'cash') as 'cash' | 'card' | 'qr' | 'bank_transfer' | 'split',
    paymentStatus: (['paid', 'partial', 'unpaid', 'void'].includes(String(row.payment_status || ''))
      ? String(row.payment_status)
      : 'paid') as 'paid' | 'partial' | 'unpaid' | 'void',
    idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
    notes: row.notes ? String(row.notes) : null,
    items: (items || []).map(normalizeMechanicBillItemRow),
    billedAt: row.billed_at || row.created_at || new Date().toISOString(),
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString()
  };
}

function normalizeMechanicExpenseRow(row: any) {
  return {
    id: String(row.id),
    providerId: String(row.provider_id || ''),
    expenseDate: String(row.expense_date || '').slice(0, 10),
    category: (VALID_EXPENSE_CATEGORIES.has(String(row.category || '')) ? String(row.category) : 'other') as any,
    vendorName: row.vendor_name ? String(row.vendor_name) : null,
    description: String(row.description || ''),
    referenceNo: row.reference_no ? String(row.reference_no) : null,
    amount: Number(row.amount ?? 0) || 0,
    currency: String(row.currency || 'LKR').toUpperCase().slice(0, 3),
    billId: row.bill_id ? String(row.bill_id) : null,
    partId: row.part_id ? String(row.part_id) : null,
    notes: row.notes ? String(row.notes) : null,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString()
  };
}

function normalizeMechanicJobRow(b: any, providerId: string, svcMap: Map<string, any>, defaultCurrency: string) {
  const cd = b.category_details && typeof b.category_details === 'object' ? b.category_details : {};
  const svc = svcMap.get(String(b.service_id || b.serviceId || ''));
  const rawStatus = String(b.status || 'pending').toLowerCase();
  const status = VALID_JOB_STATUSES.has(rawStatus) ? rawStatus : 'pending';
  return {
    id: String(b.id),
    providerId,
    serviceId: b.service_id || b.serviceId || null,
    serviceTitle: svc?.title || cd.serviceTitle || null,
    customerUserId: b.customer_user_id || b.customer_id || null,
    customerName: String(b.customer_name || 'Customer'),
    customerPhone: b.customer_phone || null,
    customerEmail: b.customer_email || null,
    bookingType: String(b.booking_type || 'service_booking'),
    status,
    scheduledDate: b.scheduled_date || b.site_visit_date || null,
    scheduledTime: b.scheduled_time || cd.preferredTime || null,
    address: b.address || null,
    vehicleDetails: b.vehicle_details || cd.vehicleDetails || null,
    vehicleMake: b.vehicle_make || cd.vehicleMake || null,
    vehicleModel: b.vehicle_model || cd.vehicleModel || null,
    vehicleYear: b.vehicle_year || cd.vehicleYear || null,
    vehiclePlate: b.vehicle_plate || cd.vehiclePlate || null,
    odometerKm: b.odometer_km != null ? Number(b.odometer_km) : (cd.odometerKm != null ? Number(cd.odometerKm) : null),
    estimatedCompletion: b.estimated_completion || null,
    totalAmount: Number(b.total_amount ?? 0) || 0,
    currency: String(b.currency || defaultCurrency || 'LKR').toUpperCase().slice(0, 3),
    notes: b.notes || null,
    providerNotes: b.provider_notes || null,
    diagnosticNotes: b.diagnostic_notes || cd.diagnosticNotes || null,
    linkedBillId: b.linked_bill_id || cd.linkedBillId || null,
    createdAt: b.created_at || new Date().toISOString(),
    updatedAt: b.updated_at || b.created_at || new Date().toISOString()
  };
}

export function registerMechanicRoutes(app: Express, deps: MechanicRoutesDeps) {
  const {
    getSupabaseAdmin,
    getImageKitClient,
    authenticateBearerToken,
    getProfileByUserId,
    resolveTrustedAccountAccess,
    ensureApprovedProviderRecord,
    normalizeProviderTypeSlug,
    isSafePortalFilterId,
    runPortalSection,
    runPortalQuerySection,
    getServicesData,
    saveServiceData,
    getBookingsData,
    saveBookingData,
    saveProviderData,
    readProviderDomainDetails,
    saveProviderDomainDetails,
    normalizeServiceRow,
    verifyImageKitFileOwnershipForProvider,
    safeDeleteImageKitFile,
    classifySupabaseError,
    executeSchemaAwareMutation,
    SAFE_PUBLIC_LISTINGS_ERROR
  } = deps;

  async function authorizeMechanicProvider(
    supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
    req: Request,
    requestedProviderId?: string,
    options: { allowShellFallbackOnProviderDbError?: boolean } = {}
  ): Promise<{
    ok: boolean;
    status: number;
    error?: string;
    code?: string;
    errorType?: string;
    userId?: string;
    user?: any;
    profile?: any;
    provider?: any;
    isMasterAdmin?: boolean;
    providerTableUnavailable?: boolean;
  }> {
    if (!supabaseAdmin) {
      return { ok: false, status: 503, errorType: 'database', error: 'Database service unavailable' };
    }
    const authCheck = await authenticateBearerToken(supabaseAdmin, req);
    if (!authCheck.ok || !authCheck.user) {
      return { ok: false, status: 401, errorType: 'authentication', error: authCheck.error || 'Authentication required.' };
    }

    const profile = await getProfileByUserId(supabaseAdmin, authCheck.user.id);
    const trusted = await resolveTrustedAccountAccess(supabaseAdmin, authCheck.user.id, authCheck.user, profile);

    if (trusted.isDriver) {
      return {
        ok: false,
        status: 403,
        errorType: 'permission_denied',
        error: 'Driver accounts cannot access motor mechanic workshop tools.'
      };
    }

    if (!trusted.isMasterAdmin) {
      const normalizedTrustedType = normalizeProviderTypeSlug(trusted.providerType);
      if (trusted.approvalStatus !== 'approved' || trusted.accountType !== 'service_provider' || normalizedTrustedType !== 'mechanic') {
        return {
          ok: false,
          status: 403,
          errorType: 'permission_denied',
          error: 'Access denied: Only approved Motor Mechanic & Vehicle Repair provider accounts may access this dashboard.'
        };
      }
    }

    const ensured = await ensureApprovedProviderRecord(supabaseAdmin, {
      user: authCheck.user,
      profile,
      trusted,
      requestedProviderId,
      expectedProviderTypes: ['mechanic'],
      allowShellFallbackOnProviderDbError: options.allowShellFallbackOnProviderDbError
    });

    if (!ensured.ok) {
      return {
        ok: false,
        status: ensured.status,
        code: ensured.code,
        errorType: ensured.errorType,
        error: ensured.error
      };
    }

    if (!ensured.provider) {
      return {
        ok: false,
        status: 404,
        errorType: 'not_found',
        error: requestedProviderId ? 'Mechanic workshop profile not found.' : 'No approved Motor Mechanic provider profile exists yet.'
      };
    }

    return {
      ok: true,
      status: 200,
      userId: authCheck.user.id,
      user: authCheck.user,
      profile,
      provider: ensured.provider,
      isMasterAdmin: ensured.isMasterAdmin,
      providerTableUnavailable: Boolean(ensured.providerTableUnavailable)
    };
  }

  // -------------------------------------------------------------------------
  // GET /api/mechanic/portal?from=YYYY-MM-DD&to=YYYY-MM-DD
  // -------------------------------------------------------------------------
  app.get('/api/mechanic/portal', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const auth = await authorizeMechanicProvider(supabase, req, String(req.query.providerId || ''), {
      allowShellFallbackOnProviderDbError: true
    });
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({
        success: false,
        code: auth.code,
        errorType: auth.errorType,
        error: auth.error || 'Access denied.'
      });
    }

    try {
      const providerId = String(auth.provider.id || '').trim();
      const { periodStart, periodEnd } = resolveDateRange(req.query.from, req.query.to);
      const sectionErrors: Record<string, string> = {};
      if (auth.providerTableUnavailable) {
        sectionErrors.provider = "We couldn't load workshop profile details right now. Please try again.";
      }

      const [canServices, canBookings, canDetails, canParts, canBills, canExpenses] = await Promise.all([
        isSafePortalFilterId('service_listings', 'provider_id', providerId),
        isSafePortalFilterId('service_bookings', 'provider_id', providerId),
        isSafePortalFilterId('provider_mechanic_details', 'provider_id', providerId),
        isSafePortalFilterId('mechanic_parts', 'provider_id', providerId),
        isSafePortalFilterId('mechanic_repair_bills', 'provider_id', providerId),
        isSafePortalFilterId('mechanic_expenses', 'provider_id', providerId)
      ]);

      if (!canServices) sectionErrors.services = SAFE_PUBLIC_LISTINGS_ERROR;
      if (!canBookings) sectionErrors.jobs = "We couldn't load repair jobs and bookings right now. Please try again.";
      if (!canDetails) sectionErrors.details = "We couldn't load workshop settings right now. Please try again.";
      if (!canParts) sectionErrors.parts = "We couldn't load your parts inventory right now. Please try again.";
      if (!canBills) sectionErrors.bills = "We couldn't load repair bills right now. Please try again.";
      if (!canExpenses) sectionErrors.expenses = "We couldn't load recorded expenses right now. Please try again.";

      const [rawServices, rawBookings, rawDetails, rawParts, rawBills, rawBillItems, rawExpenses] = await Promise.all([
        canServices
          ? runPortalSection({
              sectionKey: 'services',
              tableName: 'service_listings',
              fallbackValue: [] as any[],
              sectionErrors,
              safeMessage: SAFE_PUBLIC_LISTINGS_ERROR,
              fn: () => getServicesData(supabase, { providerId }, { strict: true })
            })
          : Promise.resolve([] as any[]),
        canBookings
          ? runPortalSection({
              sectionKey: 'jobs',
              tableName: 'service_bookings',
              fallbackValue: [] as any[],
              sectionErrors,
              safeMessage: "We couldn't load repair jobs and bookings right now. Please try again.",
              fn: () => getBookingsData(supabase, { providerId }, { strict: true })
            })
          : Promise.resolve([] as any[]),
        canDetails
          ? runPortalSection({
              sectionKey: 'details',
              tableName: 'provider_mechanic_details',
              fallbackValue: {} as Record<string, any>,
              sectionErrors,
              safeMessage: "We couldn't load workshop settings right now. Please try again.",
              fn: () => readProviderDomainDetails(supabase, providerId, 'mechanic', { strict: true })
            })
          : Promise.resolve({} as Record<string, any>),
        canParts
          ? runPortalQuerySection({
              sectionKey: 'parts',
              tableName: 'mechanic_parts',
              sectionErrors,
              safeMessage: "We couldn't load your parts inventory right now. Please try again.",
              query: supabase
                .from('mechanic_parts')
                .select('*')
                .eq('provider_id', providerId)
                .eq('is_archived', false)
                .order('created_at', { ascending: false })
            })
          : Promise.resolve([] as any[]),
        canBills
          ? runPortalQuerySection({
              sectionKey: 'bills',
              tableName: 'mechanic_repair_bills',
              sectionErrors,
              safeMessage: "We couldn't load repair bills right now. Please try again.",
              query: supabase
                .from('mechanic_repair_bills')
                .select('*')
                .eq('provider_id', providerId)
                .order('billed_at', { ascending: false })
            })
          : Promise.resolve([] as any[]),
        canBills
          ? runPortalQuerySection({
              sectionKey: 'billItems',
              tableName: 'mechanic_repair_bill_items',
              sectionErrors,
              safeMessage: "We couldn't load repair bill line items right now. Please try again.",
              query: supabase
                .from('mechanic_repair_bill_items')
                .select('*')
                .eq('provider_id', providerId)
            })
          : Promise.resolve([] as any[]),
        canExpenses
          ? runPortalQuerySection({
              sectionKey: 'expenses',
              tableName: 'mechanic_expenses',
              sectionErrors,
              safeMessage: "We couldn't load recorded expenses right now. Please try again.",
              query: supabase
                .from('mechanic_expenses')
                .select('*')
                .eq('provider_id', providerId)
                .order('expense_date', { ascending: false })
                .order('created_at', { ascending: false })
            })
          : Promise.resolve([] as any[])
      ]);

      if (sectionErrors.billItems && !sectionErrors.bills) {
        sectionErrors.bills = sectionErrors.billItems;
      }
      delete sectionErrors.billItems;

      const mechanicDetails = normalizeMechanicDetailsRow(rawDetails, providerId, auth.provider);
      const currency = mechanicDetails.nativeCurrency || 'LKR';

      const services = (rawServices || [])
        .map((s: any) => normalizeServiceRow(s, auth.provider))
        .sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

      const svcMap = new Map<string, any>(services.map((s: any) => [String(s.id), s]));

      const jobs = (rawBookings || [])
        .map((b: any) => normalizeMechanicJobRow(b, providerId, svcMap, currency))
        .sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

      const parts = (rawParts || []).map(normalizeMechanicPartRow);

      const itemsByBillId = new Map<string, any[]>();
      for (const item of rawBillItems || []) {
        const bid = String(item.bill_id || '');
        if (!bid) continue;
        const arr = itemsByBillId.get(bid) || [];
        arr.push(item);
        itemsByBillId.set(bid, arr);
      }

      const allBills = (rawBills || []).map((row: any) =>
        normalizeMechanicBillRow(row, itemsByBillId.get(String(row.id)) || [])
      );
      const allExpenses = (rawExpenses || []).map(normalizeMechanicExpenseRow);

      // Filter financial transactions strictly by [periodStart, periodEnd]
      const periodBills = allBills.filter((b: any) => {
        const d = toIsoDateOnly(b.billedAt || b.createdAt);
        return d != null && d >= periodStart && d <= periodEnd;
      });
      const nonVoidPeriodBills = periodBills.filter((b: any) => b.paymentStatus !== 'void');

      const periodExpenses = allExpenses.filter((e: any) => {
        const d = toIsoDateOnly(e.expenseDate || e.createdAt);
        return d != null && d >= periodStart && d <= periodEnd;
      });

      const grossRevenue = roundMoney(nonVoidPeriodBills.reduce((sum: number, b: any) => sum + b.totalAmount, 0));
      const laborRevenue = roundMoney(nonVoidPeriodBills.reduce((sum: number, b: any) => sum + b.laborTotal, 0));
      const partsRevenue = roundMoney(nonVoidPeriodBills.reduce((sum: number, b: any) => sum + b.partsTotal, 0));
      const taxCollected = roundMoney(nonVoidPeriodBills.reduce((sum: number, b: any) => sum + b.taxAmount, 0));
      const discountsGiven = roundMoney(nonVoidPeriodBills.reduce((sum: number, b: any) => sum + b.discountAmount, 0));
      const cashCollected = roundMoney(
        nonVoidPeriodBills.reduce((sum: number, b: any) => {
          // Collected cash/card for a bill is capped at bill total (excludes change handed back)
          const collectedForBill = Math.min(b.totalAmount, b.amountReceived);
          return sum + Math.max(0, collectedForBill);
        }, 0)
      );
      const outstandingReceivables = roundMoney(
        nonVoidPeriodBills.reduce((sum: number, b: any) => sum + Math.max(0, b.balanceDue), 0)
      );

      const recordedExpenses = roundMoney(periodExpenses.reduce((sum: number, e: any) => sum + e.amount, 0));
      const expCatMap = new Map<string, { category: any; total: number; count: number }>();
      for (const exp of periodExpenses) {
        const cur = expCatMap.get(exp.category) || { category: exp.category, total: 0, count: 0 };
        cur.total = roundMoney(cur.total + exp.amount);
        cur.count += 1;
        expCatMap.set(exp.category, cur);
      }

      const financialSummary = {
        periodStart,
        periodEnd,
        currency,
        billCount: nonVoidPeriodBills.length,
        paidBillCount: nonVoidPeriodBills.filter((b: any) => b.paymentStatus === 'paid').length,
        partialOrUnpaidBillCount: nonVoidPeriodBills.filter((b: any) => b.paymentStatus === 'partial' || b.paymentStatus === 'unpaid').length,
        grossRevenue,
        laborRevenue,
        partsRevenue,
        taxCollected,
        discountsGiven,
        cashCollected,
        outstandingReceivables,
        expenseCount: periodExpenses.length,
        recordedExpenses,
        expensesByCategory: Array.from(expCatMap.values()).sort((a, b) => b.total - a.total),
        netProfit: roundMoney(grossRevenue - recordedExpenses),
        cashNetPosition: roundMoney(cashCollected - recordedExpenses)
      };

      const todayStr = new Date().toISOString().slice(0, 10);
      const periodJobs = jobs.filter((j: any) => {
        const d = toIsoDateOnly(j.scheduledDate || j.createdAt);
        return d != null && d >= periodStart && d <= periodEnd;
      });

      const periodBookingsCount = periodJobs.filter((j: any) => j.bookingType !== 'quote_request').length;
      const periodEnquiriesCount = periodJobs.filter((j: any) => j.bookingType === 'quote_request' || j.status === 'requested' || j.status === 'pending').length;
      const periodCompletedJobsCount = periodJobs.filter((j: any) => j.status === 'completed').length;

      const upcomingAppointmentsCount = jobs.filter((j: any) =>
        ['pending', 'requested', 'quoted', 'accepted', 'confirmed', 'scheduled', 'in_progress', 'awaiting_parts', 'ready_for_pickup'].includes(j.status) &&
        ((j.scheduledDate && String(j.scheduledDate).slice(0, 10) >= todayStr) || ['in_progress', 'awaiting_parts', 'ready_for_pickup'].includes(j.status))
      ).length;

      const activeListingsCount = services.filter((s: any) => !s.isArchived && s.isPublished !== false && s.isAvailable !== false).length;
      const pausedListingsCount = services.filter((s: any) => !s.isArchived && (s.isPublished === false || s.isAvailable === false)).length;
      const archivedListingsCount = services.filter((s: any) => Boolean(s.isArchived)).length;
      const lowStockPartsCount = parts.filter((p: any) => p.trackStock && p.isActive && p.stockQuantity <= p.lowStockThreshold).length;

      return res.json({
        success: true,
        provider: auth.provider,
        mechanicDetails,
        services,
        jobs,
        parts,
        bills: periodBills,
        expenses: periodExpenses,
        financialSummary,
        ...(Object.keys(sectionErrors).length > 0 ? { sectionErrors } : {}),
        metrics: {
          periodBookingsCount,
          periodEnquiriesCount,
          periodCompletedJobsCount,
          activeJobsCount: jobs.filter((j: any) => ['confirmed', 'scheduled', 'in_progress', 'awaiting_parts', 'ready_for_pickup'].includes(j.status)).length,
          upcomingAppointmentsCount,
          pendingCount: jobs.filter((j: any) => ['pending', 'requested', 'quoted'].includes(j.status)).length,
          confirmedCount: jobs.filter((j: any) => ['accepted', 'confirmed', 'scheduled'].includes(j.status)).length,
          inProgressCount: jobs.filter((j: any) => j.status === 'in_progress').length,
          awaitingPartsCount: jobs.filter((j: any) => j.status === 'awaiting_parts').length,
          readyForPickupCount: jobs.filter((j: any) => j.status === 'ready_for_pickup').length,
          completedCount: jobs.filter((j: any) => j.status === 'completed').length,
          cancelledCount: jobs.filter((j: any) => j.status === 'cancelled').length,
          activeListingsCount,
          pausedListingsCount,
          archivedListingsCount,
          lowStockPartsCount
        }
      });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'service_providers');
      return res.status(classified.status).json({
        success: false,
        code: classified.code,
        errorType: classified.errorType,
        error: classified.error
      });
    }
  });

  // -------------------------------------------------------------------------
  // PUT /api/mechanic/profile
  // -------------------------------------------------------------------------
  app.put('/api/mechanic/profile', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const body = req.body || {};
    const auth = await authorizeMechanicProvider(supabase, req, String(body.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    try {
      const providerId = String(auth.provider.id);
      const cleanCurrency = String(body.nativeCurrency || auth.provider.native_currency || 'LKR').toUpperCase().slice(0, 3);
      const acceptedVehicleTypes = Array.isArray(body.acceptedVehicleTypes)
        ? body.acceptedVehicleTypes.map((v: any) => String(v || '').trim()).filter((v: string) => VALID_VEHICLE_TYPES.has(v))
        : [];
      const paymentMethods = Array.isArray(body.paymentMethods)
        ? body.paymentMethods.map((m: any) => String(m || '').trim()).filter((m: string) => VALID_PAYMENT_METHODS.has(m))
        : ['cash', 'card', 'qr', 'bank_transfer'];

      const weeklySchedule = Array.isArray(body.weeklySchedule)
        ? body.weeklySchedule.map((slot: any) => ({
            day: String(slot?.day || ''),
            enabled: Boolean(slot?.enabled),
            startTime: String(slot?.startTime || '08:00'),
            endTime: String(slot?.endTime || '18:00')
          }))
        : DEFAULT_MECHANIC_WEEKLY_SCHEDULE;

      const workshopBays = Math.max(1, Math.min(100, Number(body.workshopBays ?? 1) || 1));
      const emergencySurcharge =
        body.emergencySurcharge != null && body.emergencySurcharge !== '' && Number.isFinite(Number(body.emergencySurcharge))
          ? Math.max(0, Number(body.emergencySurcharge))
          : null;
      const laborHourlyRate =
        body.laborHourlyRate != null && body.laborHourlyRate !== '' && Number.isFinite(Number(body.laborHourlyRate))
          ? Math.max(0, Number(body.laborHourlyRate))
          : null;
      const taxPercent =
        body.taxPercent != null && body.taxPercent !== '' && Number.isFinite(Number(body.taxPercent))
          ? Math.max(0, Math.min(100, Number(body.taxPercent)))
          : 0;
      const contactPref = ['phone', 'whatsapp', 'email', 'app_messages', 'phone_and_app'].includes(String(body.contactPreference || ''))
        ? String(body.contactPreference)
        : 'phone_and_app';

      const existingCd = auth.provider.category_details && typeof auth.provider.category_details === 'object'
        ? auth.provider.category_details
        : {};

      const updatedProvider = await saveProviderData(supabase, {
        ...auth.provider,
        business_name: body.businessName !== undefined ? String(body.businessName).trim() || auth.provider.business_name : auth.provider.business_name,
        description: body.description !== undefined ? String(body.description).trim() : auth.provider.description,
        phone: body.contactPhone !== undefined ? String(body.contactPhone).trim() : auth.provider.phone,
        whatsapp_number: body.whatsappNumber !== undefined ? String(body.whatsappNumber).trim() : auth.provider.whatsapp_number,
        address: body.physicalAddress !== undefined ? String(body.physicalAddress).trim() : auth.provider.address,
        city: body.city !== undefined ? String(body.city).trim() : auth.provider.city,
        latitude: body.latitude != null && Number.isFinite(Number(body.latitude)) ? Number(body.latitude) : auth.provider.latitude,
        longitude: body.longitude != null && Number.isFinite(Number(body.longitude)) ? Number(body.longitude) : auth.provider.longitude,
        service_radius_km: body.serviceRadiusKm != null && Number.isFinite(Number(body.serviceRadiusKm)) ? Number(body.serviceRadiusKm) : auth.provider.service_radius_km,
        operating_hours: body.workingHours !== undefined ? String(body.workingHours).trim() : auth.provider.operating_hours,
        native_currency: cleanCurrency,
        is_online: body.isOnline !== undefined ? Boolean(body.isOnline) : auth.provider.is_online,
        category_details: {
          ...existingCd,
          vehicleSpecialties: body.vehicleSpecialties !== undefined ? String(body.vehicleSpecialties).trim() : existingCd.vehicleSpecialties,
          workshopBays,
          mobileRoadsideAssistance: body.mobileRoadsideAssistance !== undefined ? Boolean(body.mobileRoadsideAssistance) : Boolean(existingCd.mobileRoadsideAssistance),
          diagnosticsSupported: body.diagnosticsSupported !== undefined ? Boolean(body.diagnosticsSupported) : Boolean(existingCd.diagnosticsSupported),
          towingAvailable: body.towingAvailable !== undefined ? Boolean(body.towingAvailable) : Boolean(existingCd.towingAvailable),
          emergencySurcharge,
          warrantyPolicy: body.warrantyPolicy !== undefined ? String(body.warrantyPolicy).trim() : existingCd.warrantyPolicy,
          acceptedVehicleTypes: acceptedVehicleTypes.length > 0 ? acceptedVehicleTypes : ['car', 'motorcycle', 'three_wheeler'],
          weeklySchedule
        }
      });

      const savedDetails = await saveProviderDomainDetails(supabase, providerId, 'mechanic', {
        vehicle_specialties: body.vehicleSpecialties !== undefined ? String(body.vehicleSpecialties).trim() : '',
        workshop_bays: workshopBays,
        mobile_roadside_assistance: Boolean(body.mobileRoadsideAssistance),
        diagnostics_supported: Boolean(body.diagnosticsSupported),
        towing_available: Boolean(body.towingAvailable),
        emergency_surcharge: emergencySurcharge,
        native_currency: cleanCurrency,
        labor_hourly_rate: laborHourlyRate,
        tax_percent: taxPercent,
        warranty_policy: body.warrantyPolicy !== undefined ? String(body.warrantyPolicy).trim() : '',
        accepted_vehicle_types: acceptedVehicleTypes.length > 0 ? acceptedVehicleTypes : ['car', 'motorcycle', 'three_wheeler'],
        payment_methods: paymentMethods.length > 0 ? paymentMethods : ['cash'],
        working_hours: body.workingHours !== undefined ? String(body.workingHours).trim() : '08:00 - 18:00',
        weekly_schedule: weeklySchedule,
        whatsapp_number: body.whatsappNumber !== undefined ? String(body.whatsappNumber).trim() : '',
        contact_preference: contactPref
      });

      return res.json({
        success: true,
        provider: updatedProvider,
        mechanicDetails: normalizeMechanicDetailsRow(savedDetails, providerId, updatedProvider)
      });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'provider_mechanic_details');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  // -------------------------------------------------------------------------
  // Service Offerings CRUD + Publish / Pause / Archive
  // -------------------------------------------------------------------------
  app.post('/api/mechanic/services', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const body = req.body || {};
    const auth = await authorizeMechanicProvider(supabase, req, String(body.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const imagekitFileId = String(body.imagekitFileId || '').trim();
    const cleanupUploadedAsset = async () => {
      if (imagekitFileId) await safeDeleteImageKitFile(getImageKitClient(), imagekitFileId);
    };

    const title = String(body.title || '').trim();
    if (!title) {
      await cleanupUploadedAsset();
      return res.status(400).json({ success: false, error: 'Service name is required.' });
    }

    const rawPriceType = String(body.priceType || body.pricing_type || 'fixed').toLowerCase();
    const priceType = rawPriceType === 'quote_required' ? 'quote' : rawPriceType;
    if (!['fixed', 'hourly', 'range', 'quote'].includes(priceType)) {
      await cleanupUploadedAsset();
      return res.status(400).json({ success: false, error: 'Pricing method must be fixed, hourly, range, or quote.' });
    }

    const numericPrice = priceType === 'quote' ? 0 : Number(body.basePrice ?? 0);
    if (priceType !== 'quote' && (!Number.isFinite(numericPrice) || numericPrice <= 0)) {
      await cleanupUploadedAsset();
      return res.status(400).json({ success: false, error: 'Enter a positive labor/service charge or select Quote Required.' });
    }

    const repairCategoryRaw = String(body.repairCategory || body.subcategory || 'general_maintenance').toLowerCase();
    const repairCategory = VALID_REPAIR_CATEGORIES.has(repairCategoryRaw) ? repairCategoryRaw : 'general_maintenance';

    const vehicleTypes = Array.isArray(body.vehicleTypes)
      ? body.vehicleTypes.map((v: any) => String(v || '').trim()).filter((v: string) => VALID_VEHICLE_TYPES.has(v))
      : [];

    const imageUrl = String(body.imageUrl || '').trim();
    if (imageUrl && imagekitFileId) {
      const ownsImg = await verifyImageKitFileOwnershipForProvider(
        getImageKitClient(),
        supabase,
        imagekitFileId,
        String(auth.provider.id),
        auth.userId,
        Boolean(auth.isMasterAdmin)
      );
      if (!ownsImg) {
        return res.status(403).json({ success: false, error: 'Uploaded image asset does not belong to your provider account.' });
      }
    }

    try {
      const publishFlag = body.isPublished !== false && body.isAvailable !== false;
      const durationMinutes =
        body.durationMinutes != null && body.durationMinutes !== '' && Number.isFinite(Number(body.durationMinutes))
          ? Math.max(5, Math.round(Number(body.durationMinutes)))
          : null;

      const saved = await saveServiceData(supabase, {
        id: crypto.randomUUID(),
        provider_id: String(auth.provider.id),
        category: 'mechanic',
        subcategory: repairCategory,
        title,
        description: body.description ? String(body.description).trim() : '',
        pricing_type: priceType,
        price_type: priceType,
        price: numericPrice,
        base_price: numericPrice,
        unit: priceType === 'hourly' ? 'hour' : (body.unit ? String(body.unit).trim() : null),
        currency: String(body.currency || auth.provider.native_currency || 'LKR').toUpperCase().slice(0, 3),
        duration_minutes: durationMinutes,
        estimated_duration_minutes: durationMinutes,
        estimated_duration_text: body.estimatedDurationText ? String(body.estimatedDurationText).trim() : (durationMinutes ? `${durationMinutes} mins` : null),
        pricing_notes: body.pricingNotes ? String(body.pricingNotes).trim() : null,
        instant_booking: Boolean(body.instantBooking && priceType !== 'quote'),
        emergency_service: Boolean(body.emergencyService),
        is_active: publishFlag,
        is_available: publishFlag,
        is_published: publishFlag,
        is_archived: false,
        image_url: imageUrl || null,
        image_urls: imageUrl ? [imageUrl] : [],
        imagekit_file_id: imageUrl ? (imagekitFileId || null) : null,
        imagekit_file_path: imageUrl ? (String(body.imagekitFilePath || '').trim() || null) : null,
        listing_kind: 'service'
      });

      const mechanicExtra = {
        vehicle_types: vehicleTypes,
        repair_category: repairCategory,
        parts_materials_note: body.partsMaterialsNote ? String(body.partsMaterialsNote).trim() : null,
        booking_requirements: body.bookingRequirements ? String(body.bookingRequirements).trim() : null,
        suitable_for: vehicleTypes.length > 0 ? vehicleTypes.join(', ') : null,
        preparation_notes: body.bookingRequirements ? String(body.bookingRequirements).trim() : null
      };

      await executeSchemaAwareMutation('service_listings', mechanicExtra, (payload) =>
        supabase.from('service_listings').update(payload).eq('id', saved.id)
      );

      return res.json({
        success: true,
        service: normalizeServiceRow({ ...saved, ...mechanicExtra }, auth.provider)
      });
    } catch (err: any) {
      await cleanupUploadedAsset();
      const classified = classifySupabaseError(err, 'service_listings');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  app.put('/api/mechanic/services/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const body = req.body || {};
    const auth = await authorizeMechanicProvider(supabase, req, String(body.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const serviceId = String(req.params.id || '').trim();
    const incomingFileId = body.imagekitFileId !== undefined ? String(body.imagekitFileId || '').trim() : undefined;

    try {
      const existingList = await getServicesData(supabase, { providerId: auth.provider.id }, { strict: true });
      const existing = existingList.find((s: any) => String(s.id) === serviceId);
      if (!existing) {
        if (incomingFileId) await safeDeleteImageKitFile(getImageKitClient(), incomingFileId);
        return res.status(404).json({ success: false, error: 'Mechanic service listing not found.' });
      }
      if (!auth.isMasterAdmin && String(existing.provider_id || '') !== String(auth.provider.id)) {
        if (incomingFileId) await safeDeleteImageKitFile(getImageKitClient(), incomingFileId);
        return res.status(403).json({ success: false, error: 'You do not own this service listing.' });
      }

      const title = body.title !== undefined ? String(body.title).trim() : existing.title;
      if (!title) {
        return res.status(400).json({ success: false, error: 'Service name cannot be empty.' });
      }

      const rawPriceType = body.priceType !== undefined
        ? String(body.priceType).toLowerCase()
        : String(existing.price_type || existing.pricing_type || 'fixed').toLowerCase();
      const priceType = rawPriceType === 'quote_required' ? 'quote' : rawPriceType;
      if (!['fixed', 'hourly', 'range', 'quote'].includes(priceType)) {
        return res.status(400).json({ success: false, error: 'Pricing method must be fixed, hourly, range, or quote.' });
      }

      const numericPrice = priceType === 'quote'
        ? 0
        : Number(body.basePrice !== undefined ? body.basePrice : (existing.base_price ?? existing.price ?? 0));
      if (priceType !== 'quote' && (!Number.isFinite(numericPrice) || numericPrice <= 0)) {
        return res.status(400).json({ success: false, error: 'Enter a positive labor/service charge or select Quote Required.' });
      }

      const oldFileId = String(existing.imagekit_file_id || '').trim();
      const nextImageUrl = body.imageUrl !== undefined ? String(body.imageUrl || '').trim() : String(existing.image_url || '').trim();
      const nextFileId = nextImageUrl
        ? (incomingFileId !== undefined ? (incomingFileId || null) : existing.imagekit_file_id || null)
        : null;

      if (nextFileId && nextFileId !== oldFileId) {
        const ownsImg = await verifyImageKitFileOwnershipForProvider(
          getImageKitClient(),
          supabase,
          nextFileId,
          String(auth.provider.id),
          auth.userId,
          Boolean(auth.isMasterAdmin)
        );
        if (!ownsImg) {
          return res.status(403).json({ success: false, error: 'Uploaded image asset does not belong to your provider account.' });
        }
      }

      const nextArchived = body.isArchived !== undefined ? Boolean(body.isArchived) : Boolean(existing.is_archived);
      const nextPublished = nextArchived
        ? false
        : (body.isPublished !== undefined
            ? Boolean(body.isPublished)
            : (body.isAvailable !== undefined ? Boolean(body.isAvailable) : existing.is_published !== false));

      const repairCategoryRaw = body.repairCategory !== undefined
        ? String(body.repairCategory).toLowerCase()
        : String(existing.repair_category || existing.subcategory || 'general_maintenance').toLowerCase();
      const repairCategory = VALID_REPAIR_CATEGORIES.has(repairCategoryRaw) ? repairCategoryRaw : 'general_maintenance';

      const vehicleTypes = body.vehicleTypes !== undefined
        ? (Array.isArray(body.vehicleTypes)
            ? body.vehicleTypes.map((v: any) => String(v || '').trim()).filter((v: string) => VALID_VEHICLE_TYPES.has(v))
            : [])
        : (Array.isArray(existing.vehicle_types) ? existing.vehicle_types : []);

      const durationMinutes = body.durationMinutes !== undefined
        ? (body.durationMinutes != null && body.durationMinutes !== '' && Number.isFinite(Number(body.durationMinutes))
            ? Math.max(5, Math.round(Number(body.durationMinutes)))
            : null)
        : (existing.estimated_duration_minutes ?? existing.duration_minutes ?? null);

      const saved = await saveServiceData(supabase, {
        ...existing,
        id: serviceId,
        provider_id: String(auth.provider.id),
        category: 'mechanic',
        subcategory: repairCategory,
        title,
        description: body.description !== undefined ? String(body.description).trim() : existing.description,
        pricing_type: priceType,
        price_type: priceType,
        price: numericPrice,
        base_price: numericPrice,
        unit: priceType === 'hourly' ? 'hour' : (body.unit !== undefined ? (body.unit ? String(body.unit).trim() : null) : existing.unit),
        currency: String(body.currency || existing.currency || auth.provider.native_currency || 'LKR').toUpperCase().slice(0, 3),
        duration_minutes: durationMinutes,
        estimated_duration_minutes: durationMinutes,
        estimated_duration_text: body.estimatedDurationText !== undefined
          ? (body.estimatedDurationText ? String(body.estimatedDurationText).trim() : null)
          : existing.estimated_duration_text,
        pricing_notes: body.pricingNotes !== undefined ? String(body.pricingNotes).trim() : existing.pricing_notes,
        instant_booking: priceType === 'quote' ? false : (body.instantBooking !== undefined ? Boolean(body.instantBooking) : Boolean(existing.instant_booking)),
        emergency_service: body.emergencyService !== undefined ? Boolean(body.emergencyService) : Boolean(existing.emergency_service),
        is_active: nextPublished,
        is_available: nextPublished,
        is_published: nextPublished,
        is_archived: nextArchived,
        image_url: nextImageUrl || null,
        image_urls: nextImageUrl ? [nextImageUrl] : [],
        imagekit_file_id: nextFileId,
        imagekit_file_path: nextImageUrl
          ? (body.imagekitFilePath !== undefined ? (String(body.imagekitFilePath || '').trim() || null) : existing.imagekit_file_path || null)
          : null,
        listing_kind: 'service'
      });

      const mechanicExtra = {
        vehicle_types: vehicleTypes,
        repair_category: repairCategory,
        parts_materials_note: body.partsMaterialsNote !== undefined
          ? (body.partsMaterialsNote ? String(body.partsMaterialsNote).trim() : null)
          : (existing.parts_materials_note ?? null),
        booking_requirements: body.bookingRequirements !== undefined
          ? (body.bookingRequirements ? String(body.bookingRequirements).trim() : null)
          : (existing.booking_requirements ?? existing.preparation_notes ?? null),
        suitable_for: vehicleTypes.length > 0 ? vehicleTypes.join(', ') : null,
        preparation_notes: body.bookingRequirements !== undefined
          ? (body.bookingRequirements ? String(body.bookingRequirements).trim() : null)
          : (existing.preparation_notes ?? null)
      };

      await executeSchemaAwareMutation('service_listings', mechanicExtra, (payload) =>
        supabase.from('service_listings').update(payload).eq('id', serviceId)
      );

      if (oldFileId && oldFileId !== String(nextFileId || '')) {
        await safeDeleteImageKitFile(getImageKitClient(), oldFileId);
      }

      return res.json({
        success: true,
        service: normalizeServiceRow({ ...saved, ...mechanicExtra }, auth.provider)
      });
    } catch (err: any) {
      if (incomingFileId) await safeDeleteImageKitFile(getImageKitClient(), incomingFileId);
      const classified = classifySupabaseError(err, 'service_listings');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  app.patch('/api/mechanic/services/:id/status', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const body = req.body || {};
    const auth = await authorizeMechanicProvider(supabase, req, String(body.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const nextState = String(body.listingStatus ?? body.status ?? '').toLowerCase();
    if (!['published', 'paused', 'archived'].includes(nextState)) {
      return res.status(400).json({ success: false, error: 'Status must be published, paused, or archived.' });
    }

    try {
      const serviceId = String(req.params.id || '').trim();
      const existingList = await getServicesData(supabase, { providerId: auth.provider.id }, { strict: true });
      const existing = existingList.find((s: any) => String(s.id) === serviceId);
      if (!existing) return res.status(404).json({ success: false, error: 'Service listing not found.' });
      if (!auth.isMasterAdmin && String(existing.provider_id || '') !== String(auth.provider.id)) {
        return res.status(403).json({ success: false, error: 'You do not own this service listing.' });
      }

      const isPublished = nextState === 'published';
      const isArchived = nextState === 'archived';
      const saved = await saveServiceData(supabase, {
        ...existing,
        id: serviceId,
        provider_id: String(auth.provider.id),
        is_active: isPublished,
        is_available: isPublished,
        is_published: isPublished,
        is_archived: isArchived,
        publication_status: nextState === 'published' ? 'published' : nextState === 'archived' ? 'archived' : 'draft'
      });

      return res.json({ success: true, service: normalizeServiceRow(saved, auth.provider) });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'service_listings');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  app.delete('/api/mechanic/services/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const auth = await authorizeMechanicProvider(supabase, req, String(req.query.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    try {
      const serviceId = String(req.params.id || '').trim();
      const existingList = await getServicesData(supabase, { providerId: auth.provider.id }, { strict: true });
      const existing = existingList.find((s: any) => String(s.id) === serviceId);
      if (!existing) return res.status(404).json({ success: false, error: 'Service listing not found.' });
      if (!auth.isMasterAdmin && String(existing.provider_id || '') !== String(auth.provider.id)) {
        return res.status(403).json({ success: false, error: 'You do not own this service listing.' });
      }

      const { error: delErr } = await supabase.from('service_listings').delete().eq('id', serviceId);
      if (delErr) {
        const classified = classifySupabaseError(delErr, 'service_listings');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
      if (existing.imagekit_file_id) {
        await safeDeleteImageKitFile(getImageKitClient(), existing.imagekit_file_id);
      }
      return res.json({ success: true, deleted: true });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'service_listings');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  // -------------------------------------------------------------------------
  // PATCH /api/mechanic/jobs/:id (Update booking/job status, notes & vehicle info)
  // -------------------------------------------------------------------------
  app.patch('/api/mechanic/jobs/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const body = req.body || {};
    const auth = await authorizeMechanicProvider(supabase, req, String(body.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const jobId = String(req.params.id || '').trim();
    if (!jobId) {
      return res.status(400).json({ success: false, error: 'Booking/job ID is required.' });
    }

    try {
      const bookings = await getBookingsData(supabase, { providerId: auth.provider.id }, { strict: true });
      const target = bookings.find((b: any) => String(b.id) === jobId);
      if (!target) {
        return res.status(404).json({ success: false, error: 'Repair job or booking not found.' });
      }
      if (!auth.isMasterAdmin && String(target.provider_id || '') !== String(auth.provider.id)) {
        return res.status(403).json({ success: false, error: 'You do not own this booking record.' });
      }

      const nextStatus = body.status !== undefined ? String(body.status).toLowerCase() : String(target.status || 'pending');
      if (!VALID_JOB_STATUSES.has(nextStatus)) {
        return res.status(400).json({ success: false, error: 'Unsupported job status.' });
      }

      const existingCd = target.category_details && typeof target.category_details === 'object' ? target.category_details : {};
      const nextCd = {
        ...existingCd,
        ...(body.diagnosticNotes !== undefined ? { diagnosticNotes: body.diagnosticNotes ? String(body.diagnosticNotes).trim() : null } : {}),
        ...(body.vehicleMake !== undefined ? { vehicleMake: body.vehicleMake ? String(body.vehicleMake).trim() : null } : {}),
        ...(body.vehicleModel !== undefined ? { vehicleModel: body.vehicleModel ? String(body.vehicleModel).trim() : null } : {}),
        ...(body.vehiclePlate !== undefined ? { vehiclePlate: body.vehiclePlate ? String(body.vehiclePlate).trim() : null } : {})
      };

      const saved = await saveBookingData(supabase, {
        ...target,
        id: target.id,
        provider_id: String(auth.provider.id),
        status: nextStatus,
        provider_notes: body.providerNotes !== undefined ? String(body.providerNotes).trim() : target.provider_notes,
        diagnostic_notes: body.diagnosticNotes !== undefined ? String(body.diagnosticNotes).trim() : target.diagnostic_notes,
        scheduled_date: body.scheduledDate !== undefined ? (body.scheduledDate || null) : target.scheduled_date,
        scheduled_time: body.scheduledTime !== undefined ? (body.scheduledTime || null) : target.scheduled_time,
        estimated_completion: body.estimatedCompletion !== undefined ? (body.estimatedCompletion || null) : target.estimated_completion,
        vehicle_make: body.vehicleMake !== undefined ? (body.vehicleMake ? String(body.vehicleMake).trim() : null) : target.vehicle_make,
        vehicle_model: body.vehicleModel !== undefined ? (body.vehicleModel ? String(body.vehicleModel).trim() : null) : target.vehicle_model,
        vehicle_year: body.vehicleYear !== undefined ? (body.vehicleYear ? String(body.vehicleYear).trim() : null) : target.vehicle_year,
        vehicle_plate: body.vehiclePlate !== undefined ? (body.vehiclePlate ? String(body.vehiclePlate).trim() : null) : target.vehicle_plate,
        odometer_km: body.odometerKm !== undefined
          ? (body.odometerKm != null && body.odometerKm !== '' && Number.isFinite(Number(body.odometerKm)) ? Math.max(0, Math.round(Number(body.odometerKm))) : null)
          : target.odometer_km,
        category_details: nextCd,
        updated_at: new Date().toISOString()
      });

      const services = await getServicesData(supabase, { providerId: auth.provider.id }, { strict: false });
      const svcMap = new Map<string, any>(services.map((s: any) => [String(s.id), normalizeServiceRow(s, auth.provider)]));
      return res.json({
        success: true,
        job: normalizeMechanicJobRow(saved, String(auth.provider.id), svcMap, String(auth.provider.native_currency || 'LKR'))
      });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'service_bookings');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  // -------------------------------------------------------------------------
  // Parts & Consumables Inventory CRUD
  // -------------------------------------------------------------------------
  app.post('/api/mechanic/parts', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const body = req.body || {};
    const auth = await authorizeMechanicProvider(supabase, req, String(body.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ success: false, error: 'Part name is required.' });

    const unitCost = Number(body.unitCost ?? 0);
    const sellingPrice = Number(body.sellingPrice ?? 0);
    if (!Number.isFinite(unitCost) || unitCost < 0 || !Number.isFinite(sellingPrice) || sellingPrice < 0) {
      return res.status(400).json({ success: false, error: 'Unit cost and selling price must be non-negative numbers.' });
    }

    const trackStock = Boolean(body.trackStock);
    const stockQuantity = trackStock ? Math.max(0, Math.round(Number(body.stockQuantity ?? 0) || 0)) : Math.max(0, Math.round(Number(body.stockQuantity ?? 0) || 0));
    const lowStockThreshold = Math.max(0, Math.round(Number(body.lowStockThreshold ?? 3) || 0));

    try {
      const now = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(),
        provider_id: String(auth.provider.id),
        sku: body.sku ? String(body.sku).trim() : null,
        name,
        category: body.category ? String(body.category).trim() : 'general_parts',
        brand: body.brand ? String(body.brand).trim() : null,
        unit: body.unit ? String(body.unit).trim() : 'piece',
        unit_cost: roundMoney(unitCost),
        selling_price: roundMoney(sellingPrice),
        currency: String(body.currency || auth.provider.native_currency || 'LKR').toUpperCase().slice(0, 3),
        track_stock: trackStock,
        stock_quantity: stockQuantity,
        low_stock_threshold: lowStockThreshold,
        is_active: body.isActive !== false,
        is_archived: false,
        notes: body.notes ? String(body.notes).trim() : null,
        created_at: now,
        updated_at: now
      };

      const { data, error } = await executeSchemaAwareMutation('mechanic_parts', row, (payload) =>
        supabase.from('mechanic_parts').insert(payload).select().single()
      );
      if (error) {
        const classified = classifySupabaseError(error, 'mechanic_parts');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
      return res.json({ success: true, part: normalizeMechanicPartRow(data || row) });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'mechanic_parts');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  app.put('/api/mechanic/parts/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const body = req.body || {};
    const auth = await authorizeMechanicProvider(supabase, req, String(body.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const partId = String(req.params.id || '').trim();
    if (!isUuidString(partId)) {
      return res.status(400).json({ success: false, error: 'Invalid part ID.' });
    }

    try {
      const { data: existing, error: findErr } = await supabase
        .from('mechanic_parts')
        .select('*')
        .eq('id', partId)
        .maybeSingle();

      if (findErr) {
        const classified = classifySupabaseError(findErr, 'mechanic_parts');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
      if (!existing || existing.is_archived) {
        return res.status(404).json({ success: false, error: 'Part record not found.' });
      }
      if (!auth.isMasterAdmin && String(existing.provider_id) !== String(auth.provider.id)) {
        return res.status(403).json({ success: false, error: 'You do not own this part record.' });
      }

      const name = body.name !== undefined ? String(body.name).trim() : existing.name;
      if (!name) return res.status(400).json({ success: false, error: 'Part name cannot be empty.' });

      const unitCost = body.unitCost !== undefined ? Number(body.unitCost) : Number(existing.unit_cost ?? 0);
      const sellingPrice = body.sellingPrice !== undefined ? Number(body.sellingPrice) : Number(existing.selling_price ?? 0);
      if (!Number.isFinite(unitCost) || unitCost < 0 || !Number.isFinite(sellingPrice) || sellingPrice < 0) {
        return res.status(400).json({ success: false, error: 'Unit cost and selling price must be non-negative.' });
      }

      const trackStock = body.trackStock !== undefined ? Boolean(body.trackStock) : Boolean(existing.track_stock);
      const stockQuantity = body.stockQuantity !== undefined
        ? Math.max(0, Math.round(Number(body.stockQuantity) || 0))
        : Number(existing.stock_quantity ?? 0);
      const lowStockThreshold = body.lowStockThreshold !== undefined
        ? Math.max(0, Math.round(Number(body.lowStockThreshold) || 0))
        : Number(existing.low_stock_threshold ?? 3);

      const patch = {
        sku: body.sku !== undefined ? (body.sku ? String(body.sku).trim() : null) : existing.sku,
        name,
        category: body.category !== undefined ? String(body.category).trim() : existing.category,
        brand: body.brand !== undefined ? (body.brand ? String(body.brand).trim() : null) : existing.brand,
        unit: body.unit !== undefined ? String(body.unit).trim() || 'piece' : existing.unit,
        unit_cost: roundMoney(unitCost),
        selling_price: roundMoney(sellingPrice),
        track_stock: trackStock,
        stock_quantity: stockQuantity,
        low_stock_threshold: lowStockThreshold,
        is_active: body.isActive !== undefined ? Boolean(body.isActive) : existing.is_active !== false,
        notes: body.notes !== undefined ? (body.notes ? String(body.notes).trim() : null) : existing.notes,
        updated_at: new Date().toISOString()
      };

      const { data: updated, error: updErr } = await executeSchemaAwareMutation('mechanic_parts', patch, (payload) =>
        supabase.from('mechanic_parts').update(payload).eq('id', partId).eq('provider_id', String(auth.provider.id)).select().single()
      );
      if (updErr) {
        const classified = classifySupabaseError(updErr, 'mechanic_parts');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }

      return res.json({ success: true, part: normalizeMechanicPartRow(updated || { ...existing, ...patch }) });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'mechanic_parts');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  app.delete('/api/mechanic/parts/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const auth = await authorizeMechanicProvider(supabase, req, String(req.query.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const partId = String(req.params.id || '').trim();
    if (!isUuidString(partId)) {
      return res.status(400).json({ success: false, error: 'Invalid part ID.' });
    }

    try {
      const { data: existing, error: findErr } = await supabase
        .from('mechanic_parts')
        .select('id, provider_id')
        .eq('id', partId)
        .maybeSingle();

      if (findErr) {
        const classified = classifySupabaseError(findErr, 'mechanic_parts');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
      if (!existing) return res.status(404).json({ success: false, error: 'Part not found.' });
      if (!auth.isMasterAdmin && String(existing.provider_id) !== String(auth.provider.id)) {
        return res.status(403).json({ success: false, error: 'You do not own this part record.' });
      }

      // Soft archive so historical repair bills referencing part_id keep intact references
      const { error: archErr } = await supabase
        .from('mechanic_parts')
        .update({ is_archived: true, is_active: false, updated_at: new Date().toISOString() })
        .eq('id', partId)
        .eq('provider_id', String(auth.provider.id));

      if (archErr) {
        const classified = classifySupabaseError(archErr, 'mechanic_parts');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
      return res.json({ success: true, archived: true });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'mechanic_parts');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  // -------------------------------------------------------------------------
  // Mechanic Repair POS & Billing (Atomic, Idempotent, Stock-Safe)
  // -------------------------------------------------------------------------
  app.post('/api/mechanic/bills', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const body = req.body || {};
    const auth = await authorizeMechanicProvider(supabase, req, String(body.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const providerId = String(auth.provider.id);
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      return res.status(400).json({
        success: false,
        errorType: 'validation_or_constraint',
        error: 'Repair bill must include at least one labor service or part line item.'
      });
    }

    const paymentMethod = String(body.paymentMethod || 'cash').toLowerCase();
    if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
      return res.status(400).json({
        success: false,
        errorType: 'validation_or_constraint',
        error: 'Unsupported payment method. Use cash, card, qr, bank_transfer, or split.'
      });
    }

    const cleanIdempotencyKey = String(body.idempotencyKey || '').trim() || null;

    try {
      // 1. Idempotency replay protection BEFORE reading/deducting stock
      if (cleanIdempotencyKey) {
        const { data: dupBill, error: dupErr } = await supabase
          .from('mechanic_repair_bills')
          .select('*')
          .eq('provider_id', providerId)
          .eq('idempotency_key', cleanIdempotencyKey)
          .maybeSingle();

        if (dupErr && !isUuidString('00000000-0000-0000-0000-000000000000')) {
          // unreachable
        }
        if (dupErr) {
          const classified = classifySupabaseError(dupErr, 'mechanic_repair_bills');
          return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
        }
        if (dupBill) {
          const { data: dupItems } = await supabase
            .from('mechanic_repair_bill_items')
            .select('*')
            .eq('bill_id', dupBill.id);
          return res.json({
            success: true,
            duplicate: true,
            inventoryUpdated: false,
            bill: normalizeMechanicBillRow(dupBill, dupItems || [])
          });
        }
      }

      // 2. Validate & resolve catalog parts and service listings
      const partIds = Array.from(
        new Set(
          rawItems
            .map((it: any) => String(it?.partId || '').trim())
            .filter((id: string) => Boolean(id))
        )
      );

      for (const pid of partIds) {
        if (!isUuidString(pid)) {
          return res.status(400).json({ success: false, error: 'Invalid catalog part identifier in bill items.' });
        }
      }

      const partMap = new Map<string, any>();
      if (partIds.length > 0) {
        const { data: partRows, error: partErr } = await supabase
          .from('mechanic_parts')
          .select('*')
          .in('id', partIds);

        if (partErr) {
          const classified = classifySupabaseError(partErr, 'mechanic_parts');
          return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
        }
        for (const p of partRows || []) {
          partMap.set(String(p.id), p);
        }
      }

      const serviceIds = Array.from(
        new Set(
          rawItems
            .map((it: any) => String(it?.serviceListingId || '').trim())
            .filter(Boolean)
        )
      );
      const serviceMap = new Map<string, any>();
      if (serviceIds.length > 0) {
        const providerServices = await getServicesData(supabase, { providerId }, { strict: true });
        for (const s of providerServices || []) {
          serviceMap.set(String(s.id), s);
        }
      }

      // Track cumulative stock requirements per tracked partId
      const requiredStockByPartId = new Map<string, number>();
      const preparedItems: Array<{
        lineType: 'labor' | 'part';
        serviceListingId: string | null;
        partId: string | null;
        description: string;
        quantity: number;
        unitPrice: number;
        unitCostSnapshot: number | null;
        lineTotal: number;
      }> = [];

      for (const raw of rawItems) {
        const lineType: 'labor' | 'part' = raw?.lineType === 'part' ? 'part' : 'labor';
        const description = String(raw?.description || '').trim();
        const quantity = Number(raw?.quantity ?? 1);

        if (!description) {
          return res.status(400).json({ success: false, error: 'Every repair bill line item requires a description.' });
        }
        if (!Number.isFinite(quantity) || quantity <= 0) {
          return res.status(400).json({ success: false, error: `Invalid quantity for "${description}".` });
        }

        const partId = raw?.partId ? String(raw.partId).trim() : null;
        const serviceListingId = raw?.serviceListingId ? String(raw.serviceListingId).trim() : null;
        let unitCostSnapshot: number | null = null;
        let authoritativeUnitPrice: number;

        if (partId) {
          const catalogPart = partMap.get(partId);
          if (!catalogPart || catalogPart.is_archived) {
            return res.status(404).json({ success: false, error: `Part "${description}" no longer exists in your catalog.` });
          }
          if (String(catalogPart.provider_id) !== providerId) {
            return res.status(403).json({ success: false, error: 'Access denied: Bills can only reference parts from your own workshop.' });
          }
          if (catalogPart.track_stock) {
            const nextReq = (requiredStockByPartId.get(partId) || 0) + quantity;
            if (Math.floor(quantity) !== quantity) {
              return res.status(400).json({ success: false, error: `Tracked stock part "${catalogPart.name}" requires whole-number quantities.` });
            }
            requiredStockByPartId.set(partId, nextReq);
          }
          const catalogPrice = Number(catalogPart.selling_price ?? 0);
          const submittedPrice = raw?.unitPrice != null && raw?.unitPrice !== '' ? Number(raw.unitPrice) : catalogPrice;
          authoritativeUnitPrice = Number.isFinite(submittedPrice) && submittedPrice >= 0 ? roundMoney(submittedPrice) : roundMoney(catalogPrice);
          unitCostSnapshot = catalogPart.unit_cost != null ? roundMoney(Number(catalogPart.unit_cost)) : null;
        } else if (serviceListingId) {
          const svcRow = serviceMap.get(serviceListingId);
          if (!svcRow) {
            return res.status(404).json({ success: false, error: `Service "${description}" was not found for your workshop.` });
          }
          if (String(svcRow.provider_id) !== providerId) {
            return res.status(403).json({ success: false, error: 'Access denied: Bills can only reference your own workshop services.' });
          }
          const listedPrice = Number(svcRow.price ?? svcRow.base_price ?? 0);
          const rawPrice = raw?.unitPrice != null && raw?.unitPrice !== '' ? Number(raw.unitPrice) : listedPrice;
          if (!Number.isFinite(rawPrice) || rawPrice < 0) {
            return res.status(400).json({ success: false, error: `Invalid unit price for "${description}".` });
          }
          authoritativeUnitPrice = roundMoney(rawPrice);
        } else {
          const rawPrice = Number(raw?.unitPrice ?? 0);
          if (!Number.isFinite(rawPrice) || rawPrice < 0) {
            return res.status(400).json({ success: false, error: `Invalid unit price for "${description}".` });
          }
          authoritativeUnitPrice = roundMoney(rawPrice);
        }

        const lineTotal = roundMoney(authoritativeUnitPrice * quantity);
        preparedItems.push({
          lineType,
          serviceListingId,
          partId,
          description,
          quantity: roundMoney(quantity),
          unitPrice: authoritativeUnitPrice,
          unitCostSnapshot,
          lineTotal
        });
      }

      // Check tracked stock availability BEFORE writing anything
      for (const [pid, reqQty] of requiredStockByPartId.entries()) {
        const part = partMap.get(pid);
        const available = Number(part?.stock_quantity ?? 0);
        if (available < reqQty) {
          return res.status(409).json({
            success: false,
            errorType: 'validation_or_constraint',
            error: `Insufficient stock for "${part?.name || 'Part'}". Requested ${reqQty}, available ${available}.`
          });
        }
      }

      // Verify booking ownership if bookingId is linked
      let verifiedBooking: any = null;
      const requestedBookingId = body.bookingId ? String(body.bookingId).trim() : null;
      if (requestedBookingId) {
        const bookings = await getBookingsData(supabase, { providerId }, { strict: true });
        verifiedBooking = bookings.find((b: any) => String(b.id) === requestedBookingId) || null;
        if (!verifiedBooking) {
          return res.status(404).json({ success: false, error: 'Linked repair booking was not found for your workshop.' });
        }
      }

      // 3. Authoritative Server-Side Financial Math
      const domainRow = await readProviderDomainDetails(supabase, providerId, 'mechanic');
      const mechDetails = normalizeMechanicDetailsRow(domainRow, providerId, auth.provider);
      const currency = String(body.currency || mechDetails.nativeCurrency || 'LKR').toUpperCase().slice(0, 3);

      const laborTotal = roundMoney(
        preparedItems.filter((i) => i.lineType === 'labor').reduce((sum, i) => sum + i.lineTotal, 0)
      );
      const partsTotal = roundMoney(
        preparedItems.filter((i) => i.lineType === 'part').reduce((sum, i) => sum + i.lineTotal, 0)
      );
      const subtotal = roundMoney(laborTotal + partsTotal);

      const discountType: 'fixed' | 'percent' = body.discountType === 'percent' ? 'percent' : 'fixed';
      const rawDiscountVal = Math.max(0, Number(body.discountValue ?? 0) || 0);
      const discountAmount = discountType === 'percent'
        ? roundMoney((subtotal * Math.min(100, rawDiscountVal)) / 100)
        : roundMoney(Math.min(subtotal, rawDiscountVal));

      const taxableBase = Math.max(0, roundMoney(subtotal - discountAmount));
      const taxPercent = body.taxPercent != null && Number.isFinite(Number(body.taxPercent))
        ? Math.max(0, Math.min(100, Number(body.taxPercent)))
        : mechDetails.taxPercent;
      const taxAmount = roundMoney((taxableBase * taxPercent) / 100);
      const totalAmount = roundMoney(taxableBase + taxAmount);

      const rawReceived = body.amountReceived != null && body.amountReceived !== '' && Number.isFinite(Number(body.amountReceived))
        ? Math.max(0, roundMoney(Number(body.amountReceived)))
        : totalAmount;

      const changeDue = rawReceived > totalAmount ? roundMoney(rawReceived - totalAmount) : 0;
      const balanceDue = rawReceived < totalAmount ? roundMoney(totalAmount - rawReceived) : 0;
      const paymentStatus: 'paid' | 'partial' | 'unpaid' =
        balanceDue <= 0 ? 'paid' : (rawReceived > 0 ? 'partial' : 'unpaid');

      const now = new Date().toISOString();
      const billId = crypto.randomUUID();
      const billNumber = `MR-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${billId.slice(0, 5).toUpperCase()}`;

      const billRow = {
        id: billId,
        provider_id: providerId,
        bill_number: billNumber,
        booking_id: verifiedBooking ? String(verifiedBooking.id) : null,
        customer_name: String(body.customerName || verifiedBooking?.customer_name || 'Walk-in Customer').trim() || 'Walk-in Customer',
        customer_phone: body.customerPhone ? String(body.customerPhone).trim() : (verifiedBooking?.customer_phone || null),
        customer_email: body.customerEmail ? String(body.customerEmail).trim() : (verifiedBooking?.customer_email || null),
        customer_consent: Boolean(body.customerConsent),
        vehicle_type: body.vehicleType ? String(body.vehicleType).trim() : null,
        vehicle_make: body.vehicleMake ? String(body.vehicleMake).trim() : (verifiedBooking?.vehicle_make || null),
        vehicle_model: body.vehicleModel ? String(body.vehicleModel).trim() : (verifiedBooking?.vehicle_model || null),
        vehicle_year: body.vehicleYear ? String(body.vehicleYear).trim() : (verifiedBooking?.vehicle_year || null),
        vehicle_plate: body.vehiclePlate ? String(body.vehiclePlate).trim() : (verifiedBooking?.vehicle_plate || null),
        odometer_km: body.odometerKm != null && body.odometerKm !== '' && Number.isFinite(Number(body.odometerKm))
          ? Math.max(0, Math.round(Number(body.odometerKm)))
          : null,
        labor_total: laborTotal,
        parts_total: partsTotal,
        subtotal,
        discount_type: discountType,
        discount_value: roundMoney(rawDiscountVal),
        discount_amount: discountAmount,
        tax_percent: roundMoney(taxPercent),
        tax_amount: taxAmount,
        total_amount: totalAmount,
        amount_received: rawReceived,
        change_due: changeDue,
        balance_due: balanceDue,
        currency,
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        idempotency_key: cleanIdempotencyKey,
        notes: body.notes ? String(body.notes).trim() : null,
        cashier_user_id: auth.userId || null,
        billed_at: now,
        created_at: now,
        updated_at: now
      };

      const { data: insertedBill, error: billErr } = await executeSchemaAwareMutation(
        'mechanic_repair_bills',
        billRow,
        (payload) => supabase.from('mechanic_repair_bills').insert(payload).select().single()
      );

      if (billErr) {
        // Handle race-condition idempotency conflict cleanly
        if (cleanIdempotencyKey && String(billErr.code || '') === '23505') {
          const { data: dupBill } = await supabase
            .from('mechanic_repair_bills')
            .select('*')
            .eq('provider_id', providerId)
            .eq('idempotency_key', cleanIdempotencyKey)
            .maybeSingle();
          if (dupBill) {
            const { data: dupItems } = await supabase
              .from('mechanic_repair_bill_items')
              .select('*')
              .eq('bill_id', dupBill.id);
            return res.json({
              success: true,
              duplicate: true,
              inventoryUpdated: false,
              bill: normalizeMechanicBillRow(dupBill, dupItems || [])
            });
          }
        }
        const classified = classifySupabaseError(billErr, 'mechanic_repair_bills');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }

      // 4. Decrement tracked parts atomically with rollback if concurrency conflict or item insert fails
      const decrementedRollbackList: Array<{ partId: string; prevQty: number; nextQty: number }> = [];
      let stockUpdated = false;

      try {
        for (const [pid, reqQty] of requiredStockByPartId.entries()) {
          const part = partMap.get(pid);
          const prevQty = Number(part.stock_quantity ?? 0);
          const nextQty = Math.max(0, prevQty - reqQty);

          const { data: updatedPart, error: stockErr } = await supabase
            .from('mechanic_parts')
            .update({ stock_quantity: nextQty, updated_at: new Date().toISOString() })
            .eq('id', pid)
            .eq('provider_id', providerId)
            .eq('stock_quantity', prevQty)
            .select('id, stock_quantity')
            .maybeSingle();

          if (stockErr || !updatedPart) {
            throw Object.assign(new Error(`Stock level changed for "${part.name}". Please review inventory and retry.`), {
              isStockConflict: true
            });
          }
          decrementedRollbackList.push({ partId: pid, prevQty, nextQty });
          stockUpdated = true;
        }

        const itemRows = preparedItems.map((it) => ({
          id: crypto.randomUUID(),
          bill_id: billId,
          provider_id: providerId,
          line_type: it.lineType,
          service_listing_id: it.serviceListingId,
          part_id: it.partId,
          description: it.description,
          quantity: it.quantity,
          unit_price: it.unitPrice,
          unit_cost_snapshot: it.unitCostSnapshot,
          line_total: it.lineTotal,
          stock_decremented: Boolean(it.partId && requiredStockByPartId.has(it.partId)),
          created_at: now
        }));

        const { data: insertedItems, error: itemsErr } = await supabase
          .from('mechanic_repair_bill_items')
          .insert(itemRows)
          .select();

        if (itemsErr) {
          throw itemsErr;
        }

        // Link bill back to booking if requested
        if (verifiedBooking) {
          try {
            const nextCd = {
              ...(verifiedBooking.category_details && typeof verifiedBooking.category_details === 'object' ? verifiedBooking.category_details : {}),
              linkedBillId: billId
            };
            await saveBookingData(supabase, {
              ...verifiedBooking,
              id: verifiedBooking.id,
              provider_id: providerId,
              linked_bill_id: billId,
              total_amount: totalAmount,
              ...(body.markBookingCompleted ? { status: 'completed' } : {}),
              category_details: nextCd,
              updated_at: new Date().toISOString()
            });
          } catch (_linkErr) {}
        }

        return res.json({
          success: true,
          inventoryUpdated: stockUpdated,
          bill: normalizeMechanicBillRow(insertedBill || billRow, insertedItems || itemRows)
        });
      } catch (innerErr: any) {
        // Roll back decremented stock and bill header cleanly
        for (const rb of decrementedRollbackList) {
          try {
            await supabase
              .from('mechanic_parts')
              .update({ stock_quantity: rb.prevQty, updated_at: new Date().toISOString() })
              .eq('id', rb.partId)
              .eq('provider_id', providerId);
          } catch (_e) {}
        }
        try {
          await supabase.from('mechanic_repair_bills').delete().eq('id', billId).eq('provider_id', providerId);
        } catch (_e) {}

        if (innerErr?.isStockConflict) {
          return res.status(409).json({
            success: false,
            errorType: 'validation_or_constraint',
            error: innerErr.message
          });
        }
        const classified = classifySupabaseError(innerErr, 'mechanic_repair_bill_items');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'mechanic_repair_bills');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  // Record follow-up payment on partial/unpaid bill
  app.patch('/api/mechanic/bills/:id/payment', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const body = req.body || {};
    const auth = await authorizeMechanicProvider(supabase, req, String(body.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const billId = String(req.params.id || '').trim();
    if (!isUuidString(billId)) {
      return res.status(400).json({ success: false, error: 'Invalid bill ID.' });
    }

    const paymentAdd = Number(body.additionalPayment ?? 0);
    if (!Number.isFinite(paymentAdd) || paymentAdd <= 0) {
      return res.status(400).json({ success: false, error: 'Enter a positive payment amount.' });
    }

    try {
      const providerId = String(auth.provider.id);
      const { data: bill, error: findErr } = await supabase
        .from('mechanic_repair_bills')
        .select('*')
        .eq('id', billId)
        .maybeSingle();

      if (findErr) {
        const classified = classifySupabaseError(findErr, 'mechanic_repair_bills');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
      if (!bill) return res.status(404).json({ success: false, error: 'Repair bill not found.' });
      if (!auth.isMasterAdmin && String(bill.provider_id) !== providerId) {
        return res.status(403).json({ success: false, error: 'You do not own this repair bill.' });
      }
      if (bill.payment_status === 'void') {
        return res.status(400).json({ success: false, error: 'Cannot record payment on a voided bill.' });
      }

      const totalAmount = roundMoney(Number(bill.total_amount ?? 0));
      const newReceived = roundMoney(Number(bill.amount_received ?? 0) + paymentAdd);
      const newChange = newReceived > totalAmount ? roundMoney(newReceived - totalAmount) : 0;
      const newBalance = newReceived < totalAmount ? roundMoney(totalAmount - newReceived) : 0;
      const newStatus: 'paid' | 'partial' = newBalance <= 0 ? 'paid' : 'partial';

      const { data: updated, error: updErr } = await supabase
        .from('mechanic_repair_bills')
        .update({
          amount_received: newReceived,
          change_due: newChange,
          balance_due: newBalance,
          payment_status: newStatus,
          updated_at: new Date().toISOString()
        })
        .eq('id', billId)
        .eq('provider_id', providerId)
        .select()
        .single();

      if (updErr) {
        const classified = classifySupabaseError(updErr, 'mechanic_repair_bills');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }

      const { data: items } = await supabase.from('mechanic_repair_bill_items').select('*').eq('bill_id', billId);
      return res.json({ success: true, bill: normalizeMechanicBillRow(updated, items || []) });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'mechanic_repair_bills');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  // -------------------------------------------------------------------------
  // Mechanic Expenses & Genuine Business Cost Ledger
  // -------------------------------------------------------------------------
  app.post('/api/mechanic/expenses', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const body = req.body || {};
    const auth = await authorizeMechanicProvider(supabase, req, String(body.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const description = String(body.description || '').trim();
    if (!description) return res.status(400).json({ success: false, error: 'Expense description is required.' });

    const amount = Number(body.amount ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, error: 'Expense amount must be greater than zero.' });
    }

    const categoryRaw = String(body.category || 'parts_purchase').toLowerCase();
    const category = VALID_EXPENSE_CATEGORIES.has(categoryRaw) ? categoryRaw : 'other';
    const expenseDate = DATE_REGEX.test(String(body.expenseDate || '').trim())
      ? String(body.expenseDate).trim()
      : new Date().toISOString().slice(0, 10);

    try {
      const now = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(),
        provider_id: String(auth.provider.id),
        expense_date: expenseDate,
        category,
        vendor_name: body.vendorName ? String(body.vendorName).trim() : null,
        description,
        reference_no: body.referenceNo ? String(body.referenceNo).trim() : null,
        amount: roundMoney(amount),
        currency: String(body.currency || auth.provider.native_currency || 'LKR').toUpperCase().slice(0, 3),
        bill_id: body.billId && isUuidString(body.billId) ? String(body.billId).trim() : null,
        part_id: body.partId && isUuidString(body.partId) ? String(body.partId).trim() : null,
        notes: body.notes ? String(body.notes).trim() : null,
        created_by: auth.userId || null,
        created_at: now,
        updated_at: now
      };

      const { data, error } = await executeSchemaAwareMutation('mechanic_expenses', row, (payload) =>
        supabase.from('mechanic_expenses').insert(payload).select().single()
      );
      if (error) {
        const classified = classifySupabaseError(error, 'mechanic_expenses');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
      return res.json({ success: true, expense: normalizeMechanicExpenseRow(data || row) });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'mechanic_expenses');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  app.put('/api/mechanic/expenses/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const body = req.body || {};
    const auth = await authorizeMechanicProvider(supabase, req, String(body.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const expenseId = String(req.params.id || '').trim();
    if (!isUuidString(expenseId)) {
      return res.status(400).json({ success: false, error: 'Invalid expense ID.' });
    }

    try {
      const { data: existing, error: findErr } = await supabase
        .from('mechanic_expenses')
        .select('*')
        .eq('id', expenseId)
        .maybeSingle();

      if (findErr) {
        const classified = classifySupabaseError(findErr, 'mechanic_expenses');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
      if (!existing) return res.status(404).json({ success: false, error: 'Expense record not found.' });
      if (!auth.isMasterAdmin && String(existing.provider_id) !== String(auth.provider.id)) {
        return res.status(403).json({ success: false, error: 'You do not own this expense record.' });
      }

      const description = body.description !== undefined ? String(body.description).trim() : existing.description;
      if (!description) return res.status(400).json({ success: false, error: 'Expense description cannot be empty.' });

      const amount = body.amount !== undefined ? Number(body.amount) : Number(existing.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ success: false, error: 'Expense amount must be greater than zero.' });
      }

      const categoryRaw = body.category !== undefined ? String(body.category).toLowerCase() : existing.category;
      const category = VALID_EXPENSE_CATEGORIES.has(categoryRaw) ? categoryRaw : 'other';
      const expenseDate = body.expenseDate !== undefined && DATE_REGEX.test(String(body.expenseDate).trim())
        ? String(body.expenseDate).trim()
        : String(existing.expense_date).slice(0, 10);

      const patch = {
        expense_date: expenseDate,
        category,
        vendor_name: body.vendorName !== undefined ? (body.vendorName ? String(body.vendorName).trim() : null) : existing.vendor_name,
        description,
        reference_no: body.referenceNo !== undefined ? (body.referenceNo ? String(body.referenceNo).trim() : null) : existing.reference_no,
        amount: roundMoney(amount),
        notes: body.notes !== undefined ? (body.notes ? String(body.notes).trim() : null) : existing.notes,
        updated_at: new Date().toISOString()
      };

      const { data: updated, error: updErr } = await supabase
        .from('mechanic_expenses')
        .update(patch)
        .eq('id', expenseId)
        .eq('provider_id', String(auth.provider.id))
        .select()
        .single();

      if (updErr) {
        const classified = classifySupabaseError(updErr, 'mechanic_expenses');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
      return res.json({ success: true, expense: normalizeMechanicExpenseRow(updated || { ...existing, ...patch }) });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'mechanic_expenses');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });

  app.delete('/api/mechanic/expenses/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseAdmin();
    const auth = await authorizeMechanicProvider(supabase, req, String(req.query.providerId || ''));
    if (!auth.ok || !auth.provider || !supabase) {
      return res.status(auth.status).json({ success: false, error: auth.error || 'Access denied.' });
    }

    const expenseId = String(req.params.id || '').trim();
    if (!isUuidString(expenseId)) {
      return res.status(400).json({ success: false, error: 'Invalid expense ID.' });
    }

    try {
      const { data: existing, error: findErr } = await supabase
        .from('mechanic_expenses')
        .select('id, provider_id')
        .eq('id', expenseId)
        .maybeSingle();

      if (findErr) {
        const classified = classifySupabaseError(findErr, 'mechanic_expenses');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
      if (!existing) return res.status(404).json({ success: false, error: 'Expense record not found.' });
      if (!auth.isMasterAdmin && String(existing.provider_id) !== String(auth.provider.id)) {
        return res.status(403).json({ success: false, error: 'You do not own this expense record.' });
      }

      const { error: delErr } = await supabase
        .from('mechanic_expenses')
        .delete()
        .eq('id', expenseId)
        .eq('provider_id', String(auth.provider.id));

      if (delErr) {
        const classified = classifySupabaseError(delErr, 'mechanic_expenses');
        return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
      }
      return res.json({ success: true, deleted: true });
    } catch (err: any) {
      const classified = classifySupabaseError(err, 'mechanic_expenses');
      return res.status(classified.status).json({ success: false, code: classified.code, error: classified.error });
    }
  });
}
