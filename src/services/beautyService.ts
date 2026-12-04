import {
  BeautyAppointmentMessage,
  BeautyAppointmentRecord,
  BeautyBridalWorkflow,
  BeautyParlourProfile,
  BeautyPortalData,
  BeautyPortfolioItem,
  BeautyServicePackage,
  BeautyStaffMember,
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

export interface BeautyPortalResponse extends Partial<BeautyPortalData> {
  success: boolean;
  error?: string;
  code?: string;
  sectionErrors?: PortalSectionErrors;
  missingTable?: string;
  missingTables?: string[];
}

export class BeautyService {
  static async fetchPortal(providerId?: string): Promise<BeautyPortalResponse> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/beauty/portal${qs}`, {
        headers,
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          services: [],
          packages: [],
          staff: [],
          appointments: [],
          portfolio: [],
          error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR),
          code: typeof data.code === 'string' ? data.code : undefined,
          missingTable: typeof data.missingTable === 'string' ? data.missingTable : undefined
        };
      }
      return {
        success: true,
        provider: data.provider,
        beautyDetails: data.beautyDetails,
        services: Array.isArray(data.services) ? data.services : [],
        packages: Array.isArray(data.packages) ? data.packages : [],
        staff: Array.isArray(data.staff) ? data.staff : [],
        appointments: Array.isArray(data.appointments) ? data.appointments : [],
        portfolio: Array.isArray(data.portfolio) ? data.portfolio : [],
        sectionErrors: sanitizeSectionErrors(data.sectionErrors),
        missingTable: typeof data.missingTable === 'string' ? data.missingTable : undefined,
        missingTables: Array.isArray(data.missingTables) ? data.missingTables : undefined,
        metrics: data.metrics
      };
    } catch (err: any) {
      return {
        success: false,
        services: [],
        packages: [],
        staff: [],
        appointments: [],
        portfolio: [],
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async fetchPublicPortfolio(providerId: string): Promise<{
    success: boolean;
    provider?: ServiceProvider;
    beautyDetails?: BeautyParlourProfile;
    portfolio: BeautyPortfolioItem[];
    packages: BeautyServicePackage[];
    error?: string;
  }> {
    try {
      const res = await fetch(`/api/beauty/public-portfolio/${encodeURIComponent(providerId)}`, {
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          portfolio: [],
          packages: [],
          error: sanitizeUserErrorMessage(data.error, 'Unable to load studio showcase.')
        };
      }
      return {
        success: true,
        provider: data.provider,
        beautyDetails: data.beautyDetails,
        portfolio: Array.isArray(data.portfolio) ? data.portfolio : [],
        packages: Array.isArray(data.packages) ? data.packages : []
      };
    } catch (err: any) {
      return {
        success: false,
        portfolio: [],
        packages: [],
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateProfile(payload: Record<string, any>): Promise<{
    success: boolean;
    provider?: ServiceProvider;
    beautyDetails?: BeautyParlourProfile;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/beauty/profile', {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update salon profile.')
        };
      }
      return {
        success: true,
        provider: data.provider,
        beautyDetails: data.beautyDetails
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
      const res = await fetch('/api/beauty/services', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to create service.')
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
      const res = await fetch(`/api/beauty/services/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update service.')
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

  static async deleteService(id: string, providerId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/beauty/services/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to delete service.')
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

  static async createPackage(payload: Record<string, any>): Promise<{
    success: boolean;
    pkg?: BeautyServicePackage;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/beauty/packages', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.pkg) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to create service package.')
        };
      }
      return { success: true, pkg: data.pkg };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updatePackage(id: string, payload: Record<string, any>): Promise<{
    success: boolean;
    pkg?: BeautyServicePackage;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/beauty/packages/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.pkg) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update package.')
        };
      }
      return { success: true, pkg: data.pkg };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async deletePackage(id: string, providerId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/beauty/packages/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to delete package.')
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

  static async createStaff(payload: Record<string, any>): Promise<{
    success: boolean;
    staff?: BeautyStaffMember;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/beauty/staff', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.staff) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to add staff member.')
        };
      }
      return { success: true, staff: data.staff };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateStaff(id: string, payload: Record<string, any>): Promise<{
    success: boolean;
    staff?: BeautyStaffMember;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/beauty/staff/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.staff) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update staff schedule.')
        };
      }
      return { success: true, staff: data.staff };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async deleteStaff(id: string, providerId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/beauty/staff/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to remove staff member.')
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
    item?: BeautyPortfolioItem;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/beauty/portfolio', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.item) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to add portfolio photo.')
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
    item?: BeautyPortfolioItem;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/beauty/portfolio/${encodeURIComponent(id)}`, {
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

  static async deletePortfolioItem(id: string, providerId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/beauty/portfolio/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to remove portfolio photo.')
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

  static async updateAppointment(
    id: string,
    payload: {
      providerId?: string;
      status?: string;
      scheduledDate?: string | null;
      scheduledTime?: string | null;
      providerNotes?: string | null;
      staffMemberId?: string | null;
      serviceMode?: string;
    }
  ): Promise<{ success: boolean; booking?: BeautyAppointmentRecord; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/beauty/appointments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update appointment.')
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

  static async saveBridalWorkflow(
    bookingId: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; workflow?: BeautyBridalWorkflow; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/beauty/bridal-workflows/${encodeURIComponent(bookingId)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.workflow) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to save bridal workflow.')
        };
      }
      return { success: true, workflow: data.workflow };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async sendAppointmentMessage(
    bookingId: string,
    message: string,
    providerId?: string
  ): Promise<{ success: boolean; message?: BeautyAppointmentMessage; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/beauty/appointments/${encodeURIComponent(bookingId)}/messages`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ message, providerId })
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
}

export default BeautyService;
