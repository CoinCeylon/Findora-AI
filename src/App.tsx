import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { FeedbackProvider } from './context/FeedbackContext';
import { InAppFeedbackOverlay } from './components/InAppFeedbackOverlay';
import { ActiveView } from './types';
import { Header } from './components/Header';
import { FindoraLandingHero } from './components/FindoraLandingHero';
import { FindoraIntroReveal } from './components/FindoraIntroReveal';
import { ProductCatalogView } from './components/ProductCatalogView';
import { VideoAnalysisView } from './components/VideoAnalysisView';
import { StoreComparisonView } from './components/StoreComparisonView';
import { CheckoutView } from './components/CheckoutView';
import { OrderTrackingView } from './components/OrderTrackingView';
import { CustomerProfileView } from './components/CustomerProfileView';
import { AccountSettingsView } from './components/AccountSettingsView';
import { AdminPortal } from './components/AdminPortal';
import { PlatformApprovalPortal } from './components/PlatformApprovalPortal';
import { PendingApprovalView } from './components/PendingApprovalView';
import { TripPlannerView } from './components/TripPlannerView';
import { AyurvedaResearchView } from './components/AyurvedaResearchView';
import { CropHealthView } from './components/CropHealthView';
import { MentalWellbeingView } from './components/MentalWellbeingView';
import { RideBookingView } from './components/RideBookingView';
import { DriverDashboardView } from './components/DriverDashboardView';
import { LostAndFoundView } from './components/LostAndFoundView';
import { RentalsHubView } from './components/RentalsHubView';
import { SignLanguageView } from './components/SignLanguageView';
import { FirstAidView } from './components/FirstAidView';
import { FindoraStreamingView } from './components/FindoraStreamingView';
import { AuthView } from './components/AuthView';
import { LocationModal } from './components/LocationModal';
import { CurrencySettingsModal } from './components/CurrencySettingsModal';
import { ProductDetailView } from './components/ProductDetailView';
import { ServiceDetailView } from './components/ServiceDetailView';
import { CartPageView } from './components/CartPageView';
import { FloatingDiscoveryBackground } from './components/FloatingDiscoveryBackground';
import { FloatingBottomNav } from './components/FloatingBottomNav';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { WebPushSettings } from './components/WebPushSettings';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { Check, X, ShieldAlert, ArrowRight } from 'lucide-react';

const VIEW_INDEX: Record<string, number> = {
  home: 0,
  catalog: 1,
  product_detail: 1,
  service_detail: 1,
  education: 1,
  jobs: 1,
  video_analysis: 2,
  store_comparison: 3,
  basket: 4,
  cart: 4,
  checkout: 5,
  orders: 6,
  profile: 7,
  account_settings: 7,
  auth: 8,
  admin: 9,
  platform_approvals: 10,
  pending_approval: 10,
  trip_planner: 11,
  ayurveda: 12,
  crop_health: 12,
  mental_wellbeing: 12,
  rides: 13,
  ride_booking: 13,
  driver: 14,
  driver_dashboard: 14,
  lost_found: 15,
  rentals: 16,
  sign_language: 17,
  first_aid: 18,
  streaming: 19,
};

const HIDDEN_HEADER_VIEWS = new Set([
  'catalog',
  'education',
  'jobs',
  'ayurveda',
  'trip_planner',
  'rides',
  'crop_health',
  'mental_wellbeing',
  'lost_found',
  'rentals',
  'sign_language',
  'first_aid',
  'streaming',
]);

function getNormalizedView(view: ActiveView): string {
  if (view === 'auth' || view === 'sign_in' || view === 'sign_up' || view === 'recovery') {
    return 'auth';
  }
  if (view === 'video_analysis' || view === 'video_ai') {
    return 'video_analysis';
  }
  if (view === 'store_comparison' || view === 'comparison') {
    return 'store_comparison';
  }
  if (view === 'orders' || view === 'order_tracking') {
    return 'orders';
  }
  if (view === 'basket' || view === 'cart') {
    return 'basket';
  }
  if (view === 'rides' || view === 'ride_booking') {
    return 'rides';
  }
  if (view === 'driver' || view === 'driver_dashboard') {
    return 'driver';
  }
  return view;
}

function MobileCartToast() {
  const { cartNotification, clearCartNotification, setActiveView } = useApp();

  React.useEffect(() => {
    if (!cartNotification) return;
    const timer = setTimeout(() => {
      clearCartNotification();
    }, 3500);
    return () => clearTimeout(timer);
  }, [cartNotification, clearCartNotification]);

  if (!cartNotification) return null;

  return (
    <div 
      className="fixed top-[max(4rem,calc(env(safe-area-inset-top,0px)+3.5rem))] sm:top-20 right-3 sm:right-6 z-50 max-w-md w-[calc(100%-1.5rem)] sm:w-auto animate-in fade-in slide-from-top-2 duration-200"
      role="status"
      aria-live="polite"
    >
      <div className="findora-glass-dark px-4 py-2.5 rounded-2xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-5 h-5 rounded-full bg-[#F95C4B] text-[#FAF7EE] flex items-center justify-center shrink-0 shadow-xs">
            <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
          </div>
          <span className="text-xs font-semibold text-[#FAF7EE] truncate">
            {cartNotification.message}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              clearCartNotification();
              setActiveView('basket');
            }}
            className="px-3 py-1 bg-[#F95C4B] hover:bg-[#E14939] text-[#FAF7EE] text-xs font-semibold transition-colors cursor-pointer rounded-xl"
          >
            View Cart
          </button>
          <button
            type="button"
            onClick={clearCartNotification}
            className="p-1 text-[#FAF7EE]/70 hover:text-[#FAF7EE] transition-colors cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function MainLayout() {
  const { 
    activeView, 
    setActiveView,
    maintenanceState, 
    currentUser 
  } = useApp();
  const [showIntro, setShowIntro] = React.useState<boolean>(() => {
    try {
      const hasSeen = sessionStorage.getItem('findora_intro_seen_v2');
      const prefersReduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      return !hasSeen && !prefersReduced;
    } catch {
      return false;
    }
  });

  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  const [isGmpQuotaExceeded, setIsGmpQuotaExceeded] = React.useState<boolean>(false);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleQuota = () => setIsGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Global UI copy & context-menu guard (preserves full native editing inside inputs & textareas)
  React.useEffect(() => {
    if (typeof document === 'undefined') return;
    const isEditableElement = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      const el = target.closest('input, textarea, [contenteditable="true"]');
      if (!el) return false;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        return !el.disabled;
      }
      return true;
    };

    const handleCopy = (e: ClipboardEvent) => {
      const activeEl = document.activeElement;
      if (isEditableElement(e.target) || isEditableElement(activeEl)) return;
      e.preventDefault();
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
    };

    document.addEventListener('copy', handleCopy);
    document.addEventListener('contextmenu', handleContextMenu);
    return () => {
      document.removeEventListener('copy', handleCopy);
      document.removeEventListener('contextmenu', handleContextMenu);
    };
  }, []);

  const normalizedView = getNormalizedView(activeView);
  const prevViewRef = React.useRef(normalizedView);
  const [direction, setDirection] = React.useState<number>(1);

  // Check if system-wide maintenance mode is currently active
  const isMaintenanceActive = Boolean(maintenanceState.isEnabled);
  const maintenanceStatusUnavailable = !maintenanceState.isLoading && Boolean(maintenanceState.error);
  const isMasterAdmin = Boolean(currentUser?.isMasterAdmin);

  React.useEffect(() => {
    if (prevViewRef.current !== normalizedView) {
      const prevIdx = VIEW_INDEX[prevViewRef.current] ?? 0;
      const currIdx = VIEW_INDEX[normalizedView] ?? 0;
      setDirection(currIdx >= prevIdx ? 1 : -1);
      prevViewRef.current = normalizedView;
    }
  }, [normalizedView]);

  const handleReplayIntro = React.useCallback(() => {
    setShowIntro(true);
  }, []);

  const slideVariants = React.useMemo(() => ({
    initial: (dir: number) => ({
      x: prefersReducedMotion ? 0 : (dir > 0 ? 32 : -32),
      opacity: prefersReducedMotion ? 1 : 0,
    }),
    animate: {
      x: 0,
      opacity: 1,
      transition: prefersReducedMotion
        ? { duration: 0 }
        : {
            x: { type: 'tween', duration: 0.24, ease: [0.16, 1, 0.3, 1] },
            opacity: { duration: 0.20, ease: 'easeOut' },
          },
    },
    exit: (dir: number) => ({
      x: prefersReducedMotion ? 0 : (dir > 0 ? -28 : 28),
      opacity: prefersReducedMotion ? 1 : 0,
      transition: prefersReducedMotion
        ? { duration: 0 }
        : {
            x: { type: 'tween', duration: 0.18, ease: [0.16, 1, 0.3, 1] },
            opacity: { duration: 0.16, ease: 'easeIn' },
          },
    }),
  }), [prefersReducedMotion]);

  // All hooks above run on every render. Apply the maintenance gate only after
  // the hook declarations so changing maintenance state cannot change hook order.
  if ((isMaintenanceActive || maintenanceStatusUnavailable) && !isMasterAdmin) {
    if (normalizedView === 'auth') {
      return (
        <div className="min-h-[100dvh] bg-[#FAF7EE] flex flex-col justify-between pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
          <div className="findora-glass-dark px-4 py-2.5 text-xs font-medium flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F95C4B] shrink-0" />
              <span>{isMaintenanceActive ? 'Maintenance Mode Active — Admin Sign In' : 'Platform Status Unavailable — Admin Sign In'}</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('home')}
              className="text-[#FAF7EE] hover:text-[#E8DEC8] underline cursor-pointer font-semibold text-xs"
            >
              Status Screen
            </button>
          </div>
          <div className="flex-1 max-w-xl mx-auto w-full p-4 sm:p-6 flex flex-col justify-center">
            <AuthView />
          </div>
        </div>
      );
    }

    return <MaintenanceScreen />;
  }

  const renderCurrentView = () => {
    switch (normalizedView) {
      case 'auth':
        return <AuthView />;
      case 'pending_approval':
        return <PendingApprovalView />;
      case 'admin':
        // Fail closed for direct links and persisted views: the admin route is
        // available only to a signed-in, trusted privileged account. Never
        // infer admin access from the requested portal or a customer role.
        if (!currentUser) {
          return <AuthView />;
        }
        if (currentUser.isMasterAdmin) {
          return <AdminPortal />;
        }
        if (currentUser.isPlatformApprover) {
          return <PlatformApprovalPortal />;
        }
        if (!['store_admin', 'service_provider', 'driver', 'educational_provider', 'employer'].includes(currentUser.accountType)) {
          return (
            <div className="max-w-xl mx-auto my-12 rounded-3xl findora-glass-elevated p-8 text-center text-[#31372B]">
              <h2 className="text-xl font-bold font-editorial">Admin access restricted</h2>
              <p className="mt-2 text-sm text-[#5C6355]">This account is not registered as a store or service provider.</p>
              <button type="button" onClick={() => setActiveView('home')} className="mt-5 rounded-2xl findora-btn-coral px-5 py-2.5 text-sm font-semibold cursor-pointer">Return to marketplace</button>
            </div>
          );
        }
        if (currentUser.approvalStatus !== 'approved') {
          return <PendingApprovalView />;
        }
        if (currentUser.accountType === 'driver' || currentUser.isDriver) {
          return <DriverDashboardView />;
        }
        if (currentUser.role !== 'admin') {
          return (
            <div className="max-w-xl mx-auto my-12 rounded-3xl findora-glass-elevated p-8 text-center text-[#31372B]">
              <h2 className="text-xl font-bold font-editorial">Admin access restricted</h2>
              <p className="mt-2 text-sm text-[#5C6355]">This account is not authorized for an admin dashboard.</p>
              <button type="button" onClick={() => setActiveView('home')} className="mt-5 rounded-2xl findora-btn-coral px-5 py-2.5 text-sm font-semibold cursor-pointer">Return to marketplace</button>
            </div>
          );
        }
        return <AdminPortal />;
      case 'platform_approvals':
        if (!currentUser?.isMasterAdmin && !currentUser?.isPlatformApprover) {
          return <PendingApprovalView />;
        }
        return <PlatformApprovalPortal />;
      case 'video_analysis':
        return <VideoAnalysisView />;
      case 'store_comparison':
        return <StoreComparisonView />;
      case 'checkout':
        return <CheckoutView />;
      case 'orders':
        return <OrderTrackingView />;
      case 'profile':
        return <CustomerProfileView />;
      case 'account_settings':
        return <AccountSettingsView />;
      case 'basket':
        return <CartPageView />;
      case 'trip_planner':
        return <TripPlannerView />;
      case 'ayurveda':
        return <AyurvedaResearchView />;
      case 'crop_health':
        return <CropHealthView />;
      case 'mental_wellbeing':
        return <MentalWellbeingView />;
      case 'rides':
        return <RideBookingView />;
      case 'driver':
        return <DriverDashboardView />;
      case 'lost_found':
        return <LostAndFoundView />;
      case 'rentals':
        return <RentalsHubView />;
      case 'sign_language':
        return <SignLanguageView />;
      case 'first_aid':
        return <FirstAidView />;
      case 'streaming':
        return <FindoraStreamingView />;
      case 'product_detail':
        return <ProductDetailView />;
      case 'service_detail':
        return <ServiceDetailView />;
      case 'education':
      case 'jobs':
      case 'catalog':
        return (
          <ProductCatalogView initialTab={normalizedView === 'education' ? 'education' : (normalizedView === 'jobs' ? 'job' : undefined)} />
        );
      case 'home':
      default:
        return (
          <div className="w-full">
            <FindoraLandingHero onReplayIntro={handleReplayIntro} />
          </div>
        );
    }
  };

  return (
    <>
      {/* Landing-Page Opening Animation with Custom Logo Reveal */}
      {showIntro && (
        <FindoraIntroReveal
          onComplete={() => setShowIntro(false)}
          forcePlay={true}
        />
      )}

      {/* Soft, realistic animated water surface with pale aqua and cool blue-gray base with bright sunlight caustic ripples */}
      <FloatingDiscoveryBackground />

      {/* Tier 2 Google Maps Quota Exhausted Banner */}
        {isGmpQuotaExceeded && (
        <div className="bg-amber-50/80 backdrop-blur-xl text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex items-center justify-center gap-2">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
          <button
            type="button"
            onClick={() => setIsGmpQuotaExceeded(false)}
            className="ml-2 text-xs font-bold text-amber-950 hover:text-amber-800 cursor-pointer"
            aria-label="Dismiss banner"
          >
            ✕
          </button>
        </div>
      )}

      <div className="findora-glass-root relative z-10 flex flex-col min-h-[100dvh] bg-transparent">
        {/* Master Admin Worldwide Maintenance Mode Alert Banner */}
        {isMaintenanceActive && isMasterAdmin && (
          <div className="sticky top-0 z-50 findora-glass-dark px-4 py-2 text-xs font-medium flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F95C4B] shrink-0" />
              <span>Maintenance Mode Active (Public access paused)</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className="px-3 py-1 findora-btn-coral text-[11px] font-semibold cursor-pointer flex items-center gap-1 shrink-0 rounded-xl"
            >
              <span>Manage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Persistent Navigation Header (Hidden on Page 2 Command Workspace & Quick-Access Sub-Views) */}
        {!HIDDEN_HEADER_VIEWS.has(normalizedView) && <Header />}

        {/* Offline Connectivity Status Warning */}
        <OfflineIndicator />

        {/* Mobile Non-Intrusive Cart Added Confirmation Toast */}
        <MobileCartToast />

        {/* Main Viewport Content Router with Horizontal Slide Page Transitions */}
        <main
          className={`flex-1 w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 ${
            HIDDEN_HEADER_VIEWS.has(normalizedView)
              ? 'pt-[max(0.875rem,env(safe-area-inset-top,0px))] sm:pt-5'
              : 'pt-4 sm:pt-6'
          } pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:pb-10 overflow-x-clip relative`}
        >
          {(normalizedView === 'admin' || normalizedView === 'platform_approvals' || normalizedView === 'driver') && currentUser && (
            <WebPushSettings />
          )}
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={normalizedView}
              custom={direction}
              variants={slideVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="w-full relative min-h-[50dvh]"
            >
              {renderCurrentView()}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Desktop Single-Line Editorial Glass Footer (Hidden on Mobile) */}
        <footer className="hidden md:block w-full py-5 text-center text-xs text-[#5C6355] bg-[#FAF7EE]/38 backdrop-blur-2xl font-sans tracking-wide">
          Built by ffahamra@gmail.com
        </footer>

      {/* Global Modals */}
      <LocationModal />
      <CurrencySettingsModal />

      {/* In-App PWA Install Banner & Prompt */}
      <PWAInstallBanner />

      {/* Mobile Floating Bottom Navigation Bar with Cutout Notch (Mobile only, hidden on md+) */}
      <FloatingBottomNav />
    </div>
  </>
);
}

export default function App() {
  return (
    <FeedbackProvider>
      <AppProvider>
        <MainLayout />
        <InAppFeedbackOverlay />
      </AppProvider>
    </FeedbackProvider>
  );
}
