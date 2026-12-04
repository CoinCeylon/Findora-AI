import {
  OtherServiceEnquiryJob,
  OtherServiceJobMessage,
  OtherServicePortfolioItem,
  OtherServicePortalData,
  OtherServiceProfile,
  OtherServiceQuote,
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

export interface OtherServicePortalResponse extends Partial<OtherServicePortalData> {
  success: boolean;
  error?: string;
  code?: string;
  sectionErrors?: PortalSectionErrors;
  missingTable?: string;
  missingTables?: string[];
}

export class OtherServicesService {
  static async fetchPortal(providerId?: string): Promise<OtherServicePortalResponse> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/other-services/portal${qs}`, {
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
          missingTable: typeof data.missingTable === 'string' ? data.missingTable : undefined,
          missingTables: Array.isArray(data.missingTables) ? data.missingTables : undefined
        };
      }
      return {
        success: true,
        provider: data.provider,
        otherDetails: data.otherDetails,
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
    otherDetails?: OtherServiceProfile;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/other-services/profile', {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update provider profile.')
        };
      }
      return {
        success: true,
        provider: data.provider,
        otherDetails: data.otherDetails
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
      const res = await fetch('/api/other-services/services', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to create service listing.')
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
      const res = await fetch(`/api/other-services/services/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update service listing.')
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

  static async updateServiceStatus(
    id: string,
    listingStatus: 'published' | 'paused' | 'archived',
    providerId?: string
  ): Promise<{
    success: boolean;
    service?: ServiceListing;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/other-services/services/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ listingStatus, providerId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update service visibility status.')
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
      const res = await fetch(`/api/other-services/services/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to delete service listing.')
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
    item?: OtherServicePortfolioItem;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/other-services/portfolio', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.item) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to save portfolio item.')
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
    item?: OtherServicePortfolioItem;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/other-services/portfolio/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.item) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update portfolio item.')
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

  static async togglePortfolioVisibility(
    id: string,
    isPublished: boolean,
    providerId?: string
  ): Promise<{
    success: boolean;
    item?: OtherServicePortfolioItem;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/other-services/portfolio/${encodeURIComponent(id)}/visibility`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ isPublished, providerId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.item) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update portfolio visibility.')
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
      const res = await fetch(`/api/other-services/portfolio/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to delete portfolio item.')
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
    message?: OtherServiceJobMessage;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/other-services/enquiries/${encodeURIComponent(bookingId)}/messages`, {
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
    quote?: OtherServiceQuote;
    bookingStatus?: string;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/other-services/enquiries/${encodeURIComponent(bookingId)}/quotes`, {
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
    booking?: OtherServiceEnquiryJob | any;
    error?: string;
    errorType?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/other-services/enquiries/${encodeURIComponent(bookingId)}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          errorType: data.errorType,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update booking status or schedule.')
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
}
