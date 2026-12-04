import {
  MechanicExpense,
  MechanicJobRecord,
  MechanicPart,
  MechanicPortalData,
  MechanicProfile,
  MechanicRepairBill,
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

export interface MechanicPortalResponse extends Partial<MechanicPortalData> {
  success: boolean;
  error?: string;
  code?: string;
  errorType?: string;
  sectionErrors?: PortalSectionErrors;
}

export class MechanicService {
  static async fetchPortal(params?: {
    providerId?: string;
    from?: string;
    to?: string;
  }): Promise<MechanicPortalResponse> {
    try {
      const headers = await getAuthHeaders();
      const qs = new URLSearchParams();
      if (params?.providerId) qs.set('providerId', params.providerId);
      if (params?.from) qs.set('from', params.from);
      if (params?.to) qs.set('to', params.to);
      const queryStr = qs.toString() ? `?${qs.toString()}` : '';

      const res = await fetch(`/api/mechanic/portal${queryStr}`, {
        headers,
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          services: [],
          jobs: [],
          parts: [],
          bills: [],
          expenses: [],
          error: sanitizeUserErrorMessage(data.error, FRIENDLY_SERVICE_UNAVAILABLE_ERROR),
          code: typeof data.code === 'string' ? data.code : undefined,
          errorType: typeof data.errorType === 'string' ? data.errorType : undefined
        };
      }

      return {
        success: true,
        provider: data.provider,
        mechanicDetails: data.mechanicDetails,
        services: Array.isArray(data.services) ? data.services : [],
        jobs: Array.isArray(data.jobs) ? data.jobs : [],
        parts: Array.isArray(data.parts) ? data.parts : [],
        bills: Array.isArray(data.bills) ? data.bills : [],
        expenses: Array.isArray(data.expenses) ? data.expenses : [],
        financialSummary: data.financialSummary,
        sectionErrors: sanitizeSectionErrors(data.sectionErrors),
        metrics: data.metrics
      };
    } catch (err: any) {
      return {
        success: false,
        services: [],
        jobs: [],
        parts: [],
        bills: [],
        expenses: [],
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateProfile(payload: Record<string, any>): Promise<{
    success: boolean;
    provider?: ServiceProvider;
    mechanicDetails?: MechanicProfile;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/mechanic/profile', {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update workshop profile.')
        };
      }
      return {
        success: true,
        provider: data.provider,
        mechanicDetails: data.mechanicDetails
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
      const res = await fetch('/api/mechanic/services', {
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
      const res = await fetch(`/api/mechanic/services/${encodeURIComponent(id)}`, {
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
      const res = await fetch(`/api/mechanic/services/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ listingStatus, providerId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update service status.')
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
      const res = await fetch(`/api/mechanic/services/${encodeURIComponent(id)}${qs}`, {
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

  static async updateJob(jobId: string, payload: Record<string, any>): Promise<{
    success: boolean;
    job?: MechanicJobRecord;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/mechanic/jobs/${encodeURIComponent(jobId)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.job) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update repair job.')
        };
      }
      return { success: true, job: data.job };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async createPart(payload: Record<string, any>): Promise<{
    success: boolean;
    part?: MechanicPart;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/mechanic/parts', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.part) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to save part record.')
        };
      }
      return { success: true, part: data.part };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updatePart(partId: string, payload: Record<string, any>): Promise<{
    success: boolean;
    part?: MechanicPart;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/mechanic/parts/${encodeURIComponent(partId)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.part) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update part record.')
        };
      }
      return { success: true, part: data.part };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async deletePart(partId: string, providerId?: string): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/mechanic/parts/${encodeURIComponent(partId)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to archive part record.')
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

  static async createRepairBill(payload: Record<string, any>): Promise<{
    success: boolean;
    bill?: MechanicRepairBill;
    duplicate?: boolean;
    inventoryUpdated?: boolean;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/mechanic/bills', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.bill) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to save repair bill. Your register items are preserved.')
        };
      }
      return {
        success: true,
        bill: data.bill,
        duplicate: Boolean(data.duplicate),
        inventoryUpdated: Boolean(data.inventoryUpdated)
      };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, 'Unable to save repair bill. Your register items are preserved.')
      };
    }
  }

  static async recordBillPayment(billId: string, additionalPayment: number, providerId?: string): Promise<{
    success: boolean;
    bill?: MechanicRepairBill;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/mechanic/bills/${encodeURIComponent(billId)}/payment`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ additionalPayment, providerId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.bill) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to record payment.')
        };
      }
      return { success: true, bill: data.bill };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async createExpense(payload: Record<string, any>): Promise<{
    success: boolean;
    expense?: MechanicExpense;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/mechanic/expenses', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.expense) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to record expense.')
        };
      }
      return { success: true, expense: data.expense };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateExpense(expenseId: string, payload: Record<string, any>): Promise<{
    success: boolean;
    expense?: MechanicExpense;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/mechanic/expenses/${encodeURIComponent(expenseId)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.expense) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update expense.')
        };
      }
      return { success: true, expense: data.expense };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async deleteExpense(expenseId: string, providerId?: string): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/mechanic/expenses/${encodeURIComponent(expenseId)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to delete expense.')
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
}
