import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  Clock, 
  RefreshCw, 
  Lock, 
  ArrowRight,
  CheckCircle2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FindoraLogo } from './FindoraLogo';

export const MaintenanceScreen: React.FC = () => {
  const { 
    maintenanceState, 
    refreshMaintenanceState, 
    currentUser, 
    setActiveView 
  } = useApp();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState<string | null>(null);
  const statusUnavailable = !maintenanceState.isEnabled && Boolean(maintenanceState.error);

  // Live countdown timer if estimatedReturnTime is set
  useEffect(() => {
    if (!maintenanceState.estimatedReturnTime) {
      setTimeRemaining(null);
      return;
    }

    const updateCountdown = () => {
      try {
        const target = new Date(maintenanceState.estimatedReturnTime!).getTime();
        const now = Date.now();
        const diffMs = target - now;

        if (diffMs <= 0) {
          setTimeRemaining('Scheduled completion reached. Validating system services...');
          return;
        }

        const hours = Math.floor(diffMs / (1000 * 60 * 60));
        const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);

        if (hours > 0) {
          setTimeRemaining(`Estimated return in ~${hours}h ${minutes}m`);
        } else if (minutes > 0) {
          setTimeRemaining(`Estimated return in ~${minutes}m ${seconds}s`);
        } else {
          setTimeRemaining(`Estimated return in ~${seconds}s`);
        }
      } catch {
        setTimeRemaining(null);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [maintenanceState.estimatedReturnTime]);

  const handleManualCheck = async () => {
    setIsRefreshing(true);
    try {
      await refreshMaintenanceState();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div 
      className="min-h-[100dvh] w-full bg-[#FAF7EE] findora-blueprint-grid text-[#31372B] flex flex-col justify-between px-4 sm:px-6 md:px-10 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] select-none relative z-50 overflow-y-auto"
      role="region"
      aria-label="Maintenance Mode Notice"
    >
      {/* Top Header Bar */}
      <header className="w-full max-w-4xl mx-auto flex items-center justify-between pb-6">
        <div className="flex items-center gap-2.5">
          <FindoraLogo variant="fullWordmark" size="md" />
          <span className="hidden sm:inline text-[11px] font-medium text-[#5C6355]">
            · Platform Status
          </span>
        </div>

        {/* Live Status Label */}
        <div className="flex items-center gap-2 text-xs font-medium text-[#31372B] glass-surface px-3.5 py-1.5 rounded-full">
          <span>{statusUnavailable ? 'Status Check Needed' : 'Live Updates Active'}</span>
        </div>
      </header>

      {/* Main Center Announcement Card */}
      <main className="my-auto py-8 sm:py-12 w-full max-w-2xl mx-auto text-center space-y-6 animate-in fade-in zoom-in-95 duration-300">
        {/* Badge Icon */}
        <div className="relative inline-flex items-center justify-center mx-auto">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl findora-glass-elevated text-[#F95C4B] flex items-center justify-center">
            <ShieldAlert className="w-10 h-10 sm:w-12 sm:h-12 text-[#F95C4B]" strokeWidth={1.8} />
          </div>
        </div>

        {/* Status Kicker & Main Headline */}
        <div className="space-y-2">
          <p className="text-[11px] font-mono font-semibold uppercase tracking-widest text-[#C93B2B]">
            {statusUnavailable ? 'Platform Status Unavailable' : 'Scheduled Maintenance'}
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-[#31372B] leading-tight">
            {statusUnavailable ? 'We’re checking platform availability.' : 'We’ll be back shortly.'}
          </h1>
        </div>

        {/* Dynamic Maintenance Message from Master Admin */}
        <div className="p-5 sm:p-6 findora-glass-elevated rounded-3xl text-left max-w-xl mx-auto space-y-3">
          <div className="flex items-center justify-between pb-1 text-[11px] font-medium text-[#5C6355]">
            <span className="font-semibold text-[#31372B] uppercase tracking-wider">Notice</span>
            {maintenanceState.updatedAt && (
              <span className="font-mono tabular-nums">Updated {new Date(maintenanceState.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            )}
          </div>
          <p className="text-sm sm:text-base text-[#31372B] leading-relaxed font-sans">
            {statusUnavailable
              ? 'We couldn’t verify whether Findora is available. Please retry in a moment.'
              : (maintenanceState.message || 'Findora is currently undergoing scheduled platform upgrades to improve local merchant and discovery services.')}
          </p>

          {/* Estimated Return Time Section */}
          {maintenanceState.estimatedReturnTime && (
            <div className="pt-3 px-3.5 py-2.5 rounded-2xl bg-[#FAF7EE]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#31372B]">
                <Clock className="w-4 h-4 text-[#F95C4B] shrink-0" />
                <span className="font-semibold">
                  Target Return: {new Date(maintenanceState.estimatedReturnTime).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                </span>
              </div>
              {timeRemaining && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-[#C93B2B] glass-surface px-2.5 py-1 rounded-lg self-start sm:self-auto">
                  {timeRemaining}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Protection & Reliability Guarantee */}
        <div className="max-w-md mx-auto grid grid-cols-2 gap-3 text-left">
          <div className="p-4 glass-card rounded-2xl flex items-start gap-2.5 text-xs">
            <CheckCircle2 className="w-4 h-4 text-[#F95C4B] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-[#31372B] block text-[11px]">Data Preserved</span>
              <span className="text-[11px] text-[#5C6355]">Cart, orders &amp; accounts remain safe.</span>
            </div>
          </div>
          <div className="p-4 glass-card rounded-2xl flex items-start gap-2.5 text-xs">
            <CheckCircle2 className="w-4 h-4 text-[#F95C4B] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-[#31372B] block text-[11px]">Auto Restore</span>
              <span className="text-[11px] text-[#5C6355]">Resumes automatically once complete.</span>
            </div>
          </div>
        </div>

        {/* Refresh / Check Now Button */}
        <div className="pt-2 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleManualCheck}
            disabled={isRefreshing}
            className="findora-btn-coral min-h-[42px] px-6 py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Checking status...' : 'Check Status'}</span>
          </button>
        </div>
      </main>

      {/* Footer & Master Admin Portal Entry */}
      <footer className="w-full max-w-4xl mx-auto pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5C6355]">
        <div className="flex items-center gap-2">
          <span>Findora AI Local Discovery</span>
        </div>

        {/* Master Admin Bypass / Sign-in Link */}
        <div className="flex items-center gap-2">
          {currentUser ? (
            currentUser.isMasterAdmin ? (
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="inline-flex items-center gap-1.5 font-bold text-[#C93B2B] hover:text-[#F95C4B] underline cursor-pointer"
              >
                <span>Open Master Admin Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="text-[11px] text-[#5C6355] font-mono">
                Signed in as {currentUser.email}
              </span>
            )
          ) : (
            <button
              type="button"
              onClick={() => setActiveView('sign_in')}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5C6355] hover:text-[#31372B] cursor-pointer hover:underline"
            >
              <Lock className="w-3 h-3" />
              <span>Admin Sign In</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
