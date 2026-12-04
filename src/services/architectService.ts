import {
  ArchitectConsultation,
  ArchitectEnquiryMessage,
  ArchitectPortfolioItem,
  ArchitectPortalData,
  ArchitectProjectDocument,
  ArchitectProjectMilestone,
  ArchitectProposal,
  ArchitectTradeProfile,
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

export interface ArchitectPortalResponse extends Partial<ArchitectPortalData> {
  success: boolean;
  error?: string;
  code?: string;
  sectionErrors?: PortalSectionErrors;
  missingTable?: string;
  missingTables?: string[];
}

export class ArchitectService {
  static async fetchPortal(providerId?: string): Promise<ArchitectPortalResponse> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/architect/portal${qs}`, {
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
          consultations: [],
          proposals: [],
          milestones: [],
          documents: [],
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
        consultations: Array.isArray(data.consultations) ? data.consultations : [],
        proposals: Array.isArray(data.proposals) ? data.proposals : [],
        milestones: Array.isArray(data.milestones) ? data.milestones : [],
        documents: Array.isArray(data.documents) ? data.documents : [],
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
        consultations: [],
        proposals: [],
        milestones: [],
        documents: [],
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async fetchPublicPortfolio(providerId: string): Promise<{
    success: boolean;
    provider?: ServiceProvider;
    portfolio: ArchitectPortfolioItem[];
    error?: string;
  }> {
    try {
      const res = await fetch(`/api/architect/public-portfolio/${encodeURIComponent(providerId)}`, {
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          portfolio: [],
          error: sanitizeUserErrorMessage(data.error, 'Unable to load architectural portfolio.')
        };
      }
      return {
        success: true,
        provider: data.provider,
        portfolio: Array.isArray(data.portfolio) ? data.portfolio : []
      };
    } catch (err: any) {
      return {
        success: false,
        portfolio: [],
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateProfile(payload: Record<string, any>): Promise<{
    success: boolean;
    provider?: ServiceProvider;
    tradeDetails?: ArchitectTradeProfile;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/architect/profile', {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update studio profile.')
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
      const res = await fetch('/api/architect/services', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to create architectural service.')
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
      const res = await fetch(`/api/architect/services/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.service) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update architectural service.')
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
      const res = await fetch(`/api/architect/services/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to delete architectural service.')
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
    item?: ArchitectPortfolioItem;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/architect/portfolio', {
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
    item?: ArchitectPortfolioItem;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/architect/portfolio/${encodeURIComponent(id)}`, {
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
      const res = await fetch(`/api/architect/portfolio/${encodeURIComponent(id)}${qs}`, {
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
    message?: ArchitectEnquiryMessage;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/architect/enquiries/${encodeURIComponent(bookingId)}/messages`, {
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

  static async updateEnquiryStatus(bookingId: string, payload: Record<string, any>): Promise<{
    success: boolean;
    booking?: any;
    error?: string;
    errorType?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/architect/enquiries/${encodeURIComponent(bookingId)}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          errorType: data.errorType,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update project status.')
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

  static async createConsultation(payload: Record<string, any>): Promise<{
    success: boolean;
    consultation?: ArchitectConsultation;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/architect/consultations', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.consultation) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to schedule consultation.')
        };
      }
      return { success: true, consultation: data.consultation };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateConsultation(id: string, payload: Record<string, any>): Promise<{
    success: boolean;
    consultation?: ArchitectConsultation;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/architect/consultations/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.consultation) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update consultation.')
        };
      }
      return { success: true, consultation: data.consultation };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async deleteConsultation(id: string, providerId?: string): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(`/api/architect/consultations/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to delete consultation.')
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

  static async saveOrSendProposal(bookingId: string, payload: Record<string, any>): Promise<{
    success: boolean;
    proposal?: ArchitectProposal;
    bookingStatus?: string;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/architect/enquiries/${encodeURIComponent(bookingId)}/proposals`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.proposal) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to save architectural proposal.')
        };
      }
      return {
        success: true,
        proposal: data.proposal,
        bookingStatus: data.bookingStatus
      };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async createMilestone(bookingId: string, payload: Record<string, any>): Promise<{
    success: boolean;
    milestone?: ArchitectProjectMilestone;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/architect/projects/${encodeURIComponent(bookingId)}/milestones`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.milestone) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to add project milestone.')
        };
      }
      return { success: true, milestone: data.milestone };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateMilestone(bookingId: string, milestoneId: string, payload: Record<string, any>): Promise<{
    success: boolean;
    milestone?: ArchitectProjectMilestone;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(
        `/api/architect/projects/${encodeURIComponent(bookingId)}/milestones/${encodeURIComponent(milestoneId)}`,
        {
          method: 'PUT',
          headers,
          body: JSON.stringify(payload)
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.milestone) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update milestone.')
        };
      }
      return { success: true, milestone: data.milestone };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async deleteMilestone(bookingId: string, milestoneId: string, providerId?: string): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(
        `/api/architect/projects/${encodeURIComponent(bookingId)}/milestones/${encodeURIComponent(milestoneId)}${qs}`,
        {
          method: 'DELETE',
          headers
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to remove milestone.')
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

  static async uploadProjectDocument(bookingId: string, payload: Record<string, any>): Promise<{
    success: boolean;
    document?: ArchitectProjectDocument;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/architect/projects/${encodeURIComponent(bookingId)}/documents`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.document) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to attach project document.')
        };
      }
      return { success: true, document: data.document };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async updateProjectDocument(bookingId: string, docId: string, payload: Record<string, any>): Promise<{
    success: boolean;
    document?: ArchitectProjectDocument;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(
        `/api/architect/projects/${encodeURIComponent(bookingId)}/documents/${encodeURIComponent(docId)}`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify(payload)
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.document) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to update document settings.')
        };
      }
      return { success: true, document: data.document };
    } catch (err: any) {
      return {
        success: false,
        error: sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)
      };
    }
  }

  static async deleteProjectDocument(bookingId: string, docId: string, providerId?: string): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : '';
      const res = await fetch(
        `/api/architect/projects/${encodeURIComponent(bookingId)}/documents/${encodeURIComponent(docId)}${qs}`,
        {
          method: 'DELETE',
          headers
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, 'Unable to delete document.')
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

  static async respondToArchitecturalProposal(
    proposalId: string,
    decision: 'accept' | 'decline',
    note?: string
  ): Promise<{
    success: boolean;
    proposal?: ArchitectProposal;
    bookingStatus?: string;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/customer/architect-proposals/${encodeURIComponent(proposalId)}/respond`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ decision, note })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: sanitizeUserErrorMessage(data.error, `Unable to ${decision} architectural proposal.`)
        };
      }
      return {
        success: true,
        proposal: data.proposal,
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
