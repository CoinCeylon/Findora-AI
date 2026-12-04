import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { FindoraLogo } from './FindoraLogo';
import { 
  Clock3, 
  CheckCircle2, 
  XCircle, 
  ShieldCheck, 
  Building2, 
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
  GraduationCap, 
  BookOpen, 
  HardHat, 
  Users, 
  DraftingCompass, 
  RefreshCw, 
  LogOut, 
  ArrowRight, 
  MapPin, 
  Mail, 
  Phone, 
  Award, 
  Store,
  ExternalLink,
  Info,
  Settings
} from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import { getAccountTypeDisplayLabel } from '../data/accountTypes';

const getAccountIcon = (accountType?: string, providerType?: string) => {
  if (accountType === 'store_admin' || providerType === 'store') return Store;
  if (accountType === 'driver' || providerType === 'driver') return Truck;
  switch (providerType) {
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

const getAccountLabel = (accountType?: string, providerType?: string) => {
  if (accountType === 'store_admin') return 'Retail Store Partner';
  if (accountType === 'driver' || providerType === 'driver') return 'Driver';
  if (accountType === 'educational_provider') return 'Educational Provider';
  if (accountType === 'employer') return 'Registered Employer';
  if (providerType) {
    return providerType.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }
  return 'Service Provider';
};

export const PendingApprovalView: React.FC = () => {
  const { 
    currentUser, 
    refreshUserProfile, 
    setActiveView, 
    signOut 
  } = useApp();

  const [isChecking, setIsChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date>(new Date());
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [localStatus, setLocalStatus] = useState<'pending' | 'approved' | 'rejected'>(
    currentUser?.approvalStatus === 'approved' ? 'approved' :
    currentUser?.approvalStatus === 'rejected' ? 'rejected' : 'pending'
  );
  const [rejectionReason, setRejectionReason] = useState<string | null>(
    currentUser?.rejectionReason || null
  );

  const checkStatus = useCallback(async (isManual = false) => {
    if (isManual) setIsChecking(true);
    setStatusMessage(null);

    try {
      // 1. Try server endpoint
      let sessionToken: string | undefined;
      if (supabase) {
        const { data: sessionData } = await supabase.auth.getSession();
        sessionToken = sessionData?.session?.access_token;
      }

      if (sessionToken) {
        const res = await fetch('/api/auth/application-status', {
          headers: {
            'Authorization': `Bearer ${sessionToken}`
          }
        });

        if (res.ok) {
          const json = await res.json();
          if (json.success) {
            setLastCheckedAt(new Date());
            if (json.approvalStatus === 'approved') {
              setLocalStatus('approved');
              const refreshedProfile = await refreshUserProfile();
              const isDriverTarget = Boolean(
                refreshedProfile?.isDriver ||
                refreshedProfile?.accountType === 'driver' ||
                (refreshedProfile?.accountType === 'service_provider' && refreshedProfile?.providerType === 'driver')
              );
              setStatusMessage('Your application has been approved! Launching your dashboard...');
              setTimeout(() => {
                setActiveView(isDriverTarget ? 'driver' : refreshedProfile?.isPlatformApprover ? 'platform_approvals' : 'admin');
              }, 1200);
              return;
            } else if (json.approvalStatus === 'rejected') {
              setLocalStatus('rejected');
              setRejectionReason(json.rejectionReason || 'Application does not meet current platform criteria.');
              if (isManual) {
                setStatusMessage('Status updated: Application was not approved.');
              }
              return;
            }
          }
        }
      }

      // 2. Fallback to profile refresh
      const refreshed = await refreshUserProfile();
      setLastCheckedAt(new Date());
      if (refreshed?.approvalStatus === 'approved') {
        setLocalStatus('approved');
        const isDriverTarget = Boolean(
          refreshed.isDriver ||
          refreshed.accountType === 'driver' ||
          (refreshed.accountType === 'service_provider' && refreshed.providerType === 'driver')
        );
        setStatusMessage('Your application has been approved! Redirecting...');
        setTimeout(() => {
          setActiveView(isDriverTarget ? 'driver' : refreshed.isPlatformApprover ? 'platform_approvals' : 'admin');
        }, 1200);
      } else if (refreshed?.approvalStatus === 'rejected') {
        setLocalStatus('rejected');
        setRejectionReason(refreshed?.rejectionReason || 'Application does not meet platform requirements.');
        if (isManual) {
          setStatusMessage('Application was reviewed and rejected.');
        }
      } else {
        if (isManual) {
          setStatusMessage('Application is currently awaiting review by the Master Admin.');
        }
      }
    } catch (_err) {
      if (isManual) {
        setStatusMessage('Unable to connect to verification server. Retrying automatically.');
      }
    } finally {
      if (isManual) setIsChecking(false);
    }
  }, [refreshUserProfile, setActiveView]);

  // Immediate status check on mount + polling revalidation every 5 seconds until approved
  useEffect(() => {
    if (currentUser?.approvalStatus === 'approved') {
      const isDriverTarget = Boolean(
        currentUser.isDriver ||
        currentUser.accountType === 'driver' ||
        (currentUser.accountType === 'service_provider' && currentUser.providerType === 'driver')
      );
      setLocalStatus('approved');
      setActiveView(isDriverTarget ? 'driver' : currentUser.isPlatformApprover ? 'platform_approvals' : 'admin');
      return;
    }
    if (localStatus === 'approved') return;

    void checkStatus(false);
    const interval = setInterval(() => {
      void checkStatus(false);
    }, 5000);

    return () => clearInterval(interval);
  }, [checkStatus, localStatus, currentUser?.approvalStatus, currentUser?.isDriver, currentUser?.accountType, currentUser?.providerType, currentUser?.isPlatformApprover, setActiveView]);

  // Real-time Supabase postgres_changes subscription on applicant profile (supports both id and user_id keyed schemas)
  useEffect(() => {
    if (!supabase || !currentUser?.id) return;

    try {
      const channel = supabase
        .channel(`applicant_approval_${currentUser.id}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'profiles'
          },
          (payload: any) => {
            const newRecord = payload.new;
            const matchesCurrentUser =
              newRecord &&
              (newRecord.user_id === currentUser.id || newRecord.id === currentUser.id);
            if (!matchesCurrentUser) return;
            if (newRecord?.approval_status === 'approved') {
              setLocalStatus('approved');
              setStatusMessage('Your application has been approved! Launching dashboard...');
              void refreshUserProfile().then((refreshed) => {
                const isDriverTarget = Boolean(
                  refreshed?.isDriver ||
                  refreshed?.accountType === 'driver' ||
                  (refreshed?.accountType === 'service_provider' && refreshed?.providerType === 'driver')
                );
                setTimeout(() => {
                  setActiveView(isDriverTarget ? 'driver' : 'admin');
                }, 1000);
              });
            } else if (newRecord?.approval_status === 'rejected') {
              setLocalStatus('rejected');
              setRejectionReason(newRecord?.rejection_reason || 'Application was declined by the Master Admin.');
            }
          }
        )
        .subscribe();

      return () => {
        void supabase.removeChannel(channel);
      };
    } catch (e) {
      console.warn('Real-time subscription setup error:', e);
    }
  }, [currentUser?.id, refreshUserProfile, setActiveView]);

  const IconComponent = getAccountIcon(currentUser?.accountType, currentUser?.providerType || currentUser?.requestedProviderType);
  const accountBadge = getAccountTypeDisplayLabel(
    currentUser?.accountType,
    currentUser?.providerType || currentUser?.requestedProviderType,
    currentUser?.retailCategory
  );
  const businessName = currentUser?.requestedStoreName || currentUser?.requestedProviderName || currentUser?.name || 'Partner Account';
  const operatingLocation = currentUser?.requestedStoreCity || currentUser?.requestedProviderName || currentUser?.formattedAddress || 'Sri Lanka';

  return (
    <div className="min-h-[calc(100dvh-140px)] flex flex-col justify-center py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto w-full space-y-6">
        
        {/* Top Brand Banner */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center mb-2">
            <FindoraLogo size="md" variant="fullWordmark" />
          </div>
          <p className="text-xs font-mono font-medium uppercase tracking-widest text-[#5C6355]">
            Partner Verification
          </p>
        </div>

        {/* Main Status Container */}
        <div className="findora-glass-elevated rounded-3xl p-6 sm:p-8 space-y-6 text-[#31372B]">
          
          {/* Header Status Block */}
          {localStatus === 'approved' ? (
            <div className="text-center space-y-3 animate-in fade-in zoom-in-95 duration-300">
              <div className="w-16 h-16 bg-emerald-600 text-white rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <p className="text-xs font-mono uppercase tracking-wider font-semibold text-emerald-700">
                Approved Account
              </p>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-[#31372B]">
                Welcome to Findora AI!
              </h1>
              <p className="text-xs sm:text-sm text-[#5C6355] max-w-lg mx-auto leading-relaxed">
                Your <strong className="text-[#31372B]">{accountBadge}</strong> application has been approved. Your management dashboard is now unlocked.
              </p>
            </div>
          ) : localStatus === 'rejected' ? (
            <div className="text-center space-y-3 animate-in fade-in duration-300">
              <div className="w-16 h-16 bg-red-600 text-white rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                <XCircle className="w-9 h-9" />
              </div>
              <p className="text-xs font-mono uppercase tracking-wider font-semibold text-red-700">
                Application Declined
              </p>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-[#31372B]">
                Application Not Approved
              </h1>
              <p className="text-xs sm:text-sm text-[#5C6355] max-w-lg mx-auto leading-relaxed">
                Your application for <strong className="text-[#31372B]">{businessName}</strong> could not be approved at this time.
              </p>
            </div>
          ) : (
            <div className="text-center space-y-3">
              <div className="w-16 h-16 glass-surface text-[#F95C4B] rounded-2xl flex items-center justify-center mx-auto">
                <IconComponent className="w-8 h-8" />
              </div>
              <p className="text-xs font-mono uppercase tracking-wider font-semibold text-amber-800 inline-flex items-center gap-1.5">
                <Clock3 className="w-3.5 h-3.5 text-amber-600" />
                <span>Pending Review</span>
              </p>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-[#31372B]">
                Application Under Review
              </h1>
              <p className="text-xs sm:text-sm text-[#5C6355] max-w-lg mx-auto leading-relaxed">
                Welcome, <strong className="text-[#31372B]">{currentUser?.name || 'Partner'}</strong>. Your email is verified. Our team reviews every store and service partner application before activating dashboard access.
              </p>
            </div>
          )}

          {/* Rejection Details Banner */}
          {localStatus === 'rejected' && (
            <div className="bg-red-500/10 backdrop-blur-md shadow-[0_10px_28px_-12px_rgba(239,68,68,0.22)] rounded-2xl p-4 text-xs space-y-2">
              <div className="font-semibold text-red-900 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-red-600 shrink-0" />
                <span>Reason for Decision</span>
              </div>
              <p className="text-red-800 leading-relaxed bg-[#FAF7EE]/75 p-3 rounded-xl">
                {rejectionReason || 'Submitted details or documentation do not meet the platform operating guidelines at this time.'}
              </p>
              <p className="text-[11px] text-red-700">
                Questions or updated documents? Contact Platform Support or reply via your registered email.
              </p>
            </div>
          )}

          {/* Application Details Summary Card */}
          <div className="glass-surface rounded-2xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#F95C4B]" />
                <span className="font-semibold text-[#31372B] uppercase tracking-wider text-[11px]">
                  Submitted Application Record
                </span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#5C6355]">
                ID #{currentUser?.id ? currentUser.id.slice(0, 8) : 'PENDING'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-[#31372B]">
              <div>
                <span className="text-[#5C6355] block text-[11px] font-medium">Business / Service Name</span>
                <span className="font-bold text-sm text-[#31372B]">{businessName}</span>
              </div>
              <div>
                <span className="text-[#5C6355] block text-[11px] font-medium">Account &amp; Category</span>
                <span className="font-semibold text-sm capitalize">{accountBadge}</span>
              </div>
              <div>
                <span className="text-[#5C6355] block text-[11px] font-medium flex items-center gap-1">
                  <Mail className="w-3 h-3 text-[#5C6355]" /> Verified Email
                </span>
                <span className="font-mono text-xs break-all">{currentUser?.email}</span>
              </div>
              <div>
                <span className="text-[#5C6355] block text-[11px] font-medium flex items-center gap-1">
                  <Phone className="w-3 h-3 text-[#5C6355]" /> Contact Phone
                </span>
                <span className="font-mono text-xs">{currentUser?.phone || 'Not provided'}</span>
              </div>
              <div>
                <span className="text-[#5C6355] block text-[11px] font-medium flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#5C6355]" /> Operating Region
                </span>
                <span className="font-medium text-xs">{operatingLocation}</span>
              </div>
              <div>
                <span className="text-[#5C6355] block text-[11px] font-medium">Service Radius</span>
                <span className="font-mono tabular-nums font-semibold text-xs">
                  {currentUser?.serviceRadiusKm ? `${currentUser.serviceRadiusKm} km coverage` : 'Not specified'}
                </span>
              </div>

              {currentUser?.qualifications && (
                <div className="sm:col-span-2 pt-2 p-3 rounded-xl bg-[#FAF7EE]/40">
                  <span className="text-[#5C6355] block text-[11px] font-medium flex items-center gap-1">
                    <Award className="w-3 h-3 text-[#F95C4B]" /> License &amp; Credentials
                  </span>
                  <span className="text-xs font-medium text-[#31372B]">{currentUser.qualifications}</span>
                </div>
              )}
            </div>
          </div>

          {/* Real-time Status Poller Indicator */}
          {localStatus === 'pending' && (
            <div className="p-3.5 glass-card rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[#31372B] text-[11px] truncate">
                  Live updates active · Last checked <span className="font-mono tabular-nums text-[#5C6355]">{lastCheckedAt.toLocaleTimeString()}</span>
                </span>
              </div>
              <button
                type="button"
                disabled={isChecking}
                onClick={() => void checkStatus(true)}
                className="glass-btn-secondary shrink-0 px-3.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin text-[#F95C4B]' : 'text-[#5C6355]'}`} />
                <span>{isChecking ? 'Checking...' : 'Check Status'}</span>
              </button>
            </div>
          )}

          {/* Status Message Feedback */}
          {statusMessage && (
            <div className="p-3.5 findora-glass-dark rounded-2xl text-xs flex items-center gap-2 animate-in fade-in duration-200">
              <Info className="w-4 h-4 text-[#F95C4B] shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            {localStatus === 'approved' ? (
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="findora-btn-coral w-full py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Open Provider Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setActiveView('home')}
                  className="glass-btn-secondary w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-xs font-semibold cursor-pointer flex items-center justify-center gap-2"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#F95C4B]" />
                  <span>Browse Marketplace</span>
                </button>

                <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setActiveView('account_settings')}
                    className="glass-btn-secondary w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#F95C4B]" />
                    <span>Account Settings</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => signOut()}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-[#5C6355] hover:text-[#31372B] hover:bg-[#31372B]/5 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </>
            )}
          </div>

        </div>

        {/* Security & Access Notice */}
        <div className="text-center text-[11px] text-[#5C6355]">
          <p>
            Store inventory, POS billing, and booking tools unlock automatically once your application is approved.
          </p>
        </div>

      </div>
    </div>
  );
};
