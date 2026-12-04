import {
  SalonAppointmentMessage,
  SalonAppointmentRecord,
  SalonPortalData,
  SalonPortfolioItem,
  SalonProfile,
  SalonServicePackage,
  SalonStaffMember,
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

export interface SalonPortalResponse extends Partial<SalonPortalData> {
  success: boolean;
  error?: string;
  code?: string;
  sectionErrors?: PortalSectionErrors;
  missingTable?: string;
  missingTables?: string[];
}

export class SalonService {
  static async fetchPortal(providerId?: string): Promise<SalonPortalResponse> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/salon/portal${qs}`, {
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
        salonDetails: data.salonDetails,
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
    salonDetails?: SalonProfile;
    portfolio: SalonPortfolioItem[];
    packages: SalonServicePackage[];
    staff: Array<Pick<SalonStaffMember, 'id' | 'name' | 'roleTitle' | 'specialties' | 'isActive'>>;
    error?: string;
  }> {
    try {
      const res = await fetch(`/api/salon/public-portfolio/${encodeURIComponent(providerId)}`, {
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          portfolio: [],
          packages: [],
          staff: [],
          error: sanitizeUserErrorMessage(data.error, 'Unable to load salon showcase.')
        };
      }
      return {
        success: true,
        provider: data.provider,
        salonDetails: data.salonDetails,
        portfolio: Array.isArray(data.portfolio) ? data.portfolio : [],
        packages: Array.isArray(data.packages) ? data.packages : [],
        staff: Array.isArray(data.staff) ? data.staff : []
      };
    } catch (err: any) {
      return {
        success: false,
        portfolio: [],
        packages: [],
        staff: [],
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateProfile(payload: Record<string, any>): Promise<{
    success: boolean;
    provider?: ServiceProvider;
    salonDetails?: SalonProfile;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/salon/profile', {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update salon profile and hours.')
        };
      }
      return {
        success: true,
        provider: data.provider,
        salonDetails: data.salonDetails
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
      const res = await fetch('/api/salon/services', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to create salon service.')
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

  static async updateService(
    id: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; service?: ServiceListing; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/salon/services/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update salon service.')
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
      const res = await fetch(`/api/salon/services/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to delete salon service.')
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
    pkg?: SalonServicePackage;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/salon/packages', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.pkg) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to save salon package.')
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

  static async updatePackage(
    id: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; pkg?: SalonServicePackage; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/salon/packages/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.pkg) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update salon package.')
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
      const res = await fetch(`/api/salon/packages/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to remove salon package.')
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
    staff?: SalonStaffMember;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/salon/staff', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.staff) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to add stylist profile.')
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

  static async updateStaff(
    id: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; staff?: SalonStaffMember; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/salon/staff/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.staff) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update stylist profile.')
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
      const res = await fetch(`/api/salon/staff/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to remove stylist profile.')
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
    item?: SalonPortfolioItem;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/salon/portfolio', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.item) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to save portfolio photo.')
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

  static async updatePortfolioItem(
    id: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; item?: SalonPortfolioItem; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/salon/portfolio/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.item) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update portfolio photo.')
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
      const res = await fetch(`/api/salon/portfolio/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to delete portfolio photo.')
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
      staffMemberId?: string | null;
      providerNotes?: string | null;
    }
  ): Promise<{ success: boolean; appointment?: SalonAppointmentRecord; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/salon/appointments/${encodeURIComponent(id)}`, {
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
      return { success: true, appointment: data.booking };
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
  ): Promise<{ success: boolean; message?: SalonAppointmentMessage; error?: string }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/salon/appointments/${encodeURIComponent(bookingId)}/messages`, {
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
