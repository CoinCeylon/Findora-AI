import React, { useState, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { 
  Building2, 
  Package, 
  ShoppingBag, 
  AlertTriangle, 
  AlertCircle,
  TrendingUp, 
  Plus, 
  Edit, 
  Trash2, 
  Image as ImageIcon, 
  MapPin, 
  Clock, 
  FileText, 
  CheckCircle2, 
  X, 
  ArrowRight, 
  ArrowLeft,
  Upload,
  ShieldAlert,
  ShieldCheck,
  Info,
  Truck,
  DollarSign,
  Layers,
  ChevronDown,
  Eye,
  Check,
  Lock,
  ExternalLink,
  Coins,
  Store as StoreIcon,
  Receipt,
  ScanLine,
  Printer,
  Loader2,
  CreditCard,
  Sparkles,
  RefreshCw,
  Search,
  Minus,
  Wrench,
  Compass,
  HeartHandshake,
  Utensils,
  Hammer,
  GraduationCap,
  Users
} from 'lucide-react';
import { Product, ProductCategory, ProductImage, Store, OrderStatus, PosOrder, PosOrderItem, ServiceListing, ServiceProvider } from '../types';
import { PriceDisplay } from './PriceDisplay';
import { ImageKitService } from '../services/imageKitService';
import { GoogleMapPinPicker } from './RealGoogleMapPinPicker';
import { MaintenanceControlPanel } from './MaintenanceControlPanel';
import { MaintenanceScreen } from './MaintenanceScreen';
import { ProviderDashboard } from './ProviderDashboard';
import { HospitalityDashboard } from './HospitalityDashboard';
import { CarpenterDashboard } from './CarpenterDashboard';
import { ArchitectDashboard } from './ArchitectDashboard';
import { BeautyParlourDashboard } from './BeautyParlourDashboard';
import { SalonDashboard } from './SalonDashboard';
import { OtherServicesDashboard } from './OtherServicesDashboard';
import { EducationDashboard } from './EducationDashboard';
import { EmployerDashboard } from './EmployerDashboard';
import { MechanicDashboard } from './MechanicDashboard';
import { PendingApprovalView } from './PendingApprovalView';
import { PlatformApprovalPortal } from './PlatformApprovalPortal';
import { DriverDashboardView } from './DriverDashboardView';
import { BlockchainTestnetPanel } from './BlockchainTestnetPanel';
import { RETAIL_CATEGORY_OPTIONS, getRetailCategoryLabel } from '../data/accountTypes';
import { sanitizeUserErrorMessage, FRIENDLY_SERVICE_UNAVAILABLE_ERROR } from '../utils/safeErrorMessages';

const AdminPortalContent: React.FC = () => {
  const { 
    currentRole,
    setCurrentRole,
    currentStoreAdminStoreId, 
    setCurrentStoreAdminStoreId, 
    authorizedStoresForAdmin,
    stores,
    isStoresLoading,
    storesError,
    loadStores,
    relinkApprovedStore,
    products,
    isProductsLoading,
    productsError,
    loadProducts,
    createProduct, 
    updateProduct, 
    updateProductPriceAndStock, 
    deleteProduct, 
    auditLogs,
    auditLogsError,
    loadAuditLogs,
    orders,
    isOrdersLoading,
    ordersError,
    loadOrders,
    updateOrderStatus, 
    formatPrice,
    updateStoreProfile,
    deleteStore,
    categories,
    setActiveView,
    currentUser,
    signOut,
    posOrders,
    posOrdersError,
    loadPosOrders,
    recordPosSale,
    fetchStorePosOrders,
    refreshUserProfile,
    maintenanceState,
    serviceListings
  } = useApp();
  const { toast, confirmAction, alert: showFeedbackAlert } = useFeedback();

  const [isRefreshingApproval, setIsRefreshingApproval] = useState(false);
  const [refreshApprovalNotice, setRefreshApprovalNotice] = useState<string | null>(null);
  const [isRelinkingStore, setIsRelinkingStore] = useState(false);
  const [relinkNotice, setRelinkNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [masterAdminTab, setMasterAdminTab] = useState<'governance' | 'applications' | 'maintenance' | 'testnet'>('governance');
  const [isPreviewingMaintenance, setIsPreviewingMaintenance] = useState(false);
  const [selectedRetailSpecialty, setSelectedRetailSpecialty] = useState<ProductCategory | 'all'>('all');
  const [isSavingSpecialty, setIsSavingSpecialty] = useState(false);

  const resolvedStoreForEffect =
    authorizedStoresForAdmin.find(s => s.id === currentStoreAdminStoreId) || authorizedStoresForAdmin[0] || null;

  React.useEffect(() => {
    if (resolvedStoreForEffect) {
      setSelectedRetailSpecialty(resolvedStoreForEffect.retailCategory || 'all');
    }
  }, [resolvedStoreForEffect?.id, resolvedStoreForEffect?.retailCategory]);

  const autoRelinkUserRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (
      currentUser?.accountType === 'store_admin' &&
      currentUser?.approvalStatus === 'approved' &&
      !currentUser?.isMasterAdmin &&
      authorizedStoresForAdmin.length === 0
    ) {
      void loadStores();
    }
  }, [currentUser?.id, currentUser?.accountType, currentUser?.approvalStatus, currentUser?.isMasterAdmin]);

  React.useEffect(() => {
    if (
      currentUser?.id &&
      currentUser.accountType === 'store_admin' &&
      currentUser.approvalStatus === 'approved' &&
      !currentUser.isMasterAdmin &&
      !isStoresLoading &&
      !storesError &&
      authorizedStoresForAdmin.length === 0 &&
      autoRelinkUserRef.current !== currentUser.id
    ) {
      autoRelinkUserRef.current = currentUser.id;
      void handleRelinkApprovedStore();
    }
  }, [
    currentUser?.id,
    currentUser?.accountType,
    currentUser?.approvalStatus,
    currentUser?.isMasterAdmin,
    isStoresLoading,
    storesError,
    authorizedStoresForAdmin.length
  ]);

  const handleRelinkApprovedStore = async () => {
    setIsRelinkingStore(true);
    setRelinkNotice(null);
    try {
      const res = await relinkApprovedStore();
      if (res.success) {
        setRelinkNotice({
          type: 'success',
          message: 'Your approved retail store has been verified and linked to your merchant account.'
        });
      } else {
        setRelinkNotice({
          type: 'error',
          message: res.error || 'Unable to link a store to your approved account. Please contact platform support.'
        });
      }
    } catch (err: any) {
      setRelinkNotice({
        type: 'error',
        message: err?.message || 'Network error while verifying store link.'
      });
    } finally {
      setIsRelinkingStore(false);
    }
  };

  const handleRefreshApproval = async () => {
    setIsRefreshingApproval(true);
    setRefreshApprovalNotice(null);
    try {
      const refreshed = await refreshUserProfile();
      if (refreshed?.role === 'admin') {
        setRefreshApprovalNotice(
          refreshed.accountType === 'store_admin'
            ? 'Your approved store account is verified. Loading your merchant console...'
            : 'Your approved provider account is verified. Loading your service dashboard...'
        );
      } else if (refreshed?.approvalStatus === 'rejected') {
        setRefreshApprovalNotice('Your application was not approved by platform administration. Please contact support.');
      } else if (refreshed?.approvalStatus === 'approved') {
        setRefreshApprovalNotice(
          refreshed.accountType === 'store_admin'
            ? 'Your application is approved. Store access will be enabled after your store is securely linked.'
            : 'Your provider application is approved. Refreshing your service workspace...'
        );
      } else {
        setRefreshApprovalNotice('Application status checked with Supabase: currently pending review by platform administrators.');
      }
    } catch (e: any) {
      setRefreshApprovalNotice('Unable to verify approval status at this time. Please try again.');
    } finally {
      setIsRefreshingApproval(false);
    }
  };

  // AMBIGUOUS / UNRECOGNIZED ROLE GUARD:
  // Never lock approved store_admin out before reaching store link sync; only lock genuinely unknown partner roles.
  if (
    currentUser?.isAmbiguousRole &&
    !currentUser?.isMasterAdmin &&
    !(currentUser?.accountType === 'store_admin' && currentUser?.approvalStatus === 'approved')
  ) {
    return (
      <div className="max-w-xl mx-auto my-12 findora-glass rounded-3xl p-8 space-y-6 text-center text-[#31372B]">
        <div className="w-14 h-14 bg-amber-500/12 text-amber-800 rounded-2xl flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <span className="text-xs font-semibold text-amber-800">
            Account Verification Required
          </span>
          <h2 className="font-editorial text-2xl font-bold text-[#31372B]">Account Type Could Not Be Verified</h2>
          <p className="text-xs text-[#5C6355] max-w-md mx-auto leading-relaxed">
            Your signed-in account (<strong className="text-[#31372B]">{currentUser.email}</strong>) has an incomplete or ambiguous partner account type. For security, dashboard tools remain locked until your verified profile record specifies an authorized role.
          </p>
        </div>

        {refreshApprovalNotice && (
          <div className="p-3 glass-surface text-[#31372B] rounded-xl text-xs">
            {refreshApprovalNotice}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            disabled={isRefreshingApproval}
            onClick={handleRefreshApproval}
            className="findora-btn-coral min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingApproval ? 'animate-spin' : ''}`} />
            <span>{isRefreshingApproval ? 'Checking...' : 'Refresh Account Status'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="glass-btn-secondary min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Return to Marketplace
          </button>
          <button
            type="button"
            onClick={signOut}
            className="min-h-[40px] px-4 py-2 text-red-700 bg-red-500/10 hover:bg-red-500/18 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // CRITICAL ZERO-PRIVILEGE GATE:
  // Every non-customer account (store admin, driver, delivery, mechanic, tutor, etc.)
  // must be approved before receiving dashboard access.
  if (
    !currentUser?.isMasterAdmin &&
    !currentUser?.isPlatformApprover &&
    currentUser?.accountType !== 'customer' &&
    currentUser?.approvalStatus !== 'approved'
  ) {
    return <PendingApprovalView />;
  }

  // Dedicated Master Admin Governance & Maintenance Console (ONLY ffahamra@gmail.com; NEVER Store POS or Driver Mode)
  if (currentUser?.isMasterAdmin) {
    const activeStoresCount = stores.filter(s => s.status === 'approved').length;
    const pendingStoresCount = stores.filter(s => s.status !== 'approved').length;

    return (
      <div className="max-w-6xl mx-auto my-6 space-y-5 text-[#31372B] animate-in fade-in duration-200">
        {/* Master Admin Header */}
        <div className="findora-glass rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#C93B2B]">
              <ShieldCheck className="w-4 h-4" />
              <span>Master Admin Console</span>
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#31372B]">
              Platform Governance &amp; Maintenance
            </h1>
            <p className="text-xs text-[#5C6355]">
              Signed in as <strong className="text-[#31372B]">{currentUser.email}</strong>. Govern partner applications, service categories, maintenance mode, and read-only store oversight.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveView('home')}
              className="glass-btn-secondary min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Marketplace
            </button>
            <button
              type="button"
              onClick={signOut}
              className="glass-btn-secondary min-h-[40px] px-4 py-2 text-[#5C6355] hover:text-[#31372B] rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Master Admin Navigation Tabs */}
        <div className="flex items-center gap-1.5 bg-[#F6F4F1]/45 backdrop-blur-xl p-1.5 rounded-2xl text-xs font-semibold overflow-x-auto no-scrollbar">
          {[
            { id: 'governance' as const, label: 'Platform Oversight', icon: TrendingUp },
            { id: 'applications' as const, label: 'Applications & Taxonomy', icon: Users },
            { id: 'maintenance' as const, label: 'Maintenance Mode', icon: ShieldAlert },
            { id: 'testnet' as const, label: 'Web3 Testnet Lab', icon: Lock }
          ].map(tab => {
            const TabIcon = tab.icon;
            const isActive = masterAdminTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMasterAdminTab(tab.id)}
                className={`min-h-[44px] py-2.5 px-4 rounded-xl whitespace-nowrap shrink-0 transition-all flex items-center gap-2 cursor-pointer ${
                  isActive
                    ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                    : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
                }`}
              >
                <TabIcon className={`w-4 h-4 ${isActive ? 'text-[#FAF7EE]' : 'text-[#5C6355]'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Platform Oversight & Read-Only Store Directory */}
        {masterAdminTab === 'governance' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 glass-surface rounded-2xl space-y-1">
                <span className="text-xs font-semibold text-[#5C6355]">Registered Stores</span>
                <div className="text-2xl font-bold font-mono text-[#31372B] tabular-nums">{stores.length}</div>
                <span className="text-[11px] text-[#5C6355]">Platform-wide directory</span>
              </div>
              <div className="p-5 glass-surface rounded-2xl space-y-1">
                <span className="text-xs font-semibold text-[#5C6355]">Active Stores</span>
                <div className="text-2xl font-bold font-mono text-[#31372B] tabular-nums">{activeStoresCount}</div>
                <span className="text-[11px] text-[#5C6355] tabular-nums">{pendingStoresCount} pending review</span>
              </div>
              <div className="p-5 glass-surface rounded-2xl space-y-1">
                <span className="text-xs font-semibold text-[#5C6355]">Service Listings</span>
                <div className="text-2xl font-bold font-mono text-[#31372B] tabular-nums">{serviceListings.length}</div>
                <span className="text-[11px] text-[#5C6355]">Published across providers</span>
              </div>
              <div className="p-5 glass-surface rounded-2xl space-y-1">
                <span className="text-xs font-semibold text-[#5C6355]">Maintenance Status</span>
                <div className="text-lg font-bold text-[#31372B]">
                  {maintenanceState.isEnabled ? 'Restricted' : 'Operational'}
                </div>
                <button
                  type="button"
                  onClick={() => setMasterAdminTab('maintenance')}
                  className="text-[11px] font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  Configure Mode &rarr;
                </button>
              </div>
            </div>

            <div className="findora-glass rounded-2xl overflow-hidden">
              <div className="p-5 bg-[#FAF7EE]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-editorial text-base font-bold text-[#31372B]">Read-Only Store Oversight</h2>
                  <p className="text-xs text-[#5C6355]">
                    Stores, inventory, and POS terminals are strictly isolated to their verified merchant owners. Master Admin monitors status without merchant POS access.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadStores()}
                  className="glass-btn-secondary min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0"
                >
                  Refresh Directory
                </button>
              </div>
              {stores.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#5C6355]">
                  No stores registered yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF7EE]/60 backdrop-blur-md text-[#5C6355]">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Store</th>
                        <th className="py-3 px-4 font-semibold">Location</th>
                        <th className="py-3 px-4 font-semibold">Currency</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold">Owner ID</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stores.map(s => (
                        <tr key={s.id} className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/60 transition-colors">
                          <td className="py-3 px-4 font-semibold text-[#31372B]">{s.name}</td>
                          <td className="py-3 px-4 text-[#5C6355]">{s.location?.city || s.formattedAddress || 'Sri Lanka'}</td>
                          <td className="py-3 px-4 font-mono text-[#31372B]">{s.nativeCurrency}</td>
                          <td className="py-3 px-4 capitalize font-medium text-[#31372B]">{s.status}</td>
                          <td className="py-3 px-4 font-mono text-[#5C6355] tabular-nums">{s.ownerUserId ? s.ownerUserId.slice(0, 8) : 'Unlinked'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Applications & Taxonomy */}
        {masterAdminTab === 'applications' && (
          <PlatformApprovalPortal isEmbedded={true} />
        )}

        {/* Tab 3: Platform Maintenance */}
        {masterAdminTab === 'maintenance' && (
          <MaintenanceControlPanel onPreviewScreen={() => setIsPreviewingMaintenance(true)} />
        )}

        {/* Tab 4: Isolated Web3 Testnet Lab (Master Admin Dev/Testnet Only) */}
        {masterAdminTab === 'testnet' && (
          <BlockchainTestnetPanel />
        )}

        {/* Preview Overlay */}
        {isPreviewingMaintenance && (
          <div className="fixed inset-0 z-50 bg-[#1E221A]/85 backdrop-blur-sm flex flex-col">
            <div className="p-3 bg-[#22261E] text-[#FAF7EE] flex items-center justify-between px-6 z-50 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.4)]">
              <div className="flex items-center gap-2 text-xs">
                <Eye className="w-4 h-4 text-[#F95C4B]" />
                <span>Previewing Customer Maintenance Screen</span>
              </div>
              <button
                type="button"
                onClick={() => setIsPreviewingMaintenance(false)}
                className="findora-btn-coral px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Close Preview
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <MaintenanceScreen />
            </div>
          </div>
        )}
      </div>
    );
  }

  // Dedicated Approval-Only Portal (non-Master approvers do not access Store POS or Maintenance)
  if (currentUser?.isPlatformApprover) {
    return <PlatformApprovalPortal />;
  }

  // Defense in depth: this component must never expose its generic admin view
  // to a customer, an unknown account type, or an unapproved partner—even if
  // another route accidentally renders AdminPortal directly.
  if (!currentUser?.isMasterAdmin) {
    const isPartnerAccount = ['store_admin', 'service_provider', 'driver', 'educational_provider', 'employer'].includes(currentUser?.accountType || '');
    if (isPartnerAccount && currentUser?.approvalStatus !== 'approved') {
      return <PendingApprovalView />;
    }
    const isApprovedDriver = Boolean(
      currentUser?.accountType === 'driver' &&
      currentUser?.approvalStatus === 'approved' &&
      currentUser?.isDriver
    );
    if (!isPartnerAccount || (currentUser?.role !== 'admin' && !isApprovedDriver)) {
      return (
        <div className="max-w-xl mx-auto my-12 findora-glass rounded-3xl p-8 text-center text-[#31372B]">
          <h2 className="font-editorial text-xl font-bold">Admin access restricted</h2>
          <p className="mt-2 text-sm text-[#5C6355]">This account does not have an approved partner dashboard.</p>
          <button type="button" onClick={() => setActiveView('home')} className="findora-btn-coral mt-5 rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0">Return to marketplace</button>
        </div>
      );
    }
  }

  // Canonicalize providerType strictly for role-specific dashboard routing
  const normalizedProviderType = (() => {
    const s = String(currentUser?.providerType || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (!s) return '';
    if (
      s === 'beauty' ||
      s === 'beauty_parlour' ||
      s === 'beauty_parlor' ||
      s === 'beauty_salon' ||
      s === 'beauty_&_bridal' ||
      s === 'beauty_and_bridal' ||
      s === 'bridal' ||
      s === 'bridal_dressing' ||
      s === 'bridal_studio' ||
      s === 'parlour' ||
      s === 'parlor'
    ) {
      return 'beauty_parlour';
    }
    if (s === 'hair_salon' || s === 'hair_and_grooming_salon' || s === 'hair_&_grooming_salon' || s === 'barber') return 'salon';
    if (s === 'carpentry' || s === 'woodwork') return 'carpenter';
    if (s === 'architecture') return 'architect';
    if (s === 'delivery_courier' || s === 'courier') return 'delivery';
    if (s === 'ayurvedic_shop' || s === 'ayurveda') return 'ayurvedic';
    if (s === 'auto_mechanic' || s === 'auto_repair' || s === 'vehicle_repair' || s === 'motor_mechanic' || s === 'garage') return 'mechanic';
    return s;
  })();

  // Dedicated Driver Mode (Drivers NEVER see Store POS or non-driver service listings)
  if (
    currentUser?.isDriver ||
    currentUser?.accountType === 'driver' ||
    (currentUser?.accountType === 'service_provider' && normalizedProviderType === 'driver')
  ) {
    return currentUser?.approvalStatus === 'approved' ? <DriverDashboardView /> : <PendingApprovalView />;
  }

  // Render Role-Specific Dashboard for Educational Providers (Tutors, Academies)
  if (currentUser?.accountType === 'educational_provider' && currentUser?.approvalStatus === 'approved') {
    return <EducationDashboard />;
  }

  // Render Role-Specific Dashboard for Employers & Recruiters
  if (currentUser?.accountType === 'employer' && currentUser?.approvalStatus === 'approved') {
    return <EmployerDashboard />;
  }

  // Render Role-Specific Dashboards strictly by verified service provider specialty
  if (currentUser?.accountType === 'service_provider' && currentUser?.approvalStatus === 'approved') {
    if (!normalizedProviderType || currentUser?.isAmbiguousRole) {
      return (
        <div className="max-w-xl mx-auto my-12 findora-glass rounded-3xl p-8 text-center space-y-3 text-[#31372B]">
          <AlertCircle className="w-8 h-8 text-amber-700 mx-auto" />
          <h2 className="font-editorial text-xl font-bold">Provider Role Not Configured</h2>
          <p className="text-xs text-[#5C6355] leading-relaxed">
            Your service provider account is approved, but its verified specialty role could not be determined cleanly. Please contact platform support to confirm your provider category before accessing a specialist dashboard.
          </p>
        </div>
      );
    }
    if (normalizedProviderType === 'tutor' || normalizedProviderType === 'institute') return <EducationDashboard />;
    if (normalizedProviderType === 'employer') return <EmployerDashboard />;
    if (normalizedProviderType === 'hospitality') return <HospitalityDashboard />;
    if (normalizedProviderType === 'carpenter') return <CarpenterDashboard />;
    if (normalizedProviderType === 'architect') return <ArchitectDashboard />;
    if (normalizedProviderType === 'beauty_parlour') return <BeautyParlourDashboard />;
    if (normalizedProviderType === 'salon') return <SalonDashboard />;
    if (normalizedProviderType === 'mechanic') return <MechanicDashboard />;
    if (normalizedProviderType === 'other') return <OtherServicesDashboard />;
    return <ProviderDashboard />;
  }

  // Enforce retail store portal permissions: Only approved retail store_admin accounts may access Store POS
  if (currentUser?.accountType !== 'store_admin' || currentUser?.role !== 'admin' || currentUser?.approvalStatus !== 'approved') {
    if (currentUser?.accountType === 'store_admin') {
      return (
        <div className="max-w-2xl mx-auto my-12 findora-glass rounded-3xl p-8 space-y-6 text-[#31372B]">
          <div className="w-16 h-16 glass-surface text-[#C93B2B] rounded-2xl flex items-center justify-center mx-auto">
            <Building2 className="w-8 h-8" />
          </div>

          <div className="space-y-2 text-center">
            <div className="inline-flex items-center gap-1.5 text-amber-800 text-xs font-semibold">
              <Clock className="w-3.5 h-3.5 text-amber-700" />
              <span>{currentUser.approvalStatus === 'approved' ? 'Application Approved' : currentUser.approvalStatus === 'rejected' ? 'Application Rejected' : currentUser.approvalStatus === 'suspended' ? 'Merchant Suspended' : 'Pending Platform Approval'}</span>
            </div>
            <h2 className="font-editorial text-2xl font-bold text-[#31372B]">
              {currentUser.approvalStatus === 'approved' ? 'Application Approved' : currentUser.approvalStatus === 'rejected' ? 'Application Not Approved' : 'Store Merchant Application Under Review'}
            </h2>
            <p className="text-xs text-[#5C6355] max-w-md mx-auto leading-relaxed">
              Welcome, <strong className="text-[#31372B]">{currentUser.name}</strong>. Your email (<strong className="text-[#31372B]">{currentUser.email}</strong>) is verified. {currentUser.approvalStatus === 'approved' ? 'Your store application is approved. Store management will unlock once a store is linked to your account.' : currentUser.approvalStatus === 'rejected' ? 'Your store administrator onboarding request was not approved. Please contact support if you need more information.' : 'Your store administrator onboarding request is currently being reviewed by platform administrators.'}
            </p>
          </div>

          {/* Application Details Summary */}
          <div className="glass-surface rounded-2xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2">
              <span className="font-semibold text-[#31372B] text-xs">Registered Store Application</span>
              <span className="text-[11px] font-mono text-[#5C6355] tabular-nums">#{currentUser.id.slice(0, 8)}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[#31372B]">
              <div>
                <span className="text-[#5C6355] block text-[11px]">Requested Business / Store</span>
                <span className="font-bold text-sm">{currentUser.requestedStoreName || 'New Store Partner'}</span>
              </div>
              <div>
                <span className="text-[#5C6355] block text-[11px]">Operating Location / City</span>
                <span className="font-semibold">{currentUser.requestedStoreCity || 'Sri Lanka'}</span>
              </div>
              <div>
                <span className="text-[#5C6355] block text-[11px]">Contact Email</span>
                <span className="font-mono">{currentUser.email}</span>
              </div>
              <div>
                <span className="text-[#5C6355] block text-[11px]">Contact Phone</span>
                <span className="font-mono">{currentUser.phone || 'Provided during signup'}</span>
              </div>
            </div>
          </div>

          {/* Onboarding & Security Checklist */}
          <div className="glass-surface rounded-2xl p-4 space-y-2.5 text-xs">
            <div className="font-bold text-[#31372B] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#C93B2B]" />
              <span>Account Verification Progress</span>
            </div>
            <div className="space-y-2 pt-1">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#31372B]">Account Created</span>
                  <p className="text-[11px] text-[#5C6355]">Your login credentials have been registered.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#31372B]">Email Verification</span>
                  <p className="text-[11px] text-[#5C6355]">Ownership of {currentUser.email} confirmed.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#31372B]">Platform Review</span>
                  <p className="text-[11px] text-[#5C6355]">{currentUser.approvalStatus === 'approved' ? 'Approved by a platform administrator.' : currentUser.approvalStatus === 'rejected' ? 'This application was not approved by an administrator.' : 'Under review by platform administrators.'}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 text-[#5C6355]">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#31372B]">Merchant Console &amp; POS Access</span>
                  <p className="text-[11px]">Unlocks automatically once your store application is approved.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Refresh Notice Toast */}
          {refreshApprovalNotice && (
            <div className="p-3.5 glass-surface text-[#31372B] rounded-xl text-xs flex items-start gap-2.5 animate-in fade-in">
              <Info className="w-4 h-4 text-[#C93B2B] shrink-0 mt-0.5" />
              <span className="leading-relaxed">{refreshApprovalNotice}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={isRefreshingApproval}
              onClick={handleRefreshApproval}
              className="findora-btn-coral w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingApproval ? 'animate-spin' : ''}`} />
              <span>{isRefreshingApproval ? 'Checking status...' : 'Refresh Approval Status'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('home')}
              className="glass-btn-secondary w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Browse Marketplace
            </button>

            <button
              type="button"
              onClick={signOut}
              className="w-full sm:w-auto px-4 py-2.5 text-[#5C6355] hover:text-[#31372B] rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </div>
      );
    }

    // Customer trying to access Admin Portal
    return (
      <div className="max-w-2xl mx-auto my-12 findora-glass rounded-3xl p-8 space-y-6 text-center text-[#31372B]">
        <div className="w-14 h-14 bg-red-500/12 text-red-700 rounded-2xl flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <span className="text-xs font-semibold text-red-700">
            Access Restricted
          </span>
          <h2 className="font-editorial text-2xl font-bold text-[#31372B]">Store Admin Credentials Required</h2>
          <p className="text-sm text-[#5C6355] max-w-md mx-auto">
            You are signed in as <strong className="text-[#31372B]">{currentUser?.name || 'Customer'}</strong> ({currentUser?.email}) with a customer account. Merchant tools for product uploads, pricing, stock, and orders require an authorized store administrator account.
          </p>
        </div>

        <div className="p-4 glass-surface rounded-2xl text-xs text-[#5C6355] space-y-1.5 max-w-md mx-auto text-left">
          <div className="flex items-center gap-2 font-semibold text-[#31372B]">
            <ShieldCheck className="w-4 h-4 text-[#C93B2B]" />
            <span>Store Account Isolation</span>
          </div>
          <p>
            Customer accounts cannot modify store inventory or orders. To open the Store Portal, please sign out and sign in with an approved store administrator account.
          </p>
        </div>

        <div className="flex items-center justify-center gap-3 pt-2 flex-wrap">
          <button
            onClick={() => setActiveView('home')}
            className="glass-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Return to Marketplace
          </button>
          <button
            onClick={signOut}
            className="findora-btn-coral px-5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Sign Out to Switch Account</span>
          </button>
        </div>
      </div>
    );
  }

  // Admin is logged in: strictly enforce authorized store scope
  const activeAuthorizedStore = authorizedStoresForAdmin.find(s => s.id === currentStoreAdminStoreId) || authorizedStoresForAdmin[0] || null;
  const store = activeAuthorizedStore;

  const storeProducts = store ? products.filter(p => p.storeId === store.id && !p.isArchived) : [];
  const storeOrders = store ? orders.filter(o => o.storeId === store.id) : [];
  const storeAuditLogs = store ? auditLogs.filter(a => a.storeId === store.id) : [];

  // Active retail store sub-tab
  const [activeTab, setActiveTab] = useState<'dashboard' | 'products' | 'stock_prices' | 'pos' | 'delivery_settings' | 'orders' | 'store_info'>('dashboard');

  // Product modal
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  const defaultCategoryForStore = (rc?: Store['retailCategory']): ProductCategory =>
    rc && rc !== 'all' ? (rc as ProductCategory) : 'furniture';

  // Form states for Add/Edit Product
  const [formTitle, setFormTitle] = useState('');
  const [formBrand, setFormBrand] = useState('');
  const [formCategory, setFormCategory] = useState<ProductCategory>(defaultCategoryForStore(store?.retailCategory));
  const [formAliases, setFormAliases] = useState('');
  const [formSku, setFormSku] = useState('');
  const [formUnitSpec, setFormUnitSpec] = useState('');
  const [formBasePrice, setFormBasePrice] = useState(100);
  const [formStockState, setFormStockState] = useState<Product['stockState']>('in_stock');
  const [formQuantity, setFormQuantity] = useState(10);
  const [formImages, setFormImages] = useState<ProductImage[]>([]);
  const [formAttributes, setFormAttributes] = useState<Record<string, any>>({});
  const [formIsPublished, setFormIsPublished] = useState<boolean>(true);
  const [formDeliveryAvailable, setFormDeliveryAvailable] = useState<boolean>(true);
  const [imageError, setImageError] = useState<string | null>(null);
  const [productSaveErrorMeta, setProductSaveErrorMeta] = useState<{
    title: string;
    detail: string;
    code?: string;
  } | null>(null);
  const [customImageUrlInput, setCustomImageUrlInput] = useState('');
  const [previewingImageUrl, setPreviewingImageUrl] = useState<string | null>(null);

  // ImageKit upload & Supabase save tracking states
  const [draftProductId, setDraftProductId] = useState<string | null>(null);
  const [sessionUploadedFileIds, setSessionUploadedFileIds] = useState<string[]>([]);
  const [pendingRemovedFileIds, setPendingRemovedFileIds] = useState<string[]>([]);
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [productSaveBanner, setProductSaveBanner] = useState<string | null>(null);

  // POS (Point of Sale) State
  const [posCart, setPosCart] = useState<Array<{ product: Product; quantity: number }>>([]);
  const [posSearchQuery, setPosSearchQuery] = useState('');
  const [posCategoryFilter, setPosCategoryFilter] = useState<ProductCategory | 'all'>('all');
  const [posPaymentMethod, setPosPaymentMethod] = useState<'cash' | 'card' | 'qr' | 'split'>('cash');
  const [posAmountTendered, setPosAmountTendered] = useState('');
  const [posDiscountPercent, setPosDiscountPercent] = useState<number>(0);
  const [posCustomerName, setPosCustomerName] = useState('');
  const [posCustomerPhone, setPosCustomerPhone] = useState('');
  const [posBarcodeBuffer, setPosBarcodeBuffer] = useState('');
  const [completedPosReceipt, setCompletedPosReceipt] = useState<PosOrder | null>(null);
  const [isProcessingSale, setIsProcessingSale] = useState(false);
  const [posError, setPosError] = useState<string | null>(null);
  const generatePosIdempotencyKey = () =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `pos_${crypto.randomUUID()}`
      : `pos_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const [posIdempotencyKey, setPosIdempotencyKey] = useState<string>(() => generatePosIdempotencyKey());

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fast inline price/stock edit states
  const [inlinePriceMap, setInlinePriceMap] = useState<Record<string, number>>({});
  const [inlineStockMap, setInlineStockMap] = useState<Record<string, Product['stockState']>>({});
  const [inlineQtyMap, setInlineQtyMap] = useState<Record<string, number>>({});
  const [savedSuccessId, setSavedSuccessId] = useState<string | null>(null);

  // Store profile settings form
  const [servicePostalList, setServicePostalList] = useState(store?.location?.serviceArea?.postalPrefixes?.join(', ') || '');
  const [baseDeliveryFee, setBaseDeliveryFee] = useState(store?.location?.deliveryFeeRules?.baseFee || 0);
  const [minOrderThreshold, setMinOrderThreshold] = useState(store?.location?.deliveryFeeRules?.minOrder || 0);
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState(store?.location?.deliveryFeeRules?.freeDeliveryThreshold || 0);
  const [pickupEnabled, setPickupEnabled] = useState(store?.location?.pickupEnabled ?? true);
  const [physicalAddress, setPhysicalAddress] = useState(store?.location?.physicalAddress || '');
  const [openingHours, setOpeningHours] = useState(store?.location?.openingHours || '');
  const [contactEmail, setContactEmail] = useState(store?.contactEmail || '');
  const [contactPhone, setContactPhone] = useState(store?.contactPhone || '');
  const [storeProvince, setStoreProvince] = useState(store?.location?.province || 'Western');
  const [storeDistrict, setStoreDistrict] = useState(store?.location?.district || '');
  const [storeDsDivision, setStoreDsDivision] = useState(store?.location?.dsDivision || '');
  const [storeGnDivision, setStoreGnDivision] = useState(store?.location?.gnDivision || '');
  const [storeCity, setStoreCity] = useState(store?.location?.city || '');
  const [storePostalCode, setStorePostalCode] = useState(store?.location?.postalCode || '');
  const [storeProvinceId, setStoreProvinceId] = useState(store?.location?.provinceId || '');
  const [storeDistrictId, setStoreDistrictId] = useState(store?.location?.districtId || '');
  const [storeDsDivisionId, setStoreDsDivisionId] = useState(store?.location?.dsDivisionId || '');
  const [storeGnDivisionId, setStoreGnDivisionId] = useState(store?.location?.gnDivisionId || '');
  const [storeLocationId, setStoreLocationId] = useState(store?.location?.locationId || '');
  const [storeLatitude, setStoreLatitude] = useState<number | undefined>(store?.latitude ?? store?.location?.latitude);
  const [storeLongitude, setStoreLongitude] = useState<number | undefined>(store?.longitude ?? store?.location?.longitude);
  const [storeFormattedAddress, setStoreFormattedAddress] = useState<string>(store?.formattedAddress || store?.location?.formattedAddress || '');
  const [storePlaceId, setStorePlaceId] = useState<string>(store?.placeId || store?.location?.placeId || '');
  const [storeServiceRadiusKm, setStoreServiceRadiusKm] = useState<number>(store?.serviceRadiusKm || store?.location?.serviceRadiusKm || 15);
  const [isMapPinModalOpen, setIsMapPinModalOpen] = useState(false);
  const [settingsSavedNotice, setSettingsSavedNotice] = useState(false);
  const [locationSaveError, setLocationSaveError] = useState<string | null>(null);
  const [isSavingLocation, setIsSavingLocation] = useState(false);

  // Store Permanent Deletion States
  const [isDeleteStoreModalOpen, setIsDeleteStoreModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingStore, setIsDeletingStore] = useState(false);
  const [deleteStoreError, setDeleteStoreError] = useState<string | null>(null);
  const [deleteStoreSuccess, setDeleteStoreSuccess] = useState<string | null>(null);

  const handleDeleteStore = async () => {
    if (!store) return;
    if (deleteConfirmText.trim() !== store.name.trim()) {
      setDeleteStoreError(`Please type the exact store name "${store.name}" to confirm.`);
      return;
    }

    setIsDeletingStore(true);
    setDeleteStoreError(null);
    setDeleteStoreSuccess(null);

    try {
      const res = await deleteStore(store.id);
      const msg = res.message || `Store "${store.name}" was successfully deleted.`;
      setDeleteStoreSuccess(msg);
      toast.success(msg, { title: 'Store Deleted', dedupeKey: `store-deleted:${store.id}` });
      setTimeout(() => {
        setIsDeleteStoreModalOpen(false);
      }, 1500);
    } catch (err: any) {
      console.error('Store deletion error:', err);
      const errMsg = err.message || 'Failed to delete store. Please verify your permissions and try again.';
      setDeleteStoreError(errMsg);
    } finally {
      setIsDeletingStore(false);
    }
  };

  React.useEffect(() => {
    if (!isDeleteStoreModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeletingStore) {
        setIsDeleteStoreModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isDeleteStoreModalOpen, isDeletingStore]);

  // Sync store settings when store changes
  React.useEffect(() => {
    if (store) {
      setServicePostalList(store.location?.serviceArea?.postalPrefixes?.join(', ') || '');
      setBaseDeliveryFee(store.location?.deliveryFeeRules?.baseFee || 0);
      setMinOrderThreshold(store.location?.deliveryFeeRules?.minOrder || 0);
      setFreeDeliveryThreshold(store.location?.deliveryFeeRules?.freeDeliveryThreshold || 0);
      setPickupEnabled(store.location?.pickupEnabled ?? true);
      setPhysicalAddress(store.location?.physicalAddress || '');
      setOpeningHours(store.location?.openingHours || '');
      setContactEmail(store.contactEmail || '');
      setContactPhone(store.contactPhone || '');
      setStoreProvince(store.location?.province || 'Western');
      setStoreDistrict(store.location?.district || '');
      setStoreDsDivision(store.location?.dsDivision || '');
      setStoreGnDivision(store.location?.gnDivision || '');
      setStoreCity(store.location?.city || '');
      setStorePostalCode(store.location?.postalCode || '');
      setStoreProvinceId(store.location?.provinceId || '');
      setStoreDistrictId(store.location?.districtId || '');
      setStoreDsDivisionId(store.location?.dsDivisionId || '');
      setStoreGnDivisionId(store.location?.gnDivisionId || '');
      setStoreLocationId(store.location?.locationId || '');
      setStoreLatitude(store.latitude ?? store.location?.latitude);
      setStoreLongitude(store.longitude ?? store.location?.longitude);
      setStoreFormattedAddress(store.formattedAddress || store.location?.formattedAddress || '');
      setStorePlaceId(store.placeId || store.location?.placeId || '');
      setStoreServiceRadiusKm(store.serviceRadiusKm || store.location?.serviceRadiusKm || 15);
    }
  }, [store?.id]);

  // Orders tab filter & transition note
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderTransitionNote, setOrderTransitionNote] = useState('');
  const [selectedOrderIdForTransition, setSelectedOrderIdForTransition] = useState<string | null>(null);

  // KPIs
  const pendingOrdersCount = storeOrders.filter(o => o.status === 'placed' || o.status === 'confirmed').length;
  const preparingOrdersCount = storeOrders.filter(o => o.status === 'preparing').length;
  const lowStockCount = storeProducts.filter(p => p.stockState === 'low_stock' || p.quantityAvailable <= 3).length;
  const todayRevenue = storeOrders.reduce((sum, o) => sum + o.totalAmount, 0);

  if (!store) {

    const isApprovedMerchantMissingStore =
      currentUser?.accountType === 'store_admin' &&
      currentUser?.approvalStatus === 'approved';

    return (
      <div className="max-w-2xl mx-auto my-12 findora-glass rounded-3xl p-8 space-y-6 text-center text-[#31372B]">
        <div className="w-14 h-14 glass-surface text-[#C93B2B] rounded-2xl flex items-center justify-center mx-auto">
          {isStoresLoading ? (
            <Loader2 className="w-7 h-7 animate-spin" />
          ) : (
            <StoreIcon className="w-7 h-7" />
          )}
        </div>
        <div className="space-y-2">
          <span className="text-xs font-semibold text-[#C93B2B]">
            Store Administration
          </span>
          <h2 className="font-editorial text-2xl font-bold text-[#31372B]">
            {isStoresLoading || isRelinkingStore
              ? 'Loading Your Merchant Store...'
              : storesError
                ? 'Unable to Load Store Data'
                : isApprovedMerchantMissingStore
                  ? 'Store Link Needs Synchronization'
                  : 'No Merchant Store Configured'}
          </h2>
          <p className="text-sm text-[#5C6355] max-w-md mx-auto">
            {isStoresLoading || isRelinkingStore ? (
              <>Checking verified store ownership records for <strong className="text-[#31372B]">{currentUser?.name}</strong>.</>
            ) : storesError ? (
              <>We could not verify your store records in the database right now.</>
            ) : isApprovedMerchantMissingStore ? (
              <>
                Your store administrator application (<strong className="text-[#31372B]">{currentUser?.requestedStoreName || currentUser?.name}</strong>) is approved, but no store record is currently linked to your account ID (<span className="font-mono text-xs tabular-nums">{currentUser?.id.slice(0, 8)}</span>).
              </>
            ) : (
              <>
                You are signed in as an administrator (<strong className="text-[#31372B]">{currentUser?.name}</strong>), but no verified retail store is linked to this account yet.
              </>
            )}
          </p>
        </div>

        {relinkNotice && (
          <div
            role="status"
            className={`p-3.5 rounded-xl text-xs text-left max-w-md mx-auto flex items-start gap-2.5 ${
              relinkNotice.type === 'success'
                ? 'bg-emerald-500/12 text-emerald-900'
                : 'bg-amber-500/12 text-amber-900'
            }`}
          >
            {relinkNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{relinkNotice.message}</span>
          </div>
        )}

        {!isStoresLoading && storesError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl text-xs text-left max-w-md mx-auto flex items-start gap-2.5 bg-red-500/10 text-red-900"
          >
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold">Store Database Lookup Failed</div>
              <p className="leading-relaxed text-red-800">{storesError}</p>
            </div>
          </div>
        )}

        <div className="p-4 glass-surface rounded-2xl text-xs text-[#5C6355] max-w-md mx-auto text-left space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-[#31372B]">
            <ShieldCheck className="w-4 h-4 text-[#C93B2B]" />
            <span>Store Account Isolation</span>
          </div>
          <p>
            {isApprovedMerchantMissingStore
              ? 'Use "Verify & Link Store" to sync your approved application details and verified store coordinates from the server without creating duplicate stores.'
              : 'Each store inventory, pricing schedule, and order pipeline is isolated to its store account. Once an approved store is linked, it will appear here automatically.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {isApprovedMerchantMissingStore && (
            <button
              type="button"
              disabled={isRelinkingStore || isStoresLoading}
              onClick={handleRelinkApprovedStore}
              className="findora-btn-coral px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRelinkingStore ? 'animate-spin' : ''}`} />
              <span>{isRelinkingStore ? 'Syncing Store...' : 'Verify & Link Store'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={isStoresLoading}
            onClick={() => void loadStores()}
            className="glass-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            Retry Store Lookup
          </button>
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="glass-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Return to Home
          </button>
          <button
            type="button"
            onClick={signOut}
            className="glass-btn-secondary px-4 py-2 text-[#5C6355] hover:text-[#31372B] rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const generateProductDraftUuid = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  };

  const classifyProductSaveFailure = (
    err: any,
    rolledBackCount: number
  ): { headline: string; title: string; detail: string } => {
    const safeMsg = sanitizeUserErrorMessage(err?.message, FRIENDLY_SERVICE_UNAVAILABLE_ERROR);
    const lower = safeMsg.toLowerCase();
    const errorType = err?.errorType;
    const rollbackNote = rolledBackCount > 0
      ? `${rolledBackCount} newly uploaded image${rolledBackCount === 1 ? ' was' : 's were'} safely removed from this form.`
      : 'No existing product images were deleted.';

    if (err?.httpStatus === 401) {
      return {
        headline: 'Please sign in again to save your product.',
        title: 'Sign-in required',
        detail: `Your session has expired or is missing. Sign in again with your approved merchant account. ${rollbackNote}`
      };
    }

    if (err?.httpStatus === 403 || errorType === 'permission_denied') {
      return {
        headline: 'You do not have permission to modify products for this store.',
        title: 'Store authorization required',
        detail: `Product changes require an approved, active store owned by your signed-in account. ${rollbackNote}`
      };
    }

    if (errorType === 'validation_or_constraint' || err?.httpStatus === 400 || err?.httpStatus === 409) {
      return {
        headline: safeMsg,
        title: 'Please check product details',
        detail: `Please review the entered fields and try again. ${rollbackNote}`
      };
    }

    if (errorType === 'network_error' || err?.isNetworkError || lower.includes('failed to fetch') || lower.includes('network')) {
      return {
        headline: 'Connection error while saving product. Please try again.',
        title: 'Connection error',
        detail: `Unable to reach the server to save your changes. ${rollbackNote}`
      };
    }

    return {
      headline: safeMsg,
      title: 'Unable to save product right now',
      detail: `Please try again in a moment. ${rollbackNote}`
    };
  };

  // Open Add Product modal
  const handleOpenAddProduct = () => {
    setEditingProductId(null);
    setDraftProductId(generateProductDraftUuid());
    setSessionUploadedFileIds([]);
    setPendingRemovedFileIds([]);
    setFormTitle('');
    setFormBrand('');
    setFormCategory(defaultCategoryForStore(store?.retailCategory));
    setFormAliases('');
    setFormSku('');
    setFormUnitSpec('');
    setFormBasePrice(0);
    setFormStockState('in_stock');
    setFormQuantity(0);
    setFormAttributes({});
    setFormIsPublished(true);
    // Initialize setting from the store's current delivery configuration
    const storeHasDelivery = Boolean(
      (store.serviceRadiusKm && store.serviceRadiusKm > 0) ||
      (store.location?.serviceArea?.radiusKm && store.location.serviceArea.radiusKm > 0) ||
      (store.location?.serviceArea?.postalPrefixes && store.location.serviceArea.postalPrefixes.length > 0) ||
      (store.location?.deliveryFeeRules?.baseFee !== undefined && store.location?.deliveryFeeRules?.baseFee >= 0)
    );
    setFormDeliveryAvailable(storeHasDelivery);
    setFormImages([]);
    setImageError(null);
    setProductSaveErrorMeta(null);
    setCustomImageUrlInput('');
    setIsProductModalOpen(true);
  };

  // Open Edit Product modal
  const handleOpenEditProduct = (prod: Product) => {
    setEditingProductId(prod.id);
    setDraftProductId(null);
    setSessionUploadedFileIds([]);
    setPendingRemovedFileIds([]);
    setFormTitle(prod.title);
    setFormBrand(prod.brand);
    setFormCategory(prod.categoryId);
    setFormAliases(prod.aliases.join(', '));
    setFormSku(prod.sku);
    setFormUnitSpec(prod.unitSpec);
    setFormBasePrice(prod.basePrice);
    setFormStockState(prod.stockState);
    setFormQuantity(prod.quantityAvailable);
    setFormAttributes(prod.attributes || {});
    setFormIsPublished(prod.isPublished !== false);
    // Show saved product delivery setting
    setFormDeliveryAvailable(prod.deliveryAvailable !== false && prod.deliveryEligible !== false);
    setFormImages([...prod.images]);
    setImageError(null);
    setProductSaveErrorMeta(null);
    setCustomImageUrlInput('');
    setIsProductModalOpen(true);
  };

  // Close Add/Edit Product modal safely (roll back only unsaved images uploaded in this session)
  const handleCloseProductModal = () => {
    if (sessionUploadedFileIds.length > 0) {
      const toCleanup = [...sessionUploadedFileIds];
      setSessionUploadedFileIds([]);
      ImageKitService.cleanupFiles(toCleanup, store.id).catch(() => {});
    }
    setPendingRemovedFileIds([]);
    setImageError(null);
    setProductSaveErrorMeta(null);
    setIsProductModalOpen(false);
  };

  // 10-Image Manager: Secure ImageKit Upload handler
  const handleImageFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImageError(null);
    setProductSaveErrorMeta(null);
    if (!e.target.files || e.target.files.length === 0) return;

    const files = Array.from(e.target.files);
    const availableSlots = 10 - formImages.length;

    if (availableSlots <= 0) {
      setImageError('Maximum limit of 10 images reached. Remove an existing image to upload new ones.');
      return;
    }

    const filesToUpload = files.slice(0, availableSlots);
    if (files.length > availableSlots) {
      setImageError(`Only ${availableSlots} image slots were available; excess files were omitted.`);
    }

    setIsUploadingImages(true);
    setUploadProgress(10);

    try {
      for (let i = 0; i < filesToUpload.length; i++) {
        const file = filesToUpload[i];
        const res = await ImageKitService.uploadImage(file, {
          storeId: store.id,
          onProgress: (p) => {
            const stepPercent = ((i + (p / 100)) / filesToUpload.length) * 100;
            setUploadProgress(Math.min(95, Math.round(stepPercent)));
          }
        });

        if (res.fileId) {
          setSessionUploadedFileIds(prev => (prev.includes(res.fileId) ? prev : [...prev, res.fileId]));
        }

        setFormImages(prev => {
          if (prev.length >= 10) return prev;
          const nextOrder = prev.length + 1;
          const newImg: ProductImage = {
            id: `img_${Date.now()}_${nextOrder}_${Math.random().toString(36).substring(2, 6)}`,
            url: res.url,
            fileId: res.fileId,
            filePath: res.filePath,
            thumbnailUrl: res.thumbnailUrl || res.url,
            isPrimary: prev.length === 0,
            sortOrder: nextOrder,
            altText: file.name.replace(/\.[^/.]+$/, '')
          };
          return [...prev, newImg];
        });
      }
      setUploadProgress(100);
    } catch (err: any) {
      console.error('ImageKit upload error:', err);
      setImageError(err.message || 'ImageKit upload failed. Product image was not uploaded.');
    } finally {
      setIsUploadingImages(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Add custom URL image
  const handleAddCustomUrlImage = () => {
    setImageError(null);
    setProductSaveErrorMeta(null);
    if (!customImageUrlInput.trim()) return;
    if (formImages.length >= 10) {
      setImageError('Maximum limit of 10 images per product reached.');
      return;
    }
    const nextOrder = formImages.length + 1;
    const newImg: ProductImage = {
      id: `img_${Date.now()}_${nextOrder}`,
      url: customImageUrlInput.trim(),
      isPrimary: formImages.length === 0,
      sortOrder: nextOrder,
      altText: `Product Photo #${nextOrder}`
    };
    setFormImages(prev => [...prev, newImg]);
    setCustomImageUrlInput('');
  };

  // Set as primary image
  const handleSetPrimaryImage = (index: number) => {
    setFormImages(prev => prev.map((img, i) => ({
      ...img,
      isPrimary: i === index
    })));
  };

  // Reorder: Move Left (up)
  const handleMoveImageLeft = (index: number) => {
    if (index === 0) return;
    setFormImages(prev => {
      const copy = [...prev];
      const temp = copy[index - 1];
      copy[index - 1] = copy[index];
      copy[index] = temp;
      return copy.map((img, i) => ({ ...img, sortOrder: i + 1 }));
    });
  };

  // Reorder: Move Right (down)
  const handleMoveImageRight = (index: number) => {
    if (index >= formImages.length - 1) return;
    setFormImages(prev => {
      const copy = [...prev];
      const temp = copy[index + 1];
      copy[index + 1] = copy[index];
      copy[index] = temp;
      return copy.map((img, i) => ({ ...img, sortOrder: i + 1 }));
    });
  };

  // Remove image slot (immediately delete session-only uploads; defer pre-existing deletions until DB update succeeds)
  const handleRemoveImageSlot = (index: number) => {
    if (formImages.length <= 1) {
      setImageError('At least one product photograph is required.');
      return;
    }
    const targetImage = formImages[index];
    const targetFileId = targetImage?.fileId;
    if (targetFileId) {
      if (sessionUploadedFileIds.includes(targetFileId)) {
        ImageKitService.deleteImage(targetFileId, store.id).catch(() => {});
        setSessionUploadedFileIds(prev => prev.filter(id => id !== targetFileId));
      } else {
        setPendingRemovedFileIds(prev => (prev.includes(targetFileId) ? prev : [...prev, targetFileId]));
      }
    }
    setFormImages(prev => {
      const wasPrimary = prev[index]?.isPrimary;
      const filtered = prev.filter((_, i) => i !== index);
      return filtered.map((img, i) => ({
        ...img,
        sortOrder: i + 1,
        isPrimary: wasPrimary ? i === 0 : img.isPrimary
      }));
    });
  };

  // Save product (Add or Edit) with Supabase persistence & session-scoped ImageKit rollback on failure
  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formImages.length === 0) {
      setImageError('Please add at least one product image before saving.');
      setProductSaveErrorMeta(null);
      return;
    }

    setIsSavingProduct(true);
    setImageError(null);
    setProductSaveErrorMeta(null);

    try {
      if (editingProductId) {
        await updateProduct(editingProductId, {
          title: formTitle.trim(),
          brand: formBrand.trim(),
          categoryId: formCategory,
          aliases: formAliases.split(',').map(s => s.trim()).filter(Boolean),
          sku: formSku.trim(),
          unitSpec: formUnitSpec.trim(),
          basePrice: Number(formBasePrice),
          stockState: formStockState,
          quantityAvailable: Number(formQuantity),
          attributes: formAttributes,
          images: formImages,
          isPublished: formIsPublished,
          deliveryAvailable: formDeliveryAvailable,
          deliveryEligible: formDeliveryAvailable
        });
        if (pendingRemovedFileIds.length > 0) {
          const toDelete = [...pendingRemovedFileIds];
          setPendingRemovedFileIds([]);
          ImageKitService.cleanupFiles(toDelete, store.id).catch(() => {});
        }
        setSessionUploadedFileIds([]);
        setIsProductModalOpen(false);
        const updatedMsg = `Product "${formTitle.trim()}" updated successfully in database.`;
        setProductSaveBanner(updatedMsg);
        toast.success(updatedMsg, { title: 'Product Updated', dedupeKey: `product-save:${editingProductId}` });
        setTimeout(() => setProductSaveBanner(null), 4000);
      } else {
        await createProduct({
          ...(draftProductId ? { id: draftProductId } : {}),
          storeId: store.id,
          title: formTitle.trim(),
          brand: formBrand.trim(),
          categoryId: formCategory,
          aliases: formAliases.split(',').map(s => s.trim()).filter(Boolean),
          sku: formSku.trim(),
          unitSpec: formUnitSpec.trim(),
          basePrice: Number(formBasePrice),
          currency: store.nativeCurrency,
          stockState: formStockState,
          quantityAvailable: Number(formQuantity),
          attributes: formAttributes,
          images: formImages,
          isPrimaryImageIndex: 0,
          isPublished: formIsPublished,
          isArchived: false,
          provenance: 'merchant_portal',
          deliveryAvailable: formDeliveryAvailable,
          deliveryEligible: formDeliveryAvailable
        });
        setSessionUploadedFileIds([]);
        setPendingRemovedFileIds([]);
        setDraftProductId(null);
        setIsProductModalOpen(false);
        const createdMsg = `Product "${formTitle.trim()}" ${formIsPublished ? 'published to catalog' : 'saved as draft'}.`;
        setProductSaveBanner(createdMsg);
        toast.success(createdMsg, { title: 'Product Saved', dedupeKey: `product-create:${formTitle.trim()}` });
        setTimeout(() => setProductSaveBanner(null), 4000);
      }
    } catch (err: any) {
      console.error('Error saving product to database:', err);
      // Roll back ONLY files uploaded during this modal session (never pre-existing images on Edit)
      let rolledBackCount = 0;
      let rollbackFailedCount = 0;
      if (sessionUploadedFileIds.length > 0) {
        const idsToRollback = [...sessionUploadedFileIds];
        const deletedIds = await ImageKitService.cleanupFiles(idsToRollback, store.id);
        rolledBackCount = deletedIds.length;
        rollbackFailedCount = Math.max(0, idsToRollback.length - deletedIds.length);
        if (deletedIds.length > 0) {
          const rolledBackSet = new Set(deletedIds);
          setSessionUploadedFileIds(prev => prev.filter(id => !rolledBackSet.has(id)));
          setFormImages(prev => {
            const remaining = prev.filter(img => !img.fileId || !rolledBackSet.has(img.fileId));
            const hasPrimary = remaining.some(img => img.isPrimary);
            return remaining.map((img, i) => ({
              ...img,
              sortOrder: i + 1,
              isPrimary: hasPrimary ? img.isPrimary : i === 0
            }));
          });
        }
      }
      const classified = classifyProductSaveFailure(err, rolledBackCount);
      const detailWithRollbackWarning =
        rollbackFailedCount > 0
          ? `${classified.detail} Warning: ${rollbackFailedCount} newly uploaded ImageKit file(s) could not be automatically removed.`
          : classified.detail;
      setImageError(classified.headline);
      setProductSaveErrorMeta({
        title: classified.title,
        detail: detailWithRollbackWarning
      });
    } finally {
      setIsSavingProduct(false);
    }
  };

  // Fast inline price/stock save with immutable audit logging
  const handleSaveInlineStock = async (prod: Product) => {
    const newPrice = inlinePriceMap[prod.id] !== undefined ? inlinePriceMap[prod.id] : prod.basePrice;
    const newStock = inlineStockMap[prod.id] !== undefined ? inlineStockMap[prod.id] : prod.stockState;
    const newQty = inlineQtyMap[prod.id] !== undefined ? inlineQtyMap[prod.id] : prod.quantityAvailable;

    try {
      await updateProductPriceAndStock(prod.id, newPrice, newStock, newQty);
      setSavedSuccessId(prod.id);
      setTimeout(() => setSavedSuccessId(null), 1500);
    } catch (err: any) {
      console.error('Failed to update inline stock/price:', err);
      setImageError(`Failed to save inline update to database: ${err.message || 'Unknown database error'}.`);
    }
  };

  // Save store delivery rules & location
  const handleSaveDeliveryAndLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocationSaveError(null);
    setSettingsSavedNotice(false);
    if (storeLatitude == null || storeLongitude == null) {
      setLocationSaveError('Set and confirm the exact store pin on the map before saving location settings.');
      return;
    }
    setIsSavingLocation(true);
    const cleanPrefixes = servicePostalList.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    try {
      await updateStoreProfile(store.id, {
      contactEmail: contactEmail.trim(),
      contactPhone: contactPhone.trim(),
      latitude: storeLatitude,
      longitude: storeLongitude,
      formattedAddress: storeFormattedAddress,
      placeId: storePlaceId,
      serviceRadiusKm: Number(storeServiceRadiusKm) || 15,
      location: {
        ...store.location,
        latitude: storeLatitude,
        longitude: storeLongitude,
        formattedAddress: storeFormattedAddress,
        placeId: storePlaceId,
        serviceRadiusKm: Number(storeServiceRadiusKm) || 15,
        physicalAddress: physicalAddress.trim(),
        openingHours: openingHours.trim(),
        province: storeProvince,
        district: storeDistrict,
        dsDivision: storeDsDivision,
        gnDivision: storeGnDivision,
        provinceId: storeProvinceId,
        districtId: storeDistrictId,
        dsDivisionId: storeDsDivisionId,
        gnDivisionId: storeGnDivisionId,
        locationId: storeLocationId,
        city: storeCity,
        postalCode: storePostalCode,
        serviceArea: {
          ...store.location.serviceArea,
          postalPrefixes: cleanPrefixes
        },
        deliveryFeeRules: {
          ...store.location.deliveryFeeRules,
          baseFee: Number(baseDeliveryFee),
          minOrder: Number(minOrderThreshold),
          freeDeliveryThreshold: Number(freeDeliveryThreshold) || undefined
        },
        pickupEnabled
      }
      });
      setSettingsSavedNotice(true);
      setTimeout(() => setSettingsSavedNotice(false), 3500);
    } catch (error: any) {
      setLocationSaveError(error?.message || 'Could not save the store location. Please try again.');
    } finally {
      setIsSavingLocation(false);
    }
  };

  // Order transition
  const handleAdvanceOrderStatus = (orderId: string, nextStatus: OrderStatus) => {
    updateOrderStatus(orderId, nextStatus, orderTransitionNote.trim() || undefined);
    setSelectedOrderIdForTransition(null);
    setOrderTransitionNote('');
  };

  // POS Terminal Handlers & Calculations
  const posFilteredProducts = storeProducts.filter(p => {
    if (p.isArchived) return false;
    if (posCategoryFilter !== 'all' && p.categoryId !== posCategoryFilter) return false;
    if (posSearchQuery.trim()) {
      const q = posSearchQuery.toLowerCase();
      const matchTitle = p.title.toLowerCase().includes(q);
      const matchBrand = p.brand?.toLowerCase().includes(q);
      const matchSku = p.sku?.toLowerCase().includes(q);
      if (!matchTitle && !matchBrand && !matchSku) return false;
    }
    return true;
  });

  const handlePosAddToCart = (prod: Product) => {
    setPosError(null);
    if (prod.quantityAvailable <= 0 || prod.stockState === 'out_of_stock') {
      setPosError(`"${prod.title}" is out of stock.`);
      return;
    }
    setPosIdempotencyKey(generatePosIdempotencyKey());
    setPosCart(prev => {
      const existing = prev.find(i => i.product.id === prod.id);
      if (existing) {
        if (existing.quantity >= prod.quantityAvailable) {
          setPosError(`Cannot exceed available store stock (${prod.quantityAvailable} units) for "${prod.title}".`);
          return prev;
        }
        return prev.map(i => i.product.id === prod.id ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, { product: prod, quantity: 1 }];
    });
  };

  const handlePosUpdateQty = (productId: string, qty: number) => {
    setPosError(null);
    if (qty <= 0) {
      handlePosRemoveItem(productId);
      return;
    }
    const prod = storeProducts.find(p => p.id === productId);
    if (prod && qty > prod.quantityAvailable) {
      setPosError(`Cannot exceed available store stock (${prod.quantityAvailable} units).`);
      return;
    }
    setPosIdempotencyKey(generatePosIdempotencyKey());
    setPosCart(prev => prev.map(i => i.product.id === productId ? { ...i, quantity: qty } : i));
  };

  const handlePosRemoveItem = (productId: string) => {
    setPosIdempotencyKey(generatePosIdempotencyKey());
    setPosCart(prev => prev.filter(i => i.product.id !== productId));
  };

  const posSubtotal = posCart.reduce((sum, item) => sum + (item.product.basePrice * item.quantity), 0);
  const posDiscountAmount = (posSubtotal * posDiscountPercent) / 100;
  const posTotalAmount = Math.max(0, posSubtotal - posDiscountAmount);
  const posTenderedNum = parseFloat(posAmountTendered) || (posPaymentMethod === 'cash' ? 0 : posTotalAmount);
  const posChangeDue = posPaymentMethod === 'cash' ? Math.max(0, posTenderedNum - posTotalAmount) : 0;

  const handlePosCompleteSale = async () => {
    if (posCart.length === 0 || isProcessingSale) return;
    setIsProcessingSale(true);
    setPosError(null);

    try {
      const orderId = `POS-${Date.now().toString().slice(-6)}`;
      const newPosOrder: PosOrder = {
        id: orderId,
        idempotencyKey: posIdempotencyKey,
        storeId: store.id,
        cashierId: currentUser?.id || 'cashier_1',
        cashierName: currentUser?.name || 'Store Cashier',
        items: posCart.map(item => ({
          productId: item.product.id,
          title: item.product.title,
          sku: item.product.sku,
          unitPrice: item.product.basePrice,
          quantity: item.quantity,
          totalPrice: item.product.basePrice * item.quantity,
          currency: store.nativeCurrency,
          imageUrl: item.product.images[0]?.url
        })),
        subtotal: posSubtotal,
        discountAmount: posDiscountAmount,
        totalAmount: posTotalAmount,
        currency: store.nativeCurrency,
        paymentMethod: posPaymentMethod,
        amountTendered: posPaymentMethod === 'cash' ? posTenderedNum : posTotalAmount,
        changeDue: posChangeDue,
        customerName: posCustomerName.trim() || 'Walk-in Customer',
        customerPhone: posCustomerPhone.trim() || undefined,
        createdAt: new Date().toISOString()
      };

      const res = await recordPosSale(newPosOrder);
      if (!res.success) {
        setPosError(res.error || 'Failed to record POS sale in database. Inventory was not modified.');
        return;
      }

      setCompletedPosReceipt(newPosOrder);
      setPosCart([]);
      setPosAmountTendered('');
      setPosCustomerName('');
      setPosCustomerPhone('');
      setPosDiscountPercent(0);
      setPosIdempotencyKey(generatePosIdempotencyKey());
    } catch (err: any) {
      setPosError(`Failed to process POS sale: ${err.message}`);
    } finally {
      setIsProcessingSale(false);
    }
  };

  const filteredStoreOrders = orderStatusFilter === 'all' 
    ? storeOrders 
    : storeOrders.filter(o => o.status === orderStatusFilter);

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200 text-[#31372B]">
      {/* Product Save Notification Banner */}
      {productSaveBanner && (
        <div className="p-3.5 bg-emerald-500/12 text-emerald-900 rounded-2xl text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>{productSaveBanner}</span>
          </div>
          <button onClick={() => setProductSaveBanner(null)} className="text-emerald-700 hover:text-emerald-950 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. ADMIN PORTAL HEADER & AUTHORIZED STORE SELECTOR */}
      <div className="findora-glass rounded-3xl p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#5C6355]">
            <span className="font-semibold text-[#C93B2B]">Store Portal</span>
            <span aria-hidden="true">·</span>
            <span>Merchant Console</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono font-semibold text-[#31372B]">{store.nativeCurrency}</span>
          </div>

          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#31372B] mt-1">{store.name}</h1>
          <p className="text-xs text-[#5C6355] mt-1">
            {[store.formattedAddress || store.location.formattedAddress || store.location.physicalAddress, store.location.city, store.location.postalCode].filter(Boolean).join(' · ') || 'Store location not set'} · Status: <span className="font-semibold text-[#31372B] capitalize">{store.status}</span>
          </p>
        </div>

        {/* Tenant Store Switcher - restricted to authorizedStoresForAdmin */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex flex-col">
            <span className="text-[11px] font-semibold text-[#5C6355] mb-0.5">Active Store</span>
            <select
              value={currentStoreAdminStoreId}
              onChange={(e) => setCurrentStoreAdminStoreId(e.target.value)}
              className="glass-input px-3 py-2 rounded-xl text-xs font-semibold"
            >
              {authorizedStoresForAdmin.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.location.city || s.formattedAddress || 'Location not set'})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 self-end">
            <button
              onClick={handleOpenAddProduct}
              className="findora-btn-coral px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product</span>
            </button>
            <button
              onClick={() => setActiveView('home')}
              className="glass-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Marketplace
            </button>
          </div>
        </div>
      </div>

      {/* 2. RETAIL STORE NAVIGATION SUB-TABS */}
      <div className="flex items-center gap-1.5 bg-[#F6F4F1]/45 backdrop-blur-xl p-1.5 rounded-2xl text-xs font-semibold overflow-x-auto no-scrollbar scroll-smooth">
        {[
          { id: 'dashboard', label: 'Dashboard', icon: TrendingUp },
          { id: 'pos', label: 'Point of Sale (POS)', icon: Receipt },
          { id: 'products', label: `Products (${storeProducts.length})`, icon: Package },
          { id: 'stock_prices', label: 'Stock & Pricing', icon: DollarSign },
          { id: 'orders', label: `Orders (${storeOrders.length})`, icon: ShoppingBag },
          { id: 'delivery_settings', label: 'Location & Delivery', icon: MapPin },
          { id: 'store_info', label: 'Store Profile', icon: StoreIcon }
        ].map(tab => {
          const TabIcon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`min-h-[44px] py-2.5 px-3.5 sm:px-4 rounded-xl whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 cursor-pointer tabular-nums ${
                isActive
                  ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                  : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
              }`}
            >
              <TabIcon className={`w-3.5 h-3.5 ${isActive ? 'text-[#FAF7EE]' : 'text-[#5C6355]'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: COMMAND DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 glass-surface rounded-2xl space-y-1">
              <span className="text-xs font-semibold text-[#5C6355]">Pending Orders</span>
              <div className="text-2xl font-bold font-mono text-[#31372B] tabular-nums">
                {pendingOrdersCount}
              </div>
              <span className="text-[11px] text-[#5C6355]">Needs fulfillment</span>
            </div>

            <div className="p-5 glass-surface rounded-2xl space-y-1">
              <span className="text-xs font-semibold text-[#5C6355]">Preparing Orders</span>
              <div className="text-2xl font-bold font-mono text-[#31372B] tabular-nums">
                {preparingOrdersCount}
              </div>
              <span className="text-[11px] text-[#5C6355]">In packing bay</span>
            </div>

            <div className="p-5 glass-surface rounded-2xl space-y-1">
              <span className="text-xs font-semibold text-[#5C6355]">Low Stock Items</span>
              <div className="text-2xl font-bold font-mono text-[#31372B] tabular-nums">
                {lowStockCount}
              </div>
              <span className="text-[11px] text-[#5C6355]">&le; 3 units remaining</span>
            </div>

            <div className="p-5 glass-surface rounded-2xl space-y-1">
              <span className="text-xs font-semibold text-[#5C6355]">Store Revenue</span>
              <div className="pt-0.5 tabular-nums">
                <PriceDisplay
                  amount={todayRevenue}
                  currency={store.nativeCurrency}
                  size="xl"
                  layout="stacked"
                />
              </div>
              <span className="text-[11px] text-[#5C6355] block pt-1 tabular-nums">{storeOrders.length} total orders · {store.nativeCurrency}</span>
            </div>
          </div>

          {/* Quick Actions & Recent Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 findora-glass rounded-2xl space-y-4">
              <h2 className="font-editorial font-bold text-base text-[#31372B]">
                Store Delivery &amp; Coverage Status
              </h2>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between px-3 py-2.5 rounded-xl bg-[#FAF7EE]/40">
                  <span className="text-[#5C6355]">Service Postal Prefixes</span>
                  <span className="font-mono font-semibold text-[#31372B]">
                    {store.location.serviceArea.postalPrefixes?.join(', ') || 'All City'}
                  </span>
                </div>
                <div className="flex justify-between px-3 py-2.5 rounded-xl bg-[#FAF7EE]/40 items-center">
                  <span className="text-[#5C6355]">Base Delivery Fee</span>
                  <PriceDisplay
                    amount={store.location.deliveryFeeRules.baseFee}
                    currency={store.nativeCurrency}
                    size="xs"
                    layout="inline"
                  />
                </div>
                <div className="flex justify-between px-3 py-2.5 rounded-xl bg-[#FAF7EE]/40 items-center">
                  <span className="text-[#5C6355]">Minimum Order for Delivery</span>
                  <PriceDisplay
                    amount={store.location.deliveryFeeRules.minOrder}
                    currency={store.nativeCurrency}
                    size="xs"
                    layout="inline"
                  />
                </div>
                <div className="flex justify-between px-3 py-2.5 rounded-xl bg-[#FAF7EE]/40">
                  <span className="text-[#5C6355]">Customer Pickup</span>
                  <span className="font-semibold text-[#31372B]">
                    {store.location.pickupEnabled ? 'Enabled (Ready in 2h)' : 'Disabled'}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('delivery_settings')}
                className="glass-btn-secondary w-full py-2.5 font-semibold rounded-xl text-xs cursor-pointer"
              >
                Modify Delivery Zones &amp; Rules &rarr;
              </button>
            </div>

            <div className="p-6 findora-glass rounded-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial font-bold text-base text-[#31372B]">
                  Recent Price &amp; Stock Changes
                </h2>
                <span className="text-[11px] font-medium text-[#5C6355]">Audit Trail</span>
              </div>
              <div className="space-y-2 text-xs">
                {storeAuditLogs.slice(0, 4).map(log => (
                  <div key={log.id} className="p-3 glass-surface rounded-xl flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-[#31372B] line-clamp-1">{log.productTitle}</div>
                      <div className="text-[11px] text-[#5C6355]">
                        {log.fieldChanged}: <span className="line-through">{log.oldValue}</span> &rarr; <span className="font-bold text-[#31372B]">{log.newValue}</span>
                      </div>
                    </div>
                    <span className="text-[10px] text-[#5C6355] font-mono shrink-0 ml-2 tabular-nums">{log.timestamp.split(' ')[1] || log.timestamp}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => setActiveTab('stock_prices')}
                className="glass-btn-secondary w-full py-2.5 font-semibold rounded-xl text-xs cursor-pointer"
              >
                Open Fast Stock &amp; Price Manager &rarr;
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB: POS TERMINAL (POINT OF SALE) */}
      {activeTab === 'pos' && (
        <div className="space-y-4">
          {/* POS Header / Notice */}
          <div className="findora-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl glass-surface text-[#C93B2B] flex items-center justify-center font-bold">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-editorial font-bold text-base text-[#31372B]">Store Counter Point of Sale (POS)</h2>
                  <span className="text-[11px] text-emerald-700 font-semibold">
                    · Live Inventory Sync
                  </span>
                </div>
                <p className="text-xs text-[#5C6355]">
                  Bill walk-in customers, scan barcodes or SKUs, accept payments, and record in-store sales.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setPosCart([]);
                  setPosError(null);
                  setPosIdempotencyKey(generatePosIdempotencyKey());
                }}
                disabled={posCart.length === 0 || isProcessingSale}
                className="glass-btn-secondary px-3 py-1.5 disabled:opacity-40 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                Clear Register
              </button>
            </div>
          </div>

          {(posError || posOrdersError) && (
            <div className="p-3 bg-red-500/10 text-red-900 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2" role="alert">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-700" />
                <span>{posError || posOrdersError}</span>
              </div>
              <div className="flex items-center gap-2">
                {posOrdersError && store && (
                  <button
                    type="button"
                    onClick={() => void fetchStorePosOrders(store.id)}
                    className="glass-btn-secondary px-2.5 py-1 rounded-lg font-semibold text-xs cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Retry Sync
                  </button>
                )}
                {posError && posCart.length > 0 && !isProcessingSale && (
                  <button
                    type="button"
                    onClick={() => void handlePosCompleteSale()}
                    className="glass-btn-secondary px-2.5 py-1 rounded-lg font-semibold text-xs cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Retry Checkout
                  </button>
                )}
                {posError && (
                  <button type="button" onClick={() => setPosError(null)} className="font-bold underline text-xs cursor-pointer">
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          )}

          {/* POS Main Grid: 2 columns on lg+ */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* LEFT: Product Catalog & Fast Barcode Search (7 cols) */}
            <div className="lg:col-span-7 space-y-3">
              {/* Search & Barcode input bar */}
              <div className="findora-glass rounded-2xl p-3 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  {/* Search Title/Brand */}
                  <div className="relative grow">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#5C6355]">
                      <Search className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      value={posSearchQuery}
                      onChange={(e) => setPosSearchQuery(e.target.value)}
                      placeholder="Search store inventory by title or brand..."
                      className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
                    />
                  </div>

                  {/* Fast Barcode / SKU Scan */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!posBarcodeBuffer.trim()) return;
                      const scanned = posBarcodeBuffer.trim().toLowerCase();
                      const match = storeProducts.find(p => p.sku?.toLowerCase() === scanned || p.id.toLowerCase() === scanned);
                      if (match) {
                        handlePosAddToCart(match);
                        setPosBarcodeBuffer('');
                      } else {
                        setPosError(`No product found matching SKU/Barcode "${posBarcodeBuffer.trim()}".`);
                      }
                    }}
                    className="relative w-full sm:w-56"
                  >
                    <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-[#C93B2B]">
                      <ScanLine className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      value={posBarcodeBuffer}
                      onChange={(e) => setPosBarcodeBuffer(e.target.value)}
                      placeholder="Scan SKU & Press Enter"
                      className="glass-input w-full pl-8 pr-16 py-2 rounded-xl text-xs font-mono"
                    />
                    <button
                      type="submit"
                      className="findora-btn-coral absolute right-1 top-1 bottom-1 px-2.5 text-[10px] font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Scan
                    </button>
                  </form>
                </div>

                {/* Category Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                  <button
                    onClick={() => setPosCategoryFilter('all')}
                    className={`px-3 py-1.5 rounded-xl font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                      posCategoryFilter === 'all'
                        ? 'bg-[#F95C4B] text-white'
                        : 'glass-surface text-[#31372B] hover:bg-[#FAF7EE]'
                    }`}
                  >
                    All Items ({storeProducts.length})
                  </button>
                  {categories.map(cat => (
                    <button
                      key={cat.id}
                      onClick={() => setPosCategoryFilter(cat.id)}
                      className={`px-3 py-1.5 rounded-xl font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        posCategoryFilter === cat.id
                          ? 'bg-[#F95C4B] text-white'
                          : 'glass-surface text-[#31372B] hover:bg-[#FAF7EE]'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Products Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[580px] overflow-y-auto pr-1">
                {posFilteredProducts.length === 0 ? (
                  <div className="col-span-full p-8 text-center findora-glass rounded-2xl">
                    <Package className="w-8 h-8 text-[#5C6355] mx-auto mb-2" />
                    <p className="text-xs font-semibold text-[#5C6355]">No matching products found in store inventory.</p>
                  </div>
                ) : (
                  posFilteredProducts.map(prod => {
                    const inStock = prod.quantityAvailable > 0 && prod.stockState !== 'out_of_stock';
                    const cartItem = posCart.find(i => i.product.id === prod.id);
                    const currentInCartQty = cartItem?.quantity || 0;
                    const canAddMore = currentInCartQty < prod.quantityAvailable;

                    return (
                      <button
                        key={prod.id}
                        type="button"
                        disabled={!inStock || !canAddMore}
                        onClick={() => handlePosAddToCart(prod)}
                        className={`text-left p-2.5 rounded-2xl findora-glass transition-all flex flex-col justify-between group relative cursor-pointer ${
                          !inStock
                            ? 'opacity-50 cursor-not-allowed'
                            : currentInCartQty > 0
                            ? 'bg-[#F95C4B]/12 shadow-[0_8px_24px_-6px_rgba(249,92,75,0.28)]'
                            : 'hover:bg-[#FAF7EE]/75'
                        }`}
                      >
                        {/* Image */}
                        <div className="aspect-4/3 rounded-xl overflow-hidden bg-[#E8DEC8]/40 relative mb-2 flex items-center justify-center">
                          {prod.images[0]?.url ? (
                            <img
                              src={prod.images[0].url}
                              alt={prod.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-[#5C6355]/60 p-2 text-center">
                              <Package className="w-6 h-6 mb-1" />
                              <span className="text-[10px] font-medium line-clamp-1">{prod.title}</span>
                            </div>
                          )}
                          {currentInCartQty > 0 && (
                            <span className="absolute top-1.5 right-1.5 bg-[#F95C4B] text-white font-bold text-[10px] w-5 h-5 rounded-full flex items-center justify-center shadow-xs tabular-nums">
                              {currentInCartQty}
                            </span>
                          )}
                        </div>

                        {/* Title and details */}
                        <div className="space-y-0.5">
                          <div className="font-bold text-xs text-[#31372B] line-clamp-1 leading-snug">
                            {prod.title}
                          </div>
                          <div className="text-[10px] font-mono text-[#5C6355] flex items-center justify-between tabular-nums">
                            <span>{prod.sku || 'No SKU'}</span>
                            <span className={prod.quantityAvailable <= 3 ? 'text-amber-700 font-bold' : 'text-[#5C6355]'}>
                              {prod.quantityAvailable} in stock
                            </span>
                          </div>
                        </div>

                        {/* Price bar */}
                        <div className="pt-2 mt-2 flex items-center justify-between">
                          <span className="font-mono font-bold text-xs text-[#31372B] tabular-nums">
                            {formatPrice(prod.basePrice, prod.currency)}
                          </span>
                          <span className="text-[10px] font-semibold text-[#C93B2B] group-hover:underline">
                            + Add
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* RIGHT: Live POS Cart, Billing & Payment (5 cols) */}
            <div className="lg:col-span-5 space-y-3">
              <div className="findora-glass rounded-2xl p-4 space-y-4">
                <div className="flex items-center justify-between pb-2.5">
                  <div className="font-editorial font-bold text-base text-[#31372B] flex items-center gap-1.5">
                    <Receipt className="w-4 h-4 text-[#C93B2B]" />
                    <span>Current Register Receipt</span>
                  </div>
                  <span className="text-xs font-mono font-semibold text-[#5C6355] tabular-nums">
                    {posCart.reduce((s, i) => s + i.quantity, 0)} items
                  </span>
                </div>

                {/* Cart Items list */}
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {posCart.length === 0 ? (
                    <div className="py-8 text-center text-[#5C6355] text-xs">
                      Cart is empty. Select products on the left or scan a barcode to begin billing.
                    </div>
                  ) : (
                    posCart.map(item => (
                      <div key={item.product.id} className="p-2.5 glass-surface rounded-xl flex items-center justify-between gap-2 text-xs">
                        <div className="grow min-w-0">
                          <div className="font-bold text-[#31372B] truncate">{item.product.title}</div>
                          <div className="text-[10px] font-mono text-[#5C6355] tabular-nums">
                            {formatPrice(item.product.basePrice, item.product.currency)} &times; {item.quantity}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePosUpdateQty(item.product.id, item.quantity - 1)}
                            className="glass-btn-secondary w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center font-bold font-mono text-xs tabular-nums text-[#31372B]">{item.quantity}</span>
                          <button
                            type="button"
                            disabled={item.quantity >= item.product.quantityAvailable}
                            onClick={() => handlePosUpdateQty(item.product.id, item.quantity + 1)}
                            className="glass-btn-secondary w-6 h-6 rounded-lg disabled:opacity-30 flex items-center justify-center font-bold text-xs cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePosRemoveItem(item.product.id)}
                            className="text-[#5C6355] hover:text-red-700 p-1 ml-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Discount & Customer Details (Optional) */}
                <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Discount (%)</label>
                    <select
                      value={posDiscountPercent}
                      onChange={(e) => setPosDiscountPercent(Number(e.target.value))}
                      className="glass-input w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold"
                    >
                      <option value={0}>0% (No discount)</option>
                      <option value={5}>5% Discount</option>
                      <option value={10}>10% Discount</option>
                      <option value={15}>15% VIP Discount</option>
                      <option value={20}>20% Clearance</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Customer Name</label>
                    <input
                      type="text"
                      value={posCustomerName}
                      onChange={(e) => setPosCustomerName(e.target.value)}
                      placeholder="Walk-in / Mobile"
                      className="glass-input w-full px-2.5 py-1.5 rounded-xl text-xs"
                    />
                  </div>
                </div>

                {/* Totals Summary */}
                <div className="glass-surface rounded-xl p-3 space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#5C6355]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatPrice(posSubtotal, store.nativeCurrency)}</span>
                  </div>
                  {posDiscountPercent > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Discount ({posDiscountPercent}%)</span>
                      <span className="font-mono tabular-nums">-{formatPrice(posDiscountAmount, store.nativeCurrency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold text-[#31372B] pt-1.5">
                    <span>Net Total Payable</span>
                    <span className="font-mono text-base text-[#C93B2B] tabular-nums">
                      {formatPrice(posTotalAmount, store.nativeCurrency)}
                    </span>
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div className="space-y-1.5 text-xs">
                  <label className="block font-semibold text-[11px] text-[#5C6355]">Payment Tender</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'cash', label: 'Cash' },
                      { id: 'card', label: 'Card' },
                      { id: 'qr', label: 'LankaQR' },
                      { id: 'split', label: 'Split' }
                    ].map(m => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPosPaymentMethod(m.id as any)}
                        className={`py-2 px-1 text-center font-semibold text-xs rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                          posPaymentMethod === m.id
                            ? 'bg-[#F95C4B] text-white shadow-sm'
                            : 'glass-surface text-[#31372B] hover:bg-[#FAF7EE]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cash Tender & Change Due */}
                {posPaymentMethod === 'cash' && (
                  <div className="grid grid-cols-2 gap-2 text-xs glass-surface p-3 rounded-xl">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5C6355] mb-1">Amount Tendered</label>
                      <input
                        type="number"
                        step="10"
                        value={posAmountTendered}
                        onChange={(e) => setPosAmountTendered(e.target.value)}
                        placeholder={String(posTotalAmount)}
                        className="glass-input w-full px-2.5 py-1.5 rounded-lg font-mono font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] font-semibold text-[#5C6355] mb-1">Change Due</span>
                      <div className="py-1.5 font-mono font-bold text-sm text-[#C93B2B] tabular-nums">
                        {formatPrice(posChangeDue, store.nativeCurrency)}
                      </div>
                    </div>
                  </div>
                )}

                {/* Complete Sale Button */}
                <button
                  type="button"
                  disabled={posCart.length === 0 || isProcessingSale || (posPaymentMethod === 'cash' && posTenderedNum < posTotalAmount && posTotalAmount > 0)}
                  onClick={handlePosCompleteSale}
                  className="findora-btn-coral w-full py-3 disabled:opacity-40 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isProcessingSale ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Recording POS Sale &amp; Syncing Stock...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Complete Sale &amp; Issue Receipt</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCTS CATALOG (WITH UP TO 10 IMAGES) */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-editorial text-xl font-bold text-[#31372B]">Store Product Catalog</h2>
              <p className="text-xs text-[#5C6355] mt-0.5">
                Products listed for {store.name}. Up to 10 images per product with custom primary selection.
              </p>
            </div>
            <button
              onClick={handleOpenAddProduct}
              className="findora-btn-coral px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Product</span>
            </button>
          </div>

          {productsError && storeProducts.length === 0 ? (
            <div role="alert" className="findora-glass bg-red-500/10 rounded-2xl p-8 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-red-700 mx-auto" />
              <h3 className="font-editorial text-base font-bold text-[#31372B]">Could Not Load Store Products</h3>
              <p className="text-xs text-red-800 max-w-md mx-auto">
                {sanitizeUserErrorMessage(productsError, FRIENDLY_SERVICE_UNAVAILABLE_ERROR)}
              </p>
              <button
                type="button"
                onClick={() => void loadProducts()}
                className="findora-btn-coral min-h-[38px] px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : isProductsLoading && storeProducts.length === 0 ? (
            <div className="findora-glass rounded-2xl p-12 text-center text-[#5C6355]">
              <Loader2 className="w-8 h-8 animate-spin text-[#C93B2B] mx-auto mb-3" />
              <p className="text-xs font-medium">Loading store catalog...</p>
            </div>
          ) : storeProducts.length === 0 ? (
            <div className="findora-glass rounded-2xl p-12 text-center text-[#5C6355]">
              <Package className="w-12 h-12 text-[#31372B]/25 mx-auto mb-3" />
              <h3 className="font-editorial text-lg font-bold text-[#31372B] mb-1">No products in catalog</h3>
              <p className="text-xs text-[#5C6355] max-w-sm mx-auto mb-5">
                Add your first product with photos, unit pricing, and stock count.
              </p>
              <button
                onClick={handleOpenAddProduct}
                className="findora-btn-coral px-4 py-2.5 text-xs font-semibold rounded-xl cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add First Product</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {storeProducts.map((prod) => {
                const primaryImg = prod.images.find(img => img.isPrimary) || prod.images[0];
                return (
                  <div
                    key={prod.id}
                    className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-4/3 bg-[#E8DEC8]/35 overflow-hidden relative">
                        {primaryImg?.url ? (
                          <img
                            src={primaryImg.url}
                            alt={prod.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#FAF7EE] to-[#E8DEC8]/70 flex flex-col items-center justify-center gap-2 p-4 text-center">
                            <Package className="w-8 h-8 text-[#5C6355]/60" />
                            <span className="text-xs font-medium text-[#5C6355] line-clamp-1">{prod.title}</span>
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1E221A]/85 via-[#1E221A]/40 to-transparent px-3.5 py-2.5 flex items-center justify-between text-[11px] text-[#FAF7EE]">
                          <span className="font-mono tabular-nums">
                            {prod.images.length} / 10 photos
                          </span>
                          <span className="font-semibold">
                            {prod.isPublished !== false ? 'Published' : 'Draft (Hidden)'}
                          </span>
                        </div>
                      </div>

                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-[11px] font-medium text-[#5C6355]">
                            {prod.brand} · {prod.categoryId}
                          </span>
                          <PriceDisplay
                            amount={prod.basePrice}
                            currency={prod.currency}
                            size="xs"
                            layout="stacked"
                          />
                        </div>
                        <h3 className="text-sm font-bold text-[#31372B] line-clamp-1">{prod.title}</h3>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <p className="text-[#5C6355] line-clamp-1">{prod.unitSpec}</p>
                          <span className={`text-[11px] font-semibold shrink-0 tabular-nums ${
                            prod.stockState === 'in_stock' ? 'text-emerald-700' :
                            prod.stockState === 'low_stock' ? 'text-amber-700' :
                            'text-red-700'
                          }`}>
                            {prod.stockState.replace('_', ' ')} ({prod.quantityAvailable})
                          </span>
                        </div>

                        {/* Mini photo thumbnails strip */}
                        <div className="flex items-center gap-1.5 pt-2 overflow-x-auto">
                          {prod.images.map((img, i) => (
                            <div
                              key={img.id}
                              className={`w-7 h-7 rounded-lg overflow-hidden shrink-0 ${img.isPrimary ? 'shadow-[0_0_0_2px_#F95C4B]' : 'opacity-85'}`}
                              title={`Photo #${i + 1}${img.isPrimary ? ' (Primary)' : ''}`}
                            >
                              <img src={img.url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="p-4 pt-3 bg-[#FAF7EE]/35 flex items-center justify-between text-xs">
                      <span className="text-[11px] font-mono text-[#5C6355] tabular-nums">SKU: {prod.sku}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const nextPublished = !prod.isPublished;
                            const togglePublish = async () => {
                              await updateProduct(prod.id, { isPublished: nextPublished });
                              toast.success(
                                `"${prod.title}" is now ${nextPublished ? 'published in the catalog' : 'hidden from customers'}.`,
                                {
                                  title: nextPublished ? 'Product Published' : 'Product Unpublished',
                                  dedupeKey: `prod-publish:${prod.id}`
                                }
                              );
                            };
                            try {
                              await togglePublish();
                            } catch (err: any) {
                              await showFeedbackAlert({
                                title: 'Unable to Update Product Visibility',
                                message: err?.message || 'Failed to update publishing status in database.',
                                tone: 'error',
                                retryLabel: 'Retry',
                                onRetry: togglePublish
                              });
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            prod.isPublished !== false
                              ? 'glass-btn-secondary text-[#31372B]'
                              : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800'
                          }`}
                          title={prod.isPublished !== false ? 'Unpublish from catalog' : 'Publish to customer catalog'}
                        >
                          {prod.isPublished !== false ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditProduct(prod)}
                          className="glass-btn-secondary px-2.5 py-1 text-[#31372B] font-semibold rounded-lg text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Edit className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void confirmAction({
                              title: 'Delete product from catalog?',
                              itemName: prod.title,
                              itemMeta: `SKU: ${prod.sku} · ${formatPrice(prod.basePrice, prod.currency)}`,
                              description:
                                'Deleting this product removes it from your active store inventory and hides it from customer discovery.',
                              warningNote:
                                'Past order receipts are preserved for audit accuracy. Deletion takes effect only after database confirmation.',
                              confirmLabel: 'Delete',
                              cancelLabel: 'Cancel',
                              processingLabel: 'Deleting product...',
                              tone: 'danger',
                              successTitle: 'Product Deleted',
                              successMessage: `"${prod.title}" was removed from your active catalog.`,
                              onConfirm: async () => {
                                await deleteProduct(prod.id);
                              }
                            });
                          }}
                          className="p-1.5 text-[#5C6355] hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                          title="Delete Product"
                          aria-label={`Delete ${prod.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STOCK & PRICES (FAST INLINE AUDIT MANAGER) */}
      {activeTab === 'stock_prices' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-editorial text-xl font-bold text-[#31372B]">Fast Stock &amp; Price Audit Manager</h2>
              <p className="text-xs text-[#5C6355] mt-0.5">
                Update prices and inventory levels in real time. All changes are logged in the audit trail.
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#5C6355] tabular-nums">
              Currency: <strong className="text-[#31372B]">{store.nativeCurrency}</strong>
            </span>
          </div>

          <div className="findora-glass rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7EE]/65 backdrop-blur-md font-semibold text-[#5C6355]">
                  <tr>
                    <th className="py-3 px-4 min-w-[160px]">Product</th>
                    <th className="py-3 px-4 min-w-[90px]">SKU</th>
                    <th className="py-3 px-4 min-w-[130px]">Base Price ({store.nativeCurrency})</th>
                    <th className="py-3 px-4 min-w-[120px]">Stock State</th>
                    <th className="py-3 px-4 min-w-[100px]">Quantity Units</th>
                    <th className="py-3 px-4 min-w-[80px]">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {storeProducts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#5C6355]">
                        No products available in this store's inventory yet.
                      </td>
                    </tr>
                  ) : (
                    storeProducts.map((prod) => {
                    const currentPrice = inlinePriceMap[prod.id] !== undefined ? inlinePriceMap[prod.id] : prod.basePrice;
                    const currentStock = inlineStockMap[prod.id] !== undefined ? inlineStockMap[prod.id] : prod.stockState;
                    const currentQty = inlineQtyMap[prod.id] !== undefined ? inlineQtyMap[prod.id] : prod.quantityAvailable;
                    const isSuccess = savedSuccessId === prod.id;

                    return (
                      <tr key={prod.id} className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#31372B]">{prod.title}</div>
                          <div className="text-[11px] text-[#5C6355]">{prod.brand} · {prod.unitSpec}</div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#5C6355] tabular-nums">{prod.sku}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[#5C6355] font-mono">{store.nativeCurrency === 'GBP' ? '£' : store.nativeCurrency === 'EUR' ? '€' : '$'}</span>
                            <input
                              type="number"
                              step="0.5"
                              value={currentPrice}
                              onChange={(e) => setInlinePriceMap({ ...inlinePriceMap, [prod.id]: Number(e.target.value) })}
                              className="glass-input w-24 px-2.5 py-1.5 rounded-lg font-mono text-xs font-semibold tabular-nums"
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={currentStock}
                            onChange={(e) => setInlineStockMap({ ...inlineStockMap, [prod.id]: e.target.value as any })}
                            className="glass-input px-2.5 py-1.5 rounded-lg text-xs font-medium"
                          >
                            <option value="in_stock">In Stock</option>
                            <option value="low_stock">Low Stock</option>
                            <option value="out_of_stock">Out of Stock</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="number"
                            value={currentQty}
                            onChange={(e) => setInlineQtyMap({ ...inlineQtyMap, [prod.id]: Number(e.target.value) })}
                            className="glass-input w-20 px-2.5 py-1.5 rounded-lg font-mono text-xs font-semibold tabular-nums"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <button
                            onClick={() => handleSaveInlineStock(prod)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                              isSuccess
                                ? 'bg-emerald-600 text-white'
                                : 'findora-btn-coral'
                            }`}
                          >
                            {isSuccess ? 'Saved' : 'Save'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              </table>
            </div>
          </div>

          {/* Audit Logs Table */}
          <div className="p-6 findora-glass rounded-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-editorial text-base font-bold text-[#31372B]">
                Price &amp; Stock Audit Trail
              </h3>
              <button
                type="button"
                onClick={() => void loadAuditLogs(store.id)}
                className="text-xs font-semibold text-[#C93B2B] hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>
            {auditLogsError && (
              <div className="p-3 bg-amber-500/12 rounded-xl text-xs text-amber-900 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
                  <span>{auditLogsError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadAuditLogs(store.id)}
                  className="glass-btn-secondary px-2.5 py-1 rounded-lg font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Retry
                </button>
              </div>
            )}
            <div className="space-y-2 text-xs">
              {storeAuditLogs.length === 0 ? (
                <div className="p-6 text-center text-[#5C6355] glass-surface rounded-xl">
                  {auditLogsError ? 'Audit logs could not be loaded from the server.' : 'No price or inventory modifications recorded yet.'}
                </div>
              ) : (
                storeAuditLogs.map(log => (
                  <div key={log.id} className="p-3 glass-surface rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-[#31372B]">{log.productTitle}</span>
                      <span className="text-[#5C6355] mx-2">·</span>
                      <span className="text-[#5C6355]">
                        {log.fieldChanged}: <span className="line-through text-[#5C6355]/70">{log.oldValue}</span> &rarr; <span className="font-bold text-[#31372B]">{log.newValue}</span>
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5C6355] font-mono shrink-0 tabular-nums">
                      {log.actorName} · {log.timestamp}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ORDERS MANAGEMENT */}
      {activeTab === 'orders' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-editorial text-xl font-bold text-[#31372B]">Store Customer Orders</h2>
              <p className="text-xs text-[#5C6355] mt-0.5">
                Orders received by {store.name}. Update fulfillment statuses and tracking notes.
              </p>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#5C6355]">Filter</span>
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value as any)}
                className="glass-input px-3 py-1.5 rounded-xl text-xs font-semibold"
              >
                <option value="all">All Orders ({storeOrders.length})</option>
                <option value="placed">Placed</option>
                <option value="confirmed">Confirmed</option>
                <option value="preparing">Preparing</option>
                <option value="ready_for_pickup">Ready for Pickup</option>
                <option value="dispatched">Dispatched</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          {ordersError && (
            <div className="p-4 bg-red-500/10 rounded-2xl text-xs text-red-900 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Could not load store orders</div>
                  <div className="text-red-800 mt-0.5">{ordersError}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadOrders()}
                className="glass-btn-secondary px-3 py-1.5 rounded-xl font-semibold text-xs text-red-900 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          <div className="space-y-4">
            {isOrdersLoading && storeOrders.length === 0 ? (
              <div className="p-12 text-center findora-glass rounded-2xl text-[#5C6355] text-xs flex flex-col items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-[#C93B2B]" />
                <span>Loading store orders...</span>
              </div>
            ) : filteredStoreOrders.length === 0 ? (
              <div className="p-12 text-center findora-glass rounded-2xl text-[#5C6355] text-xs">
                {ordersError ? 'Orders are temporarily unavailable due to the database error above.' : 'No orders found for this status.'}
              </div>
            ) : (
              filteredStoreOrders.map(order => (
                <div key={order.id} className="findora-glass rounded-2xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold font-mono text-[#31372B] text-sm tabular-nums">{order.id}</span>
                      <span className="text-[#5C6355]">·</span>
                      <span className="text-xs text-[#5C6355] tabular-nums">{order.placedAt}</span>
                      <span className="text-[#5C6355]">·</span>
                      <span className="text-xs font-semibold text-[#31372B] capitalize">
                        {order.fulfilmentType}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <PriceDisplay
                        amount={order.totalAmount}
                        currency={order.currency}
                        size="xs"
                        layout="stacked"
                      />
                      <span className={`text-xs font-semibold capitalize ${
                        order.status === 'completed' ? 'text-emerald-700' :
                        order.status === 'dispatched' || order.status === 'ready_for_pickup' ? 'text-[#C93B2B]' :
                        'text-[#31372B]'
                      }`}>
                        {order.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>

                  {/* Customer & Address Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="font-semibold text-[#5C6355] text-[11px] block mb-1">Customer Contact</span>
                      <div className="font-semibold text-[#31372B]">{order.customerName}</div>
                      <div className="text-[#5C6355]">{order.customerEmail} · {order.customerPhone}</div>
                    </div>

                    <div>
                      <span className="font-semibold text-[#5C6355] text-[11px] block mb-1">Fulfillment Target</span>
                      <div className="text-[#31372B]">
                        {order.fulfilmentType === 'delivery'
                          ? `${order.deliveryAddress.street}, ${order.deliveryAddress.city} (${order.deliveryAddress.postalCode})`
                          : `Customer Store Pickup (Slot: ${order.pickupSlot || 'Ready on demand'})`}
                      </div>
                    </div>
                  </div>

                  {/* Items Ordered List */}
                  <div className="glass-surface rounded-xl p-3.5 space-y-1.5 text-xs">
                    <span className="font-semibold text-[#5C6355] text-[11px]">Order Items</span>
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between text-[#31372B]">
                        <span>{item.quantity}x {item.title}</span>
                        <PriceDisplay amount={item.totalPrice} currency={item.currency} size="xs" layout="inline" />
                      </div>
                    ))}
                    <div className="pt-2 flex justify-between items-center font-semibold text-[#31372B]">
                      <span>Total (Delivery included)</span>
                      <PriceDisplay amount={order.totalAmount} currency={order.currency} size="xs" layout="stacked" />
                    </div>
                  </div>

                  {/* Status Transition Action Buttons */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="text-[#5C6355] text-[11px]">
                      Latest Status Note: {order.statusHistory[order.statusHistory.length - 1]?.note || 'Order received'}
                    </div>

                    <div className="flex items-center gap-2">
                      {order.status === 'placed' && (
                        <button
                          onClick={() => handleAdvanceOrderStatus(order.id, 'confirmed')}
                          className="findora-btn-coral px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Confirm Order &rarr;
                        </button>
                      )}
                      {order.status === 'confirmed' && (
                        <button
                          onClick={() => handleAdvanceOrderStatus(order.id, 'preparing')}
                          className="findora-btn-coral px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Mark Preparing &rarr;
                        </button>
                      )}
                      {order.status === 'preparing' && (
                        <button
                          onClick={() => handleAdvanceOrderStatus(order.id, order.fulfilmentType === 'delivery' ? 'dispatched' : 'ready_for_pickup')}
                          className="findora-btn-coral px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {order.fulfilmentType === 'delivery' ? 'Dispatch for Delivery →' : 'Mark Ready for Pickup →'}
                        </button>
                      )}
                      {(order.status === 'dispatched' || order.status === 'ready_for_pickup') && (
                        <button
                          onClick={() => handleAdvanceOrderStatus(order.id, 'completed')}
                          className="findora-btn-coral px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Mark Completed
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 5: LOCATIONS & DELIVERY SETTINGS */}
      {activeTab === 'delivery_settings' && (
        <form onSubmit={handleSaveDeliveryAndLocation} className="p-6 sm:p-8 findora-glass rounded-3xl space-y-6 text-xs">
          <div>
            <h2 className="font-editorial text-xl font-bold text-[#31372B]">Store Location &amp; Delivery Settings</h2>
            <p className="text-[#5C6355] mt-0.5">
              Configure the geographical delivery coverage, postal prefixes, base fees, and minimum spend requirements for {store.name}.
            </p>
          </div>

          {settingsSavedNotice && (
            <div className="p-3 bg-emerald-500/12 text-emerald-800 rounded-xl font-semibold flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-700" />
              <span>Location and delivery configuration saved.</span>
            </div>
          )}
          {locationSaveError && (
            <div role="alert" className="p-3 bg-red-500/10 text-red-800 rounded-xl font-semibold">
              {locationSaveError}
            </div>
          )}

          {/* GOOGLE MAPS STORE PIN & COVERAGE RADIUS */}
          <div className="p-4 glass-surface rounded-2xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#C93B2B]" />
                  <h3 className="font-bold text-sm text-[#31372B]">Google Maps Store Pin &amp; Delivery Radius</h3>
                </div>
                <p className="text-[11px] text-[#5C6355] mt-0.5">
                  Pin your storefront coordinates and set your delivery coverage radius in km.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMapPinModalOpen(true)}
                className="findora-btn-coral px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>{storeLatitude && storeLongitude ? 'Adjust Pin & Radius' : 'Set Pin on Map'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="bg-[#FAF7EE]/60 p-3 rounded-xl">
                <span className="text-[11px] font-semibold text-[#5C6355] block">Pinned Coordinates</span>
                <span className="font-mono font-bold text-[#31372B] mt-0.5 block tabular-nums">
                  {storeLatitude && storeLongitude ? `${storeLatitude.toFixed(5)}, ${storeLongitude.toFixed(5)}` : 'Not pinned yet'}
                </span>
              </div>
              <div className="bg-[#FAF7EE]/60 p-3 rounded-xl">
                <span className="text-[11px] font-semibold text-[#5C6355] block">Delivery Service Radius</span>
                <span className="font-mono font-bold text-[#31372B] mt-0.5 block tabular-nums">
                  {storeServiceRadiusKm} km coverage
                </span>
              </div>
              <div className="bg-[#FAF7EE]/60 p-3 rounded-xl sm:col-span-1">
                <span className="text-[11px] font-semibold text-[#5C6355] block">Formatted Pin Address</span>
                <span className="text-[11px] text-[#31372B] font-medium mt-0.5 block line-clamp-1">
                  {storeFormattedAddress || physicalAddress || 'Set via Map Pin'}
                </span>
              </div>
            </div>
          </div>

          {/* Modal for adjusting pin on Google Map */}
          {isMapPinModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in">
              <div className="findora-glass-elevated rounded-3xl max-w-2xl w-full p-4 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto text-[#31372B]">
                <div className="flex items-center justify-between pb-2">
                  <h3 className="font-editorial font-bold text-base text-[#31372B] flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#C93B2B]" />
                    <span>Physical Store Pin &amp; Delivery Radius</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsMapPinModalOpen(false)}
                    className="text-[#5C6355] hover:text-[#31372B] p-1 rounded-lg hover:bg-[#31372B]/5 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <GoogleMapPinPicker
                  initialLat={storeLatitude}
                  initialLng={storeLongitude}
                  initialAddress={storeFormattedAddress || physicalAddress || storeCity}
                  initialHasSelection={Number.isFinite(storeLatitude) && Number.isFinite(storeLongitude)}
                  title="Store Physical Location"
                  description="Search for your storefront address or drag the pin. Use the slider to set your delivery coverage radius in kilometers."
                  showRadiusSlider={true}
                  radiusKm={storeServiceRadiusKm}
                  onRadiusChange={(r) => setStoreServiceRadiusKm(r)}
                  confirmButtonText="Save Pin & Radius"
                  onConfirm={(coords) => {
                    setStoreLatitude(coords.lat);
                    setStoreLongitude(coords.lng);
                    if (coords.formattedAddress) {
                      setStoreFormattedAddress(coords.formattedAddress);
                      setPhysicalAddress(coords.formattedAddress);
                    }
                    // Replace stale locality values (such as Colombo/00100) with
                    // metadata reverse-geocoded from this exact confirmed pin.
                    setStoreCity(coords.city || coords.district || '');
                    setStoreDistrict(coords.district || '');
                    setStoreProvince(coords.province || '');
                    setStorePostalCode(coords.postalCode || '');
                    if (coords.placeId) setStorePlaceId(coords.placeId);
                    if (coords.radiusKm) setStoreServiceRadiusKm(coords.radiusKm);
                    setIsMapPinModalOpen(false);
                  }}
                  onCancel={() => setIsMapPinModalOpen(false)}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <h3 className="font-bold text-[#31372B] text-xs">
                Delivery Coverage &amp; Service Area
              </h3>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Eligible Service Postal Prefixes (Comma-Separated)
                </label>
                <input
                  type="text"
                  value={servicePostalList}
                  onChange={(e) => setServicePostalList(e.target.value)}
                  placeholder="e.g. SW1, W1, EC, WC, N1"
                  className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                />
                <span className="text-[11px] text-[#5C6355] mt-1 block">
                  Customers in matching postal codes are paired with your store in search results.
                </span>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Base Delivery Charge ({store.nativeCurrency})
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={baseDeliveryFee}
                  onChange={(e) => setBaseDeliveryFee(Number(e.target.value))}
                  required
                  className="glass-input w-full px-3 py-2 rounded-xl font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Minimum Order Threshold for Delivery ({store.nativeCurrency})
                </label>
                <input
                  type="number"
                  step="1"
                  value={minOrderThreshold}
                  onChange={(e) => setMinOrderThreshold(Number(e.target.value))}
                  required
                  className="glass-input w-full px-3 py-2 rounded-xl font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Free Delivery Spend Threshold ({store.nativeCurrency})
                </label>
                <input
                  type="number"
                  step="1"
                  value={freeDeliveryThreshold}
                  onChange={(e) => setFreeDeliveryThreshold(Number(e.target.value))}
                  placeholder="e.g. 100 (0 for no free delivery threshold)"
                  className="glass-input w-full px-3 py-2 rounded-xl font-mono tabular-nums"
                />
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#31372B]">
                  <input
                    type="checkbox"
                    checked={pickupEnabled}
                    onChange={(e) => setPickupEnabled(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#F95C4B]"
                  />
                  <span>Allow In-Store Customer Pickup (Click &amp; Collect)</span>
                </label>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="font-bold text-[#31372B] text-xs">
                Physical Store Location &amp; Hours
              </h3>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Physical Store Street Address</label>
                <input
                  type="text"
                  value={physicalAddress}
                  onChange={(e) => setPhysicalAddress(e.target.value)}
                  required
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Opening Hours</label>
                <input
                  type="text"
                  value={openingHours}
                  onChange={(e) => setOpeningHours(e.target.value)}
                  required
                  placeholder="e.g. Mon-Sat 08:30 - 19:00"
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Contact Email</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  required
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  required
                  className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                />
              </div>
            </div>
          </div>

          {/* STORE OPERATING LOCATION (MAP-BASED) */}
          <div className="pt-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-[#31372B] text-xs flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#C93B2B]" />
                  <span>Store Physical Location (Interactive Map)</span>
                </h3>
                <p className="text-[11px] text-[#5C6355] mt-0.5">
                  Your verified coordinates and address determine local discovery and delivery dispatching.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMapPinModalOpen(true)}
                className="glass-btn-secondary px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              >
                <MapPin className="w-3.5 h-3.5 text-[#C93B2B]" />
                <span>Adjust on Map</span>
              </button>
            </div>

            <div className="glass-surface rounded-xl p-4 space-y-2">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#F95C4B]/12 text-[#C93B2B] flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[11px] font-semibold text-[#5C6355] block">
                    Confirmed Geographic Address
                  </span>
                  <div className="font-bold text-sm text-[#31372B] break-words mt-0.5">
                    {storeFormattedAddress || physicalAddress || `${storeCity}, Sri Lanka`}
                  </div>
                  <div className="text-[11px] text-[#5C6355] font-mono mt-1 flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
                    <span>Lat: {storeLatitude ? storeLatitude.toFixed(5) : 'Unset'}</span>
                    <span>Lng: {storeLongitude ? storeLongitude.toFixed(5) : 'Unset'}</span>
                    <span>City: {storeCity}</span>
                    {storeDistrict && <span>District: {storeDistrict}</span>}
                    {storePostalCode && <span>Postal: {storePostalCode}</span>}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 flex justify-end">
            <button
              type="submit"
              disabled={isSavingLocation}
              className="findora-btn-coral px-6 py-2.5 rounded-xl font-semibold disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              {isSavingLocation ? 'Saving location…' : 'Save Location & Delivery Settings'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 6: STORE INFORMATION */}
      {activeTab === 'store_info' && (
        <div className="p-6 sm:p-8 findora-glass rounded-3xl space-y-6 text-xs">
          <div>
            <h2 className="font-editorial text-xl font-bold text-[#31372B]">Store Registration Profile</h2>
            <p className="text-[#5C6355] mt-0.5">
              Verified legal and fiscal details registered in Findora AI.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 glass-surface rounded-xl space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355]">Legal Store Name</span>
              <div className="font-bold text-sm text-[#31372B]">{store.name}</div>
            </div>
            <div className="p-4 glass-surface rounded-xl space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355]">Tax Registration ID</span>
              <div className="font-mono font-bold text-sm text-[#31372B] tabular-nums">{store.taxId}</div>
            </div>
            <div className="p-4 glass-surface rounded-xl space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355]">Merchant Slug</span>
              <div className="font-mono text-xs text-[#31372B]">findora.ai/store/{store.slug}</div>
            </div>
            <div className="p-4 glass-surface rounded-xl space-y-1">
              <span className="text-[11px] font-semibold text-[#5C6355]">Approval State</span>
              <div className="font-bold text-xs text-[#31372B] capitalize">{store.status}</div>
            </div>
          </div>

          {/* Store Retail Specialty Category */}
          <div className="p-4 sm:p-5 glass-surface rounded-2xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#31372B]">Retail Store Specialty Category</h3>
                <p className="text-xs text-[#5C6355]">
                  Sets your storefront specialty ({getRetailCategoryLabel(store.retailCategory)}) and default category when adding new products.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#C93B2B] self-start sm:self-auto">
                {getRetailCategoryLabel(store.retailCategory)}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <select
                value={selectedRetailSpecialty}
                onChange={(e) => setSelectedRetailSpecialty(e.target.value as ProductCategory | 'all')}
                className="glass-input flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium"
              >
                {RETAIL_CATEGORY_OPTIONS.map(opt => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isSavingSpecialty || selectedRetailSpecialty === (store.retailCategory || 'all')}
                onClick={async () => {
                  setIsSavingSpecialty(true);
                  try {
                    await updateStoreProfile(store.id, { retailCategory: selectedRetailSpecialty });
                    toast.success(`Store specialty updated to ${getRetailCategoryLabel(selectedRetailSpecialty)}.`, {
                      title: 'Specialty Updated'
                    });
                  } catch (err: any) {
                    toast.error(err?.message || 'Unable to update store specialty category.', {
                      title: 'Update Failed'
                    });
                  } finally {
                    setIsSavingSpecialty(false);
                  }
                }}
                className="findora-btn-coral min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
              >
                {isSavingSpecialty ? 'Saving...' : 'Save Specialty'}
              </button>
            </div>
          </div>

          {/* DANGER ZONE: PERMANENT STORE & ACCOUNT DELETION */}
          <div className="mt-8 pt-4 space-y-4">
            <div className="p-4 sm:p-5 bg-red-500/10 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-red-700 shrink-0" />
                  <h3 className="font-bold text-sm text-red-900">Danger Zone: Permanent Account &amp; Store Deletion</h3>
                </div>
                <p className="text-xs text-red-800 max-w-xl leading-relaxed">
                  Permanently delete your account and <strong>{store.name}</strong>, including store products, inventory, and ImageKit media, while preserving anonymized historical order/POS ledgers. Requires password re-authentication and confirmation in Account Settings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('account_settings')}
                className="min-h-[44px] px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold transition-all shadow-xs shrink-0 cursor-pointer flex items-center gap-2 whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                <span>Open Account Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. ADD / EDIT PRODUCT MODAL (UP TO 10 IMAGES PER PRODUCT) */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="findora-glass-elevated rounded-3xl max-w-3xl w-full overflow-hidden max-h-[92dvh] flex flex-col my-auto">
            <div className="flex items-center justify-between bg-[#FAF7EE]/75 backdrop-blur-md px-4 sm:px-6 py-4 shrink-0">
              <div>
                <h3 className="font-editorial text-lg font-bold text-[#31372B]">
                  {editingProductId ? 'Edit Product Details' : 'Add New Store Product'}
                </h3>
                <span className="text-xs text-[#5C6355]">
                  Store: {store.name} · {store.nativeCurrency}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCloseProductModal}
                className="text-[#5C6355] hover:text-[#31372B] p-1.5 rounded-lg hover:bg-[#31372B]/5 transition-colors cursor-pointer"
                aria-label="Close product editor"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-4 sm:p-6 space-y-6 text-xs overflow-y-auto flex-1">
                {/* Product Basic Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Product Title</label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    required
                    placeholder="e.g. Nordic Solid Timber Dining Table"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Brand / Maker</label>
                  <input
                    type="text"
                    value={formBrand}
                    onChange={(e) => setFormBrand(e.target.value)}
                    required
                    placeholder="e.g. NordWood Artisan Co."
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as any)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  >
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">SKU / Barcode</label>
                  <input
                    type="text"
                    value={formSku}
                    onChange={(e) => setFormSku(e.target.value)}
                    required
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#31372B] mb-1">
                    Alternate names / search terms (English, Sinhala, Tamil, &amp; Common Variants)
                  </label>
                  <input
                    type="text"
                    value={formAliases}
                    onChange={(e) => setFormAliases(e.target.value)}
                    placeholder="e.g. Extra Virgin Olive Oil, EVOO, ඔලිව් තෙල්, ஆலிව් எண்ணெய், Cold Pressed Oil"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                  <span className="text-[11px] text-[#5C6355] mt-1 block">
                    Add alternate spellings or Sinhala/Tamil names so search and video matching can find your product.
                  </span>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#31372B] mb-1">Packaging / Unit Specification</label>
                  <input
                    type="text"
                    value={formUnitSpec}
                    onChange={(e) => setFormUnitSpec(e.target.value)}
                    required
                    placeholder="e.g. Single 180cm Table Unit (Flat-pack with hardware)"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Base Price ({store.nativeCurrency})</label>
                  <input
                    type="number"
                    step="0.5"
                    value={formBasePrice}
                    onChange={(e) => setFormBasePrice(Number(e.target.value))}
                    required
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Initial Quantity Available</label>
                  <input
                    type="number"
                    value={formQuantity}
                    onChange={(e) => setFormQuantity(Number(e.target.value))}
                    required
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2 glass-surface p-3.5 rounded-xl flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-[#31372B] flex items-center gap-2">
                      <span>Publish to Customer Catalog</span>
                      <span className="text-[#5C6355]">·</span>
                      <span className={`text-[11px] font-semibold ${
                        formIsPublished ? 'text-emerald-700' : 'text-[#5C6355]'
                      }`}>
                        {formIsPublished ? 'Live on Catalog' : 'Draft Only'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5C6355] mt-0.5">
                      When published, customers can discover and order this item right away.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3" aria-label="Toggle publish to customer catalog">
                    <input
                      type="checkbox"
                      checked={formIsPublished}
                      onChange={(e) => setFormIsPublished(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-[#31372B]/20 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#FAF7EE] after:shadow-sm after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#F95C4B]"></div>
                  </label>
                </div>

                {/* Product-Level Delivery Setting */}
                <div className="sm:col-span-2 glass-surface p-3.5 rounded-xl flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-[#31372B] flex items-center gap-2">
                      <Truck className="w-4 h-4 text-[#C93B2B]" />
                      <span>Delivery available</span>
                      <span className="text-[#5C6355]">·</span>
                      <span className={`text-[11px] font-semibold ${
                        formDeliveryAvailable ? 'text-emerald-700' : 'text-[#5C6355]'
                      }`}>
                        {formDeliveryAvailable ? 'Delivery & Pickup' : 'Pickup Only'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5C6355] mt-1">
                      {formDeliveryAvailable
                        ? 'Customers within your delivery boundary can order this product for doorstep delivery.'
                        : 'Delivery is disabled for this product. Customers must pick up this item in-store.'}
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3" aria-label="Toggle product delivery availability">
                    <input
                      type="checkbox"
                      checked={formDeliveryAvailable}
                      onChange={(e) => setFormDeliveryAvailable(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-[#31372B]/20 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#FAF7EE] after:shadow-sm after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#F95C4B]"></div>
                  </label>
                </div>
              </div>

              {/* UP TO 10 PRODUCT IMAGES MANAGER */}
              <div className="pt-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-[#31372B] block text-sm">
                      Product Photographs ({formImages.length} of 10 max)
                    </label>
                    <span className="text-[#5C6355] text-[11px]">
                      Upload images, pick a primary photo, or reorder the sequence.
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Hidden file input */}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleImageFilesSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={formImages.length >= 10}
                      className="findora-btn-coral px-3.5 py-2 rounded-xl font-semibold text-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Images</span>
                    </button>
                  </div>
                </div>

                {/* Optional Custom Image URL Bar */}
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={customImageUrlInput}
                    onChange={(e) => setCustomImageUrlInput(e.target.value)}
                    placeholder="Or paste an image web URL..."
                    disabled={formImages.length >= 10}
                    className="glass-input grow px-3 py-2 rounded-xl text-xs disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomUrlImage}
                    disabled={!customImageUrlInput.trim() || formImages.length >= 10}
                    className="glass-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Add URL
                  </button>
                </div>

                {/* ImageKit Upload Progress Indicator */}
                {isUploadingImages && (
                  <div className="p-3 glass-surface rounded-xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#31372B]">
                      <span className="flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C93B2B]" />
                        <span>Uploading images...</span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums">{uploadProgress}%</span>
                    </div>
                    <div className="w-full bg-[#31372B]/10 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-[#F95C4B] h-full transition-all duration-200" style={{ width: `${uploadProgress}%` }} />
                    </div>
                  </div>
                )}

                {imageError && (
                  <div className="p-3 bg-red-500/10 text-red-800 rounded-xl text-xs space-y-1.5">
                    <div className="font-semibold flex items-center justify-between gap-2">
                      <span>{productSaveErrorMeta?.title || imageError}</span>
                    </div>
                    {productSaveErrorMeta?.title && productSaveErrorMeta.title !== imageError && (
                      <div className="text-[11px] text-red-800 font-medium">{imageError}</div>
                    )}
                    {productSaveErrorMeta?.detail && (
                      <p className="text-[11px] text-red-800 leading-relaxed">
                        {productSaveErrorMeta.detail}
                      </p>
                    )}
                  </div>
                )}

                {/* 10-Image Slots Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {formImages.map((img, idx) => (
                    <div
                      key={img.id}
                      className={`p-2 rounded-xl glass-surface relative flex flex-col justify-between space-y-2 transition-shadow ${
                        img.isPrimary ? 'bg-[#F95C4B]/10 shadow-[0_0_0_2px_#F95C4B,0_8px_20px_-6px_rgba(249,92,75,0.25)]' : ''
                      }`}
                    >
                      <div className="aspect-4/3 rounded-lg bg-[#E8DEC8]/40 overflow-hidden relative group">
                        <img src={img.url} alt={img.altText} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPreviewingImageUrl(img.url)}
                          className="absolute inset-0 bg-[#1E221A]/45 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity cursor-pointer"
                          title="Preview full size"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-mono font-bold text-[#31372B] tabular-nums">#{idx + 1}</span>
                        {img.isPrimary ? (
                          <span className="text-[#C93B2B] font-bold">
                            Primary
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetPrimaryImage(idx)}
                            className="text-[#C93B2B] hover:underline font-semibold cursor-pointer"
                          >
                            Set Primary
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveImageSlot(idx)}
                          className="text-[#5C6355] hover:text-red-600 p-0.5 cursor-pointer"
                          title="Remove image"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>

                      {/* Reorder Buttons (Move Left / Move Right) */}
                      <div className="flex items-center justify-between pt-1 text-[10px]">
                        <button
                          type="button"
                          onClick={() => handleMoveImageLeft(idx)}
                          disabled={idx === 0}
                          className="p-1 text-[#5C6355] hover:text-[#31372B] disabled:opacity-20 font-semibold flex items-center cursor-pointer"
                          title="Move left"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <span className="text-[#5C6355] font-mono text-[9px]">order</span>
                        <button
                          type="button"
                          onClick={() => handleMoveImageRight(idx)}
                          disabled={idx === formImages.length - 1}
                          className="p-1 text-[#5C6355] hover:text-[#31372B] disabled:opacity-20 font-semibold flex items-center cursor-pointer"
                          title="Move right"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                </div>
              </div>

              {/* Submit Buttons - Pinned */}
              <div className="px-4 sm:px-6 py-3.5 flex items-center justify-end gap-3 shrink-0 bg-[#FAF7EE]/65 backdrop-blur-md">
                <button
                  type="button"
                  onClick={handleCloseProductModal}
                  className="glass-btn-secondary px-4 py-2 rounded-xl cursor-pointer text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProduct || isUploadingImages}
                  className="findora-btn-coral px-5 py-2 rounded-xl font-semibold disabled:opacity-50 cursor-pointer flex items-center gap-2 text-xs whitespace-nowrap shrink-0"
                >
                  {isSavingProduct ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Product</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. IMAGE PREVIEW MODAL */}
      {previewingImageUrl && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-[#1E221A]/55 backdrop-blur-sm">
          <div className="findora-glass-elevated rounded-3xl max-w-2xl w-full p-4 space-y-3 text-[#31372B]">
            <div className="flex items-center justify-between text-[#31372B] text-xs">
              <span className="font-editorial font-bold text-sm">Full Image Preview</span>
              <button
                onClick={() => setPreviewingImageUrl(null)}
                className="text-[#5C6355] hover:text-[#31372B] p-1 rounded-lg hover:bg-[#31372B]/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-[70vh] flex items-center justify-center overflow-hidden rounded-2xl glass-surface">
              <img src={previewingImageUrl} alt="Product full preview" referrerPolicy="no-referrer" className="max-h-[70vh] w-auto object-contain" />
            </div>
          </div>
        </div>
      )}

      {/* 5. POS PRINTABLE RECEIPT MODAL */}
      {completedPosReceipt && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in">
          <div className="findora-glass-elevated rounded-3xl max-w-md w-full p-6 space-y-4 text-[#31372B]">
            <div className="text-center pb-2 space-y-1">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center mx-auto mb-2 font-bold">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="font-editorial font-bold text-xl text-[#31372B]">{store.name}</h3>
              <p className="text-xs text-[#5C6355]">
                {store.location.physicalAddress}, {store.location.city}
              </p>
              <p className="text-[11px] font-mono text-[#5C6355] tabular-nums">
                Tax ID: {store.taxId} · Phone: {store.contactPhone}
              </p>
            </div>

            {/* Receipt Metadata */}
            <div className="flex justify-between text-xs text-[#5C6355] font-mono px-3 py-2 rounded-xl bg-[#FAF7EE]/50 tabular-nums">
              <span>Receipt #{completedPosReceipt.id}</span>
              <span>
                {new Date(completedPosReceipt.createdAt).toLocaleDateString()} {new Date(completedPosReceipt.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            {/* Items */}
            <div className="space-y-1.5 py-1 max-h-48 overflow-y-auto text-xs pr-1">
              {completedPosReceipt.items.map((item, idx) => (
                <div key={idx} className="flex justify-between items-center px-3 py-2 rounded-xl bg-[#FAF7EE]/40">
                  <div>
                    <div className="font-semibold text-[#31372B]">{item.title}</div>
                    <div className="text-[10px] text-[#5C6355] font-mono tabular-nums">
                      {formatPrice(item.unitPrice, item.currency)} &times; {item.quantity}
                    </div>
                  </div>
                  <span className="font-mono font-bold tabular-nums">{formatPrice(item.totalPrice, item.currency)}</span>
                </div>
              ))}
            </div>

            {/* Receipt Totals */}
            <div className="space-y-1.5 p-3.5 rounded-2xl glass-surface text-xs">
              <div className="flex justify-between text-[#5C6355]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPrice(completedPosReceipt.subtotal, completedPosReceipt.currency)}</span>
              </div>
              {completedPosReceipt.discountAmount ? (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount Applied</span>
                  <span className="font-mono tabular-nums">-{formatPrice(completedPosReceipt.discountAmount, completedPosReceipt.currency)}</span>
                </div>
              ) : null}
              <div className="flex justify-between text-base font-bold text-[#31372B] pt-2">
                <span>Total Paid</span>
                <span className="font-mono text-[#C93B2B] tabular-nums">{formatPrice(completedPosReceipt.totalAmount, completedPosReceipt.currency)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-[#5C6355] pt-1">
                <span>Tender ({completedPosReceipt.paymentMethod.toUpperCase()})</span>
                <span className="font-mono tabular-nums">{formatPrice(completedPosReceipt.amountTendered, completedPosReceipt.currency)}</span>
              </div>
              {completedPosReceipt.changeDue > 0 && (
                <div className="flex justify-between text-[11px] text-[#31372B] font-bold">
                  <span>Change Due</span>
                  <span className="font-mono text-emerald-700 tabular-nums">{formatPrice(completedPosReceipt.changeDue, completedPosReceipt.currency)}</span>
                </div>
              )}
            </div>

            <div className="text-center pt-1 text-[10px] text-[#5C6355]">
              Thank you for shopping at {store.name}!
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="glass-btn-secondary flex-1 py-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => setCompletedPosReceipt(null)}
                className="findora-btn-coral flex-1 py-2.5 rounded-xl font-semibold text-xs cursor-pointer text-center whitespace-nowrap"
              >
                New Sale &rarr;
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. PERMANENT STORE DELETION MODAL */}
      {isDeleteStoreModalOpen && store && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1E221A]/45 backdrop-blur-sm overflow-y-auto"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isDeletingStore) {
              setIsDeleteStoreModalOpen(false);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-store-modal-title"
            aria-describedby="delete-store-modal-desc"
            className="findora-glass-elevated rounded-3xl max-w-lg w-full p-6 sm:p-7 space-y-5 text-[#31372B] max-h-[calc(100dvh-2rem)] overflow-y-auto my-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-12 h-12 rounded-2xl bg-red-500/12 text-red-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <button
                type="button"
                onClick={() => !isDeletingStore && setIsDeleteStoreModalOpen(false)}
                disabled={isDeletingStore}
                className="text-[#5C6355] hover:text-[#31372B] p-1 rounded-lg hover:bg-[#31372B]/5 cursor-pointer disabled:opacity-50"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <span className="text-xs font-semibold text-red-700">
                Irreversible Administrative Action
              </span>
              <h3 id="delete-store-modal-title" className="font-editorial text-xl font-bold text-[#31372B] mt-0.5">
                Permanently Delete &ldquo;{store.name}&rdquo;?
              </h3>
              <p id="delete-store-modal-desc" className="text-xs text-[#5C6355] mt-2 leading-relaxed">
                This will permanently and irreversibly remove:
              </p>
              <ul className="mt-2 space-y-1 text-xs text-[#5C6355] list-disc list-inside">
                <li>Store record, address, and delivery coordinates.</li>
                <li>All products, SKU listings, and inventory counts.</li>
                <li>Product image files stored in ImageKit.</li>
                <li>Store-specific Point-of-Sale (POS) order records.</li>
                <li>The store owner profile, login account, and email address.</li>
              </ul>
              <p className="text-[11px] text-[#5C6355] mt-2 glass-surface p-2.5 rounded-xl">
                Your owner account and login email will also be permanently removed. You will be signed out after deletion.
              </p>
            </div>

            {deleteStoreError && (
              <div className="p-3 bg-red-500/10 rounded-xl text-xs text-red-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{deleteStoreError}</span>
              </div>
            )}

            {deleteStoreSuccess && (
              <div className="p-3 bg-emerald-500/12 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{deleteStoreSuccess}</span>
              </div>
            )}

            <div className="space-y-2 pt-1">
              <label className="block text-xs font-semibold text-[#31372B]">
                Type the store name <strong className="font-mono text-red-700 bg-red-500/10 px-1.5 py-0.5 rounded">{store.name}</strong> to confirm:
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={store.name}
                disabled={isDeletingStore}
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs font-medium disabled:opacity-50"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteStoreModalOpen(false)}
                disabled={isDeletingStore}
                className="glass-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteStore}
                disabled={isDeletingStore || deleteConfirmText.trim() !== store.name.trim()}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-[#31372B]/10 disabled:text-[#5C6355] disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold transition-all shadow-xs flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isDeletingStore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Removing Images, Store &amp; Account...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Confirm Delete Store</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

/**
 * Role gate kept in a small wrapper so AdminPortalContent is mounted only
 * after trusted account state is loaded. Its legacy role-specific sections
 * contain different hooks, so changing roles/status remounts it with a key.
 */
export const AdminPortal: React.FC = () => {
  const { currentUser, setActiveView } = useApp();

  if (!currentUser) {
    return <PendingApprovalView />;
  }

  if (currentUser.isMasterAdmin || currentUser.isPlatformApprover) {
    const governanceRole = currentUser.isMasterAdmin ? 'master' : 'approver';
    return <AdminPortalContent key={`${currentUser.id}:${governanceRole}`} />;
  }

  const isPartnerAccount = ['store_admin', 'service_provider', 'driver', 'educational_provider', 'employer'].includes(currentUser.accountType || '');
  if (!isPartnerAccount) {
    return (
      <div className="max-w-xl mx-auto my-12 findora-glass rounded-3xl p-8 text-center text-[#31372B]">
        <h2 className="font-editorial text-xl font-bold">Admin access restricted</h2>
        <p className="mt-2 text-sm text-[#5C6355]">This account does not have a partner dashboard.</p>
        <button type="button" onClick={() => setActiveView('home')} className="findora-btn-coral mt-5 rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer whitespace-nowrap">Return to marketplace</button>
      </div>
    );
  }

  if (currentUser.approvalStatus !== 'approved') {
    return <PendingApprovalView />;
  }

  if (!currentUser.isDriver && currentUser.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto my-12 findora-glass rounded-3xl p-8 text-center text-[#31372B]">
        <h2 className="font-editorial text-xl font-bold">Admin access restricted</h2>
        <p className="mt-2 text-sm text-[#5C6355]">This account has not been granted an approved partner dashboard.</p>
      </div>
    );
  }

  const roleKey = [currentUser.id, currentUser.role, currentUser.accountType, currentUser.providerType, currentUser.approvalStatus, currentUser.isAmbiguousRole].join(':');
  return <AdminPortalContent key={roleKey} />;
};
