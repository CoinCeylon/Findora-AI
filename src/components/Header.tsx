import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { 
  User, 
  ShoppingBag, 
  LogOut, 
  Package, 
  ChevronRight,
  Coins,
  Download,
  ShieldCheck,
  Compass,
  HeartHandshake,
  Store,
  Wrench,
  GraduationCap,
  Briefcase,
  Car,
  Heart,
  Utensils,
  Hammer,
  Sparkles,
  Scissors,
  Settings,
  Radar,
  Building2,
  Hand,
  X
} from 'lucide-react';
import { FindoraLogo } from './FindoraLogo';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getDashboardActionLabel } from '../data/accountTypes';

export const Header: React.FC = () => {
  const { 
    currentUser,
    signOut,
    globalCurrency,
    setIsCurrencyModalOpen,
    exchangeData,
    basket,
    setIsBasketOpen,
    activeView,
    setActiveView
  } = useApp();

  const { isInstallable, isInstalled, isIOS, promptInstall, resetDismissal } = usePWAInstall();

  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const accountMenuRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const menuPortalRef = useRef<HTMLDivElement>(null);

  const totalBasketCount = basket.reduce((acc, item) => acc + item.quantity, 0);

  // Measure visible viewport accurately (accounting for mobile visual viewport)
  const computeMenuPosition = useCallback(() => {
    if (typeof window === 'undefined') return null;

    const vv = window.visualViewport;
    const vpWidth = vv ? vv.width : window.innerWidth;
    const vpHeight = vv ? vv.height : window.innerHeight;
    const vpTop = vv ? vv.offsetTop : 0;
    const vpLeft = vv ? vv.offsetLeft : 0;

    const btnRect = accountButtonRef.current?.getBoundingClientRect();

    const isMobile = window.innerWidth < 640;
    const sideMargin = isMobile ? 12 : 16;
    const topMargin = 8;
    const bottomMargin = isMobile ? 16 : 24;
    const gap = 8;

    const targetWidth = isMobile
      ? Math.min(380, vpWidth - sideMargin * 2)
      : Math.min(360, vpWidth - sideMargin * 2);

    const preferredLeft = btnRect
      ? btnRect.right + vpLeft - targetWidth
      : vpLeft + vpWidth - targetWidth - sideMargin;

    const left = Math.max(
      vpLeft + sideMargin,
      Math.min(preferredLeft, vpLeft + vpWidth - targetWidth - sideMargin)
    );

    const btnBottom = btnRect ? btnRect.bottom + vpTop : vpTop + 56;
    const btnTop = btnRect ? btnRect.top + vpTop : vpTop + 10;

    const spaceBelow = vpTop + vpHeight - btnBottom - gap - bottomMargin;
    const spaceAbove = btnTop - vpTop - gap - topMargin;

    let top: number;
    let maxHeight: number;

    if (spaceBelow >= 220 || spaceBelow >= spaceAbove) {
      top = Math.max(vpTop + topMargin, btnBottom + gap);
      maxHeight = Math.max(160, Math.min(540, vpTop + vpHeight - top - bottomMargin));
    } else {
      maxHeight = Math.max(160, Math.min(540, Math.max(spaceAbove, vpHeight - topMargin - bottomMargin)));
      top = Math.max(vpTop + topMargin, vpTop + vpHeight - maxHeight - bottomMargin);
    }

    return {
      top: Math.round(top),
      left: Math.round(left),
      width: Math.round(targetWidth),
      maxHeight: Math.round(maxHeight),
    };
  }, []);

  useEffect(() => {
    if (!isAccountMenuOpen) return;

    const updatePosition = () => {
      const pos = computeMenuPosition();
      if (pos) {
        setMenuStyle(pos);
      }
    };

    updatePosition();

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
    };
  }, [isAccountMenuOpen, computeMenuPosition]);

  // Close account menu when clicking outside or pressing Escape
  useEffect(() => {
    if (!isAccountMenuOpen) return;

    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (accountButtonRef.current && accountButtonRef.current.contains(target)) {
        return;
      }
      if (
        (accountMenuRef.current && accountMenuRef.current.contains(target)) ||
        (menuPortalRef.current && menuPortalRef.current.contains(target))
      ) {
        return;
      }
      setIsAccountMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAccountMenuOpen(false);
        accountButtonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAccountMenuOpen]);

  const handleToggleAccountMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAccountMenuOpen) {
      const pos = computeMenuPosition();
      if (pos) {
        setMenuStyle(pos);
      }
      setIsAccountMenuOpen(true);
    } else {
      setIsAccountMenuOpen(false);
    }
  };

  const handleOpenCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsAccountMenuOpen(false);
    setActiveView('basket');
  };

  const handleNavigate = (view: typeof activeView) => {
    setIsAccountMenuOpen(false);
    setIsBasketOpen(false);
    setActiveView(view);
  };

  const handleSignOut = () => {
    setIsAccountMenuOpen(false);
    signOut();
  };

  const userInitials = currentUser?.name
    ? currentUser.name
        .split(' ')
        .map(n => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'U';

  useEffect(() => {
    if (!isAccountMenuOpen) return;

    const originalOverflow = document.body.style.overflow;
    if (window.innerWidth < 640) {
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isAccountMenuOpen]);

  // Profile menu content with unified styling
  const renderMenuContent = (isMobile: boolean = false) => {
    if (!currentUser) {
      return (
        <div className={isMobile ? "p-2 space-y-3" : "p-4 space-y-3.5"}>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6355]">
                Account · Guest
              </span>
            </div>
            <h3 className="text-base font-bold text-[#31372B] font-editorial">
              Welcome to Findora
            </h3>
            <p className="text-xs text-[#5C6355] leading-relaxed">
              Sign in to manage orders, addresses, and saved items.
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => handleNavigate('sign_in')}
              className="w-full min-h-[42px] py-2 px-4 findora-btn-coral rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
              role="menuitem"
            >
              <User className="w-4 h-4 text-[#FAF7EE]" aria-hidden="true" />
              <span>Sign In</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('sign_up')}
              className="w-full min-h-[42px] py-2 px-4 glass-btn-secondary rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
              role="menuitem"
            >
              <span>Create Account</span>
            </button>
          </div>

          <div className="pt-2.5 space-y-0.5">
            <button
              type="button"
              onClick={() => handleNavigate('trip_planner')}
              className="w-full min-h-[40px] py-2 px-2.5 text-left rounded-xl text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <Compass className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                <span>Trip Planner</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#5C6355]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('ayurveda')}
              className="w-full min-h-[40px] py-2 px-2.5 text-left rounded-xl text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <HeartHandshake className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                <span>Ayurveda &amp; Health</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#5C6355]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('mental_wellbeing')}
              className="w-full min-h-[40px] py-2 px-2.5 text-left rounded-xl text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <Heart className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                <span>Mental Wellbeing</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#5C6355]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('rides')}
              className="w-full min-h-[40px] py-2 px-2.5 text-left rounded-xl text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <Car className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                <span>Book a Ride</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#5C6355]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('lost_found')}
              className="w-full min-h-[40px] py-2 px-2.5 text-left rounded-xl text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <Radar className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                <span>Lost &amp; Found Radar</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#5C6355]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('rentals')}
              className="w-full min-h-[40px] py-2 px-2.5 text-left rounded-xl text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <Building2 className="w-4 h-4 text-[#31372B]" aria-hidden="true" />
                <span>Smart Rental Hub</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#5C6355]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('sign_language')}
              className="w-full min-h-[40px] py-2 px-2.5 text-left rounded-xl text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <Hand className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                <span>3D Sign Language</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#5C6355]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('order_tracking')}
              className="w-full min-h-[40px] py-2 px-2.5 text-left rounded-xl text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <Package className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
                <span>Track Order</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#5C6355]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                setIsAccountMenuOpen(false);
                setIsCurrencyModalOpen(true);
              }}
              className="w-full min-h-[40px] py-2 px-2.5 text-left rounded-xl text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <Coins className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
                <span className="truncate">Currency: {globalCurrency.displayCurrency}</span>
              </span>
              <span className="text-[11px] text-[#F95C4B] font-semibold">Change</span>
            </button>

            {!isInstalled && (isInstallable || isIOS) && (
              <button
                type="button"
                onClick={() => {
                  setIsAccountMenuOpen(false);
                  resetDismissal();
                  if (isInstallable) {
                    promptInstall();
                  }
                }}
                className="w-full min-h-[40px] py-2 px-2.5 text-left rounded-xl text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
                role="menuitem"
              >
                <span className="flex items-center gap-2.5">
                  <Download className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                  <span>Install App</span>
                </span>
                <span className="text-[11px] text-[#5C6355] font-mono">PWA</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div>
        {/* User Profile Card */}
        <div className="p-4 bg-[#FAF7EE]/40">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#31372B] text-[#FAF7EE] font-bold flex items-center justify-center text-sm font-mono shrink-0 shadow-xs">
              {userInitials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-[#31372B] truncate">
                  {currentUser.name}
                </span>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                  currentUser.isMasterAdmin
                    ? 'bg-[#F95C4B] text-[#FAF7EE]'
                    : currentUser.isPlatformApprover
                    ? 'bg-[#F95C4B]/12 text-[#F95C4B]'
                    : currentUser.approvalStatus === 'pending'
                    ? 'bg-amber-500/12 text-amber-800'
                    : currentUser.approvalStatus === 'rejected'
                    ? 'bg-red-500/12 text-red-800'
                    : currentUser.role === 'admin' 
                    ? 'bg-[#31372B]/10 text-[#31372B]' 
                    : 'bg-[#E8DEC8]/50 text-[#5C6355]'
                }`}>
                  {currentUser.isMasterAdmin
                    ? 'Master Admin'
                    : currentUser.isPlatformApprover
                    ? 'Approver'
                    : currentUser.approvalStatus === 'pending'
                    ? 'Pending'
                    : currentUser.approvalStatus === 'rejected'
                    ? 'Declined'
                    : currentUser.isDriver
                    ? 'Driver'
                    : currentUser.role === 'admin' 
                    ? 'Partner' 
                    : 'Customer'}
                </span>
              </div>
              <p className="text-xs text-[#5C6355] truncate mt-0.5 font-mono">
                {currentUser.email}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Actions */}
        <div className="p-2 space-y-0.5">
          {currentUser.role === 'customer' && (
            <button
              type="button"
              onClick={() => handleNavigate('profile')}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <User className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
                <span>Profile &amp; Addresses</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNavigate('order_tracking')}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5">
              <Package className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
              <span>Orders &amp; Tracking</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('trip_planner')}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5">
              <Compass className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
              <span>Trip Planner</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('ayurveda')}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5">
              <HeartHandshake className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
              <span>Ayurveda &amp; Health</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('mental_wellbeing')}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5">
              <Heart className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
              <span>Mental Wellbeing</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('rides')}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5">
              <Car className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
              <span>Book a Ride</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('lost_found')}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5">
              <Radar className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
              <span>Lost &amp; Found Radar</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('rentals')}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5">
              <Building2 className="w-4 h-4 text-[#31372B]" aria-hidden="true" />
              <span>Smart Rental Hub</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('sign_language')}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5">
              <Hand className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
              <span>3D Sign Language</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
          </button>

          {Boolean(
            !currentUser.isMasterAdmin &&
            !currentUser.isPlatformApprover &&
            currentUser.approvalStatus === 'approved' &&
            (currentUser.isDriver ||
              currentUser.accountType === 'driver' ||
              (currentUser.accountType === 'service_provider' && String(currentUser.providerType || '').toLowerCase() === 'driver'))
          ) && (
            <button
              type="button"
              onClick={() => handleNavigate('driver')}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-semibold text-[#31372B] bg-[#31372B]/6 hover:bg-[#31372B]/12 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <Car className="w-4 h-4 text-[#31372B]" aria-hidden="true" />
                <span>Driver Dashboard Mode</span>
              </span>
              <span className="px-1.5 py-0.5 bg-[#F95C4B]/12 text-[#F95C4B] rounded text-[10px] font-bold">
                Driver
              </span>
            </button>
          )}

          {(currentUser.isMasterAdmin ||
            currentUser.isAmbiguousRole ||
            (!currentUser.isPlatformApprover &&
              !(currentUser.approvalStatus === 'approved' && (currentUser.isDriver || currentUser.accountType === 'driver')) &&
              (currentUser.accountType === 'store_admin' ||
                currentUser.accountType === 'service_provider' ||
                currentUser.accountType === 'driver' ||
                currentUser.accountType === 'educational_provider' ||
                currentUser.accountType === 'employer'))) && (
            <button
              type="button"
              onClick={() => handleNavigate(
                currentUser.isMasterAdmin || currentUser.isAmbiguousRole
                  ? 'admin'
                  : currentUser.approvalStatus !== 'approved'
                  ? 'pending_approval'
                  : currentUser.isDriver
                  ? 'driver'
                  : 'admin'
              )}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs text-[#31372B] bg-[#E8DEC8]/45 hover:bg-[#E8DEC8]/70 flex items-center justify-between transition-colors cursor-pointer font-semibold mt-1"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                {currentUser.isMasterAdmin ? (
                  <ShieldCheck className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                ) : currentUser.isAmbiguousRole ? (
                  <ShieldCheck className="w-4 h-4 text-amber-600" aria-hidden="true" />
                ) : currentUser.accountType === 'driver' ? (
                  <Car className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                ) : currentUser.accountType === 'educational_provider' ? (
                  <GraduationCap className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                ) : currentUser.accountType === 'employer' ? (
                  <Briefcase className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                ) : currentUser.accountType === 'service_provider' && String(currentUser.providerType || '').toLowerCase() === 'hospitality' ? (
                  <Utensils className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                ) : currentUser.accountType === 'service_provider' && String(currentUser.providerType || '').toLowerCase() === 'carpenter' ? (
                  <Hammer className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                ) : currentUser.accountType === 'service_provider' && String(currentUser.providerType || '').toLowerCase() === 'architect' ? (
                  <Compass className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                ) : currentUser.accountType === 'service_provider' && String(currentUser.providerType || '').toLowerCase() === 'beauty_parlour' ? (
                  <Sparkles className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                ) : currentUser.accountType === 'service_provider' && String(currentUser.providerType || '').toLowerCase() === 'salon' ? (
                  <Scissors className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                ) : currentUser.accountType === 'service_provider' ? (
                  <Wrench className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                ) : (
                  <Store className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                )}
                <span>
                  {currentUser.isMasterAdmin
                    ? 'Master Admin Console'
                    : currentUser.isAmbiguousRole
                    ? 'Verify Account Type'
                    : currentUser.approvalStatus !== 'approved'
                    ? 'Application Status'
                    : getDashboardActionLabel(
                        currentUser.accountType,
                        currentUser.providerType,
                        currentUser.retailCategory
                      )}
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
            </button>
          )}

          {(currentUser.isMasterAdmin || currentUser.isPlatformApprover) && (
            <button
              type="button"
              onClick={() => handleNavigate('platform_approvals')}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs text-[#F95C4B] bg-[#F95C4B]/10 hover:bg-[#F95C4B]/16 flex items-center justify-between transition-colors cursor-pointer font-semibold mt-1"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
                <span>{currentUser.isMasterAdmin ? 'Approvals & Taxonomy' : 'Approvals Queue'}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setIsAccountMenuOpen(false);
              setIsCurrencyModalOpen(true);
            }}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5 truncate">
              <Coins className="w-4 h-4 text-[#5C6355] shrink-0" aria-hidden="true" />
              <span className="truncate">
                Currency: {globalCurrency.displayCurrency}
              </span>
            </span>
            <span className="text-[11px] text-[#F95C4B] font-semibold shrink-0">
              Change
            </span>
          </button>

          {!isInstalled && (isInstallable || isIOS) && (
            <button
              type="button"
              onClick={() => {
                setIsAccountMenuOpen(false);
                resetDismissal();
                if (isInstallable) {
                  promptInstall();
                }
              }}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
              role="menuitem"
            >
              <span className="flex items-center gap-2.5 truncate">
                <Download className="w-4 h-4 text-[#F95C4B] shrink-0" aria-hidden="true" />
                <span>Install App</span>
              </span>
              <span className="text-[11px] text-[#5C6355] font-mono">PWA</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNavigate('account_settings')}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-[#31372B] hover:bg-[#31372B]/6 flex items-center justify-between transition-colors cursor-pointer"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5 truncate">
              <Settings className="w-4 h-4 text-[#5C6355] shrink-0" aria-hidden="true" />
              <span>Account Settings</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#5C6355]" aria-hidden="true" />
          </button>
        </div>

        {/* Sign Out Action */}
        <div className="p-2 pt-1.5 bg-[#31372B]/[0.03]">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-semibold text-[#31372B] hover:bg-red-500/10 hover:text-red-700 flex items-center gap-2.5 transition-colors cursor-pointer"
            role="menuitem"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="sticky top-[max(0.625rem,env(safe-area-inset-top,0px))] sm:top-3 z-20 px-3 sm:px-6 lg:px-8 pointer-events-none">
      <header className="pointer-events-auto max-w-[1640px] mx-auto findora-glass rounded-2xl text-[#31372B] transition-all duration-300">
        <div className="px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          {/* Left: Findora Logo */}
          <div className="flex items-center shrink-0">
            <button 
              type="button"
              onClick={() => handleNavigate('home')} 
              className="flex items-center group text-left cursor-pointer py-1 px-1 -ml-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B] rounded-xl transition-colors"
              aria-label="Findora AI Home"
            >
              <FindoraLogo variant="fullWordmark" size="md" />
            </button>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {/* Currency Switcher */}
            <button
              type="button"
              onClick={() => setIsCurrencyModalOpen(true)}
              className="hidden sm:flex min-h-[40px] px-3 py-1.5 glass-btn-secondary rounded-xl items-center gap-1.5 transition-all cursor-pointer font-mono text-xs whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
              title={`Currency: ${globalCurrency.displayCurrency}`}
              aria-label={`Currency ${globalCurrency.displayCurrency}`}
            >
              <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F95C4B] shrink-0" aria-hidden="true" />
              <span className="font-bold font-mono text-xs">{globalCurrency.displayCurrency}</span>
              <span 
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${exchangeData.isLive ? 'bg-emerald-600' : 'bg-[#5C6355]/45'}`} 
                title={exchangeData.isLive ? 'Live Exchange Rate' : 'Verified Baseline'} 
              />
            </button>

            {/* Desktop Install App */}
            {!isInstalled && (isInstallable || isIOS) && (
              <button
                type="button"
                onClick={() => {
                  resetDismissal();
                  if (isInstallable) {
                    promptInstall();
                  }
                }}
                className="hidden xl:flex min-h-[40px] px-3 py-1.5 glass-btn-secondary rounded-xl items-center gap-1.5 transition-all cursor-pointer text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
                title="Install Findora App"
                aria-label="Install App"
              >
                <Download className="w-4 h-4 text-[#F95C4B] shrink-0" aria-hidden="true" />
                <span>Install</span>
              </button>
            )}

            {/* Account Control */}
            <div className="relative" ref={accountMenuRef}>
              <button
                ref={accountButtonRef}
                type="button"
                onClick={handleToggleAccountMenu}
                className={`min-w-[40px] min-h-[40px] p-2 rounded-xl flex items-center justify-center transition-all cursor-pointer relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B] ${
                  isAccountMenuOpen || activeView === 'auth' || activeView === 'profile'
                    ? 'findora-btn-obsidian'
                    : 'glass-btn-secondary text-[#31372B]'
                }`}
                aria-label={
                  currentUser 
                    ? `Account: ${currentUser.name}`
                    : 'Account: Sign in'
                }
                aria-haspopup="menu"
                aria-expanded={isAccountMenuOpen}
                title={currentUser ? `Account: ${currentUser.name}` : 'Sign In'}
              >
                {currentUser ? (
                  <div className="flex items-center justify-center">
                    <div className="w-5.5 h-5.5 rounded-lg bg-[#F95C4B] text-[#FAF7EE] text-[10px] font-bold flex items-center justify-center font-mono">
                      {userInitials}
                    </div>
                  </div>
                ) : (
                  <User className="w-4.5 h-4.5" aria-hidden="true" />
                )}
              </button>

              {/* Account Popover */}
              {isAccountMenuOpen && (
                <>
                  {/* Desktop Anchored Popover Menu */}
                  <div 
                    className="hidden sm:block absolute right-0 top-full mt-2.5 w-80 max-w-sm findora-glass-elevated rounded-3xl z-50 overflow-hidden text-[#31372B]"
                    role="menu"
                    aria-orientation="vertical"
                    aria-label="Account Options"
                  >
                    {renderMenuContent(false)}
                  </div>

                  {/* Mobile Responsive Viewport Modal */}
                  {typeof document !== 'undefined' && createPortal(
                    <div className="sm:hidden">
                      <div 
                        className="fixed inset-0 z-[9998] bg-[#1E221A]/40 backdrop-blur-md transition-opacity"
                        onClick={() => setIsAccountMenuOpen(false)}
                        onTouchEnd={(e) => {
                          e.preventDefault();
                          setIsAccountMenuOpen(false);
                        }}
                        aria-hidden="true"
                      />

                      <div 
                        ref={menuPortalRef}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Account Options"
                        className="fixed z-[9999] findora-glass-elevated rounded-3xl flex flex-col text-[#31372B] overflow-hidden"
                        style={
                          menuStyle
                            ? {
                                top: `${menuStyle.top}px`,
                                left: `${menuStyle.left}px`,
                                width: `${menuStyle.width}px`,
                                maxHeight: `${menuStyle.maxHeight}px`,
                              }
                            : {
                                top: '72px',
                                left: '12px',
                                width: 'calc(100vw - 24px)',
                                maxHeight: 'calc(100dvh - 88px)',
                              }
                        }
                      >
                        <div className="flex items-center justify-between px-4 py-3 shrink-0 bg-[#FAF7EE]/40">
                          <span className="font-bold text-sm text-[#31372B] font-editorial">
                            {currentUser ? currentUser.name : 'Account'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsAccountMenuOpen(false)}
                            className="w-8 h-8 rounded-xl bg-[#31372B]/8 hover:bg-[#31372B]/14 text-[#31372B] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            aria-label="Close menu"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div 
                          className="overflow-y-auto overscroll-contain flex-1 p-3 space-y-2"
                          style={{
                            WebkitOverflowScrolling: 'touch',
                            paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 20px))'
                          }}
                        >
                          {renderMenuContent(true)}
                        </div>
                      </div>
                    </div>,
                    document.body
                  )}
                </>
              )}
            </div>

            {/* Cart Control */}
            <button
              type="button"
              onClick={handleOpenCart}
              className={`min-w-[40px] min-h-[40px] p-2 rounded-xl flex items-center justify-center transition-all cursor-pointer relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B] ${
                activeView === 'basket' || activeView === 'cart'
                  ? 'findora-btn-coral'
                  : 'glass-btn-secondary text-[#31372B]'
              }`}
              aria-label={`Cart (${totalBasketCount} items)`}
              title={`Cart (${totalBasketCount} items)`}
            >
              <ShoppingBag className="w-4.5 h-4.5 text-current" aria-hidden="true" />

              {totalBasketCount > 0 && (
                <span 
                  className="absolute -top-1.5 -right-1.5 bg-[#F95C4B] text-[#FAF7EE] text-[10px] font-bold font-mono px-1.5 min-w-[20px] h-5 rounded-full flex items-center justify-center tabular-nums shadow-sm"
                  aria-hidden="true"
                >
                  {totalBasketCount > 99 ? '99+' : totalBasketCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>
    </div>
  );
};

export default Header;
