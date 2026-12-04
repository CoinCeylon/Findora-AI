import React, { useEffect, useState, useMemo, useRef } from 'react';
import { 
  Check, 
  Clock3, 
  Loader2, 
  RefreshCw, 
  ShieldCheck, 
  Store, 
  X,
  Car,
  Truck,
  Wrench,
  Compass,
  HeartHandshake,
  Pill,
  Utensils,
  Hammer,
  Sparkles,
  Scissors,
  Briefcase,
  MapPin,
  Award,
  Layers,
  Plus,
  CheckCircle2,
  XCircle,
  Building2,
  GraduationCap,
  BookOpen,
  DraftingCompass,
  HardHat,
  Search,
  AlertTriangle,
  RotateCcw,
  Users,
  Database
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { TaxonomyCategory, CategorySuggestion } from '../types';
import { MarketplaceService } from '../services/marketplaceService';
import { getAccountTypeDisplayLabel } from '../data/accountTypes';
import { getSupabaseClient } from '../utils/supabaseClient';

export interface PlatformApprovalPortalProps {
  isEmbedded?: boolean;
}

const getProviderIcon = (type?: string) => {
  switch (type) {
    case 'store':
    case 'store_admin': return Store;
    case 'driver': return Car;
    case 'delivery': return Truck;
    case 'mechanic': return Wrench;
    case 'guide': return Compass;
    case 'ayurvedic': return HeartHandshake;
    case 'pharmacy': return Pill;
    case 'hospitality': return Utensils;
    case 'carpenter': return Hammer;
    case 'architect': return DraftingCompass;
    case 'engineer': return HardHat;
    case 'labour': return Users;
    case 'beauty_parlour': return Sparkles;
    case 'salon': return Scissors;
    case 'tutor': return GraduationCap;
    case 'institute': return BookOpen;
    case 'employer': return Building2;
    default: return Briefcase;
  }
};

const CATEGORY_FILTER_OPTIONS = [
  { id: 'all', label: 'All Categories' },
  { id: 'store', label: 'Retail Stores' },
  { id: 'driver', label: 'Drivers & Rides' },
  { id: 'delivery', label: 'Courier & Delivery' },
  { id: 'mechanic', label: 'Mechanics & Repair' },
  { id: 'guide', label: 'Tour Guides' },
  { id: 'ayurvedic', label: 'Ayurveda & Wellness' },
  { id: 'pharmacy', label: 'Pharmacies' },
  { id: 'hospitality', label: 'Hospitality & Dining' },
  { id: 'trades', label: 'Trades & Construction' },
  { id: 'personal_care', label: 'Personal Care & Salons' },
  { id: 'education', label: 'Education & Tutoring' },
  { id: 'employer', label: 'Employers & Hiring' }
];

export const PlatformApprovalPortal: React.FC<PlatformApprovalPortalProps> = ({ isEmbedded = false }) => {
  const {
    currentUser,
    listPendingStoreAdminApplications,
    reviewStoreAdminApplication
  } = useApp();
  const { toast, prompt: openPrompt } = useFeedback();

  const [activeMainTab, setActiveMainTab] = useState<'applications' | 'taxonomy' | 'suggestions' | 'diagnostics'>('applications');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'suspended'>('pending');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [applications, setApplications] = useState<any[]>([]);
  const [statusCounts, setStatusCounts] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    suspended: 0
  });

  const [taxonomyCategories, setTaxonomyCategories] = useState<TaxonomyCategory[]>([]);
  const [suggestions, setSuggestions] = useState<CategorySuggestion[]>([]);
  const [schemaStatus, setSchemaStatus] = useState<any | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  
  const [loading, setLoading] = useState(true);
  const [busyApplicantId, setBusyApplicantId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Rejection Modal State
  const [rejectingApp, setRejectingApp] = useState<any | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState<string>('');

  // New Category Form State
  const [isAddCatOpen, setIsAddCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatSi, setNewCatSi] = useState('');
  const [newCatTa, setNewCatTa] = useState('');
  const [newCatGroup, setNewCatGroup] = useState<'Services' | 'Education' | 'Jobs & Work' | 'Healthcare' | 'Trades' | 'Hospitality' | 'Logistics' | 'Personal Care' | 'Technical'>('Services');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [isSavingCat, setIsSavingCat] = useState(false);

  const refreshAll = async (targetStatus: string = statusFilter) => {
    setLoading(true);
    setError(null);
    try {
      const isMaster = Boolean(currentUser?.isMasterAdmin);
      const [appRes, taxRes, sugRes] = await Promise.all([
        listPendingStoreAdminApplications(targetStatus),
        isMaster ? MarketplaceService.fetchTaxonomyCategories() : Promise.resolve([]),
        isMaster ? MarketplaceService.fetchCategorySuggestions() : Promise.resolve([])
      ]);

      if (appRes.success) {
        setApplications(appRes.applications || []);
        if (appRes.counts) {
          setStatusCounts(appRes.counts);
        }
      } else {
        setError(appRes.error || 'Could not fetch applications from server.');
      }
      setTaxonomyCategories(taxRes || []);
      setSuggestions(sugRes || []);
    } catch (err: any) {
      setError(err?.message || 'Could not load platform administration data.');
    } finally {
      setLoading(false);
    }
  };

  const fetchSchemaStatus = async () => {
    if (!currentUser?.isMasterAdmin) return;
    setSchemaLoading(true);
    setSchemaError(null);
    try {
      const client = getSupabaseClient();
      const { data: sessionData } = client ? await client.auth.getSession() : { data: { session: null } };
      const token = sessionData?.session?.access_token;
      if (!token) {
        setSchemaError('Master Admin session token unavailable.');
        return;
      }
      const res = await fetch('/api/system/schema-status', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSchemaError(data?.error || `Failed to load diagnostics (HTTP ${res.status})`);
        return;
      }
      setSchemaStatus(data);
    } catch (err: any) {
      setSchemaError(err?.message || 'Unable to load system diagnostics.');
    } finally {
      setSchemaLoading(false);
    }
  };

  useEffect(() => {
    void refreshAll(statusFilter);
  }, [statusFilter]);

  useEffect(() => {
    if (currentUser?.isMasterAdmin && activeMainTab === 'diagnostics') {
      void fetchSchemaStatus();
    }
  }, [currentUser?.isMasterAdmin, activeMainTab]);

  const [lastFailedReview, setLastFailedReview] = useState<{
    application: any;
    decision: 'approved' | 'rejected' | 'suspended' | 'pending';
    customReason?: string;
  } | null>(null);
  const reviewInFlightRef = useRef(false);

  const reviewApplication = async (
    application: any, 
    decision: 'approved' | 'rejected' | 'suspended' | 'pending', 
    customReason?: string
  ) => {
    if (!currentUser?.isMasterAdmin) {
      setError('Access denied: Only the authorized Master Admin account may review applications.');
      return;
    }
    if (reviewInFlightRef.current || busyApplicantId !== null) return;
    reviewInFlightRef.current = true;
    setBusyApplicantId(application.applicant_id);
    setError(null);
    setNotice(null);
    setLastFailedReview(null);
    let confirmedSuccess = false;
    try {
      const result = await reviewStoreAdminApplication(application.applicant_id, decision, customReason);
      if (!result.success || result.confirmed === false) {
        const errMsg = result.error || 'Could not update this application. Its status remains unchanged.';
        setError(errMsg);
        setLastFailedReview({ application, decision, customReason });
        toast.error(errMsg, {
          title: 'Application Update Failed',
          actionLabel: 'Retry',
          onAction: () => {
            void reviewApplication(application, decision, customReason);
          }
        });
        return;
      }

      confirmedSuccess = true;
      const targetName =
        application.requested_name ||
        application.requested_store_name ||
        application.full_name ||
        application.display_name ||
        application.email ||
        'Applicant';
      const roleLabel =
        application.account_type === 'store_admin'
          ? 'Retail Store Admin'
          : application.account_type === 'driver'
          ? 'Mobility Driver'
          : application.account_type === 'educational_provider'
          ? 'Education Provider'
          : application.account_type === 'employer'
          ? 'Employer'
          : 'Service Provider';
      const linkSuffix =
        decision === 'approved'
          ? (result.storeId
              ? ' Store provisioned & account unlocked.'
              : result.providerId
              ? ' Provider record provisioned & account unlocked.'
              : ' Account unlocked & saved.')
          : '';
      const decisionDisplay = decision === 'pending' ? 'reset to pending review' : decision;
      const noticeMsg =
        decision === 'approved'
          ? `${targetName} (${roleLabel}) has been approved and verified in database.${linkSuffix}`
          : `${targetName}'s application was ${decisionDisplay}.${decision === 'rejected' && customReason ? ` (Reason: "${customReason}")` : ''}`;

      setNotice(noticeMsg);
      toast.success(noticeMsg, {
        title:
          decision === 'approved'
            ? 'Application Approved & Verified'
            : `Application ${decision === 'pending' ? 'Updated' : decision.charAt(0).toUpperCase() + decision.slice(1)}`,
        durationMs: decision === 'approved' ? 6500 : 4500,
        dedupeKey: `app-review:${application.applicant_id}:${decision}`
      });

      setRejectingApp(null);
      setRejectionReasonInput('');
    } catch (err: any) {
      if (!confirmedSuccess) {
        const errMsg = err?.message || 'Could not update this application. Its status remains unchanged.';
        setError(errMsg);
        setLastFailedReview({ application, decision, customReason });
        toast.error(errMsg, {
          title: 'Application Update Failed',
          actionLabel: 'Retry',
          onAction: () => {
            void reviewApplication(application, decision, customReason);
          }
        });
      }
    } finally {
      reviewInFlightRef.current = false;
      setBusyApplicantId(null);
    }

    if (confirmedSuccess) {
      try {
        await refreshAll(statusFilter);
      } catch (_refreshErr) {}
    }
  };

  const toggleCategoryEnabled = async (category: TaxonomyCategory) => {
    try {
      const res = await MarketplaceService.saveTaxonomyCategory({
        ...category,
        is_enabled: !category.is_enabled
      });
      if (res.success) {
        setTaxonomyCategories(prev => prev.map(c => c.id === category.id ? { ...c, is_enabled: !c.is_enabled } : c));
        setNotice(`Category "${category.name}" is now ${!category.is_enabled ? 'enabled' : 'disabled'}.`);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to update category.');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;

    setIsSavingCat(true);
    setError(null);
    try {
      const slug = newCatName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const res = await MarketplaceService.saveTaxonomyCategory({
        name: newCatName.trim(),
        name_si: newCatSi.trim() || undefined,
        name_ta: newCatTa.trim() || undefined,
        slug,
        group_name: newCatGroup,
        description: newCatDesc.trim() || undefined,
        is_enabled: true,
        sort_order: 15,
        allowed_roles: ['service_provider', 'educational_provider', 'employer']
      });

      if (!res.success) throw new Error(res.error || 'Failed to create category.');

      setNotice(`Category "${newCatName}" created and enabled in taxonomy.`);
      setIsAddCatOpen(false);
      setNewCatName('');
      setNewCatSi('');
      setNewCatTa('');
      setNewCatDesc('');
      await refreshAll();
    } catch (err: any) {
      setError(err.message || 'Failed to save new category.');
    } finally {
      setIsSavingCat(false);
    }
  };

  const handleReviewSuggestion = async (id: string, decision: 'approved' | 'rejected') => {
    try {
      const res = await MarketplaceService.reviewCategorySuggestion(id, decision);
      if (res.success) {
        setSuggestions(prev => prev.filter(s => s.id !== id));
        setNotice(`Category suggestion was ${decision}.`);
        await refreshAll();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to review suggestion.');
    }
  };

  // Filter applications by category & search query
  const filteredApplications = useMemo(() => {
    return applications.filter(app => {
      // Category filter
      if (categoryFilter !== 'all') {
        const type = (app.provider_type || app.account_type || '').toLowerCase();
        if (categoryFilter === 'store') {
          if (app.account_type !== 'store_admin' && type !== 'store') return false;
        } else if (categoryFilter === 'driver') {
          if (type !== 'driver') return false;
        } else if (categoryFilter === 'delivery') {
          if (type !== 'delivery') return false;
        } else if (categoryFilter === 'trades') {
          if (!['carpenter', 'architect', 'engineer', 'labour'].includes(type)) return false;
        } else if (categoryFilter === 'personal_care') {
          if (!['beauty_parlour', 'salon'].includes(type)) return false;
        } else if (categoryFilter === 'education') {
          if (!['tutor', 'institute'].includes(type)) return false;
        } else if (type !== categoryFilter) {
          return false;
        }
      }

      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const name = (app.full_name || app.display_name || '').toLowerCase();
        const business = (app.requested_name || app.requested_store_name || '').toLowerCase();
        const email = (app.email || '').toLowerCase();
        const city = (app.requested_city || app.requested_store_city || '').toLowerCase();
        const qualifications = (app.qualifications || '').toLowerCase();
        if (!name.includes(q) && !business.includes(q) && !email.includes(q) && !city.includes(q) && !qualifications.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [applications, categoryFilter, searchQuery]);

  if (!currentUser?.isMasterAdmin) {
    return (
      <section className="max-w-2xl mx-auto my-12 findora-glass rounded-3xl p-8 text-center text-[#31372B]">
        <ShieldCheck className="w-8 h-8 mx-auto mb-3 text-red-700" />
        <h1 className="font-editorial text-xl font-bold">Master Admin access required</h1>
        <p className="text-sm mt-2 text-[#5C6355]">Only the authorized Master Administrator (ffahamra@gmail.com) may review and approve partner applications.</p>
      </section>
    );
  }

  const pendingSuggestionsCount = suggestions.filter(s => s.status === 'pending').length;

  const content = (
    <div className="space-y-5 text-[#31372B]">
      {/* Header Banner */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 findora-glass rounded-3xl p-5 sm:p-7">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#C93B2B]">
            <ShieldCheck className="w-4 h-4 text-[#C93B2B]" />
            <span>{currentUser?.isMasterAdmin ? 'Master Admin Platform Governance' : 'Platform Partner Approvals'}</span>
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight mt-1 text-[#31372B] text-balance">
            Service Provider &amp; Partner Applications
          </h1>
          <p className="text-xs sm:text-sm text-[#5C6355] mt-1 max-w-2xl leading-relaxed">
            Review and govern all applicant profiles across retail stores, drivers, couriers, mechanics, tour guides, Ayurveda practitioners, pharmacies, hospitality, trades, personal care, education, and employers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshAll(statusFilter)}
          disabled={loading}
          className="glass-btn-secondary min-h-10 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-[#31372B] text-xs font-semibold disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#C93B2B]' : 'text-[#5C6355]'}`} />
          <span>Refresh Records</span>
        </button>
      </header>

      {/* Main Mode Navigation (Applications / Master-only Taxonomy & Suggestions) */}
      <div className="inline-flex bg-[#F6F4F1]/45 backdrop-blur-xl rounded-2xl p-1.5 gap-1.5 overflow-x-auto no-scrollbar max-w-full">
        <button
          type="button"
          onClick={() => setActiveMainTab('applications')}
          className={`min-h-[38px] px-4 py-2 rounded-xl text-xs flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0 tabular-nums ${
            activeMainTab === 'applications'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm font-bold'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45 font-semibold'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Partner Applications ({statusCounts.total || applications.length})</span>
        </button>

        {currentUser?.isMasterAdmin && (
          <>
            <button
              type="button"
              onClick={() => setActiveMainTab('taxonomy')}
              className={`min-h-[38px] px-4 py-2 rounded-xl text-xs flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0 tabular-nums ${
                activeMainTab === 'taxonomy'
                  ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm font-bold'
                  : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45 font-semibold'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Service Categories ({taxonomyCategories.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMainTab('suggestions')}
              className={`min-h-[38px] px-4 py-2 rounded-xl text-xs flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0 tabular-nums ${
                activeMainTab === 'suggestions'
                  ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm font-bold'
                  : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45 font-semibold'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Category Suggestions ({pendingSuggestionsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMainTab('diagnostics')}
              className={`min-h-[38px] px-4 py-2 rounded-xl text-xs flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                activeMainTab === 'diagnostics'
                  ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm font-bold'
                  : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45 font-semibold'
              }`}
            >
              <Database className="w-4 h-4" />
              <span>System Diagnostics</span>
            </button>
          </>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-500/10 backdrop-blur-xs px-4 py-3 text-xs text-red-900 flex items-center justify-between gap-3">
          <span className="font-medium">{error}</span>
          <div className="flex items-center gap-2 shrink-0">
            {lastFailedReview && (
              <button
                type="button"
                disabled={busyApplicantId !== null}
                onClick={() => void reviewApplication(lastFailedReview.application, lastFailedReview.decision, lastFailedReview.customReason)}
                className="glass-btn-secondary px-2.5 py-1 rounded-lg text-red-900 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setError(null);
                setLastFailedReview(null);
              }}
              aria-label="Dismiss error"
              className="cursor-pointer text-red-700 hover:text-red-950"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-xl bg-emerald-500/12 backdrop-blur-xs px-4 py-3 text-xs text-emerald-950 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss confirmation"
            className="cursor-pointer text-emerald-700 hover:text-emerald-950 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* VIEW 1: APPLICATIONS WORKFLOW */}
      {activeMainTab === 'applications' && (
        <div className="space-y-4">
          {/* Status Filter Buttons */}
          <div className="flex items-center gap-2 pb-1 text-xs font-semibold flex-wrap">
            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === 'pending'
                  ? 'findora-btn-obsidian text-[#FAF7EE]'
                  : 'glass-btn-secondary text-[#31372B]'
              }`}
            >
              <Clock3 className="w-3.5 h-3.5 text-amber-500" />
              <span>Pending Review</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{statusCounts.pending}</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('approved')}
              className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === 'approved'
                  ? 'findora-btn-obsidian text-[#FAF7EE]'
                  : 'glass-btn-secondary text-[#31372B]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Approved</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{statusCounts.approved}</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('rejected')}
              className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === 'rejected'
                  ? 'findora-btn-obsidian text-[#FAF7EE]'
                  : 'glass-btn-secondary text-[#31372B]'
              }`}
            >
              <XCircle className="w-3.5 h-3.5 text-rose-600" />
              <span>Rejected</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{statusCounts.rejected}</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('suspended')}
              className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === 'suspended'
                  ? 'findora-btn-obsidian text-[#FAF7EE]'
                  : 'glass-btn-secondary text-[#31372B]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-[#5C6355]" />
              <span>Suspended</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{statusCounts.suspended}</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === 'all'
                  ? 'findora-btn-obsidian text-[#FAF7EE]'
                  : 'glass-btn-secondary text-[#31372B]'
              }`}
            >
              <span>All ({statusCounts.total})</span>
            </button>
          </div>

          {/* Search and Category Filter Bar */}
          <div className="findora-glass rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-[#5C6355]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, email, city..."
                className="glass-input w-full pl-9 pr-3 py-2 text-xs rounded-xl text-[#31372B]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-[#5C6355] hover:text-[#31372B]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs text-[#5C6355] shrink-0 font-medium">Category:</span>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter applications by category"
                className="glass-input w-full sm:w-auto px-3 py-2 text-xs rounded-xl text-[#31372B] font-medium"
              >
                {CATEGORY_FILTER_OPTIONS.map(opt => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Applications Listing */}
          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl findora-glass p-12 text-xs text-[#5C6355]">
              <Loader2 className="w-4 h-4 animate-spin text-[#C93B2B]" /> Loading provider applications…
            </div>
          ) : filteredApplications.length === 0 ? (
            <div className="rounded-2xl findora-glass p-12 text-center">
              <Check className="w-8 h-8 mx-auto text-[#C93B2B]" />
              <h2 className="font-editorial mt-3 font-bold text-base text-[#31372B]">
                No applications matching filter criteria
              </h2>
              <p className="mt-1 text-xs text-[#5C6355]">
                {statusFilter === 'pending'
                  ? 'All pending registration requests have been reviewed.'
                  : `No ${statusFilter} records found in the database.`}
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {filteredApplications.map(application => {
                const isStore = application.account_type === 'store_admin' || application.provider_type === 'store';
                const AppIcon = getProviderIcon(application.provider_type);
                const titleName = application.requested_name || application.requested_store_name || application.full_name || 'Application';
                const categoryLabel = getAccountTypeDisplayLabel(
                  application.account_type,
                  application.provider_type || (isStore ? 'store' : undefined),
                  application.retail_category
                );
                const appStatus = application.status || 'pending';

                return (
                  <article 
                    key={application.applicant_id} 
                    className="rounded-2xl findora-glass p-5 sm:p-6 transition-all"
                  >
                    <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-5">
                      <div className="min-w-0 flex-1 space-y-3">
                        {/* Title and Clean Unboxed Status */}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl glass-surface text-[#C93B2B] flex items-center justify-center shrink-0">
                              <AppIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <h2 className="font-editorial font-bold text-lg text-[#31372B] truncate">{titleName}</h2>
                              <div className="flex items-center gap-2 flex-wrap text-xs text-[#5C6355]">
                                <span className="font-semibold text-[#31372B]">{categoryLabel}</span>
                                <span aria-hidden="true">·</span>
                                {appStatus === 'pending' && (
                                  <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                                    <Clock3 className="w-3.5 h-3.5 text-amber-600" /> Pending Review
                                  </span>
                                )}
                                {appStatus === 'approved' && (
                                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Approved
                                  </span>
                                )}
                                {appStatus === 'rejected' && (
                                  <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                                    <XCircle className="w-3.5 h-3.5 text-rose-600" /> Rejected
                                  </span>
                                )}
                                {appStatus === 'suspended' && (
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#5C6355]">
                                    <AlertTriangle className="w-3.5 h-3.5" /> Suspended
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Applicant Details Grid */}
                        <dl className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-2.5 text-xs pt-2">
                          <div>
                            <dt className="text-[11px] text-[#5C6355] font-medium">Applicant Name</dt>
                            <dd className="font-bold text-[#31372B]">{application.full_name || application.display_name || 'Name not provided'}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-[#5C6355] font-medium">Verified Email</dt>
                            <dd className="font-mono text-[#31372B] text-[11px] break-all">{application.email}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-[#5C6355] font-medium">Base / City</dt>
                            <dd className="font-medium text-[#31372B] flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                              <span>{application.requested_city || application.requested_store_city || 'Not provided'}</span>
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-[#5C6355] font-medium">Contact Phone</dt>
                            <dd className="font-mono tabular-nums text-[#31372B]">{application.phone || 'Not provided'}</dd>
                          </div>
                          {application.service_radius_km && (
                            <div>
                              <dt className="text-[11px] text-[#5C6355] font-medium">Coverage Radius</dt>
                              <dd className="font-mono tabular-nums text-[#31372B] font-bold">{application.service_radius_km} km</dd>
                            </div>
                          )}
                          <div>
                            <dt className="text-[11px] text-[#5C6355] font-medium">Account Type</dt>
                            <dd className="font-medium text-[#31372B] capitalize">
                              {application.account_type?.replace(/_/g, ' ') || 'Partner'}
                            </dd>
                          </div>
                          {application.submitted_at && (
                            <div>
                              <dt className="text-[11px] text-[#5C6355] font-medium">Submitted</dt>
                              <dd className="font-mono tabular-nums text-[#31372B] text-[11px]">
                                {new Date(application.submitted_at).toLocaleString()}
                              </dd>
                            </div>
                          )}
                          {application.latitude && application.longitude && (
                            <div>
                              <dt className="text-[11px] text-[#5C6355] font-medium">Coordinates</dt>
                              <dd className="font-mono tabular-nums text-[11px] text-[#5C6355]">
                                {Number(application.latitude).toFixed(4)}, {Number(application.longitude).toFixed(4)}
                              </dd>
                            </div>
                          )}
                        </dl>

                        {/* Qualifications / License */}
                        {application.qualifications && (
                          <div className="p-3.5 glass-surface rounded-xl text-xs space-y-1">
                            <div className="font-semibold text-[#31372B] flex items-center gap-1.5">
                              <Award className="w-3.5 h-3.5 text-[#C93B2B]" />
                              <span>Submitted Qualifications / Credentials</span>
                            </div>
                            <p className="text-[#5C6355] leading-relaxed">
                              {application.qualifications}
                            </p>
                          </div>
                        )}

                        {/* Driver & Vehicle Verification Dossier */}
                        {(application.provider_type === 'driver' || application.account_type === 'driver') && (
                          <div className="p-3.5 bg-amber-500/12 rounded-xl text-xs space-y-2">
                            <div className="font-bold text-amber-950 flex items-center gap-1.5">
                              <Car className="w-3.5 h-3.5 text-amber-700" />
                              <span>Driver &amp; Vehicle Verification Dossier</span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                              <div>
                                <span className="text-amber-800/75 block">Category</span>
                                <span className="font-bold capitalize text-amber-950">
                                  {application.category_details?.driverVehicleCategory || 'Not specified'}
                                </span>
                              </div>
                              <div>
                                <span className="text-amber-800/75 block">Vehicle</span>
                                <span className="font-semibold text-amber-950">
                                  {`${application.category_details?.driverVehicleMake || ''} ${application.category_details?.driverVehicleModel || ''}`.trim() || 'Not specified'}
                                  {application.category_details?.driverVehicleColor ? ` (${application.category_details.driverVehicleColor})` : ''}
                                </span>
                              </div>
                              <div>
                                <span className="text-amber-800/75 block">License Plate</span>
                                <span className="font-mono tabular-nums font-bold text-amber-950">
                                  {application.category_details?.driverLicensePlate || application.category_details?.vehicleRegNo || 'Not provided'}
                                </span>
                              </div>
                              <div>
                                <span className="text-amber-800/75 block">Driving License</span>
                                <span className="font-mono tabular-nums font-bold text-amber-950">
                                  {application.category_details?.driverDrivingLicense || 'Not provided'}
                                </span>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Audit Details (Reviewer, decision date, and reason) */}
                        {(application.reviewed_by || application.reviewed_at || application.rejection_reason) && (
                          <div className="p-3.5 glass-surface rounded-xl text-xs space-y-1">
                            <div className="flex items-center justify-between text-[11px] text-[#5C6355] flex-wrap gap-2">
                              <span>
                                <strong>Reviewed by:</strong> {application.reviewed_by || 'Admin'}
                              </span>
                              {application.reviewed_at && (
                                <span className="font-mono tabular-nums">
                                  {new Date(application.reviewed_at).toLocaleString()}
                                </span>
                              )}
                            </div>
                            {application.rejection_reason && (
                              <div className="pt-1 text-red-900 bg-red-500/10 p-2.5 rounded-lg mt-1">
                                <span className="font-semibold">Reason recorded:</span> {application.rejection_reason}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Action Buttons Column */}
                      <div className="flex flex-col sm:flex-row md:flex-col gap-2 md:w-44 shrink-0">
                        {appStatus === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={busyApplicantId !== null}
                              onClick={() => void reviewApplication(application, 'approved')}
                              className="findora-btn-coral min-h-9 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {busyApplicantId === application.applicant_id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyApplicantId !== null}
                              onClick={() => {
                                setRejectingApp(application);
                                setRejectionReasonInput('');
                              }}
                              className="min-h-9 inline-flex items-center justify-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 px-4 py-2 rounded-xl text-xs font-semibold text-red-800 disabled:opacity-60 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                            >
                              <X className="w-3.5 h-3.5 text-rose-700" /> Reject
                            </button>
                          </>
                        )}

                        {appStatus === 'approved' && (
                          <>
                            <button
                              type="button"
                              disabled={busyApplicantId !== null}
                              onClick={async () => {
                                const targetName = application.requested_name || application.requested_store_name || application.full_name || 'this account';
                                const reason = await openPrompt({
                                  title: `Suspend ${targetName}?`,
                                  description: 'Suspending this account temporarily revokes active partner portal privileges.',
                                  label: 'Suspension reason',
                                  placeholder: 'Enter reason for suspension...',
                                  defaultValue: 'Account suspended by Master Admin.',
                                  required: true,
                                  multiline: true,
                                  confirmLabel: 'Suspend Account',
                                  cancelLabel: 'Cancel',
                                  tone: 'danger'
                                });
                                if (reason !== null) {
                                  await reviewApplication(application, 'suspended', reason);
                                }
                              }}
                              className="glass-btn-secondary min-h-9 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-[#31372B] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {busyApplicantId === application.applicant_id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <AlertTriangle className="w-3.5 h-3.5 text-[#5C6355]" />}
                              Suspend
                            </button>
                            <button
                              type="button"
                              disabled={busyApplicantId !== null}
                              onClick={() => {
                                setRejectingApp(application);
                                setRejectionReasonInput('');
                              }}
                              className="min-h-9 inline-flex items-center justify-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 px-4 py-2 rounded-xl text-xs font-semibold text-red-800 disabled:opacity-60 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                            >
                              <X className="w-3.5 h-3.5 text-red-700" /> Reject
                            </button>
                          </>
                        )}

                        {appStatus === 'rejected' && (
                          <>
                            <button
                              type="button"
                              disabled={busyApplicantId !== null}
                              onClick={() => void reviewApplication(application, 'approved')}
                              className="findora-btn-obsidian min-h-9 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[#FAF7EE] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {busyApplicantId === application.applicant_id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                              Re-open &amp; Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyApplicantId !== null}
                              onClick={() => void reviewApplication(application, 'pending')}
                              className="min-h-9 inline-flex items-center justify-center gap-1.5 bg-amber-500/12 hover:bg-amber-500/20 px-4 py-2 rounded-xl text-xs font-semibold text-amber-900 disabled:opacity-60 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                            >
                              <RotateCcw className="w-3.5 h-3.5 text-amber-700" />
                              Reset to Pending
                            </button>
                          </>
                        )}

                        {appStatus === 'suspended' && (
                          <>
                            <button
                              type="button"
                              disabled={busyApplicantId !== null}
                              onClick={() => void reviewApplication(application, 'approved')}
                              className="findora-btn-obsidian min-h-9 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[#FAF7EE] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {busyApplicantId === application.applicant_id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                              Restore &amp; Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyApplicantId !== null}
                              onClick={() => void reviewApplication(application, 'pending')}
                              className="min-h-9 inline-flex items-center justify-center gap-1.5 bg-amber-500/12 hover:bg-amber-500/20 px-4 py-2 rounded-xl text-xs font-semibold text-amber-900 disabled:opacity-60 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                            >
                              <RotateCcw className="w-3.5 h-3.5 text-amber-700" />
                              Set to Pending
                            </button>
                            <button
                              type="button"
                              disabled={busyApplicantId !== null}
                              onClick={() => {
                                setRejectingApp(application);
                                setRejectionReasonInput('');
                              }}
                              className="min-h-9 inline-flex items-center justify-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 px-4 py-2 rounded-xl text-xs font-semibold text-red-800 disabled:opacity-60 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                            >
                              <X className="w-3.5 h-3.5 text-red-700" /> Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: CATEGORY TAXONOMY MANAGEMENT */}
      {activeMainTab === 'taxonomy' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-editorial text-lg font-semibold text-[#31372B]">Global Service Categories</h3>
              <p className="text-xs text-[#5C6355]">
                Controls which professions and categories are active across search, registration, and discovery.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAddCatOpen(true)}
              className="findora-btn-coral px-4 py-2 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Category</span>
            </button>
          </div>

          <div className="findora-glass rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7EE]/65 backdrop-blur-md text-[#5C6355] text-[11px]">
                  <tr>
                    <th className="p-3.5 font-semibold">Category Name</th>
                    <th className="p-3.5 font-semibold">Localized (SI / TA)</th>
                    <th className="p-3.5 font-semibold">Domain Group</th>
                    <th className="p-3.5 font-semibold">Slug</th>
                    <th className="p-3.5 font-semibold">Status</th>
                    <th className="p-3.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {taxonomyCategories.map(cat => (
                    <tr key={cat.id} className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/65 transition-colors">
                      <td className="p-3.5 font-bold text-[#31372B]">
                        <div>{cat.name}</div>
                        {cat.description && (
                          <div className="text-[11px] font-normal text-[#5C6355] line-clamp-1">{cat.description}</div>
                        )}
                      </td>
                      <td className="p-3.5 text-[11px] text-[#31372B]">
                        <div>{cat.name_si || '—'}</div>
                        <div className="text-[#5C6355]">{cat.name_ta || '—'}</div>
                      </td>
                      <td className="p-3.5 text-xs font-medium text-[#31372B]">
                        {cat.group_name}
                      </td>
                      <td className="p-3.5 font-mono text-[11px] text-[#5C6355]">{cat.slug}</td>
                      <td className="p-3.5">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          cat.is_enabled ? 'text-emerald-700' : 'text-[#5C6355]'
                        }`}>
                          {cat.is_enabled ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <X className="w-3.5 h-3.5 shrink-0" />}
                          <span>{cat.is_enabled ? 'Enabled' : 'Disabled'}</span>
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleCategoryEnabled(cat)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            cat.is_enabled
                              ? 'glass-btn-secondary text-[#31372B]'
                              : 'findora-btn-obsidian text-[#FAF7EE]'
                          }`}
                        >
                          {cat.is_enabled ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: COMMUNITY CATEGORY SUGGESTIONS */}
      {activeMainTab === 'suggestions' && (
        <div className="space-y-4">
          <div>
            <h3 className="font-editorial text-lg font-semibold text-[#31372B]">Community Category Suggestions</h3>
            <p className="text-xs text-[#5C6355]">
              Review and approve category requests submitted by users and onboarding providers.
            </p>
          </div>

          {suggestions.length === 0 ? (
            <div className="findora-glass rounded-2xl p-10 text-center">
              <Sparkles className="w-8 h-8 mx-auto text-[#C93B2B]" />
              <h2 className="mt-3 font-editorial font-semibold text-base text-[#31372B]">No pending category proposals</h2>
              <p className="mt-1 text-xs text-[#5C6355]">Submitted category requests will appear here for review.</p>
            </div>
          ) : (
            <div className="grid gap-3">
              {suggestions.map(sug => (
                <div 
                  key={sug.id}
                  className="p-4 sm:p-5 findora-glass rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <h4 className="font-bold text-sm text-[#31372B]">{sug.suggested_name}</h4>
                    <div className="flex items-center gap-2 text-xs text-[#5C6355] flex-wrap">
                      <span className="font-medium text-[#31372B]">{sug.parent_group}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize font-semibold text-amber-800">{sug.status}</span>
                    </div>
                    {sug.description && (
                      <p className="text-xs text-[#31372B]/80">{sug.description}</p>
                    )}
                    {sug.user_email && (
                      <p className="text-[11px] font-mono text-[#5C6355]">Suggested by: {sug.user_email}</p>
                    )}
                  </div>

                  {sug.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReviewSuggestion(sug.id, 'approved')}
                        className="findora-btn-coral px-3.5 py-2 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve &amp; Add</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewSuggestion(sug.id, 'rejected')}
                        className="px-3 py-2 bg-red-500/10 text-red-800 rounded-xl text-xs font-bold hover:bg-red-500/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 4: MASTER ADMIN SYSTEM DIAGNOSTICS */}
      {activeMainTab === 'diagnostics' && currentUser?.isMasterAdmin && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-editorial text-lg font-semibold text-[#31372B]">Master Admin System &amp; Schema Diagnostics</h3>
              <p className="text-xs text-[#5C6355]">
                Protected infrastructure readiness checks restricted exclusively to Master Admin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchSchemaStatus()}
              disabled={schemaLoading}
              className="findora-btn-obsidian px-4 py-2 text-[#FAF7EE] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${schemaLoading ? 'animate-spin' : ''}`} />
              <span>Run Diagnostics</span>
            </button>
          </div>

          {schemaError && (
            <div role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-xs text-red-900">
              {schemaError}
            </div>
          )}

          {schemaLoading && !schemaStatus ? (
            <div className="findora-glass rounded-2xl p-8 text-center text-xs text-[#5C6355]">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#C93B2B]" />
              Checking database connectivity, table privileges, and schema alignment...
            </div>
          ) : schemaStatus ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="glass-surface p-4 rounded-2xl">
                  <div className="text-[11px] text-[#5C6355] font-semibold">Schema Status</div>
                  <div className="mt-1 text-sm font-bold text-[#31372B]">
                    {schemaStatus.tablesReady ? 'All Checked Tables Ready' : 'Action Required'}
                  </div>
                </div>
                <div className="glass-surface p-4 rounded-2xl">
                  <div className="text-[11px] text-[#5C6355] font-semibold">Supabase Project Ref</div>
                  <div className="mt-1 text-sm font-mono tabular-nums font-bold text-[#31372B]">{schemaStatus.projectRef || 'Unconfigured'}</div>
                </div>
                <div className="glass-surface p-4 rounded-2xl">
                  <div className="text-[11px] text-[#5C6355] font-semibold">Service Client Role</div>
                  <div className="mt-1 text-sm font-mono tabular-nums font-bold text-[#31372B]">
                    {schemaStatus.configured ? (schemaStatus.serviceKeyRole || 'configured') : 'Not configured'}
                  </div>
                </div>
              </div>

              {!schemaStatus.tablesReady && (schemaStatus.message || schemaStatus.migrationFile) && (
                <div className="p-4 rounded-2xl bg-amber-500/12 text-xs text-amber-950 space-y-1">
                  <div className="font-bold">Recommended Action</div>
                  {schemaStatus.message && <p className="text-[11px]">{schemaStatus.message}</p>}
                  {schemaStatus.migrationFile && (
                    <p className="font-mono text-[11px]">Migration: {schemaStatus.migrationFile}</p>
                  )}
                </div>
              )}

              <div className="findora-glass rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF7EE]/65 backdrop-blur-md text-[#5C6355] text-[11px]">
                      <tr>
                        <th className="p-3 font-semibold">Table</th>
                        <th className="p-3 font-semibold">Status</th>
                        <th className="p-3 font-semibold">Code</th>
                        <th className="p-3 font-semibold">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(Object.values(schemaStatus.tables || {}) as any[]).map((chk: any) => (
                        <tr key={chk.table} className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/65 transition-colors">
                          <td className="p-3 font-mono font-semibold text-[#31372B]">{chk.table}</td>
                          <td className="p-3">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${
                                chk.ok ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {chk.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                              <span>{chk.ok ? 'Ready' : `HTTP ${chk.status || 'Error'}`}</span>
                            </span>
                          </td>
                          <td className="p-3 font-mono tabular-nums text-[11px] text-[#5C6355]">{chk.code || '—'}</td>
                          <td className="p-3 text-[11px] text-[#5C6355]">{chk.message || 'Accessible'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Rejection Modal with custom reason and quick presets */}
      {rejectingApp && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="findora-glass-elevated rounded-3xl max-w-lg w-full p-6 text-[#31372B] space-y-4">
            <div className="flex items-start justify-between pb-2">
              <div>
                <span className="text-xs font-semibold text-rose-700 block">
                  Review Decision
                </span>
                <h3 className="font-editorial text-xl font-semibold text-[#31372B] mt-1">
                  Decline Partner Application
                </h3>
              </div>
              <button
                type="button"
                disabled={busyApplicantId !== null}
                onClick={() => setRejectingApp(null)}
                aria-label="Close rejection dialog"
                className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1 text-xs">
              <p className="text-[#31372B]">
                Applicant: <strong>{rejectingApp.requested_name || rejectingApp.requested_store_name || rejectingApp.full_name || rejectingApp.display_name}</strong>
              </p>
              <p className="text-[#5C6355] font-mono tabular-nums text-[11px]">
                {rejectingApp.email} · {rejectingApp.phone || 'No phone'} · ID #{rejectingApp.applicant_id.slice(0, 8)}
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#31372B]">
                Reason for Rejection <span className="text-[#5C6355] font-normal">(Recorded in audit log and shown to applicant)</span>
              </label>
              <textarea
                rows={3}
                disabled={busyApplicantId !== null}
                value={rejectionReasonInput}
                onChange={(e) => setRejectionReasonInput(e.target.value)}
                placeholder="Specify why this application is being declined..."
                className="glass-input w-full text-xs p-3 rounded-xl text-[#31372B] disabled:opacity-60"
              />

              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-medium text-[#5C6355] block">Quick Presets</span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Incomplete business documentation',
                    'Unable to verify contact phone or identity',
                    'Location outside active platform coverage',
                    'Duplicate application',
                    'Invalid professional license or credentials'
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={busyApplicantId !== null}
                      onClick={() => setRejectionReasonInput(preset)}
                      className="glass-btn-secondary px-2.5 py-1 text-[11px] rounded-lg text-[#31372B] cursor-pointer text-left disabled:opacity-50"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3">
              <button
                type="button"
                disabled={busyApplicantId !== null}
                onClick={() => setRejectingApp(null)}
                className="glass-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold text-[#31372B] cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyApplicantId !== null}
                onClick={() => void reviewApplication(rejectingApp, 'rejected', rejectionReasonInput.trim() || undefined)}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {busyApplicantId === rejectingApp.applicant_id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                <span>{busyApplicantId === rejectingApp.applicant_id ? 'Submitting...' : 'Confirm Rejection'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Category Modal */}
      {isAddCatOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in duration-200">
          <div 
            className="w-full max-w-lg findora-glass-elevated rounded-3xl p-6 sm:p-7 relative max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsAddCatOpen(false)}
              aria-label="Close modal"
              className="absolute top-4 right-4 p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <form onSubmit={handleCreateCategory} className="space-y-4">
              <div className="space-y-1">
                <span className="text-xs font-semibold text-[#C93B2B]">
                  Category Creator
                </span>
                <h2 className="font-editorial text-2xl font-semibold text-[#31372B] pt-0.5">Add New Marketplace Category</h2>
                <p className="text-xs text-[#5C6355]">
                  Available immediately for provider registration and customer search.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Category / Profession Name (English) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g. Solar Power Technician"
                  required
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#31372B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Sinhala Name
                  </label>
                  <input
                    type="text"
                    value={newCatSi}
                    onChange={(e) => setNewCatSi(e.target.value)}
                    placeholder="e.g. සූර්ය බලශක්ති කාර්මික"
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs text-[#31372B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Tamil Name
                  </label>
                  <input
                    type="text"
                    value={newCatTa}
                    onChange={(e) => setNewCatTa(e.target.value)}
                    placeholder="e.g. சூரிய சக்தி தொழில்நுட்ப வல்லுநர்"
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs text-[#31372B]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Domain Group <span className="text-rose-600">*</span>
                </label>
                <select
                  value={newCatGroup}
                  onChange={(e) => setNewCatGroup(e.target.value as any)}
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#31372B]"
                >
                  <option value="Services">Services (General, On-Demand, Creative)</option>
                  <option value="Education">Education &amp; Tutoring</option>
                  <option value="Jobs & Work">Jobs &amp; Hiring</option>
                  <option value="Healthcare">Healthcare &amp; Wellness</option>
                  <option value="Trades">Trades &amp; Construction</option>
                  <option value="Hospitality">Hospitality &amp; Dining</option>
                  <option value="Logistics">Logistics &amp; Courier</option>
                  <option value="Personal Care">Personal Care &amp; Beauty</option>
                  <option value="Technical">Technical &amp; Automotive</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Description
                </label>
                <textarea
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Scope of work and typical provider qualifications..."
                  rows={2}
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs text-[#31372B]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddCatOpen(false)}
                  disabled={isSavingCat}
                  className="glass-btn-secondary px-4 py-2 text-xs font-semibold text-[#31372B] rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCat}
                  className="findora-btn-coral px-5 py-2 text-xs font-bold text-white rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isSavingCat ? 'Saving...' : 'Add Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );

  if (isEmbedded) {
    return content;
  }

  return (
    <section className="max-w-5xl mx-auto my-6 sm:my-10 px-4">
      {content}
    </section>
  );
};
