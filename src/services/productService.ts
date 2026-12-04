/**
 * Findora AI: Product & POS Persistence Service
 * Interacts with Supabase database for persistent stores, products, images, and POS transactions.
 */
import { Product, ProductImage, Store, PosOrder, PosOrderItem, Order } from '../types';
import { getSupabaseClient } from '../utils/supabaseClient';
import {
  sanitizeUserErrorMessage,
  FRIENDLY_LISTINGS_ERROR,
  FRIENDLY_SERVICE_UNAVAILABLE_ERROR
} from '../utils/safeErrorMessages';

const authHeaders = async (headers: Record<string, string> = {}) => {
  const client = getSupabaseClient();
  const { data } = client ? await client.auth.getSession() : { data: { session: null } };
  return { ...headers, ...(data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {}) };
};

export type ProductErrorType =
  | 'missing_table'
  | 'missing_column'
  | 'permission_denied'
  | 'validation_or_constraint'
  | 'network_error'
  | 'database_error'
  | 'config_error';

export class ProductPersistenceError extends Error {
  code?: string;
  errorType: ProductErrorType;
  httpStatus?: number;
  isNetworkError?: boolean;

  constructor(
    message: string,
    opts: {
      code?: string;
      errorType?: ProductErrorType;
      httpStatus?: number;
      isNetworkError?: boolean;
    } = {}
  ) {
    super(message);
    this.name = 'ProductPersistenceError';
    this.code = opts.code;
    this.errorType = opts.errorType || 'database_error';
    this.httpStatus = opts.httpStatus;
    this.isNetworkError = opts.isNetworkError;
  }
}

function classifyClientErrorPayload(
  resStatus: number,
  data: any,
  fallbackMessage: string
): ProductPersistenceError {
  const safeMsg = sanitizeUserErrorMessage(data?.error || data?.message, fallbackMessage);
  const rawCode = data?.code ? String(data.code) : undefined;
  let errorType: ProductErrorType = data?.errorType || 'database_error';

  if (!data?.errorType) {
    if (resStatus === 401 || resStatus === 403 || rawCode === '42501') {
      errorType = 'permission_denied';
    } else if (resStatus === 400 || resStatus === 409 || /^(22|23)/i.test(rawCode || '')) {
      errorType = 'validation_or_constraint';
    } else if (resStatus >= 500) {
      errorType = 'database_error';
    }
  } else if (resStatus === 401 && data.errorType === 'authentication') {
    errorType = 'permission_denied';
  }

  return new ProductPersistenceError(safeMsg, {
    code: rawCode && !/^(42501|42P01|42703|PGRST)/i.test(rawCode) ? rawCode : undefined,
    errorType,
    httpStatus: resStatus
  });
}

async function performJsonFetch(input: string, init?: RequestInit, networkErrorLabel = 'Network request failed'): Promise<{ res: Response; data: any }> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch (err: any) {
    throw new ProductPersistenceError(`${networkErrorLabel}: ${err?.message || 'Unable to reach server.'}`, {
      errorType: 'network_error',
      isNetworkError: true
    });
  }
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

export interface SaveProductPayload {
  id?: string;
  storeId: string;
  categoryId: Product['categoryId'];
  title: string;
  brand?: string;
  aliases?: string[];
  attributes?: Record<string, any>;
  unitSpec?: string;
  sku?: string;
  basePrice: number;
  currency: string;
  stockState: Product['stockState'];
  quantityAvailable: number;
  images: ProductImage[];
  isPrimaryImageIndex?: number;
  isPublished?: boolean;
  deliveryAvailable?: boolean;
  deliveryEligible?: boolean;
}

const NON_PRODUCTION_PROVENANCE = new Set([
  'demo',
  'demo_fixture',
  'mock',
  'mock_fixture',
  'test',
  'test_fixture',
  'seed'
]);

const isNonProductionClientProduct = (row: any): boolean => {
  if (!row || typeof row !== 'object') return false;
  if (row.is_demo === true || row.isDemo === true || row.is_mock === true || row.isMock === true) {
    return true;
  }
  const prov = String(row.provenance || row.attributes?.provenance || '').trim().toLowerCase();
  const src = String(row.source || row.attributes?.source || '').trim().toLowerCase();
  return NON_PRODUCTION_PROVENANCE.has(prov) || NON_PRODUCTION_PROVENANCE.has(src);
};

export class ProductService {
  /**
   * Fetch all products from Supabase via server API.
   * Throws an Error on failed DB/HTTP requests rather than silently returning [].
   */
  static async fetchProducts(storeId?: string): Promise<Product[]> {
    const url = storeId ? `/api/products?storeId=${encodeURIComponent(storeId)}` : '/api/products';
    const res = await fetch(url, {
      cache: 'no-store',
      ...(storeId ? { headers: await authHeaders() } : {})
    });
    const json = await res.json().catch(() => ({}));

    if (!res.ok || !json.success || !Array.isArray(json.products)) {
      throw new Error(sanitizeUserErrorMessage(json.error, FRIENDLY_LISTINGS_ERROR));
    }

    return json.products
      .filter((row: any) => !isNonProductionClientProduct(row))
      .map((row: any): Product => this.mapProductRow(row));
  }

  static mapProductRow(row: any): Product {
    let parsedImages: ProductImage[] = [];
    if (Array.isArray(row.images) && row.images.length > 0) {
      parsedImages = row.images;
    } else if (row.image_url) {
      parsedImages = [{
        id: `img_${row.id}`,
        url: row.image_url,
        fileId: row.imagekit_file_id || undefined,
        filePath: row.imagekit_file_path || undefined,
        thumbnailUrl: row.image_url,
        isPrimary: true,
        sortOrder: 1,
        altText: row.title
      }];
    }

    const avgRating = row.averageRating ?? row.average_rating ?? null;
    const revCount = Number(row.reviewCount ?? row.review_count ?? 0);

    return {
      id: row.id,
      storeId: row.store_id,
      categoryId: row.category_id || row.categoryId || 'groceries',
      title: row.title,
      description: row.description || row.short_description || row.attributes?.description || '',
      brand: row.brand || '',
      aliases: Array.isArray(row.aliases) ? row.aliases : [],
      attributes: row.attributes || {},
      unitSpec: row.unit_spec || row.unitSpec || '',
      sku: row.sku || '',
      basePrice: Number(row.base_price ?? row.basePrice ?? 0),
      currency: row.currency || 'LKR',
      stockState: row.stock_state || row.stockState || 'out_of_stock',
      quantityAvailable: Number(row.quantity_available ?? row.quantityAvailable ?? 0),
      images: parsedImages,
      isPrimaryImageIndex: parsedImages.findIndex(i => i.isPrimary) >= 0 ? parsedImages.findIndex(i => i.isPrimary) : 0,
      isPublished: row.is_published !== false,
      isArchived: Boolean(row.is_archived),
      provenance: row.provenance || row.source || 'merchant_portal',
      hasCustomImages: parsedImages.some(i => Boolean(i.fileId)),
      lastUpdatedAt: row.updated_at || row.created_at || new Date().toISOString(),
      deliveryAvailable: row.delivery_available !== undefined && row.delivery_available !== null ? Boolean(row.delivery_available) : Boolean(row.delivery_eligible ?? true),
      deliveryEligible: row.delivery_available !== undefined && row.delivery_available !== null ? Boolean(row.delivery_available) : Boolean(row.delivery_eligible ?? true),
      averageRating: avgRating != null ? Number(avgRating) : null,
      reviewCount: Number.isFinite(revCount) ? revCount : 0
    };
  }

  /**
   * Fetch single published product by ID from Supabase via server API
   */
  static async fetchProductById(productId: string): Promise<Product> {
    const res = await fetch(`/api/products/${encodeURIComponent(productId)}`, {
      cache: 'no-store'
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success || !json.product) {
      throw new Error(sanitizeUserErrorMessage(json.error, 'This product is currently unavailable.'));
    }
    return this.mapProductRow(json.product);
  }

  /**
   * Ensure the store record exists in Supabase to fulfill foreign key constraints
   */
  static async ensureStoreExists(store: Store): Promise<void> {
    const { res, data } = await performJsonFetch(
      '/api/stores',
      {
        method: 'POST',
        headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(store)
      },
      `Network error while verifying store "${store.name}"`
    );
    if (!res.ok || !data.success) {
      throw classifyClientErrorPayload(
        res.status,
        data,
        FRIENDLY_SERVICE_UNAVAILABLE_ERROR
      );
    }
  }

  /**
   * Fetch approved, publicly listed stores from server API (uses server-only service_role and minimum-field projection)
   */
  static async fetchStores(): Promise<Store[]> {
    const res = await fetch('/api/stores', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && Array.isArray(data.stores)) {
      return data.stores.map((row: any): Store => this.mapStoreRow(row));
    }
    throw new Error(sanitizeUserErrorMessage(data.error, FRIENDLY_LISTINGS_ERROR));
  }

  /**
   * Fetch authenticated merchant's own store(s) strictly by signed-in Auth user UUID via server API
   */
  static async fetchMyStores(): Promise<{
    stores: Store[];
    storeId: string | null;
    missingStoreLink?: boolean;
    error?: string;
  }> {
    const client = getSupabaseClient();
    const { data: sessionData } = client ? await client.auth.getSession() : { data: { session: null } };
    if (!sessionData?.session?.access_token) {
      return { stores: [], storeId: null };
    }

    try {
      const res = await fetch('/api/stores/my', {
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${sessionData.session.access_token}`
        }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && Array.isArray(data.stores)) {
        return {
          stores: data.stores.map((row: any): Store => this.mapStoreRow(row)),
          storeId: data.storeId || null,
          missingStoreLink: Boolean(data.missingStoreLink)
        };
      }
      return {
        stores: [],
        storeId: null,
        error: sanitizeUserErrorMessage(data.error, 'Unable to load your store details right now. Please try again.')
      };
    } catch (err: any) {
      return {
        stores: [],
        storeId: null,
        error: 'Network error while checking your merchant store link.'
      };
    }
  }

  /**
   * Trigger server-side idempotent linking/recovery for an already-approved store_admin
   */
  static async relinkMyApprovedStore(): Promise<{
    success: boolean;
    store?: Store;
    storeId?: string;
    error?: string;
  }> {
    try {
      const headers = await authHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/stores/relink-approved', {
        method: 'POST',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to verify your store link right now. Please try again.')
        };
      }
      return {
        success: true,
        store: data.store ? this.mapStoreRow(data.store) : undefined,
        storeId: data.storeId
      };
    } catch (err: any) {
      return {
        success: false,
        error: 'Network error while verifying your merchant store.'
      };
    }
  }

  private static mapStoreRow(row: any): Store {
    const rawLat = row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : (row.geo_lat !== null && row.geo_lat !== undefined ? Number(row.geo_lat) : undefined);
    const rawLng = row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : (row.geo_lng !== null && row.geo_lng !== undefined ? Number(row.geo_lng) : undefined);
    const hasValidCoords = typeof rawLat === 'number' && !isNaN(rawLat) && typeof rawLng === 'number' && !isNaN(rawLng);
    const lat = hasValidCoords ? rawLat : undefined;
    const lng = hasValidCoords ? rawLng : undefined;
    const radius = Number(row.service_radius_km ?? 15);
    const physicalAddr = row.physical_address || row.address || '';
    const formattedAddr = row.formatted_address || physicalAddr || [row.city, row.country].filter(Boolean).join(', ');
    const ownerUserId = row.owner_user_id || row.ownerUserId || row.owner_id || undefined;
    const nativeCurrency = String(row.native_currency || row.currency || 'LKR').toUpperCase().slice(0, 3);

    return {
      id: row.id,
      ownerUserId,
      name: row.name,
      slug: row.slug || `store-${String(row.id || '').slice(0, 8)}`,
      description: row.description || '',
      retailCategory: (row.retail_category || row.retailCategory || 'all') as any,
      nativeCurrency,
      contactEmail: row.contact_email || '',
      contactPhone: row.contact_phone || '',
      taxId: row.tax_id || '',
      status: row.status,
      createdAt: row.created_at,
      serviceRadiusKm: radius,
      latitude: lat,
      longitude: lng,
      formattedAddress: formattedAddr,
      placeId: row.place_id || undefined,
      location: {
        id: `loc_${row.id}`,
        storeId: row.id,
        physicalAddress: physicalAddr,
        formattedAddress: formattedAddr,
        placeId: row.place_id || undefined,
        city: row.city || '',
        postalCode: row.postal_code || '',
        country: row.country || '',
        province: row.province || '',
        district: row.district || '',
        locationId: row.location_id,
        openingHours: row.opening_hours || '',
        geoCoords: hasValidCoords ? { lat: lat!, lng: lng! } : undefined,
        serviceArea: { type: 'radius', radiusKm: radius },
        deliveryFeeRules: {
          baseFee: Number(row.base_delivery_fee ?? 0),
          minOrder: Number(row.min_order ?? 0),
          freeDeliveryThreshold: Number(row.free_delivery_threshold ?? 0)
        },
        pickupEnabled: row.pickup_enabled ?? true
      }
    };
  }

  /**
   * Insert a new product into Supabase with ImageKit image metadata
   */
  static async createProduct(payload: SaveProductPayload, store?: Store): Promise<Product> {
    const isUuid = typeof payload.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.id);
    const newId = isUuid
      ? payload.id!
      : (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`);
    const now = new Date().toISOString();

    const { res: response, data: result } = await performJsonFetch(
      '/api/products',
      {
        method: 'POST',
        headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          id: newId,
          storeId: payload.storeId,
          categoryId: payload.categoryId,
          title: payload.title,
          brand: payload.brand || '',
          aliases: payload.aliases || [],
          attributes: payload.attributes || {},
          unitSpec: payload.unitSpec || '',
          sku: payload.sku || `SKU-${Date.now().toString().slice(-6)}`,
          basePrice: payload.basePrice,
          currency: payload.currency,
          stockState: payload.stockState,
          quantityAvailable: payload.quantityAvailable,
          images: payload.images,
          isPublished: payload.isPublished ?? true,
          isArchived: false,
          deliveryAvailable: payload.deliveryAvailable ?? payload.deliveryEligible ?? true,
          deliveryEligible: payload.deliveryAvailable ?? payload.deliveryEligible ?? true
        })
      },
      'Network error while saving product'
    );

    if (!response.ok || !result.success) {
      throw classifyClientErrorPayload(
        response.status,
        result,
        FRIENDLY_SERVICE_UNAVAILABLE_ERROR
      );
    }

    const row = result.product;
    const isDelivery = row.delivery_available !== undefined && row.delivery_available !== null
      ? Boolean(row.delivery_available)
      : (row.delivery_eligible !== undefined && row.delivery_eligible !== null ? Boolean(row.delivery_eligible) : (payload.deliveryAvailable ?? true));

    return {
      id: row.id || newId,
      storeId: row.store_id || payload.storeId,
      categoryId: row.category_id || payload.categoryId,
      title: row.title || payload.title,
      brand: row.brand || payload.brand,
      aliases: row.aliases || payload.aliases || [],
      attributes: row.attributes || payload.attributes || {},
      unitSpec: row.unit_spec || payload.unitSpec,
      sku: row.sku || payload.sku,
      basePrice: Number(row.base_price ?? payload.basePrice),
      currency: row.currency || payload.currency,
      stockState: row.stock_state || payload.stockState,
      quantityAvailable: Number(row.quantity_available ?? payload.quantityAvailable),
      images: Array.isArray(row.images) && row.images.length > 0 ? row.images : payload.images,
      isPrimaryImageIndex: payload.isPrimaryImageIndex ?? 0,
      isPublished: row.is_published !== false,
      isArchived: Boolean(row.is_archived),
      provenance: 'merchant_portal',
      hasCustomImages: payload.images.some(i => Boolean(i.fileId)),
      lastUpdatedAt: row.updated_at || now,
      deliveryAvailable: isDelivery,
      deliveryEligible: isDelivery
    };
  }

  /**
   * Update an existing product and its images in Supabase
   */
  static async updateProduct(productId: string, updates: Partial<Product>): Promise<Product | void> {
    const { res, data } = await performJsonFetch(
      `/api/products/${encodeURIComponent(productId)}`,
      {
        method: 'PUT',
        headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(updates)
      },
      'Network error while updating product'
    );
    if (!res.ok || !data.success) {
      throw classifyClientErrorPayload(
        res.status,
        data,
        FRIENDLY_SERVICE_UNAVAILABLE_ERROR
      );
    }
    if (data.product) {
      return this.mapProductRow(data.product);
    }
  }

  /**
   * Soft-archive a product in Supabase
   */
  static async archiveProduct(productId: string): Promise<void> {
    const { res, data } = await performJsonFetch(
      `/api/products/${encodeURIComponent(productId)}`,
      {
        method: 'DELETE',
        headers: await authHeaders()
      },
      'Network error while archiving product'
    );
    if (!res.ok || !data.success) {
      throw classifyClientErrorPayload(
        res.status,
        data,
        FRIENDLY_SERVICE_UNAVAILABLE_ERROR
      );
    }
  }

  /**
   * Record a Point-of-Sale (POS) sale in Supabase and decrement inventory
   */
  static async recordPosSale(posOrder: PosOrder): Promise<{ success: boolean; error?: string; order?: PosOrder }> {
    try {
      const res = await fetch('/api/pos/orders', {
        method: 'POST',
        headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          orderId: posOrder.id,
          idempotencyKey: posOrder.idempotencyKey || posOrder.id,
          storeId: posOrder.storeId,
          cashierId: posOrder.cashierId,
          cashierName: posOrder.cashierName,
          paymentMethod: posOrder.paymentMethod,
          subtotal: posOrder.subtotal,
          discountAmount: posOrder.discountAmount || 0,
          totalAmount: posOrder.totalAmount,
          amountTendered: posOrder.amountTendered,
          changeDue: posOrder.changeDue,
          customerName: posOrder.customerName,
          customerPhone: posOrder.customerPhone,
          currency: posOrder.currency,
          items: posOrder.items
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to record POS sale right now. Please try again.')
        };
      }

      return { success: true, order: data.order };
    } catch (err: any) {
      console.warn('Error recording POS sale:', err);
      return { success: false, error: 'Network error recording POS sale.' };
    }
  }

  /**
   * Fetch POS orders for store from Supabase
   */
  static async fetchPosOrders(storeId?: string): Promise<PosOrder[]> {
    const url = storeId ? `/api/pos/orders?storeId=${encodeURIComponent(storeId)}` : '/api/pos/orders';
    const res = await fetch(url, { headers: await authHeaders(), cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !Array.isArray(data.orders)) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Unable to load POS orders right now.'));
    }
    return data.orders;
  }

  /**
   * Fetch customer marketplace orders from Supabase
   */
  static async fetchOrders(storeId?: string): Promise<Order[]> {
    const url = storeId ? `/api/orders?storeId=${encodeURIComponent(storeId)}` : '/api/orders';
    const res = await fetch(url, { headers: await authHeaders(), cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !Array.isArray(data.orders)) {
      throw new Error(sanitizeUserErrorMessage(data.error, 'Unable to load orders right now.'));
    }
    return data.orders;
  }
}
