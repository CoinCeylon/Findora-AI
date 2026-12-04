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
import { getSupabaseClient } from '../utils/supabaseClient';
import {
  sanitizeUserErrorMessage,
  sanitizeSectionErrors,
  PortalSectionErrors,
  FRIENDLY_SERVICE_UNAVAILABLE_ERROR
} from '../utils/safeErrorMessages';

const getAuthHeaders = async (extra: Record<string, string> = {}) => {
  const client = getSupabaseClient();
  const { data } = client ? await client.auth.getSession() : { data: { session: null } };
  return {
    ...extra,
    ...(data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {})
  };
};

export interface HospitalityPortalPayload {
  success: boolean;
  provider?: ServiceProvider;
  hospitalityDetails?: HospitalityDetails;
  menuItems: HospitalityMenuItem[];
  services: ServiceListing[];
  bookingsAndOrders: HospitalityOrderBooking[];
  posOrders: HospitalityPosOrder[];
  sectionErrors?: PortalSectionErrors;
  stats?: {
    activeMenuItems: number;
    totalMenuItems: number;
    activeServices: number;
    totalServices: number;
    openOrdersAndBookings: number;
    totalOrdersAndBookings: number;
    posBillsCount: number;
    posRevenue: number;
  };
  error?: string;
  code?: string;
}

export class HospitalityService {
  static async fetchPortal(providerId?: string): Promise<HospitalityPortalPayload> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/hospitality/portal${qs}`, {
        headers,
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          menuItems: [],
          services: [],
          bookingsAndOrders: [],
          posOrders: [],
          error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR),
          code: typeof data.code === 'string' && !/^(42501|42P01|42703|PGRST)/i.test(data.code) ? data.code : undefined
        };
      }
      return {
        success: true,
        provider: data.provider,
        hospitalityDetails: data.hospitalityDetails,
        menuItems: Array.isArray(data.menuItems) ? data.menuItems : [],
        services: Array.isArray(data.services) ? data.services : [],
        bookingsAndOrders: Array.isArray(data.bookingsAndOrders) ? data.bookingsAndOrders : [],
        posOrders: Array.isArray(data.posOrders) ? data.posOrders : [],
        sectionErrors: sanitizeSectionErrors(data.sectionErrors),
        stats: data.stats
      };
    } catch (err: any) {
      return {
        success: false,
        menuItems: [],
        services: [],
        bookingsAndOrders: [],
        posOrders: [],
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateProfile(payload: Record<string, any>): Promise<{
    success: boolean;
    provider?: ServiceProvider;
    hospitalityDetails?: HospitalityDetails;
    error?: string;
  }> {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/hospitality/profile', {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, error: sanitizeUserErrorMessage(data.error, 'Failed to save profile. Please try again.') };
    }
    return {
      success: true,
      provider: data.provider,
      hospitalityDetails: data.hospitalityDetails
    };
  }

  static async createMenuItem(payload: Partial<HospitalityMenuItem>): Promise<{
    success: boolean;
    item?: HospitalityMenuItem;
    error?: string;
  }> {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/hospitality/menu-items', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.item) {
      return { success: false, error: sanitizeUserErrorMessage(data.error, 'Failed to create menu item. Please try again.') };
    }
    return { success: true, item: data.item };
  }

  static async updateMenuItem(
    id: string,
    payload: Partial<HospitalityMenuItem>
  ): Promise<{
    success: boolean;
    item?: HospitalityMenuItem;
    error?: string;
  }> {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/hospitality/menu-items/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.item) {
      return { success: false, error: sanitizeUserErrorMessage(data.error, 'Failed to update menu item. Please try again.') };
    }
    return { success: true, item: data.item };
  }

  static async deleteMenuItem(id: string, providerId?: string): Promise<{ success: boolean; error?: string }> {
    const headers = await getAuthHeaders();
    const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
    const res = await fetch(`/api/hospitality/menu-items/${encodeURIComponent(id)}${qs}`, {
      method: 'DELETE',
      headers
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, error: sanitizeUserErrorMessage(data.error, 'Failed to delete menu item. Please try again.') };
    }
    return { success: true };
  }

  static async createService(payload: Record<string, any>): Promise<{
    success: boolean;
    service?: ServiceListing;
    error?: string;
  }> {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/hospitality/services', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.service) {
      return { success: false, error: sanitizeUserErrorMessage(data.error, 'Failed to create hospitality service. Please try again.') };
    }
    return { success: true, service: data.service };
  }

  static async updateService(id: string, payload: Record<string, any>): Promise<{
    success: boolean;
    service?: ServiceListing;
    error?: string;
  }> {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/hospitality/services/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.service) {
      return { success: false, error: sanitizeUserErrorMessage(data.error, 'Failed to update hospitality service. Please try again.') };
    }
    return { success: true, service: data.service };
  }

  static async deleteService(id: string, providerId?: string): Promise<{ success: boolean; error?: string }> {
    const headers = await getAuthHeaders();
    const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
    const res = await fetch(`/api/hospitality/services/${encodeURIComponent(id)}${qs}`, {
      method: 'DELETE',
      headers
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, error: sanitizeUserErrorMessage(data.error, 'Failed to delete hospitality service. Please try again.') };
    }
    return { success: true };
  }

  static async createPosOrder(payload: {
    providerId?: string;
    items: Array<{ menuItemId: string; quantity: number }>;
    serviceMode: HospitalityServiceMode;
    tableOrRoom?: string;
    discountType?: 'percent' | 'fixed';
    discountValue?: number;
    serviceChargePercent?: number;
    taxPercent?: number;
    applyServiceCharge?: boolean;
    applyTax?: boolean;
    paymentMethod: HospitalityPosPaymentMethod;
    amountTendered?: number;
    customerName?: string;
    customerPhone?: string;
    notes?: string;
    idempotencyKey: string;
    orderNumber?: string;
  }): Promise<{
    success: boolean;
    duplicate?: boolean;
    inventoryUpdated?: boolean;
    order?: HospitalityPosOrder;
    error?: string;
  }> {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/hospitality/pos/orders', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.order) {
      return { success: false, error: sanitizeUserErrorMessage(data.error, 'Failed to save POS bill. Please try again.') };
    }
    return {
      success: true,
      duplicate: Boolean(data.duplicate),
      inventoryUpdated: Boolean(data.inventoryUpdated),
      order: data.order
    };
  }

  static async updateOrderOrBookingStatus(
    id: string,
    payload: {
      providerId?: string;
      source: 'booking' | 'order';
      status: string;
      providerNotes?: string;
    }
  ): Promise<{ success: boolean; error?: string }> {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/hospitality/orders-bookings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, error: sanitizeUserErrorMessage(data.error, 'Failed to update status. Please try again.') };
    }
    return { success: true };
  }
}
