import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';

export const ACCOUNT_DELETION_CONFIRM_PHRASE = 'DELETE MY ACCOUNT';
const REAUTH_TOKEN_TTL_MS = 5 * 60 * 1000;

export interface AccountDeletionBlocker {
  category: 'customer_orders' | 'store_orders' | 'customer_rides' | 'driver_rides' | 'customer_service_bookings' | 'provider_service_bookings' | 'unpaid_repair_bills';
  count: number;
  title: string;
  description: string;
  resolutionAction: string;
  targetView: 'orders' | 'rides' | 'driver' | 'profile' | 'admin';
}

export interface AccountDeletionDeps {
  getSupabaseAdmin: () => any;
  resolveSupabaseConfig: () => { supabaseUrl: string; serviceKey: string; anonKey: string };
  getImageKitClient: () => any;
  authenticateBearerToken: (supabaseAdmin: any, req: Request) => Promise<{ ok: boolean; user?: any; error?: string }>;
  getProfileByUserId: (supabaseAdmin: any, userId: string) => Promise<any>;
  resolveTrustedAccountAccess: (supabaseAdmin: any, userId: string, user: any, profile: any) => Promise<any>;
  isMasterAdminEmail: (email?: string | null) => boolean;
  getSupabaseCollection: (supabaseAdmin: any, slug: string) => Promise<any[]>;
  saveSupabaseCollection: (supabaseAdmin: any, slug: string, title: string, items: any[]) => Promise<any>;
  classifySupabaseError: (err: any, defaultTable: string) => {
    status: number;
    code: string;
    errorType: string;
    error: string;
  };
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex');
}

function isMissingTableOrColumnErr(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || err.details || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the') ||
    msg.includes('schema cache')
  );
}

function isNotFoundImageKitError(err: any): boolean {
  const statusCode = Number(err?.statusCode || err?.httpStatusCode || err?.status || 0);
  const message = String(err?.message || '').toLowerCase();
  return statusCode === 404 || statusCode === 410 || /file .*not found|does not exist|not found/.test(message);
}

function deriveReauthSecret(serviceKey: string): string {
  const base = serviceKey || process.env.SESSION_SECRET || process.env.VAPID_PRIVATE_KEY || 'findora-ephemeral-dev-reauth';
  return crypto.createHash('sha256').update(`findora-account-reauth-v1:${base}`).digest('hex');
}

export function createReauthToken(userId: string, secret: string, ttlMs = REAUTH_TOKEN_TTL_MS): { token: string; expiresAt: string } {
  const iat = Date.now();
  const exp = iat + ttlMs;
  const payload = {
    sub: userId,
    nonce: crypto.randomBytes(16).toString('hex'),
    iat,
    exp
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp).toISOString()
  };
}

export function verifyReauthToken(
  token: string | undefined | null,
  expectedUserId: string,
  secret: string
): { valid: boolean; reason?: string } {
  const raw = String(token || '').trim();
  if (!raw || !raw.includes('.')) {
    return { valid: false, reason: 'Recent password re-authentication is required before deleting your account.' };
  }
  const parts = raw.split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Invalid re-authentication token format.' };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Re-authentication verification failed. Please verify your password again.' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || String(parsed.sub || '') !== String(expectedUserId)) {
      return { valid: false, reason: 'Re-authentication token does not match the signed-in account.' };
    }
    if (!Number.isFinite(parsed.exp) || Date.now() > Number(parsed.exp)) {
      return { valid: false, reason: 'Re-authentication expired. Please confirm your password again.' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Re-authentication token could not be verified.' };
  }
}

function getCrossAccountParamViolation(req: Request, authenticatedUserId: string): string | null {
  const candidates = [
    req.body?.userId,
    req.body?.user_id,
    req.body?.targetUserId,
    req.body?.target_user_id,
    req.body?.accountId,
    req.query?.userId,
    req.query?.user_id,
    req.query?.targetUserId
  ].filter((v) => v !== undefined && v !== null && String(v).trim() !== '');

  for (const val of candidates) {
    if (String(val).trim() !== authenticatedUserId) {
      return 'Cross-account deletion is forbidden. You may only delete your own authenticated account.';
    }
  }
  return null;
}

const INACTIVE_ORDER_STATUSES = new Set(['delivered', 'completed', 'cancelled', 'refunded', 'paid']);
const ACTIVE_RIDE_STATUSES = ['requested', 'accepted', 'driver_arriving', 'arrived', 'in_progress'];
const ACTIVE_BOOKING_STATUSES = new Set([
  'pending',
  'requested',
  'quoted',
  'accepted',
  'confirmed',
  'scheduled',
  'in_progress',
  'awaiting_parts',
  'ready_for_pickup'
]);

async function resolveOwnedTenants(
  supabaseAdmin: any,
  userId: string,
  trusted: any
): Promise<{
  ownedStores: Array<{ id: string; name: string }>;
  ownedProviders: Array<{ id: string; name: string; providerType: string }>;
}> {
  const storeMap = new Map<string, { id: string; name: string }>();
  const providerMap = new Map<string, { id: string; name: string; providerType: string }>();

  // 1. Query stores owned by userId (handles both owner_user_id and legacy owner_id)
  for (const col of ['owner_user_id', 'owner_id']) {
    try {
      const { data, error } = await supabaseAdmin.from('stores').select('id, name, owner_user_id, owner_id').eq(col, userId);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (row?.id) storeMap.set(String(row.id), { id: String(row.id), name: String(row.name || 'Store') });
        }
      }
    } catch { /* fallback column check */ }
  }
  if (trusted?.storeId && !storeMap.has(String(trusted.storeId))) {
    try {
      const { data: sRow, error } = await supabaseAdmin.from('stores').select('id, name, owner_user_id, owner_id').eq('id', trusted.storeId).maybeSingle();
      if (!error && sRow && (!sRow.owner_user_id || sRow.owner_user_id === userId) && (!sRow.owner_id || sRow.owner_id === userId)) {
        storeMap.set(String(sRow.id), { id: String(sRow.id), name: String(sRow.name || 'Store') });
      }
    } catch { /* ignore */ }
  }

  // 2. Query service_providers owned by userId
  try {
    const { data, error } = await supabaseAdmin
      .from('service_providers')
      .select('id, name, business_name, provider_type, user_id')
      .eq('user_id', userId);
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (row?.id) {
          providerMap.set(String(row.id), {
            id: String(row.id),
            name: String(row.business_name || row.name || 'Service Provider'),
            providerType: String(row.provider_type || '')
          });
        }
      }
    }
  } catch { /* ignore */ }

  if (trusted?.providerId && !providerMap.has(String(trusted.providerId))) {
    try {
      const { data: pRow, error } = await supabaseAdmin
        .from('service_providers')
        .select('id, name, business_name, provider_type, user_id')
        .eq('id', trusted.providerId)
        .maybeSingle();
      if (!error && pRow && (!pRow.user_id || pRow.user_id === userId)) {
        providerMap.set(String(pRow.id), {
          id: String(pRow.id),
          name: String(pRow.business_name || pRow.name || 'Service Provider'),
          providerType: String(pRow.provider_type || '')
        });
      }
    } catch { /* ignore */ }
  }

  return {
    ownedStores: [...storeMap.values()],
    ownedProviders: [...providerMap.values()]
  };
}

export async function evaluateAccountDeletionBlockers(
  supabaseAdmin: any,
  deps: Pick<AccountDeletionDeps, 'getSupabaseCollection'>,
  userId: string,
  ownedStoreIds: string[],
  ownedProviderIds: string[]
): Promise<AccountDeletionBlocker[]> {
  const blockers: AccountDeletionBlocker[] = [];

  // 1. Active online orders placed as a customer
  try {
    const seenOrderIds = new Set<string>();
    for (const col of ['user_id', 'customer_user_id']) {
      const { data, error } = await supabaseAdmin.from('orders').select('id, status').eq(col, userId);
      if (error) {
        if (!isMissingTableOrColumnErr(error)) throw error;
        continue;
      }
      for (const row of data || []) {
        const st = String(row?.status || '').trim().toLowerCase();
        if (row?.id && !INACTIVE_ORDER_STATUSES.has(st)) {
          seenOrderIds.add(String(row.id));
        }
      }
    }
    if (seenOrderIds.size > 0) {
      blockers.push({
        category: 'customer_orders',
        count: seenOrderIds.size,
        title: `${seenOrderIds.size} active order${seenOrderIds.size > 1 ? 's' : ''} in progress`,
        description: 'You have placed orders that have not yet been delivered, completed, or cancelled.',
        resolutionAction: 'Wait for delivery completion or cancel pending orders in Orders & Tracking before deleting your account.',
        targetView: 'orders'
      });
    }
  } catch (err: any) {
    if (!isMissingTableOrColumnErr(err)) throw err;
  }

  // 2. Active online orders received by the user's store(s)
  if (ownedStoreIds.length > 0) {
    try {
      const { data, error } = await supabaseAdmin.from('orders').select('id, status').in('store_id', ownedStoreIds);
      if (error && !isMissingTableOrColumnErr(error)) throw error;
      const activeStoreOrders = (data || []).filter(
        (row: any) => !INACTIVE_ORDER_STATUSES.has(String(row?.status || '').trim().toLowerCase())
      );
      if (activeStoreOrders.length > 0) {
        blockers.push({
          category: 'store_orders',
          count: activeStoreOrders.length,
          title: `${activeStoreOrders.length} active store customer order${activeStoreOrders.length > 1 ? 's' : ''}`,
          description: 'Your store still has open customer orders awaiting fulfillment, delivery, or cancellation.',
          resolutionAction: 'Fulfill or cancel all open orders in your Store Dashboard before permanently deleting your account.',
          targetView: 'admin'
        });
      }
    } catch (err: any) {
      if (!isMissingTableOrColumnErr(err)) throw err;
    }
  }

  // 3. Active ride bookings (customer & driver)
  try {
    const { data: custRides, error: custRideErr } = await supabaseAdmin
      .from('ride_bookings')
      .select('id, status')
      .eq('customer_id', userId)
      .in('status', ACTIVE_RIDE_STATUSES);
    if (custRideErr && !isMissingTableOrColumnErr(custRideErr)) throw custRideErr;
    if (Array.isArray(custRides) && custRides.length > 0) {
      blockers.push({
        category: 'customer_rides',
        count: custRides.length,
        title: `${custRides.length} active ride request${custRides.length > 1 ? 's' : ''}`,
        description: 'You currently have an active or requested ride.',
        resolutionAction: 'Complete or cancel your active ride in Book a Ride before deleting your account.',
        targetView: 'rides'
      });
    }

    const { data: drvRides, error: drvRideErr } = await supabaseAdmin
      .from('ride_bookings')
      .select('id, status')
      .eq('driver_id', userId)
      .in('status', ACTIVE_RIDE_STATUSES);
    if (drvRideErr && !isMissingTableOrColumnErr(drvRideErr)) throw drvRideErr;
    if (Array.isArray(drvRides) && drvRides.length > 0) {
      blockers.push({
        category: 'driver_rides',
        count: drvRides.length,
        title: `${drvRides.length} active assigned driver trip${drvRides.length > 1 ? 's' : ''}`,
        description: 'You are currently assigned to an in-progress passenger trip.',
        resolutionAction: 'Complete or properly cancel the active trip in Driver Dashboard first.',
        targetView: 'driver'
      });
    }
  } catch (err: any) {
    if (!isMissingTableOrColumnErr(err)) throw err;
  }

  // 4. Active service bookings (both SQL table and content_sections collection)
  const activeCustomerBookingIds = new Set<string>();
  const activeProviderBookingIds = new Set<string>();
  try {
    for (const col of ['customer_user_id', 'customer_id']) {
      const { data, error } = await supabaseAdmin.from('service_bookings').select('id, status').eq(col, userId);
      if (error) {
        if (!isMissingTableOrColumnErr(error)) throw error;
        continue;
      }
      for (const row of data || []) {
        if (row?.id && ACTIVE_BOOKING_STATUSES.has(String(row.status || '').trim().toLowerCase())) {
          activeCustomerBookingIds.add(String(row.id));
        }
      }
    }

    if (ownedProviderIds.length > 0) {
      const { data, error } = await supabaseAdmin.from('service_bookings').select('id, status').in('provider_id', ownedProviderIds);
      if (error && !isMissingTableOrColumnErr(error)) throw error;
      for (const row of data || []) {
        if (row?.id && ACTIVE_BOOKING_STATUSES.has(String(row.status || '').trim().toLowerCase())) {
          activeProviderBookingIds.add(String(row.id));
        }
      }
    }
  } catch (err: any) {
    if (!isMissingTableOrColumnErr(err)) throw err;
  }

  // Also check legacy content_sections marketplace-bookings
  try {
    const legacyBookings = await deps.getSupabaseCollection(supabaseAdmin, 'marketplace-bookings');
    for (const row of legacyBookings || []) {
      const st = String(row?.status || '').trim().toLowerCase();
      if (!row?.id || !ACTIVE_BOOKING_STATUSES.has(st)) continue;
      if (row.customer_user_id === userId || row.customer_id === userId) {
        activeCustomerBookingIds.add(String(row.id));
      }
      if (ownedProviderIds.includes(String(row.provider_id || ''))) {
        activeProviderBookingIds.add(String(row.id));
      }
    }
  } catch { /* ignore collection fallback error */ }

  if (activeCustomerBookingIds.size > 0) {
    blockers.push({
      category: 'customer_service_bookings',
      count: activeCustomerBookingIds.size,
      title: `${activeCustomerBookingIds.size} active service booking${activeCustomerBookingIds.size > 1 ? 's' : ''}`,
      description: 'You have open service requests or scheduled appointments that are not yet completed or cancelled.',
      resolutionAction: 'Resolve or cancel open service requests in Profile & Service Requests before deleting your account.',
      targetView: 'profile'
    });
  }

  if (activeProviderBookingIds.size > 0) {
    blockers.push({
      category: 'provider_service_bookings',
      count: activeProviderBookingIds.size,
      title: `${activeProviderBookingIds.size} active client booking${activeProviderBookingIds.size > 1 ? 's' : ''}`,
      description: 'Customers have open or scheduled bookings assigned to your provider workspace.',
      resolutionAction: 'Complete or decline/cancel open client bookings in your Provider Dashboard first.',
      targetView: 'admin'
    });
  }

  // 5. Unpaid or partially paid mechanic repair bills with outstanding balance
  if (ownedProviderIds.length > 0) {
    try {
      const { data, error } = await supabaseAdmin
        .from('mechanic_repair_bills')
        .select('id, payment_status, balance_due')
        .in('provider_id', ownedProviderIds)
        .in('payment_status', ['unpaid', 'partial']);
      if (error && !isMissingTableOrColumnErr(error)) throw error;
      const openBills = (data || []).filter((b: any) => Number(b.balance_due || 0) > 0);
      if (openBills.length > 0) {
        blockers.push({
          category: 'unpaid_repair_bills',
          count: openBills.length,
          title: `${openBills.length} unpaid or partial repair bill${openBills.length > 1 ? 's' : ''}`,
          description: 'Your mechanic billing register has open balances awaiting settlement or voiding.',
          resolutionAction: 'Settle or void unpaid repair bills in your Mechanic Dashboard before deleting your account.',
          targetView: 'admin'
        });
      }
    } catch (err: any) {
      if (!isMissingTableOrColumnErr(err)) throw err;
    }
  }

  return blockers;
}

async function collectOwnedImageKitFileIds(
  supabaseAdmin: any,
  ik: any,
  userId: string,
  ownedStoreIds: string[],
  ownedProviderIds: string[],
  profile: any,
  appsCollection: any[]
): Promise<string[]> {
  const fileIds = new Set<string>();
  const addId = (val: any) => {
    const s = String(val || '').trim();
    if (s && s !== 'null' && s !== 'undefined') fileIds.add(s);
  };

  // Profile / application stored file IDs (never guess from URLs)
  if (profile) {
    addId(profile.imagekit_file_id);
    addId(profile.profile_image_file_id);
    addId(profile.id_document_file_id);
    addId(profile.business_registration_file_id);
    const details = profile.category_details || {};
    addId(details.imagekit_file_id);
    addId(details.profileImageFileId);
    addId(details.idDocumentFileId);
    addId(details.businessRegistrationFileId);
  }
  for (const appRow of appsCollection || []) {
    if (appRow?.applicant_id === userId || appRow?.user_id === userId) {
      addId(appRow.imagekit_file_id);
      addId(appRow.profile_image_file_id);
      addId(appRow.id_document_file_id);
      addId(appRow.business_registration_file_id);
    }
  }

  // Owned store products & product_images
  if (ownedStoreIds.length > 0) {
    try {
      const { data: storeRows } = await supabaseAdmin.from('stores').select('*').in('id', ownedStoreIds);
      for (const s of storeRows || []) {
        addId(s?.imagekit_file_id);
        addId(s?.logo_file_id);
        addId(s?.banner_file_id);
      }
    } catch { /* ignore */ }

    try {
      const { data: products, error } = await supabaseAdmin
        .from('products')
        .select('id, imagekit_file_id, images, care_instructions')
        .in('store_id', ownedStoreIds);
      if (!error && Array.isArray(products)) {
        const productIds: string[] = [];
        for (const p of products) {
          if (p?.id) productIds.push(String(p.id));
          addId(p?.imagekit_file_id);
          if (Array.isArray(p?.images)) {
            for (const img of p.images) {
              addId(img?.fileId || img?.file_id || img?.fileID || img?.imagekit_file_id);
            }
          }
          if (typeof p?.care_instructions === 'string' && p.care_instructions.startsWith('{')) {
            try {
              const parsed = JSON.parse(p.care_instructions);
              if (Array.isArray(parsed?.images)) {
                for (const img of parsed.images) {
                  addId(img?.fileId || img?.file_id || img?.fileID || img?.imagekit_file_id);
                }
              }
            } catch { /* ignore malformed json */ }
          }
        }
        if (productIds.length > 0) {
          const { data: imgRows } = await supabaseAdmin
            .from('product_images')
            .select('imagekit_file_id')
            .in('product_id', productIds);
          for (const row of imgRows || []) {
            addId(row?.imagekit_file_id);
          }
        }
      }
    } catch { /* ignore */ }
  }

  // Owned provider listings, education classes, portfolios, packages, docs
  if (ownedProviderIds.length > 0) {
    try {
      const { data: provRows } = await supabaseAdmin.from('service_providers').select('*').in('id', ownedProviderIds);
      for (const p of provRows || []) {
        addId(p?.imagekit_file_id);
        addId(p?.profile_image_file_id);
        addId(p?.cover_image_file_id);
      }
    } catch { /* ignore */ }

    const providerTablesWithFileId = [
      'service_listings',
      'education_classes',
      'hospitality_menu_items',
      'carpenter_portfolio_items',
      'architect_portfolio_items',
      'architect_project_documents',
      'beauty_packages',
      'beauty_portfolio_items',
      'salon_packages',
      'salon_portfolio_items',
      'other_service_portfolio_items'
    ];
    for (const tbl of providerTablesWithFileId) {
      try {
        const { data, error } = await supabaseAdmin.from(tbl).select('imagekit_file_id').in('provider_id', ownedProviderIds);
        if (!error && Array.isArray(data)) {
          for (const r of data) addId(r?.imagekit_file_id);
        }
      } catch { /* optional table */ }
    }
  }

  // Also check education_classes owned via provider_user_id
  try {
    const { data, error } = await supabaseAdmin.from('education_classes').select('imagekit_file_id').eq('provider_user_id', userId);
    if (!error && Array.isArray(data)) {
      for (const r of data) addId(r?.imagekit_file_id);
    }
  } catch { /* ignore */ }

  // Supplement with strict ImageKit tag lookup ONLY for exact verified owner tags
  if (ik && typeof ik.listFiles === 'function') {
    const ownerTags = new Set<string>([
      `user_${userId}`,
      ...ownedStoreIds.filter((id) => id && id !== 'general').map((id) => `store_${id}`),
      ...ownedProviderIds.filter(Boolean).map((id) => `provider_${id}`)
    ]);
    for (const tag of ownerTags) {
      try {
        const listed: any[] = await ik.listFiles({ tags: tag, limit: 100 });
        if (Array.isArray(listed)) {
          for (const item of listed) {
            const itemTags = Array.isArray(item?.tags) ? item.tags.map((t: any) => String(t)) : [];
            if (item?.fileId && itemTags.includes(tag)) {
              addId(item.fileId);
            }
          }
        }
      } catch { /* ignore tag list errors if ImageKit search is unavailable */ }
    }
  }

  return [...fileIds];
}

async function safeDbUpdate(
  supabaseAdmin: any,
  table: string,
  patch: Record<string, any>,
  applyFilter: (q: any) => any
): Promise<number> {
  try {
    let q = supabaseAdmin.from(table).update(patch);
    q = applyFilter(q);
    const { data, error } = await q.select('id');
    if (error) {
      if (isMissingTableOrColumnErr(error)) return 0;
      throw error;
    }
    return Array.isArray(data) ? data.length : 0;
  } catch (err: any) {
    if (isMissingTableOrColumnErr(err)) return 0;
    throw err;
  }
}

async function safeDbDelete(
  supabaseAdmin: any,
  table: string,
  applyFilter: (q: any) => any
): Promise<number> {
  try {
    let q = supabaseAdmin.from(table).delete();
    q = applyFilter(q);
    const { data, error } = await q.select('*');
    if (error) {
      if (isMissingTableOrColumnErr(error)) return 0;
      throw error;
    }
    return Array.isArray(data) ? data.length : 0;
  } catch (err: any) {
    if (isMissingTableOrColumnErr(err)) return 0;
    throw err;
  }
}

async function executeDatabaseDeletionAndAnonymization(
  supabaseAdmin: any,
  deps: Pick<AccountDeletionDeps, 'getSupabaseCollection' | 'saveSupabaseCollection'>,
  params: {
    userId: string;
    ownedStores: Array<{ id: string; name: string }>;
    ownedProviders: Array<{ id: string; name: string; providerType: string }>;
  }
): Promise<{
  deletionCounts: Record<string, number>;
  retainedCategories: string[];
}> {
  const { userId, ownedStores, ownedProviders } = params;
  const ownedStoreIds = ownedStores.map((s) => s.id);
  const ownedProviderIds = ownedProviders.map((p) => p.id);
  const deletionCounts: Record<string, number> = {};
  const retainedSet = new Set<string>();

  const primaryStoreName = ownedStores[0]?.name || 'Deleted Store';
  const primaryProviderName = ownedProviders[0]?.name || 'Deleted Provider';

  // -----------------------------------------------------------------------
  // 1. Anonymize & detach FKs on preserved shared / financial / audit records
  // -----------------------------------------------------------------------
  // 1a. Online customer orders placed by user (preserve store's financial & order ledger)
  for (const col of ['user_id', 'customer_user_id']) {
    let patched = 0;
    try {
      const { data: existingCustOrders } = await supabaseAdmin.from('orders').select('id').eq(col, userId);
      if (Array.isArray(existingCustOrders) && existingCustOrders.length > 0) {
        retainedSet.add('orders_anonymized');
        const payload = {
          [col]: null,
          customer_name: 'Deleted User',
          customer_phone: null,
          customer_email: null,
          shipping_address: null,
          address_snapshot: { anonymized: true },
          notes: null,
          updated_at: new Date().toISOString()
        };
        const { error } = await supabaseAdmin.from('orders').update(payload).eq(col, userId);
        if (error) {
          // Schema fallback if some optional columns differ
          await safeDbUpdate(supabaseAdmin, 'orders', { [col]: null }, (q) => q.eq(col, userId));
          await safeDbUpdate(supabaseAdmin, 'orders', { customer_name: 'Deleted User', customer_phone: null }, (q) => q.eq(col, userId));
        } else {
          patched = existingCustOrders.length;
        }
      }
    } catch (err: any) {
      if (!isMissingTableOrColumnErr(err)) throw err;
    }
    if (patched > 0) deletionCounts.customer_orders_anonymized = (deletionCounts.customer_orders_anonymized || 0) + patched;
  }

  // 1b. Orders belonging to owned stores (preserve customer order history with store snapshot, detach FK)
  if (ownedStoreIds.length > 0) {
    try {
      const { data: storeOrders } = await supabaseAdmin.from('orders').select('id, store_id').in('store_id', ownedStoreIds);
      if (Array.isArray(storeOrders) && storeOrders.length > 0) {
        retainedSet.add('store_orders_retained_detached');
        await safeDbUpdate(
          supabaseAdmin,
          'orders',
          { store_id: null, store_name_snapshot: primaryStoreName, updated_at: new Date().toISOString() },
          (q) => q.in('store_id', ownedStoreIds)
        ).catch(async () => {
          await safeDbUpdate(supabaseAdmin, 'orders', { store_id: null }, (q) => q.in('store_id', ownedStoreIds));
        });
        deletionCounts.store_orders_detached = storeOrders.length;
      }
    } catch (err: any) {
      if (!isMissingTableOrColumnErr(err)) throw err;
    }

    // 1c. POS orders belonging to owned stores (anonymize customer/cashier PII & retain sales totals)
    try {
      const { data: posRows } = await supabaseAdmin.from('pos_orders').select('id').in('store_id', ownedStoreIds);
      if (Array.isArray(posRows) && posRows.length > 0) {
        retainedSet.add('pos_orders_anonymized');
        await safeDbUpdate(
          supabaseAdmin,
          'pos_orders',
          {
            store_id: null,
            store_name_snapshot: primaryStoreName,
            cashier_user_id: null,
            customer_name: 'Anonymized Customer',
            customer_phone: null,
            notes: null
          },
          (q) => q.in('store_id', ownedStoreIds)
        );
        deletionCounts.pos_orders_anonymized = posRows.length;
      }
    } catch (err: any) {
      if (!isMissingTableOrColumnErr(err)) throw err;
    }
  }

  // 1d. Mechanic repair bills (preserve financial tax/invoice records, scrub customer/cashier PII)
  if (ownedProviderIds.length > 0) {
    try {
      const { data: bills } = await supabaseAdmin
        .from('mechanic_repair_bills')
        .select('id')
        .in('provider_id', ownedProviderIds);
      if (Array.isArray(bills) && bills.length > 0) {
        retainedSet.add('mechanic_repair_bills_anonymized');
        await safeDbUpdate(
          supabaseAdmin,
          'mechanic_repair_bills',
          {
            provider_name_snapshot: primaryProviderName,
            cashier_user_id: null,
            customer_name: 'Anonymized Customer',
            customer_phone: null,
            customer_email: null,
            vehicle_plate: null,
            notes: null,
            updated_at: new Date().toISOString()
          },
          (q) => q.in('provider_id', ownedProviderIds)
        );
        deletionCounts.mechanic_bills_anonymized = bills.length;
      }
    } catch (err: any) {
      if (!isMissingTableOrColumnErr(err)) throw err;
    }
  }

  // 1e. Historical service bookings (anonymize customer/provider PII & detach listing/provider FKs)
  for (const col of ['customer_user_id', 'customer_id']) {
    try {
      const { data: cBookings } = await supabaseAdmin.from('service_bookings').select('id').eq(col, userId);
      if (Array.isArray(cBookings) && cBookings.length > 0) {
        retainedSet.add('service_bookings_anonymized');
        await safeDbUpdate(
          supabaseAdmin,
          'service_bookings',
          {
            [col]: null,
            customer_name: 'Deleted User',
            customer_phone: null,
            customer_email: null,
            customer_notes: null,
            location_text: null,
            latitude: null,
            longitude: null,
            vehicle_plate: null,
            updated_at: new Date().toISOString()
          },
          (q) => q.eq(col, userId)
        ).catch(async () => {
          await safeDbUpdate(supabaseAdmin, 'service_bookings', { [col]: null, customer_notes: null }, (q) => q.eq(col, userId));
        });
        deletionCounts.customer_bookings_anonymized = (deletionCounts.customer_bookings_anonymized || 0) + cBookings.length;
      }
    } catch (err: any) {
      if (!isMissingTableOrColumnErr(err)) throw err;
    }
  }

  if (ownedProviderIds.length > 0) {
    try {
      const { data: pBookings } = await supabaseAdmin
        .from('service_bookings')
        .select('id')
        .in('provider_id', ownedProviderIds);
      if (Array.isArray(pBookings) && pBookings.length > 0) {
        retainedSet.add('service_bookings_anonymized');
        await safeDbUpdate(
          supabaseAdmin,
          'service_bookings',
          {
            listing_id: null,
            provider_id: null,
            provider_name_snapshot: primaryProviderName,
            provider_notes: null,
            diagnostic_notes: null,
            updated_at: new Date().toISOString()
          },
          (q) => q.in('provider_id', ownedProviderIds)
        ).catch(async () => {
          await safeDbUpdate(
            supabaseAdmin,
            'service_bookings',
            { listing_id: null, provider_id: null },
            (q) => q.in('provider_id', ownedProviderIds)
          );
        });
        deletionCounts.provider_bookings_detached = pBookings.length;
      }
    } catch (err: any) {
      if (!isMissingTableOrColumnErr(err)) throw err;
    }
  }

  // 1f. Historical ride bookings (anonymize customer/driver PII while keeping fare/trip audit rows)
  try {
    const { data: cRides } = await supabaseAdmin.from('ride_bookings').select('id').eq('customer_id', userId);
    if (Array.isArray(cRides) && cRides.length > 0) {
      retainedSet.add('ride_bookings_anonymized');
      await safeDbUpdate(
        supabaseAdmin,
        'ride_bookings',
        {
          customer_id: null,
          customer_name: 'Deleted User',
          customer_phone: null,
          updated_at: new Date().toISOString()
        },
        (q) => q.eq('customer_id', userId)
      );
      deletionCounts.customer_rides_anonymized = cRides.length;
    }
  } catch (err: any) {
    if (!isMissingTableOrColumnErr(err)) throw err;
  }

  try {
    const { data: dRides } = await supabaseAdmin.from('ride_bookings').select('id').eq('driver_id', userId);
    if (Array.isArray(dRides) && dRides.length > 0) {
      retainedSet.add('ride_bookings_anonymized');
      await safeDbUpdate(
        supabaseAdmin,
        'ride_bookings',
        {
          driver_id: null,
          driver_name: 'Deleted Driver',
          driver_phone: null,
          updated_at: new Date().toISOString()
        },
        (q) => q.eq('driver_id', userId)
      );
      deletionCounts.driver_rides_anonymized = dRides.length;
    }
  } catch (err: any) {
    if (!isMissingTableOrColumnErr(err)) throw err;
  }

  // 1g. Detach user reference on non-PII blockchain testnet records & audit_logs
  for (const [tbl, col] of [
    ['cardano_testnet_receipts', 'created_by'],
    ['midnight_testnet_proofs', 'created_by'],
    ['audit_logs', 'actor_user_id'],
    ['platform_settings', 'updated_by']
  ] as const) {
    const cnt = await safeDbUpdate(supabaseAdmin, tbl, { [col]: null }, (q) => q.eq(col, userId));
    if (cnt > 0) retainedSet.add(`${tbl}_detached`);
  }

  // -----------------------------------------------------------------------
  // 2. Delete user-owned & tenant-owned personal/catalog/workspace data
  // -----------------------------------------------------------------------
  if (ownedProviderIds.length > 0) {
    const providerChildTables = [
      'mechanic_parts',
      'mechanic_expenses',
      'hospitality_menu_items',
      'carpenter_portfolio_items',
      'carpenter_quotes',
      'carpenter_job_messages',
      'architect_portfolio_items',
      'architect_consultations',
      'architect_proposals',
      'architect_enquiry_messages',
      'architect_project_milestones',
      'architect_project_documents',
      'beauty_packages',
      'beauty_staff',
      'beauty_bridal_workflows',
      'beauty_client_preferences',
      'beauty_portfolio_items',
      'beauty_appointment_messages',
      'salon_packages',
      'salon_staff',
      'salon_portfolio_items',
      'salon_appointment_messages',
      'other_service_portfolio_items',
      'other_service_quotes',
      'other_service_job_messages',
      'provider_delivery_details',
      'provider_mechanic_details',
      'provider_guide_details',
      'provider_health_details',
      'provider_hospitality_details',
      'provider_trade_details',
      'provider_beauty_details',
      'provider_education_details',
      'provider_employer_details',
      'provider_other_service_details'
    ];
    for (const tbl of providerChildTables) {
      const removed = await safeDbDelete(supabaseAdmin, tbl, (q) => q.in('provider_id', ownedProviderIds));
      if (removed > 0) deletionCounts[tbl] = removed;
    }

    // Education classes & enrollments for this provider
    try {
      const { data: ownedClasses } = await supabaseAdmin
        .from('education_classes')
        .select('id')
        .in('provider_id', ownedProviderIds);
      const classIds = (ownedClasses || []).map((c: any) => c.id).filter(Boolean);
      if (classIds.length > 0) {
        await safeDbDelete(supabaseAdmin, 'education_enrollments', (q) => q.in('class_id', classIds));
      }
      const clsCount = await safeDbDelete(supabaseAdmin, 'education_classes', (q) => q.in('provider_id', ownedProviderIds));
      if (clsCount > 0) deletionCounts.education_classes = clsCount;
    } catch (err: any) {
      if (!isMissingTableOrColumnErr(err)) throw err;
    }

    // Service listings
    const svcCount = await safeDbDelete(supabaseAdmin, 'service_listings', (q) => q.in('provider_id', ownedProviderIds));
    if (svcCount > 0) deletionCounts.service_listings = svcCount;
  }

  // Also remove education classes keyed by provider_user_id
  const clsByUserCount = await safeDbDelete(supabaseAdmin, 'education_classes', (q) => q.eq('provider_user_id', userId));
  if (clsByUserCount > 0) deletionCounts.education_classes = (deletionCounts.education_classes || 0) + clsByUserCount;

  // Store products, variants, inventory, product_images
  if (ownedStoreIds.length > 0) {
    try {
      const { data: ownedProducts } = await supabaseAdmin.from('products').select('id').in('store_id', ownedStoreIds);
      const productIds = (ownedProducts || []).map((p: any) => p.id).filter(Boolean);
      if (productIds.length > 0) {
        const imgDel = await safeDbDelete(supabaseAdmin, 'product_images', (q) => q.in('product_id', productIds));
        if (imgDel > 0) deletionCounts.product_images = imgDel;
        await safeDbDelete(supabaseAdmin, 'inventory', (q) => q.in('product_id', productIds));
        await safeDbDelete(supabaseAdmin, 'product_variants', (q) => q.in('product_id', productIds));
      }
      const prodDel = await safeDbDelete(supabaseAdmin, 'products', (q) => q.in('store_id', ownedStoreIds));
      if (prodDel > 0) deletionCounts.products = prodDel;
    } catch (err: any) {
      if (!isMissingTableOrColumnErr(err)) throw err;
    }
  }

  // Job postings & applications (employer + applicant)
  try {
    const { data: empJobs } = await supabaseAdmin.from('job_postings').select('id').eq('employer_user_id', userId);
    const jobIds = (empJobs || []).map((j: any) => j.id).filter(Boolean);
    if (jobIds.length > 0) {
      await safeDbDelete(supabaseAdmin, 'job_applications', (q) => q.in('job_id', jobIds));
    }
    const jobsDel = await safeDbDelete(supabaseAdmin, 'job_postings', (q) => q.eq('employer_user_id', userId));
    if (jobsDel > 0) deletionCounts.job_postings = jobsDel;
  } catch (err: any) {
    if (!isMissingTableOrColumnErr(err)) throw err;
  }
  await safeDbDelete(supabaseAdmin, 'job_applications', (q) => q.eq('applicant_user_id', userId));
  await safeDbDelete(supabaseAdmin, 'job_applications', (q) => q.eq('applicant_id', userId));
  await safeDbDelete(supabaseAdmin, 'job_seeker_profiles', (q) => q.eq('id', userId));

  // Student enrollments
  await safeDbDelete(supabaseAdmin, 'education_enrollments', (q) => q.eq('student_user_id', userId));
  await safeDbDelete(supabaseAdmin, 'education_enrollments', (q) => q.eq('student_id', userId));

  // Personal reviews, suggestions, AI/trip/health/wellbeing/push records, driver profile
  const revDel = await safeDbDelete(supabaseAdmin, 'reviews', (q) => q.eq('user_id', userId));
  if (revDel > 0) deletionCounts.reviews = revDel;
  await safeDbDelete(supabaseAdmin, 'category_suggestions', (q) => q.eq('suggested_by', userId));
  await safeDbDelete(supabaseAdmin, 'crop_health_assessments', (q) => q.eq('user_id', userId));
  await safeDbDelete(supabaseAdmin, 'mental_wellbeing_sessions', (q) => q.eq('user_id', userId));
  await safeDbDelete(supabaseAdmin, 'trip_plans', (q) => q.eq('user_id', userId));
  try {
    const { data: aiJobs } = await supabaseAdmin.from('ai_processing_jobs').select('id').eq('user_id', userId);
    const aiJobIds = (aiJobs || []).map((j: any) => j.id).filter(Boolean);
    if (aiJobIds.length > 0) {
      await safeDbDelete(supabaseAdmin, 'ai_job_results', (q) => q.in('job_id', aiJobIds));
    }
    const aiDel = await safeDbDelete(supabaseAdmin, 'ai_processing_jobs', (q) => q.eq('user_id', userId));
    if (aiDel > 0) deletionCounts.ai_processing_jobs = aiDel;
  } catch (err: any) {
    if (!isMissingTableOrColumnErr(err)) throw err;
  }
  const pushSubDel = await safeDbDelete(supabaseAdmin, 'web_push_subscriptions', (q) => q.eq('user_id', userId));
  if (pushSubDel > 0) deletionCounts.web_push_subscriptions = pushSubDel;
  await safeDbDelete(supabaseAdmin, 'web_push_notifications', (q) => q.eq('recipient_user_id', userId));
  const drvDel = await safeDbDelete(supabaseAdmin, 'driver_profiles', (q) => q.eq('driver_id', userId));
  if (drvDel > 0) deletionCounts.driver_profiles = drvDel;

  // Delete owned stores & service_providers
  if (ownedStoreIds.length > 0) {
    await safeDbDelete(supabaseAdmin, 'store_deletion_jobs', (q) => q.in('store_id', ownedStoreIds));
    const storesDel = await safeDbDelete(supabaseAdmin, 'stores', (q) => q.in('id', ownedStoreIds));
    if (storesDel > 0) deletionCounts.stores = storesDel;
  }
  if (ownedProviderIds.length > 0) {
    const provDel = await safeDbDelete(supabaseAdmin, 'service_providers', (q) => q.in('id', ownedProviderIds));
    if (provDel > 0) deletionCounts.service_providers = provDel;
  }

  // Delete role & profile rows (match both id and user_id keys)
  await safeDbDelete(supabaseAdmin, 'user_roles', (q) => q.eq('user_id', userId));
  await safeDbDelete(supabaseAdmin, 'store_admin_profiles', (q) => q.eq('user_id', userId));
  await safeDbDelete(supabaseAdmin, 'store_admin_profiles', (q) => q.eq('id', userId));
  await safeDbDelete(supabaseAdmin, 'customer_profiles', (q) => q.eq('user_id', userId));
  await safeDbDelete(supabaseAdmin, 'customer_profiles', (q) => q.eq('id', userId));
  const profDel = await safeDbDelete(supabaseAdmin, 'profiles', (q) => q.or(`id.eq.${userId},user_id.eq.${userId}`));
  if (profDel > 0) deletionCounts.profiles = profDel;

  // -----------------------------------------------------------------------
  // 3. Clean up legacy content_sections collections
  // -----------------------------------------------------------------------
  try {
    const apps = await deps.getSupabaseCollection(supabaseAdmin, 'marketplace-applications');
    const filteredApps = (apps || []).filter((a: any) => a?.applicant_id !== userId && a?.user_id !== userId);
    if (filteredApps.length !== (apps || []).length) {
      await deps.saveSupabaseCollection(supabaseAdmin, 'marketplace-applications', 'Provider Applications', filteredApps);
      deletionCounts.applications_removed = (apps || []).length - filteredApps.length;
    }
  } catch { /* ignore */ }

  if (ownedStoreIds.length > 0) {
    try {
      const cStores = await deps.getSupabaseCollection(supabaseAdmin, 'marketplace-stores');
      const filteredStores = (cStores || []).filter((s: any) => !ownedStoreIds.includes(String(s?.id || '')));
      if (filteredStores.length !== (cStores || []).length) {
        await deps.saveSupabaseCollection(supabaseAdmin, 'marketplace-stores', 'Marketplace Stores', filteredStores);
      }
    } catch { /* ignore */ }
  }

  if (ownedProviderIds.length > 0) {
    try {
      const cProvs = await deps.getSupabaseCollection(supabaseAdmin, 'marketplace-providers');
      const filteredProvs = (cProvs || []).filter((p: any) => !ownedProviderIds.includes(String(p?.id || '')) && p?.user_id !== userId);
      if (filteredProvs.length !== (cProvs || []).length) {
        await deps.saveSupabaseCollection(supabaseAdmin, 'marketplace-providers', 'Marketplace Service Providers', filteredProvs);
      }
      const cSvcs = await deps.getSupabaseCollection(supabaseAdmin, 'marketplace-services');
      const filteredSvcs = (cSvcs || []).filter((s: any) => !ownedProviderIds.includes(String(s?.provider_id || '')));
      if (filteredSvcs.length !== (cSvcs || []).length) {
        await deps.saveSupabaseCollection(supabaseAdmin, 'marketplace-services', 'Marketplace Service Listings', filteredSvcs);
      }
    } catch { /* ignore */ }
  }

  try {
    const cBookings = await deps.getSupabaseCollection(supabaseAdmin, 'marketplace-bookings');
    let bookingsTouched = false;
    const updatedBookings = (cBookings || []).map((b: any) => {
      const isCust = b?.customer_user_id === userId || b?.customer_id === userId;
      const isProv = ownedProviderIds.includes(String(b?.provider_id || ''));
      if (!isCust && !isProv) return b;
      bookingsTouched = true;
      retainedSet.add('service_bookings_anonymized');
      return {
        ...b,
        ...(isCust ? { customer_user_id: null, customer_id: null, customer_name: 'Deleted User', customer_phone: null, customer_email: null, customer_notes: null } : {}),
        ...(isProv ? { provider_id: null, listing_id: null, provider_name_snapshot: primaryProviderName } : {})
      };
    });
    if (bookingsTouched) {
      await deps.saveSupabaseCollection(supabaseAdmin, 'marketplace-bookings', 'Marketplace Service Bookings', updatedBookings);
    }
  } catch { /* ignore */ }

  return {
    deletionCounts,
    retainedCategories: [...retainedSet]
  };
}

export async function processAccountDeletionJob(
  supabaseAdmin: any,
  deps: Pick<AccountDeletionDeps, 'getImageKitClient' | 'getSupabaseCollection' | 'saveSupabaseCollection'>,
  job: any,
  userScope?: {
    userId: string;
    ownedStores: Array<{ id: string; name: string }>;
    ownedProviders: Array<{ id: string; name: string; providerType: string }>;
  }
): Promise<{
  complete: boolean;
  retryable: boolean;
  statusCode: number;
  jobStatus: string;
  imagekitDeletedCount: number;
  pendingAssetCount: number;
  deletionCounts: Record<string, number>;
  retainedCategories: string[];
  error?: string;
}> {
  const userId = String(job.subject_user_id || userScope?.userId || '').trim();
  const deletionCounts: Record<string, number> = { ...(job.deletion_counts || {}) };
  const retainedCategoriesSet = new Set<string>(Array.isArray(job.retained_categories) ? job.retained_categories : []);
  let imagekitDeletedCount = Number(job.imagekit_deleted_count || 0);
  const pendingAssetIds: string[] = Array.isArray(job.pending_imagekit_cleanup) ? job.pending_imagekit_cleanup : [];

  // Phase A: DB deletion & anonymization (runs only if not already completed in an earlier attempt)
  const dbAlreadyCompleted = ['deleting_imagekit_assets', 'cleanup_failed', 'deleting_auth_user', 'completed'].includes(String(job.status));
  if (!dbAlreadyCompleted) {
    if (!userScope) {
      return {
        complete: false,
        retryable: true,
        statusCode: 500,
        jobStatus: 'failed',
        imagekitDeletedCount,
        pendingAssetCount: pendingAssetIds.length,
        deletionCounts,
        retainedCategories: [...retainedCategoriesSet],
        error: 'Account scope missing for database cleanup.'
      };
    }

    await supabaseAdmin
      .from('account_deletion_jobs')
      .update({ status: 'anonymizing_and_deleting_db', last_error: null, updated_at: new Date().toISOString() })
      .eq('id', job.id);

    const dbResult = await executeDatabaseDeletionAndAnonymization(supabaseAdmin, deps, userScope);
    Object.assign(deletionCounts, dbResult.deletionCounts);
    for (const c of dbResult.retainedCategories) retainedCategoriesSet.add(c);

    await supabaseAdmin
      .from('account_deletion_jobs')
      .update({
        status: 'deleting_imagekit_assets',
        deletion_counts: deletionCounts,
        retained_categories: [...retainedCategoriesSet],
        last_error: null,
        updated_at: new Date().toISOString()
      })
      .eq('id', job.id);
  }

  // Phase B: ImageKit asset cleanup
  if (pendingAssetIds.length > 0) {
    const ik = deps.getImageKitClient();
    if (!ik) {
      const msg = 'ImageKit credentials are not configured on server; media cleanup is queued for retry.';
      await supabaseAdmin
        .from('account_deletion_jobs')
        .update({
          status: 'cleanup_failed',
          imagekit_deleted_count: imagekitDeletedCount,
          imagekit_failed_count: pendingAssetIds.length,
          pending_imagekit_cleanup: pendingAssetIds,
          last_error: msg,
          updated_at: new Date().toISOString()
        })
        .eq('id', job.id);
      return {
        complete: false,
        retryable: true,
        statusCode: 502,
        jobStatus: 'cleanup_failed',
        imagekitDeletedCount,
        pendingAssetCount: pendingAssetIds.length,
        deletionCounts,
        retainedCategories: [...retainedCategoriesSet],
        error: msg
      };
    }

    const remainingFailed: string[] = [];
    for (const fileId of pendingAssetIds) {
      try {
        await ik.deleteFile(fileId);
        imagekitDeletedCount += 1;
      } catch (ikErr: any) {
        if (isNotFoundImageKitError(ikErr)) {
          imagekitDeletedCount += 1;
        } else {
          remainingFailed.push(fileId);
        }
      }
    }

    if (remainingFailed.length > 0) {
      const msg = `${remainingFailed.length} ImageKit file(s) could not be deleted yet. Account records were removed/anonymized and a cleanup retry is queued.`;
      await supabaseAdmin
        .from('account_deletion_jobs')
        .update({
          status: 'cleanup_failed',
          imagekit_deleted_count: imagekitDeletedCount,
          imagekit_failed_count: remainingFailed.length,
          pending_imagekit_cleanup: remainingFailed,
          last_error: msg,
          updated_at: new Date().toISOString()
        })
        .eq('id', job.id);
      return {
        complete: false,
        retryable: true,
        statusCode: 502,
        jobStatus: 'cleanup_failed',
        imagekitDeletedCount,
        pendingAssetCount: remainingFailed.length,
        deletionCounts,
        retainedCategories: [...retainedCategoriesSet],
        error: msg
      };
    }
  }

  // Phase C: Delete Supabase Auth user
  await supabaseAdmin
    .from('account_deletion_jobs')
    .update({
      status: 'deleting_auth_user',
      imagekit_deleted_count: imagekitDeletedCount,
      imagekit_failed_count: 0,
      pending_imagekit_cleanup: [],
      last_error: null,
      updated_at: new Date().toISOString()
    })
    .eq('id', job.id);

  if (userId) {
    const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (authDeleteError) {
      const msg = String(authDeleteError.message || '').toLowerCase();
      const status = Number((authDeleteError as any).status || 0);
      if (status !== 404 && !msg.includes('user not found')) {
        await supabaseAdmin
          .from('account_deletion_jobs')
          .update({
            status: 'deleting_auth_user',
            last_error: authDeleteError.message || 'Auth user deletion failed.',
            updated_at: new Date().toISOString()
          })
          .eq('id', job.id);
        return {
          complete: false,
          retryable: true,
          statusCode: 502,
          jobStatus: 'deleting_auth_user',
          imagekitDeletedCount,
          pendingAssetCount: 0,
          deletionCounts,
          retainedCategories: [...retainedCategoriesSet],
          error: `Account data and media were cleaned up, but login removal needs retry: ${authDeleteError.message}`
        };
      }
    }
  }

  // Phase D: Finalize & scrub PII from job row + record minimal non-PII audit log
  const retainedCategories = [...retainedCategoriesSet];
  const { error: rpcErr } = await supabaseAdmin.rpc('complete_account_deletion_job', {
    p_job_id: job.id,
    p_retained_categories: retainedCategories,
    p_deletion_counts: deletionCounts
  });
  if (rpcErr) {
    await supabaseAdmin
      .from('account_deletion_jobs')
      .update({
        status: 'completed',
        subject_user_id: null,
        imagekit_file_ids: [],
        pending_imagekit_cleanup: [],
        retained_categories: retainedCategories,
        deletion_counts: deletionCounts,
        last_error: null,
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', job.id);
  }

  try {
    await supabaseAdmin.from('audit_logs').insert({
      actor_user_id: null,
      action: 'account_permanently_deleted',
      entity_type: 'account',
      entity_id: String(job.user_id_hash || '').slice(0, 16),
      metadata: {
        user_id_hash: job.user_id_hash,
        account_type: job.account_type,
        imagekit_deleted_count: imagekitDeletedCount,
        deletion_counts: deletionCounts,
        retained_categories: retainedCategories
      }
    });
  } catch { /* non-blocking audit record */ }

  return {
    complete: true,
    retryable: false,
    statusCode: 200,
    jobStatus: 'completed',
    imagekitDeletedCount,
    pendingAssetCount: 0,
    deletionCounts,
    retainedCategories
  };
}

const RETAINED_CATEGORY_LABELS: Record<string, string> = {
  orders_anonymized: 'Past customer orders preserved with your personal contact details and delivery address anonymized.',
  store_orders_retained_detached: 'Historical customer orders placed at your store preserved for buyer order history without your personal account link.',
  pos_orders_anonymized: 'Point-of-Sale financial receipts preserved with personal identifiers removed.',
  mechanic_repair_bills_anonymized: 'Completed workshop repair invoices preserved for accounting compliance with personal data anonymized.',
  service_bookings_anonymized: 'Historical completed/cancelled service bookings preserved with personal notes and contact data anonymized.',
  ride_bookings_anonymized: 'Completed/cancelled ride records preserved for trip accounting with personal identifiers anonymized.',
  cardano_testnet_receipts_detached: 'Non-PII cryptographic receipt commitments detached from your account.',
  midnight_testnet_proofs_detached: 'Non-PII verification commitments detached from your account.',
  audit_logs_detached: 'Platform security audit trail preserved with your account identifier removed.'
};

export function registerAccountDeletionRoutes(app: Express, deps: AccountDeletionDeps) {
  const scheduledRetries = new Set<string>();

  const scheduleBackgroundRetry = (jobId: string, delayMs = 4000) => {
    if (!jobId || scheduledRetries.has(jobId)) return;
    scheduledRetries.add(jobId);
    const timer = setTimeout(async () => {
      scheduledRetries.delete(jobId);
      const supabaseAdmin = deps.getSupabaseAdmin();
      if (!supabaseAdmin) return;
      try {
        const { data: jobRow } = await supabaseAdmin
          .from('account_deletion_jobs')
          .select('*')
          .eq('id', jobId)
          .maybeSingle();
        if (!jobRow || jobRow.status === 'completed') return;
        await processAccountDeletionJob(supabaseAdmin, deps, jobRow);
      } catch (err: any) {
        console.warn('[Account Deletion Retry] Background retry error:', err?.message || err);
      }
    }, delayMs);
    timer.unref?.();
  };

  // Helper to resolve + verify eligible signed-in user
  const authorizeSelfAccountAction = async (req: Request, res: Response) => {
    const supabaseAdmin = deps.getSupabaseAdmin();
    if (!supabaseAdmin) {
      res.status(503).json({ success: false, error: 'Database service is unavailable on server.' });
      return null;
    }

    const auth = await deps.authenticateBearerToken(supabaseAdmin, req);
    if (!auth.ok || !auth.user) {
      res.status(401).json({ success: false, error: auth.error || 'Authentication required.' });
      return null;
    }

    const user = auth.user;
    const userId = String(user.id || '').trim();

    const crossViolation = getCrossAccountParamViolation(req, userId);
    if (crossViolation) {
      res.status(403).json({ success: false, code: 'CROSS_ACCOUNT_FORBIDDEN', error: crossViolation });
      return null;
    }

    const profile = await deps.getProfileByUserId(supabaseAdmin, userId);
    const trusted = await deps.resolveTrustedAccountAccess(supabaseAdmin, userId, user, profile);

    if (
      trusted?.isMasterAdmin ||
      deps.isMasterAdminEmail(user.email) ||
      trusted?.accountType === 'master_admin' ||
      trusted?.role === 'master_admin'
    ) {
      res.status(403).json({
        success: false,
        code: 'MASTER_ADMIN_PROTECTED',
        error: 'The Master Admin account is permanently protected and cannot be self-deleted.'
      });
      return null;
    }

    if (trusted?.isPlatformApprover || trusted?.accountType === 'platform_approver') {
      res.status(403).json({
        success: false,
        code: 'PLATFORM_APPROVER_PROTECTED',
        error: 'Delegated platform approver accounts cannot be self-deleted without Master Admin review.'
      });
      return null;
    }

    return { supabaseAdmin, user, userId, profile, trusted };
  };

  // 1. Pre-flight Eligibility, Active-Transaction Blocker & Scope Preview
  app.get('/api/account/deletion-preview', async (req: Request, res: Response) => {
    const ctx = await authorizeSelfAccountAction(req, res);
    if (!ctx) return;
    const { supabaseAdmin, user, userId, profile, trusted } = ctx;

    try {
      const { ownedStores, ownedProviders } = await resolveOwnedTenants(supabaseAdmin, userId, trusted);
      const ownedStoreIds = ownedStores.map((s) => s.id);
      const ownedProviderIds = ownedProviders.map((p) => p.id);

      const blockers = await evaluateAccountDeletionBlockers(
        supabaseAdmin,
        deps,
        userId,
        ownedStoreIds,
        ownedProviderIds
      );

      let resumableJob: any = null;
      const { data: jobData, error: jobErr } = await supabaseAdmin
        .from('account_deletion_jobs')
        .select('id, status, pending_imagekit_cleanup, last_error, updated_at')
        .eq('subject_user_id', userId)
        .in('status', ['deleting_imagekit_assets', 'cleanup_failed', 'deleting_auth_user'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (jobErr) {
        if (isMissingTableOrColumnErr(jobErr)) {
          return res.status(503).json({
            success: false,
            code: 'MIGRATION_REQUIRED',
            error: 'Account deletion database table is not yet initialized. Apply the latest account deletion migration first.'
          });
        }
        throw jobErr;
      }

      if (jobData) {
        resumableJob = {
          id: jobData.id,
          status: jobData.status,
          pendingAssetCount: Array.isArray(jobData.pending_imagekit_cleanup) ? jobData.pending_imagekit_cleanup.length : 0,
          lastError: jobData.last_error || null,
          updatedAt: jobData.updated_at
        };
      }

      let appsCollection: any[] = [];
      try {
        appsCollection = await deps.getSupabaseCollection(supabaseAdmin, 'marketplace-applications');
      } catch { /* ignore */ }

      const ik = deps.getImageKitClient();
      const imagekitAssetIds = await collectOwnedImageKitFileIds(
        supabaseAdmin,
        ik,
        userId,
        ownedStoreIds,
        ownedProviderIds,
        profile,
        appsCollection
      );

      const willDelete: string[] = [
        'Your Supabase login credentials, active session, profile details, phone number, and saved addresses.',
        'Web Push notification subscriptions, trip plans, mental wellbeing sessions, crop health assessments, and AI video/search jobs.',
        'Your submitted reviews and personal preferences.'
      ];
      if (ownedStoreIds.length > 0) {
        willDelete.push(`Your store profile (${ownedStores.map((s) => s.name).join(', ')}), product catalog, inventory counts, and store media.`);
      }
      if (ownedProviderIds.length > 0) {
        willDelete.push(`Your service provider record (${ownedProviders.map((p) => p.name).join(', ')}), published listings, portfolios, packages, and pending partner application.`);
      } else if (trusted.accountType !== 'customer' && trusted.accountType !== 'job_seeker') {
        willDelete.push(`Your ${trusted.approvalStatus || 'pending'} partner application and onboarding profile details.`);
      }
      if (trusted.accountType === 'driver' || trusted.isDriver) {
        willDelete.push('Your driver profile and live location status.');
      }
      if (imagekitAssetIds.length > 0) {
        willDelete.push(`${imagekitAssetIds.length} uploaded ImageKit media file${imagekitAssetIds.length > 1 ? 's' : ''} owned by your account.`);
      }

      const willRetainAnonymized: string[] = [
        'Completed or cancelled marketplace orders and POS sales receipts are preserved for financial and buyer/merchant accounting with your personal identity and contact details anonymized.',
        'Historical completed/cancelled service bookings and ride records remain in anonymized form without your name, phone, email, or notes.',
        'A non-identifying deletion audit record (hashed account reference and category counts only) is retained for compliance.'
      ];

      return res.json({
        success: true,
        eligible: blockers.length === 0,
        accountSummary: {
          email: user.email || profile?.email || '',
          accountType: trusted.accountType,
          approvalStatus: trusted.approvalStatus,
          providerType: trusted.providerType || null,
          ownedStores,
          ownedProviders,
          imagekitAssetCount: imagekitAssetIds.length
        },
        blockers,
        resumableJob,
        disclosures: {
          confirmPhrase: ACCOUNT_DELETION_CONFIRM_PHRASE,
          willDelete,
          willRetainAnonymized
        }
      });
    } catch (err: any) {
      const classified = deps.classifySupabaseError(err, 'account_deletion_jobs');
      return res.status(classified.status).json({
        success: false,
        code: classified.code,
        error: classified.error
      });
    }
  });

  // 2. Password Re-authentication Verification
  app.post('/api/account/reauthenticate', async (req: Request, res: Response) => {
    const ctx = await authorizeSelfAccountAction(req, res);
    if (!ctx) return;
    const { user, userId } = ctx;

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      return res.status(400).json({
        success: false,
        error: 'Enter your current password to verify your identity.'
      });
    }

    const email = String(user.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({
        success: false,
        error: 'Your account has no registered email for password verification.'
      });
    }

    const { supabaseUrl, serviceKey, anonKey } = deps.resolveSupabaseConfig();
    if (!supabaseUrl || !anonKey) {
      return res.status(503).json({
        success: false,
        error: 'Authentication verification service is not configured on the server.'
      });
    }

    try {
      const statelessClient = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      });
      const { data: verifyData, error: verifyError } = await statelessClient.auth.signInWithPassword({
        email,
        password
      });
      if (verifyError || !verifyData?.user || verifyData.user.id !== userId) {
        return res.status(401).json({
          success: false,
          code: 'REAUTH_FAILED',
          error: 'Incorrect password. Re-authentication failed and no account data was changed.'
        });
      }

      const secret = deriveReauthSecret(serviceKey);
      const minted = createReauthToken(userId, secret);
      return res.json({
        success: true,
        reauthToken: minted.token,
        expiresAt: minted.expiresAt
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Unable to verify your password right now.'
      });
    }
  });

  // 3. Permanent Account Deletion Execution (Protected, Re-Auth Required, Retry-Safe)
  app.post('/api/account/delete', async (req: Request, res: Response) => {
    const ctx = await authorizeSelfAccountAction(req, res);
    if (!ctx) return;
    const { supabaseAdmin, userId, profile, trusted } = ctx;

    if (req.body?.explicitConfirmed !== true) {
      return res.status(400).json({
        success: false,
        error: 'Explicit confirmation checkbox acceptance is required before deleting your account.'
      });
    }

    const phrase = String(req.body?.confirmPhrase || '').trim();
    if (phrase !== ACCOUNT_DELETION_CONFIRM_PHRASE) {
      return res.status(400).json({
        success: false,
        error: `Type "${ACCOUNT_DELETION_CONFIRM_PHRASE}" exactly to confirm permanent deletion.`
      });
    }

    const { serviceKey } = deps.resolveSupabaseConfig();
    const reauthCheck = verifyReauthToken(req.body?.reauthToken, userId, deriveReauthSecret(serviceKey));
    if (!reauthCheck.valid) {
      return res.status(401).json({
        success: false,
        code: 'REAUTH_REQUIRED',
        error: reauthCheck.reason || 'Recent re-authentication is required.'
      });
    }

    try {
      // Check if there is already an interrupted cleanup job for this user
      const { data: existingJob, error: jobLookupErr } = await supabaseAdmin
        .from('account_deletion_jobs')
        .select('*')
        .eq('subject_user_id', userId)
        .in('status', ['queued', 'anonymizing_and_deleting_db', 'deleting_imagekit_assets', 'deleting_auth_user', 'cleanup_failed'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (jobLookupErr) {
        if (isMissingTableOrColumnErr(jobLookupErr)) {
          return res.status(503).json({
            success: false,
            code: 'MIGRATION_REQUIRED',
            error: 'Account deletion database migration is not yet applied on Supabase.'
          });
        }
        throw jobLookupErr;
      }

      const { ownedStores, ownedProviders } = await resolveOwnedTenants(supabaseAdmin, userId, trusted);
      const ownedStoreIds = ownedStores.map((s) => s.id);
      const ownedProviderIds = ownedProviders.map((p) => p.id);

      // Only check blockers if we haven't already passed DB deletion in a resumable job
      const alreadyDeletedDb = Boolean(
        existingJob && ['deleting_imagekit_assets', 'cleanup_failed', 'deleting_auth_user'].includes(existingJob.status)
      );
      if (!alreadyDeletedDb) {
        const blockers = await evaluateAccountDeletionBlockers(
          supabaseAdmin,
          deps,
          userId,
          ownedStoreIds,
          ownedProviderIds
        );
        if (blockers.length > 0) {
          return res.status(409).json({
            success: false,
            code: 'ACTIVE_TRANSACTIONS_BLOCKED',
            blockers,
            error: blockers.map((b) => b.title).join('; ') + '. Resolve active transactions before deleting your account.'
          });
        }
      }

      let job = existingJob;
      if (!job) {
        let appsCollection: any[] = [];
        try {
          appsCollection = await deps.getSupabaseCollection(supabaseAdmin, 'marketplace-applications');
        } catch { /* ignore */ }

        const ik = deps.getImageKitClient();
        const assetIds = await collectOwnedImageKitFileIds(
          supabaseAdmin,
          ik,
          userId,
          ownedStoreIds,
          ownedProviderIds,
          profile,
          appsCollection
        );

        const { data: insertedJob, error: insertErr } = await supabaseAdmin
          .from('account_deletion_jobs')
          .insert({
            user_id_hash: sha256Hex(userId),
            subject_user_id: userId,
            account_type: String(trusted.accountType || 'customer'),
            status: 'queued',
            imagekit_file_ids: assetIds,
            pending_imagekit_cleanup: assetIds
          })
          .select('*')
          .single();

        if (insertErr || !insertedJob) {
          throw insertErr || new Error('Failed to create durable account deletion job.');
        }
        job = insertedJob;
      }

      const outcome = await processAccountDeletionJob(supabaseAdmin, deps, job, {
        userId,
        ownedStores,
        ownedProviders
      });

      if (!outcome.complete) {
        if (outcome.retryable) {
          scheduleBackgroundRetry(job.id);
        }
        return res.status(outcome.statusCode).json({
          success: false,
          complete: false,
          accountDeleted: false,
          retryable: outcome.retryable,
          jobId: job.id,
          jobStatus: outcome.jobStatus,
          pendingAssetCount: outcome.pendingAssetCount,
          imagekitDeletedCount: outcome.imagekitDeletedCount,
          error: outcome.error || 'Account deletion cleanup could not finish cleanly and requires retry.'
        });
      }

      return res.json({
        success: true,
        complete: true,
        accountDeleted: true,
        imagekitDeletedCount: outcome.imagekitDeletedCount,
        deletionCounts: outcome.deletionCounts,
        retainedCategories: outcome.retainedCategories,
        retainedSummaries: outcome.retainedCategories.map((c) => RETAINED_CATEGORY_LABELS[c] || c),
        message: 'Your account and personal data have been permanently deleted, and all verified media assets were removed.'
      });
    } catch (err: any) {
      console.error('[Account Deletion] Error:', err?.message || err);
      const classified = deps.classifySupabaseError(err, 'account_deletion_jobs');
      return res.status(classified.status).json({
        success: false,
        complete: false,
        accountDeleted: false,
        error: classified.error || err?.message || 'Account deletion failed. No completion was confirmed.'
      });
    }
  });

  // 4. Retry Interrupted / Partial Account Cleanup Job
  app.post('/api/account/retry-cleanup', async (req: Request, res: Response) => {
    const ctx = await authorizeSelfAccountAction(req, res);
    if (!ctx) return;
    const { supabaseAdmin, userId, trusted } = ctx;

    try {
      const { data: job, error: jobErr } = await supabaseAdmin
        .from('account_deletion_jobs')
        .select('*')
        .eq('subject_user_id', userId)
        .in('status', ['deleting_imagekit_assets', 'cleanup_failed', 'deleting_auth_user'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (jobErr) throw jobErr;
      if (!job) {
        return res.status(404).json({
          success: false,
          error: 'No pending account cleanup job found for your account.'
        });
      }

      const { ownedStores, ownedProviders } = await resolveOwnedTenants(supabaseAdmin, userId, trusted);
      const outcome = await processAccountDeletionJob(supabaseAdmin, deps, job, {
        userId,
        ownedStores,
        ownedProviders
      });

      if (!outcome.complete) {
        if (outcome.retryable) scheduleBackgroundRetry(job.id);
        return res.status(outcome.statusCode).json({
          success: false,
          complete: false,
          accountDeleted: false,
          retryable: outcome.retryable,
          jobId: job.id,
          jobStatus: outcome.jobStatus,
          pendingAssetCount: outcome.pendingAssetCount,
          imagekitDeletedCount: outcome.imagekitDeletedCount,
          error: outcome.error
        });
      }

      return res.json({
        success: true,
        complete: true,
        accountDeleted: true,
        imagekitDeletedCount: outcome.imagekitDeletedCount,
        deletionCounts: outcome.deletionCounts,
        retainedCategories: outcome.retainedCategories,
        retainedSummaries: outcome.retainedCategories.map((c) => RETAINED_CATEGORY_LABELS[c] || c),
        message: 'Pending media and login cleanup has now completed and been verified.'
      });
    } catch (err: any) {
      const classified = deps.classifySupabaseError(err, 'account_deletion_jobs');
      return res.status(classified.status).json({
        success: false,
        complete: false,
        error: classified.error
      });
    }
  });
}
