import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import {
  Home,
  Store,
  Video,
  ShoppingBag,
  User,
  Building2,
  ShieldCheck,
  GraduationCap,
  Briefcase,
  Wrench,
  Clock,
  Car,
  Utensils,
  Hammer,
  Scissors,
  Radar,
  HeartPulse,
  Clapperboard,
  X
} from 'lucide-react';

type RadialNavId =
  | 'home'
  | 'catalog'
  | 'streaming'
  | 'first_aid'
  | 'video_ai'
  | 'rentals'
  | 'lost_found'
  | 'cart'
  | 'account';

interface RadialNavItem {
  id: RadialNavId;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  ariaLabel: string;
}

const LONG_PRESS_MS = 220;
const DRAG_DEADZONE_PX = 36;
const SATELLITE_MAGNET_RADIUS_PX = 54;
const FULLSCREEN_WORKSPACE_VIEWS = new Set([
  'mental_wellbeing',
  'first_aid',
  'trip_planner',
  'streaming',
  'sign_language',
]);

export const FloatingBottomNav: React.FC = () => {
  const {
    activeView,
    setActiveView,
    setIsBasketOpen,
    basket,
    currentUser
  } = useApp();

  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 375
  );

  const [isOpen, setIsOpen] = useState(false);
  const [isOrbitSettled, setIsOrbitSettled] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const hubButtonRef = useRef<HTMLButtonElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const lastVibratedIndexRef = useRef<number | null>(null);
  const hubCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastPointerInteractionRef = useRef<number>(0);

  // Track viewport width to clamp radial orbit safely inside mobile screen bounds
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => setViewportWidth(window.innerWidth);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Virtual keyboard detection: hide nav hub when keyboard is active
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const viewport = window.visualViewport;
    if (viewport) {
      let baseHeight = viewport.height;
      const handleResize = () => {
        if (viewport.height > baseHeight) {
          baseHeight = viewport.height;
        }
        setIsKeyboardOpen(baseHeight - viewport.height > 140);
      };
      viewport.addEventListener('resize', handleResize);
      return () => viewport.removeEventListener('resize', handleResize);
    }

    const handleFocus = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        setIsKeyboardOpen(true);
      }
    };
    const handleBlur = () => setIsKeyboardOpen(false);
    window.addEventListener('focusin', handleFocus);
    window.addEventListener('focusout', handleBlur);
    return () => {
      window.removeEventListener('focusin', handleFocus);
      window.removeEventListener('focusout', handleBlur);
    };
  }, []);

  // Listen to prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  // Track stagger settlement so drag-hover transitions fire with zero delay
  useEffect(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    if (isOpen) {
      if (prefersReducedMotion) {
        setIsOrbitSettled(true);
      } else {
        setIsOrbitSettled(false);
        settleTimerRef.current = window.setTimeout(() => {
          setIsOrbitSettled(true);
        }, 240);
      }
    } else {
      setIsOrbitSettled(false);
    }

    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
  }, [isOpen, prefersReducedMotion]);

  // Dismiss on Escape key or route change
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setHoveredIndex(null);
        hubButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, []);

  const totalBasketCount = basket.reduce((acc, item) => acc + item.quantity, 0);

  // Derive active route id from AppContext navigation state
  const activeRouteId: RadialNavId = useMemo(() => {
    if (activeView === 'basket' || activeView === 'cart' || activeView === 'checkout') return 'cart';
    if (activeView === 'streaming') return 'streaming';
    if (activeView === 'first_aid') return 'first_aid';
    if (activeView === 'video_analysis' || activeView === 'video_ai') return 'video_ai';
    if (activeView === 'rentals') return 'rentals';
    if (activeView === 'lost_found') return 'lost_found';
    if (activeView === 'catalog' || activeView === 'education' || activeView === 'jobs') return 'catalog';
    if (
      activeView === 'profile' ||
      activeView === 'admin' ||
      activeView === 'driver' ||
      activeView === 'driver_dashboard' ||
      activeView === 'platform_approvals' ||
      activeView === 'pending_approval' ||
      activeView === 'auth' ||
      activeView === 'sign_in' ||
      activeView === 'sign_up' ||
      activeView === 'recovery' ||
      activeView === 'orders' ||
      activeView === 'order_tracking' ||
      activeView === 'account_settings'
    ) {
      return 'account';
    }
    return 'home';
  }, [activeView]);

  const AccountIcon = useMemo(() => {
    if (!currentUser) return User;
    if (currentUser.isMasterAdmin || currentUser.isPlatformApprover) return ShieldCheck;
    if (currentUser.accountType !== 'customer' && currentUser.approvalStatus !== 'approved') return Clock;
    if (currentUser.isDriver) return Car;
    if (currentUser.accountType === 'educational_provider') return GraduationCap;
    if (currentUser.accountType === 'employer') return Briefcase;
    if (currentUser.accountType === 'service_provider' && String(currentUser.providerType || '').toLowerCase() === 'hospitality') return Utensils;
    if (currentUser.accountType === 'service_provider' && String(currentUser.providerType || '').toLowerCase() === 'carpenter') return Hammer;
    if (currentUser.accountType === 'service_provider' && String(currentUser.providerType || '').toLowerCase() === 'salon') return Scissors;
    if (currentUser.accountType === 'service_provider') return Wrench;
    if (currentUser.accountType === 'store_admin' && currentUser.approvalStatus === 'approved') return Store;
    return User;
  }, [currentUser]);

  const navItems: RadialNavItem[] = useMemo(
    () => [
      {
        id: 'home',
        icon: Home,
        ariaLabel: 'Home'
      },
      {
        id: 'catalog',
        icon: Store,
        ariaLabel: 'Shelves and Catalog'
      },
      {
        id: 'streaming',
        icon: Clapperboard,
        ariaLabel: 'Findora Streaming Studio'
      },
      {
        id: 'first_aid',
        icon: HeartPulse,
        ariaLabel: 'First Aid Emergency Responder'
      },
      {
        id: 'video_ai',
        icon: Video,
        ariaLabel: 'Video AI'
      },
      {
        id: 'rentals',
        icon: Building2,
        ariaLabel: 'Smart Rentals Hub'
      },
      {
        id: 'lost_found',
        icon: Radar,
        ariaLabel: 'Lost and Found Radar'
      },
      {
        id: 'cart',
        icon: ShoppingBag,
        ariaLabel:
          totalBasketCount > 0
            ? `Shopping Cart with ${totalBasketCount} ${totalBasketCount === 1 ? 'item' : 'items'}`
            : 'Shopping Cart'
      },
      {
        id: 'account',
        icon: AccountIcon,
        ariaLabel: currentUser ? `Account (${currentUser.name})` : 'Sign in or create account'
      }
    ],
    [AccountIcon, currentUser, totalBasketCount]
  );

  // Orbit radius (110px–134px) clamped smoothly to fit mobile viewports without clipping
  const orbitRadius = useMemo(() => {
    const maxSafeRadius = Math.max(108, Math.floor((viewportWidth - 68) / 2));
    const ideal = Math.round(viewportWidth * 0.34);
    return Math.min(134, maxSafeRadius, Math.max(108, ideal));
  }, [viewportWidth]);

  // Precompute satellite (x, y) offsets along an upper wrap-around arc (-188deg to +8deg)
  const satelliteCoords = useMemo(() => {
    const startDeg = -188;
    const endDeg = 8;
    const count = navItems.length;
    const stepDeg = count > 1 ? (endDeg - startDeg) / (count - 1) : 0;

    return navItems.map((_, idx) => {
      const deg = startDeg + idx * stepDeg;
      const rad = (deg * Math.PI) / 180;
      return {
        x: Math.round(Math.cos(rad) * orbitRadius),
        y: Math.round(Math.sin(rad) * orbitRadius)
      };
    });
  }, [navItems, orbitRadius]);

  const activeItem = useMemo(
    () => navItems.find((item) => item.id === activeRouteId) || navItems[0],
    [navItems, activeRouteId]
  );

  const navigateTo = useCallback(
    (id: RadialNavId) => {
      setIsBasketOpen(false);
      setIsOpen(false);
      setHoveredIndex(null);

      if (id === 'home') {
        setActiveView('home');
      } else if (id === 'catalog') {
        setActiveView('catalog');
      } else if (id === 'streaming') {
        setActiveView('streaming');
      } else if (id === 'first_aid') {
        setActiveView('first_aid');
      } else if (id === 'video_ai') {
        setActiveView('video_analysis');
      } else if (id === 'rentals') {
        setActiveView('rentals');
      } else if (id === 'lost_found') {
        setActiveView('lost_found');
      } else if (id === 'cart') {
        setActiveView('basket');
      } else if (id === 'account') {
        if (currentUser) {
          if (currentUser.isMasterAdmin) {
            setActiveView('admin');
          } else if (currentUser.isPlatformApprover) {
            setActiveView('platform_approvals');
          } else if (currentUser.accountType !== 'customer' && currentUser.approvalStatus !== 'approved') {
            setActiveView('pending_approval');
          } else if (currentUser.isDriver) {
            setActiveView('driver');
          } else if (
            ['store_admin', 'service_provider', 'educational_provider', 'employer'].includes(
              currentUser.accountType
            )
          ) {
            setActiveView('admin');
          } else {
            setActiveView('profile');
          }
        } else {
          setActiveView('sign_in');
        }
      }
    },
    [currentUser, setActiveView, setIsBasketOpen]
  );

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const findNearestSatellite = useCallback(
    (clientX: number, clientY: number): number | null => {
      const { x: cx, y: cy } = hubCenterRef.current;
      const distFromHub = Math.hypot(clientX - cx, clientY - cy);

      if (distFromHub < DRAG_DEADZONE_PX || distFromHub > orbitRadius + 90) {
        return null;
      }

      let bestIdx: number | null = null;
      let bestDist = Infinity;

      for (let i = 0; i < satelliteCoords.length; i += 1) {
        const satScreenX = cx + satelliteCoords[i].x;
        const satScreenY = cy + satelliteCoords[i].y;
        const d = Math.hypot(clientX - satScreenX, clientY - satScreenY);
        if (d <= SATELLITE_MAGNET_RADIUS_PX && d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }

      return bestIdx;
    },
    [orbitRadius, satelliteCoords]
  );

  const handleHubPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture error if element is detached
    }

    const rect = e.currentTarget.getBoundingClientRect();
    hubCenterRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    };

    activePointerIdRef.current = e.pointerId;
    longPressTriggeredRef.current = false;
    lastVibratedIndexRef.current = null;
    lastPointerInteractionRef.current = performance.now();

    clearLongPressTimer();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setIsOpen(true);
      navigator.vibrate?.(12);
    }, LONG_PRESS_MS);
  };

  const handleHubPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (!longPressTriggeredRef.current && !isOpen) return;

    const nearest = findNearestSatellite(e.clientX, e.clientY);
    if (nearest !== hoveredIndex) {
      setHoveredIndex(nearest);
      if (nearest !== null && lastVibratedIndexRef.current !== nearest) {
        lastVibratedIndexRef.current = nearest;
        navigator.vibrate?.(12);
      } else if (nearest === null) {
        lastVibratedIndexRef.current = null;
      }
    }
  };

  const handleHubPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;

    clearLongPressTimer();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore pointer release error
    }

    const wasLongPress = longPressTriggeredRef.current;
    const releaseTargetIdx = wasLongPress || isOpen
      ? findNearestSatellite(e.clientX, e.clientY) ?? hoveredIndex
      : null;

    activePointerIdRef.current = null;
    longPressTriggeredRef.current = false;
    lastVibratedIndexRef.current = null;
    lastPointerInteractionRef.current = performance.now();

    if (wasLongPress) {
      if (releaseTargetIdx !== null && navItems[releaseTargetIdx]) {
        navigateTo(navItems[releaseTargetIdx].id);
      } else {
        const { x: cx, y: cy } = hubCenterRef.current;
        const distFromHub = Math.hypot(e.clientX - cx, e.clientY - cy);
        if (distFromHub > orbitRadius + 72) {
          setIsOpen(false);
        }
        setHoveredIndex(null);
      }
    } else {
      // Quick tap fallback toggles the radial orbit open/closed
      setIsOpen((prev) => !prev);
      setHoveredIndex(null);
    }
  };

  const handleHubPointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    clearLongPressTimer();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore pointer release error
    }
    activePointerIdRef.current = null;
    longPressTriggeredRef.current = false;
    lastVibratedIndexRef.current = null;
    lastPointerInteractionRef.current = performance.now();
    setHoveredIndex(null);
  };

  const handleHubClick = () => {
    // Pointer interactions handle open/navigate directly; allow keyboard activation without double-firing
    if (performance.now() - lastPointerInteractionRef.current < 350) {
      return;
    }
    setIsOpen((prev) => !prev);
    setHoveredIndex(null);
  };

  if (isKeyboardOpen || FULLSCREEN_WORKSPACE_VIEWS.has(activeView)) {
    return null;
  }

  const CenterIcon = isOpen ? X : activeItem.icon;

  return (
    <div className="md:hidden">
      {/* Ambient Dimmed Glass Backdrop when Radial Orbit is Open */}
      <div
        className={`fixed inset-0 z-30 touch-none transition-all duration-200 ${
          isOpen
            ? 'opacity-100 pointer-events-auto backdrop-blur-sm bg-[#1E221A]/30'
            : 'opacity-0 pointer-events-none backdrop-blur-none bg-transparent'
        }`}
        onClick={() => {
          setIsOpen(false);
          setHoveredIndex(null);
        }}
        aria-hidden={!isOpen}
      />

      {/* Centered Bottom Anchor Container */}
      <nav
        className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-30 select-none"
        role="navigation"
        aria-label="Findora Radial Mobile Navigation"
      >
        <div className="relative w-[60px] h-[60px] flex items-center justify-center">
          {/* Radial Orbit Satellite Buttons (Strictly Icon-Only 48x48px Circles) */}
          {navItems.map((item, idx) => {
            const IconComponent = item.icon;
            const { x, y } = satelliteCoords[idx];
            const isRouteActive = item.id === activeRouteId;
            const isDragHovered = hoveredIndex === idx;
            const isCoralHighlighted = isDragHovered || isRouteActive;

            const scaleValue = !isOpen ? 0 : isDragHovered ? 1.25 : 1;
            const translateX = isOpen ? x : 0;
            const translateY = isOpen ? y : 0;
            const staggerDelayMs =
              isOpen && !isOrbitSettled && hoveredIndex === null && !prefersReducedMotion
                ? idx * 24
                : 0;

            return (
              <button
                key={item.id}
                type="button"
                tabIndex={isOpen ? 0 : -1}
                aria-label={item.ariaLabel}
                aria-current={isRouteActive ? 'page' : undefined}
                onClick={() => navigateTo(item.id)}
                className={`absolute left-1/2 top-1/2 -ml-[22px] -mt-[22px] w-11 h-11 rounded-full flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B] backdrop-blur-2xl ${
                  isCoralHighlighted
                    ? 'bg-[#F95C4B]/92 text-[#FAF7EE]'
                    : 'bg-[#FAF7EE]/58 text-[#31372B]'
                } ${
                  isDragHovered
                    ? 'z-20'
                    : 'z-10'
                }`}
                style={{
                  transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleValue})`,
                  opacity: isOpen ? 1 : 0,
                  pointerEvents: isOpen ? 'auto' : 'none',
                  transitionProperty: 'transform, opacity, background-color, box-shadow',
                  transitionDuration: prefersReducedMotion
                    ? '0ms'
                    : isOrbitSettled
                      ? '160ms'
                      : '300ms',
                  transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                  transitionDelay: `${staggerDelayMs}ms`,
                  boxShadow: isDragHovered
                    ? '0 16px 34px -4px rgba(249, 92, 75, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.45)'
                    : isRouteActive
                      ? '0 10px 24px -6px rgba(249, 92, 75, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.35)'
                      : '0 12px 28px -6px rgba(34, 38, 30, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.72)'
                }}
              >
                <IconComponent
                  className="w-5 h-5"
                  strokeWidth={isCoralHighlighted ? 2.2 : 1.9}
                  aria-hidden="true"
                />

                {/* Cart Numeric Badge Dot */}
                {item.id === 'cart' && totalBasketCount > 0 && (
                  <span
                    className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold font-mono tabular-nums flex items-center justify-center shadow-sm ${
                      isCoralHighlighted
                        ? 'bg-[#31372B] text-[#FAF7EE]'
                        : 'bg-[#F95C4B] text-[#FAF7EE]'
                    }`}
                  >
                    {totalBasketCount > 99 ? '99+' : totalBasketCount}
                  </span>
                )}
              </button>
            );
          })}

          {/* Single Center 60x60px Luxury Glassmorphic Hub Button */}
          <button
            ref={hubButtonRef}
            type="button"
            aria-label={
              isOpen
                ? 'Close radial navigation menu'
                : `Open Findora navigation hub (Current: ${activeItem.ariaLabel})`
            }
            aria-expanded={isOpen}
            aria-haspopup="menu"
            onPointerDown={handleHubPointerDown}
            onPointerMove={handleHubPointerMove}
            onPointerUp={handleHubPointerUp}
            onPointerCancel={handleHubPointerCancel}
            onClick={handleHubClick}
            onContextMenu={(e) => e.preventDefault()}
            className={`relative z-30 w-[60px] h-[60px] rounded-full flex items-center justify-center touch-none select-none cursor-pointer bg-[#31372B]/78 backdrop-blur-2xl text-[#FAF7EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B] transition-transform duration-200 ${
              isOpen ? 'scale-95' : 'active:scale-95'
            }`}
            style={{
              WebkitTouchCallout: 'none',
              WebkitUserSelect: 'none',
              boxShadow: isOpen
                ? 'inset 0 1px 0 rgba(250, 247, 238, 0.32), 0 0 24px rgba(249, 92, 75, 0.34), 0 18px 40px -10px rgba(24, 28, 21, 0.65)'
                : 'inset 0 1px 0 rgba(250, 247, 238, 0.25), 0 16px 36px -10px rgba(24, 28, 21, 0.55), 0 6px 22px -4px rgba(249, 92, 75, 0.28)'
            }}
          >

            {/* Active Route / Close Icon */}
            <CenterIcon
              className={`w-[22px] h-[22px] text-[#FAF7EE] transition-transform duration-200 ${
                isOpen ? 'rotate-90' : 'rotate-0'
              }`}
              strokeWidth={2}
              aria-hidden="true"
            />

            {/* Tiny Coral Active Indicator Dot */}
            <span
              className="absolute bottom-[9px] w-1.5 h-1.5 rounded-full bg-[#F95C4B] shadow-[0_0_6px_rgba(249,92,75,0.9)] pointer-events-none"
              aria-hidden="true"
            />
          </button>
        </div>
      </nav>
    </div>
  );
};
