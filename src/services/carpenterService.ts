import {
  CarpenterEnquiryJob,
  CarpenterJobMessage,
  CarpenterPortfolioItem,
  CarpenterPortalData,
  CarpenterQuote,
  CarpenterTradeProfile,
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

export interface CarpenterPortalResponse extends Partial<CarpenterPortalData> {
  success: boolean;
  error?: string;
  code?: string;
  sectionErrors?: PortalSectionErrors;
  missingTable?: string;
  missingTables?: string[];
}

export class CarpenterService {
  static async fetchPortal(providerId?: string): Promise<CarpenterPortalResponse> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/carpenter/portal${qs}`, {
        headers,
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          services: [],
          portfolio: [],
          enquiries: [],
          reviews: [],
          error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR),
          code: typeof data.code === 'string' ? data.code : undefined,
          missingTable: typeof data.missingTable === 'string' ? data.missingTable : undefined
        };
      }
      return {
        success: true,
        provider: data.provider,
        tradeDetails: data.tradeDetails,
        services: Array.isArray(data.services) ? data.services : [],
        portfolio: Array.isArray(data.portfolio) ? data.portfolio : [],
        enquiries: Array.isArray(data.enquiries) ? data.enquiries : [],
        reviews: Array.isArray(data.reviews) ? data.reviews : [],
        sectionErrors: sanitizeSectionErrors(data.sectionErrors),
        missingTable: typeof data.missingTable === 'string' ? data.missingTable : undefined,
        missingTables: Array.isArray(data.missingTables) ? data.missingTables : undefined,
        metrics: data.metrics
      };
    } catch (err: any) {
      return {
        success: false,
        services: [],
        portfolio: [],
        enquiries: [],
        reviews: [],
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateProfile(payload: Record<string, any>): Promise<{
    success: boolean;
    provider?: ServiceProvider;
    tradeDetails?: CarpenterTradeProfile;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/carpenter/profile', {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update carpentry profile.')
        };
      }
      return {
        success: true,
        provider: data.provider,
        tradeDetails: data.tradeDetails
      };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async createService(payload: Record<string, any>): Promise<{
    success: boolean;
    service?: ServiceListing;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/carpenter/services', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to create carpentry service.')
        };
      }
      return { success: true, service: data.service };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateService(id: string, payload: Record<string, any>): Promise<{
    success: boolean;
    service?: ServiceListing;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/carpenter/services/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update carpentry service.')
        };
      }
      return { success: true, service: data.service };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async deleteService(id: string, providerId?: string): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/carpenter/services/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to delete carpentry service.')
        };
      }
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async createPortfolioItem(payload: Record<string, any>): Promise<{
    success: boolean;
    item?: CarpenterPortfolioItem;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/carpenter/portfolio', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.item) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to save portfolio project.')
        };
      }
      return { success: true, item: data.item };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updatePortfolioItem(id: string, payload: Record<string, any>): Promise<{
    success: boolean;
    item?: CarpenterPortfolioItem;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/carpenter/portfolio/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.item) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update portfolio project.')
        };
      }
      return { success: true, item: data.item };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async deletePortfolioItem(id: string, providerId?: string): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/carpenter/portfolio/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to remove portfolio project.')
        };
      }
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async sendEnquiryMessage(bookingId: string, message: string, providerId?: string): Promise<{
    success: boolean;
    message?: CarpenterJobMessage;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/carpenter/enquiries/${encodeURIComponent(bookingId)}/messages`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ message, providerId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.message) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to send follow-up message.')
        };
      }
      return { success: true, message: data.message };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async saveOrSendQuote(bookingId: string, payload: Record<string, any>): Promise<{
    success: boolean;
    quote?: CarpenterQuote;
    bookingStatus?: string;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/carpenter/enquiries/${encodeURIComponent(bookingId)}/quotes`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.quote) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to save quotation.')
        };
      }
      return {
        success: true,
        quote: data.quote,
        bookingStatus: data.bookingStatus
      };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateJobStatusAndSchedule(bookingId: string, payload: Record<string, any>): Promise<{
    success: boolean;
    booking?: any;
    error?: string;
    errorType?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/carpenter/enquiries/${encodeURIComponent(bookingId)}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          errorType: data.errorType,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update job schedule or status.')
        };
      }
      return { success: true, booking: data.booking };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  // ==============================================================
  // Customer Service Requests & Quotation Response Methods
  // ==============================================================

  static async fetchCustomerServiceRequests(): Promise<{
    success: boolean;
    requests: CarpenterEnquiryJob[];
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/customer/service-requests', {
        headers,
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          requests: [],
          error: sanitizeUserErrorMessage(data.error, 'Unable to load your service requests.')
        };
      }
      return {
        success: true,
        requests: Array.isArray(data.requests) ? data.requests : []
      };
    } catch (err: any) {
      return {
        success: false,
        requests: [],
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async sendCustomerMessage(bookingId: string, message: string): Promise<{
    success: boolean;
    message?: CarpenterJobMessage;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/customer/service-requests/${encodeURIComponent(bookingId)}/messages`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ message })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.message) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to send message.')
        };
      }
      return { success: true, message: data.message };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async respondToQuote(
    quoteId: string,
    decision: 'accept' | 'decline',
    note?: string
  ): Promise<{
    success: boolean;
    quote?: CarpenterQuote;
    bookingStatus?: string;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/customer/quotes/${encodeURIComponent(quoteId)}/respond`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ decision, note })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, `Unable to ${decision} quotation.`)
        };
      }
      return {
        success: true,
        quote: data.quote,
        bookingStatus: data.bookingStatus
      };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }
}
