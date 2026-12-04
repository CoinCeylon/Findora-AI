import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { 
  User, 
  MapPin, 
  Package, 
  Video, 
  Plus, 
  Trash2, 
  ShieldAlert, 
  Check, 
  Clock, 
  ArrowRight,
  ListFilter,
  CheckCircle2,
  Building2,
  Globe,
  LogOut,
  Bookmark,
  ShoppingBag,
  Coins,
  Car,
  Loader2,
  Hammer,
  MessageSquare,
  Send,
  RefreshCw,
  XCircle,
  FileText,
  ExternalLink,
  CalendarClock,
  Sparkles,
  Lock,
  Settings
} from 'lucide-react';
import { PriceDisplay } from './PriceDisplay';
import { GoogleMapPinPicker, PinLocationResult } from './RealGoogleMapPinPicker';
import {
  ArchitectConsultation,
  ArchitectProjectDocument,
  ArchitectProjectMilestone,
  ArchitectProposal,
  BeautyBridalWorkflow,
  BeautyClientPreferences,
  CarpenterEnquiryJob,
  RideBooking
} from '../types';
import { CarpenterService } from '../services/carpenterService';
import { ArchitectService } from '../services/architectService';
import { getSupabaseClient } from '../utils/supabaseClient';

type CustomerServiceRequestItem = CarpenterEnquiryJob & {
  providerType?: string;
  projectTitle?: string | null;
  serviceMode?: string;
  packageTitle?: string | null;
  eventDate?: string | null;
  architectProposal?: ArchitectProposal | null;
  architectProposals?: ArchitectProposal[];
  consultations?: ArchitectConsultation[];
  milestones?: ArchitectProjectMilestone[];
  sharedDocuments?: ArchitectProjectDocument[];
  beautyBridalWorkflow?: BeautyBridalWorkflow | null;
  beautyClientPreferences?: BeautyClientPreferences | null;
  staffMemberName?: string | null;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
};

export const CustomerProfileView: React.FC = () => {
  const { 
    currentUser,
    signOut,
    customerPreferences, 
    setCustomerPreferences, 
    globalCurrency,
    setIsCurrencyModalOpen,
    orders, 
    videoJobs, 
    deleteVideoJob,
    formatPrice,
    setActiveView,
    setActiveOrderId,
    location,
    setLocation,
    stores,
    products,
    savedProductIds,
    toggleSaveProduct,
    openProductDetail,
    addToBasket,
    isStoreEligibleForAddress
  } = useApp();
  const { confirmAction, toast } = useFeedback();

  const [activeTab, setActiveTab] = useState<'profile' | 'orders' | 'service_requests' | 'saved_items' | 'videos' | 'rides'>('profile');
  const [pastRides, setPastRides] = useState<RideBooking[]>([]);
  const [isLoadingRides, setIsLoadingRides] = useState(false);
  const [ridesError, setRidesError] = useState<string | null>(null);
  const [serviceRequests, setServiceRequests] = useState<CustomerServiceRequestItem[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [quoteNotes, setQuoteNotes] = useState<Record<string, string>>({});
  const [busyQuoteId, setBusyQuoteId] = useState<string | null>(null);
  const [busyMessageBookingId, setBusyMessageBookingId] = useState<string | null>(null);
  const [isAddingAddress, setIsAddingAddress] = useState(false);
  const [addressAddMode, setAddressAddMode] = useState<'google_map' | 'sri_lanka' | 'manual'>('google_map');

  const loadCustomerServiceRequests = React.useCallback(async () => {
    setIsLoadingRequests(true);
    setRequestsError(null);
    const res = await CarpenterService.fetchCustomerServiceRequests();
    if (!res.success) {
      setRequestsError(res.error || 'Unable to load your service requests.');
    } else {
      setServiceRequests(res.requests as CustomerServiceRequestItem[]);
    }
    setIsLoadingRequests(false);
  }, []);

  const loadPastRides = React.useCallback(async () => {
    setIsLoadingRides(true);
    setRidesError(null);
    try {
      const client = getSupabaseClient();
      const { data: sessionData } = client ? await client.auth.getSession() : { data: { session: null } };
      const token = sessionData?.session?.access_token;
      if (!token) {
        setPastRides([]);
        setRidesError('Sign in to view your ride history.');
        return;
      }
      const res = await fetch('/api/rides/history', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Failed to load ride history (${res.status}).`);
      }
      setPastRides(Array.isArray(data.rides) ? data.rides : []);
    } catch (err: any) {
      setRidesError(err?.message || 'Error fetching past rides.');
    } finally {
      setIsLoadingRides(false);
    }
  }, []);

  React.useEffect(() => {
    if (activeTab === 'rides') {
      void loadPastRides();
    } else if (activeTab === 'service_requests') {
      void loadCustomerServiceRequests();
    }
  }, [activeTab, currentUser?.id, loadPastRides, loadCustomerServiceRequests]);

  const handleSendCustomerReply = async (bookingId: string) => {
    const text = (replyDrafts[bookingId] || '').trim();
    if (!text) return;
    setBusyMessageBookingId(bookingId);
    const res = await CarpenterService.sendCustomerMessage(bookingId, text);
    setBusyMessageBookingId(null);
    if (!res.success) {
      toast.error(res.error || 'Could not send reply.', { title: 'Send Failed' });
      return;
    }
    setReplyDrafts((prev) => ({ ...prev, [bookingId]: '' }));
    toast.success('Your response was sent to the provider.', { title: 'Reply Sent' });
    await loadCustomerServiceRequests();
  };

  const handleCustomerQuoteDecision = async (quoteId: string, decision: 'accept' | 'decline') => {
    setBusyQuoteId(quoteId);
    const note = (quoteNotes[quoteId] || '').trim() || undefined;
    const res = await CarpenterService.respondToQuote(quoteId, decision, note);
    setBusyQuoteId(null);
    if (!res.success) {
      toast.error(res.error || 'Could not submit quote decision.', { title: 'Response Failed' });
      return;
    }
    toast.success(
      decision === 'accept'
        ? 'The carpenter can now schedule and begin your project.'
        : 'Your feedback was sent so the carpenter can send a revised quote if needed.',
      { title: decision === 'accept' ? 'Quotation Accepted' : 'Quotation Declined' }
    );
    await loadCustomerServiceRequests();
  };

  const handleCustomerProposalDecision = async (proposalId: string, decision: 'accept' | 'decline') => {
    setBusyQuoteId(proposalId);
    const note = (quoteNotes[proposalId] || '').trim() || undefined;
    const res = await ArchitectService.respondToArchitecturalProposal(proposalId, decision, note);
    setBusyQuoteId(null);
    if (!res.success) {
      toast.error(res.error || 'Could not submit proposal decision.', { title: 'Response Failed' });
      return;
    }
    toast.success(
      decision === 'accept'
        ? 'You accepted the architectural proposal and scope of work.'
        : 'Your feedback was sent so the architect can revise the proposal.',
      { title: decision === 'accept' ? 'Proposal Accepted' : 'Proposal Declined' }
    );
    await loadCustomerServiceRequests();
  };

  // Manual fallback inputs
  const [newLabel, setNewLabel] = useState('Home');
  const [newStreet, setNewStreet] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newPostal, setNewPostal] = useState('');
  const [newCountry, setNewCountry] = useState('Sri Lanka');

  const handleGoogleMapAddressAdd = (coords: PinLocationResult) => {
    const isSL = (coords.country || 'Sri Lanka').toLowerCase().includes('sri lanka');
    const lat = coords.latitude ?? coords.lat;
    const lng = coords.longitude ?? coords.lng;
    const newAddr = {
      id: `addr_gmp_${Date.now()}`,
      label: newLabel.trim() || 'Delivery Location',
      street: coords.formattedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      city: coords.city || location.city || '',
      postalCode: coords.postalCode || location.postalCode || '',
      country: coords.country || 'Sri Lanka',
      latitude: lat,
      longitude: lng,
      formattedAddress: coords.formattedAddress,
      placeId: coords.placeId,
      isDefault: true,
      hasPinLocation: true
    };

    setCustomerPreferences(prev => ({
      ...prev,
      displayCurrency: isSL ? 'LKR' : prev.displayCurrency,
      savedAddresses: [
        newAddr,
        ...prev.savedAddresses.map(a => ({ ...a, isDefault: false }))
      ]
    }));

    // Update active shopping location and persist coordinates to Supabase
    setLocation({
      ...location,
      country: coords.country || location.country,
      city: coords.city || location.city,
      postalCode: coords.postalCode || location.postalCode,
      latitude: coords.lat,
      longitude: coords.lng,
      formattedAddress: coords.formattedAddress,
      placeId: coords.placeId,
      hasPinLocation: true
    });

    setIsAddingAddress(false);
  };

  const handleManualAddAddress = (e: React.FormEvent) => {
    e.preventDefault();
    const newAddr = {
      id: `addr_${Date.now()}`,
      label: newLabel.trim(),
      street: newStreet.trim(),
      city: newCity.trim(),
      postalCode: newPostal.trim().toUpperCase(),
      country: newCountry.trim(),
      isDefault: customerPreferences.savedAddresses.length === 0
    };

    setCustomerPreferences(prev => ({
      ...prev,
      savedAddresses: [newAddr, ...prev.savedAddresses]
    }));
    setIsAddingAddress(false);
  };

  const handleCascadingSriLankaAdd = (sel: {
    country: string;
    countryCode: string;
    province: string;
    district: string;
    dsDivision: string;
    city: string;
    postalCode: string;
    currency: string;
    isVerifiedPostal: boolean;
    isManualEntry: boolean;
    saveToProfile?: boolean;
    addressLabel?: string;
  }) => {
    const newAddr = {
      id: `addr_lk_${Date.now()}`,
      label: sel.addressLabel || 'Sri Lanka Home',
      street: `${sel.city}, ${sel.dsDivision}`,
      province: sel.province,
      district: sel.district,
      dsDivision: sel.dsDivision,
      city: sel.city,
      postalCode: sel.postalCode,
      country: sel.country,
      isDefault: true,
      isManualEntry: sel.isManualEntry
    };

    // Update profile
    setCustomerPreferences(prev => ({
      ...prev,
      displayCurrency: 'LKR',
      savedAddresses: [
        newAddr,
        ...prev.savedAddresses.map(a => ({ ...a, isDefault: false }))
      ]
    }));

    // Also activate as current shopping location
    setLocation({
      country: sel.country,
      countryCode: sel.countryCode,
      region: `${sel.province} (${sel.district})`,
      province: sel.province,
      district: sel.district,
      dsDivision: sel.dsDivision,
      city: sel.city,
      postalCode: sel.postalCode,
      currency: 'LKR',
      isVerifiedPostal: sel.isVerifiedPostal,
      isManualEntry: sel.isManualEntry
    });

    setIsAddingAddress(false);
  };

  const handleSetAsActiveLocation = (addr: any) => {
    const isSL = addr.country.toLowerCase().includes('sri lanka');
    setLocation({
      country: addr.country,
      countryCode: isSL ? 'LK' : 'GB',
      region: addr.province ? `${addr.province} (${addr.district || ''})` : addr.city,
      province: addr.province,
      district: addr.district,
      dsDivision: addr.dsDivision,
      city: addr.city,
      postalCode: addr.postalCode,
      currency: isSL ? 'LKR' : 'GBP',
      isVerifiedPostal: !addr.isManualEntry,
      isManualEntry: addr.isManualEntry || false,
      latitude: addr.latitude,
      longitude: addr.longitude,
      formattedAddress: addr.formattedAddress,
      placeId: addr.placeId,
      hasPinLocation: Boolean(addr.latitude && addr.longitude)
    });

    if (isSL) {
      setCustomerPreferences(prev => ({ ...prev, displayCurrency: 'LKR' }));
    }

    // Set as default
    setCustomerPreferences(prev => ({
      ...prev,
      savedAddresses: prev.savedAddresses.map(a => ({
        ...a,
        isDefault: a.id === addr.id
      }))
    }));
  };

  const handleRemoveAddress = (id: string) => {
    setCustomerPreferences(prev => ({
      ...prev,
      savedAddresses: prev.savedAddresses.filter(a => a.id !== id)
    }));
  };

  const handleToggleDietary = (flag: 'vegetarian' | 'vegan' | 'halal' | 'kosher') => {
    setCustomerPreferences(prev => {
      const exists = prev.dietaryFlags.includes(flag);
      return {
        ...prev,
        dietaryFlags: exists ? prev.dietaryFlags.filter(f => f !== flag) : [...prev.dietaryFlags, flag]
      };
    });
  };

  if (!currentUser) {
    return (
      <div className="max-w-md mx-auto my-8 findora-glass-elevated rounded-3xl p-8 sm:p-10 text-center space-y-4 text-[#31372B]">
        <div className="w-12 h-12 glass-surface rounded-2xl flex items-center justify-center mx-auto text-[#F95C4B]">
          <User className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-editorial text-2xl font-semibold text-[#31372B]">
            Sign in to your account
          </h1>
          <p className="text-xs text-[#5C6355] max-w-sm mx-auto">
            Access your saved items, addresses, and order history.
          </p>
        </div>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            onClick={() => setActiveView('auth')}
            className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 findora-btn-coral rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Sign in or Register
          </button>
          <button
            onClick={() => setActiveView('catalog')}
            className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 glass-btn-secondary rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Explore Catalog
          </button>
        </div>
      </div>
    );
  }

  const savedProductsList = products.filter(p => savedProductIds.includes(p.id));

  return (
    <div className="max-w-5xl xl:max-w-6xl mx-auto space-y-4 sm:space-y-5 animate-in fade-in duration-200 text-[#31372B]">
      {/* Profile Header */}
      <div className="findora-glass-elevated rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#31372B] text-[#FAF7EE] flex items-center justify-center font-editorial font-semibold text-xl uppercase tracking-wider shrink-0 shadow-sm">
            {currentUser?.name ? currentUser.name.split(' ').map(n => n[0]).join('').slice(0, 2) : 'CU'}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-editorial text-2xl font-semibold text-[#31372B]">{currentUser?.name || 'Customer Account'}</h1>
              <span className="text-[#31372B]/25" aria-hidden="true">·</span>
              <span className={`text-xs font-semibold ${
                !currentUser?.isMasterAdmin && currentUser?.accountType !== 'customer' && currentUser?.approvalStatus !== 'approved'
                  ? 'text-amber-700'
                  : 'text-[#C93B2B]'
              }`}>
                {currentUser?.isMasterAdmin
                  ? 'Master Administrator'
                  : currentUser?.isPlatformApprover
                  ? 'Platform Approver'
                  : currentUser?.isDriver
                  ? 'Approved Driver'
                  : currentUser?.accountType === 'store_admin'
                  ? (currentUser.approvalStatus === 'approved' ? 'Store Administrator' : 'Store Admin (Pending Approval)')
                  : currentUser?.accountType === 'service_provider'
                  ? (currentUser.approvalStatus === 'approved' ? 'Service Provider' : 'Service Provider (Pending Approval)')
                  : currentUser?.accountType === 'driver'
                  ? (currentUser.approvalStatus === 'approved' ? 'Approved Driver' : 'Driver (Pending Approval)')
                  : currentUser?.accountType === 'educational_provider'
                  ? (currentUser.approvalStatus === 'approved' ? 'Educational Provider' : 'Educator (Pending Approval)')
                  : currentUser?.accountType === 'employer'
                  ? (currentUser.approvalStatus === 'approved' ? 'Employer' : 'Employer (Pending Approval)')
                  : 'Verified Customer'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6355] mt-1">
              <span>{currentUser?.email || 'No email registered'}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setIsCurrencyModalOpen(true)}
                className="inline-flex items-center gap-1.5 font-mono text-[#31372B] glass-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                title="Change Currency Settings"
              >
                <Coins className="w-3 h-3 text-[#F95C4B]" />
                <span>{globalCurrency.displayCurrency} ({globalCurrency.settlementMode === 'store_native' ? 'Store Settle' : 'Direct'})</span>
              </button>
              <span aria-hidden="true">·</span>
              <span>{location.city} ({location.postalCode})</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {currentUser?.id && (
            <div className="text-xs text-[#5C6355] font-mono hidden sm:block tabular-nums">
              #{currentUser.id}
            </div>
          )}
          <button
            type="button"
            onClick={() => setActiveView('account_settings')}
            className="min-h-[40px] px-3.5 py-2 glass-btn-secondary rounded-xl text-xs font-semibold text-[#31372B] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5 text-[#F95C4B]" />
            <span>Account Settings</span>
          </button>
          <button
            type="button"
            onClick={signOut}
            className="min-h-[40px] px-3.5 py-2 glass-btn-secondary rounded-xl text-xs font-semibold text-[#31372B] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Partner / Provider Status & Dashboard Quick-Link Banner */}
      {!currentUser?.isMasterAdmin &&
        !currentUser?.isPlatformApprover &&
        ['store_admin', 'service_provider', 'driver', 'educational_provider', 'employer'].includes(currentUser?.accountType || '') && (
        currentUser?.approvalStatus === 'approved' ? (
          <div className="p-4 glass-card bg-emerald-500/10 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-950 shadow-[0_10px_28px_-12px_rgba(16,185,129,0.22)] animate-in fade-in">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-500/15 text-emerald-800 rounded-xl shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <span className="font-bold text-sm text-emerald-950 block">Approved Partner Account Active</span>
                <p className="text-[11px] text-emerald-900">
                  Your account ({currentUser.requestedProviderName || currentUser.requestedStoreName || currentUser.name}) is approved and ready to manage.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveView(currentUser.isDriver ? 'driver' : 'admin')}
              className="min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl text-xs font-semibold shrink-0 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <span>Open My Dashboard &rarr;</span>
            </button>
          </div>
        ) : (
          <div className="p-4 glass-card bg-amber-500/10 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950 shadow-[0_10px_28px_-12px_rgba(245,158,11,0.22)] animate-in fade-in">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-100/90 text-amber-800 rounded-xl shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <span className="font-bold text-sm text-amber-950 block">
                  {currentUser.approvalStatus === 'rejected'
                    ? 'Partner Application Not Approved'
                    : currentUser.approvalStatus === 'suspended'
                    ? 'Partner Account Suspended'
                    : 'Partner Application Pending Approval'}
                </span>
                <p className="text-[11px] text-amber-900">
                  {currentUser.requestedStoreName || currentUser.requestedProviderName
                    ? <>Account: <strong>{currentUser.requestedStoreName || currentUser.requestedProviderName}</strong>. </>
                    : null}
                  {currentUser.approvalStatus === 'rejected'
                    ? (currentUser.rejectionReason || 'Contact platform support for review details.')
                    : currentUser.approvalStatus === 'suspended'
                    ? (currentUser.rejectionReason || 'Dashboard access is currently paused.')
                    : 'Your application is awaiting platform approval.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('pending_approval')}
              className="min-h-[40px] px-4 py-2 findora-btn-obsidian rounded-xl text-xs font-semibold shrink-0 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <span>View Application Status &rarr;</span>
            </button>
          </div>
        )
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1.5 text-xs font-semibold overflow-x-auto no-scrollbar scroll-smooth findora-glass rounded-2xl p-1.5">
        <button
          onClick={() => setActiveTab('profile')}
          className={`min-h-[40px] px-4 py-2 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
            activeTab === 'profile' ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm' : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Delivery Addresses &amp; Preferences</span>
        </button>
        <button
          onClick={() => setActiveTab('saved_items')}
          className={`min-h-[40px] px-4 py-2 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
            activeTab === 'saved_items' ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm' : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span className="tabular-nums">Saved Products ({savedProductIds.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('orders')}
          className={`min-h-[40px] px-4 py-2 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
            activeTab === 'orders' ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm' : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span className="tabular-nums">Order History ({orders.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('service_requests')}
          className={`min-h-[40px] px-4 py-2 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
            activeTab === 'service_requests' ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm' : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          <Hammer className="w-3.5 h-3.5" />
          <span className="tabular-nums">Service Requests &amp; Quotes ({serviceRequests.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('videos')}
          className={`min-h-[40px] px-4 py-2 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
            activeTab === 'videos' ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm' : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          <Video className="w-3.5 h-3.5" />
          <span className="tabular-nums">Analyzed Videos ({videoJobs.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('rides')}
          className={`min-h-[40px] px-4 py-2 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
            activeTab === 'rides' ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm' : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          <Car className="w-3.5 h-3.5" />
          <span className="tabular-nums">Ride History ({pastRides.length})</span>
        </button>
      </div>

      {/* TAB 1: ADDRESSES & PREFERENCES */}
      {activeTab === 'profile' && (
        <div className="space-y-6">
          {/* Active Shopping Location Banner */}
          <div className="p-5 findora-glass-dark text-[#FAF7EE] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-[#FAF7EE]/10 text-[#F95C4B] rounded-xl shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-medium tracking-wide text-[#FAF7EE]/70">
                  Active Shopping Location
                </span>
                <div className="font-editorial font-semibold text-base text-[#FAF7EE] mt-0.5">
                  {location.city}, {location.postalCode} ({location.country})
                </div>
                {location.province && (
                  <div className="text-[11px] text-[#FAF7EE]/75">
                    {location.province} · {location.district} District {location.dsDivision ? `· DS: ${location.dsDivision}` : ''}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-[#FAF7EE] bg-[#FAF7EE]/12 backdrop-blur-md px-3 py-1.5 rounded-lg font-semibold">
                Currency: {location.currency}
              </span>
            </div>
          </div>

          {/* Saved Delivery Addresses */}
          <div className="findora-glass rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-2">
              <div>
                <h2 className="font-editorial text-base font-semibold text-[#31372B]">Saved Delivery Addresses</h2>
                <p className="text-xs text-[#5C6355]">
                  Switching an address updates local store inventory and delivery coverage.
                </p>
              </div>
              <button
                onClick={() => setIsAddingAddress(!isAddingAddress)}
                className="min-h-[40px] px-3.5 py-2 findora-btn-coral rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAddingAddress ? 'Close Form' : 'Add Address'}</span>
              </button>
            </div>

            {/* Address Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {customerPreferences.savedAddresses.map(addr => {
                const isActive = location.postalCode.toUpperCase() === addr.postalCode.toUpperCase() &&
                                 location.city.toLowerCase() === addr.city.toLowerCase();
                const servingCount = stores.filter(s => s.status === 'approved' && isStoreEligibleForAddress(s, addr.postalCode)).length;

                return (
                  <div
                    key={addr.id}
                    className={`p-4 rounded-xl flex flex-col justify-between text-xs space-y-3 transition-all ${
                      isActive
                        ? 'glass-card bg-[#FAF7EE]/85 shadow-[0_12px_28px_-10px_rgba(249,92,75,0.3),inset_0_1px_0_rgba(255,255,255,0.85)]'
                        : 'glass-surface hover:bg-[#FAF7EE]/65'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-[#31372B] text-sm">{addr.label}</span>
                          {addr.isDefault && (
                            <span className="text-[11px] text-[#5C6355] font-medium">
                              · Default
                            </span>
                          )}
                          {isActive && (
                            <span className="text-[11px] text-[#C93B2B] font-mono font-bold">
                              · Active
                            </span>
                          )}
                          {addr.latitude && addr.longitude && (
                            <span className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1">
                              · <MapPin className="w-3 h-3" /> Pinned
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => handleRemoveAddress(addr.id)}
                          className="text-[#5C6355] hover:text-red-600 p-1 rounded-lg cursor-pointer transition-colors"
                          title="Delete address"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-[#31372B] mt-1 font-medium">{addr.street}</p>

                      {addr.formattedAddress && addr.formattedAddress !== addr.street && (
                        <p className="text-[11px] text-[#5C6355] line-clamp-1 mt-0.5">
                          {addr.formattedAddress}
                        </p>
                      )}

                      {addr.latitude && addr.longitude && (
                        <p className="text-[10px] font-mono text-[#5C6355] mt-0.5 tabular-nums">
                          {addr.latitude.toFixed(5)}, {addr.longitude.toFixed(5)}
                        </p>
                      )}

                      {addr.province && (
                        <p className="text-[11px] text-[#5C6355]">
                          {addr.province} · {addr.district} District {addr.dsDivision ? `(${addr.dsDivision})` : ''}
                        </p>
                      )}

                      <div className="flex items-center gap-2 text-[#5C6355] font-mono mt-1 text-[11px]">
                        <span>{addr.city}</span>
                        <span>·</span>
                        <span className="font-bold text-[#31372B]">{addr.postalCode}</span>
                        <span>·</span>
                        <span>{addr.country}</span>
                      </div>
                    </div>

                    <div className="pt-2.5 mt-1 flex items-center justify-between text-[11px] bg-[#FAF7EE]/35 rounded-xl px-2.5 py-2">
                      <span className="text-[#5C6355] font-mono tabular-nums">
                        {servingCount} local store{servingCount === 1 ? '' : 's'}
                      </span>

                      {!isActive ? (
                        <button
                          onClick={() => handleSetAsActiveLocation(addr)}
                          className="px-3 py-1.5 findora-btn-obsidian rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Use Location &rarr;
                        </button>
                      ) : (
                        <span className="text-[#C93B2B] font-bold flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>Selected</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ADD ADDRESS DRAWER / FORM */}
            {isAddingAddress && (
              <div className="mt-4 p-5 glass-surface rounded-xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 gap-2">
                  <div className="font-bold text-sm text-[#31372B]">Add Delivery Address</div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setAddressAddMode('google_map')}
                      className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                        addressAddMode === 'google_map'
                          ? 'findora-btn-obsidian'
                          : 'glass-btn-secondary'
                      }`}
                    >
                      <MapPin className="w-3 h-3" />
                      <span>Map Pin</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddressAddMode('manual')}
                      className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        addressAddMode === 'manual'
                          ? 'findora-btn-obsidian'
                          : 'glass-btn-secondary'
                      }`}
                    >
                      Manual Address
                    </button>
                  </div>
                </div>

                {addressAddMode === 'google_map' ? (
                  <div className="space-y-3">
                    <div className="text-xs text-[#5C6355]">
                      Search an address or drag the pin on the map to set your exact doorstep location.
                    </div>
                    <GoogleMapPinPicker
                      initialLat={location.latitude}
                      initialLng={location.longitude}
                      initialAddress={location.formattedAddress || `${location.city}, ${location.country}`}
                      initialHasSelection={Boolean(location.hasPinLocation && location.latitude != null && location.longitude != null)}
                      title="Pin Exact Delivery Location"
                      description="Search for your building, landmark, or street, or click/drag the pin."
                      confirmButtonText="Save Pin Address"
                      onConfirm={handleGoogleMapAddressAdd}
                      onCancel={() => setIsAddingAddress(false)}
                    />
                  </div>
                ) : (
                  <form onSubmit={handleManualAddAddress} className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-[#31372B] mb-1">Address Label</label>
                        <input
                          type="text"
                          value={newLabel}
                          onChange={(e) => setNewLabel(e.target.value)}
                          placeholder="e.g. Work Office, Summer Villa"
                          required
                          className="w-full min-h-[40px] px-3 py-2 glass-input text-xs"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#31372B] mb-1">Country</label>
                        <input
                          type="text"
                          value={newCountry}
                          onChange={(e) => setNewCountry(e.target.value)}
                          required
                          className="w-full min-h-[40px] px-3 py-2 glass-input text-xs"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#31372B] mb-1">City</label>
                        <input
                          type="text"
                          value={newCity}
                          onChange={(e) => setNewCity(e.target.value)}
                          required
                          className="w-full min-h-[40px] px-3 py-2 glass-input text-xs"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#31372B] mb-1">Postal Code</label>
                        <input
                          type="text"
                          value={newPostal}
                          onChange={(e) => setNewPostal(e.target.value)}
                          required
                          className="w-full min-h-[40px] px-3 py-2 glass-input font-mono uppercase text-xs"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-[#31372B] mb-1">Street Address</label>
                        <input
                          type="text"
                          value={newStreet}
                          onChange={(e) => setNewStreet(e.target.value)}
                          placeholder="e.g. 18 Galle Road"
                          required
                          className="w-full min-h-[40px] px-3 py-2 glass-input text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsAddingAddress(false)}
                        className="min-h-[40px] px-3.5 py-2 glass-btn-secondary rounded-xl font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Save Address
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Dietary & Allergen Settings */}
          <div className="findora-glass rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="font-editorial text-base font-semibold text-[#31372B]">Dietary Preferences</h2>
              <p className="text-xs text-[#5C6355]">Applied when filtering ingredients in Video Analysis.</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {(['vegetarian', 'vegan', 'halal', 'kosher'] as const).map(flag => {
                const isSelected = customerPreferences.dietaryFlags.includes(flag);
                return (
                  <button
                    key={flag}
                    onClick={() => handleToggleDietary(flag)}
                    className={`min-h-[42px] p-3 rounded-xl text-left font-semibold capitalize flex items-center justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'findora-btn-obsidian'
                        : 'glass-btn-secondary'
                    }`}
                  >
                    <span>{flag}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#F95C4B]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SAVED PRODUCTS */}
      {activeTab === 'saved_items' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-base font-semibold text-[#31372B]">Saved Items</h2>
              <p className="text-xs text-[#5C6355]">Items saved to your account.</p>
            </div>
            <button
              onClick={() => setActiveView('catalog')}
              className="text-xs font-semibold text-[#C93B2B] hover:text-[#F95C4B] cursor-pointer whitespace-nowrap"
            >
              Browse Catalog &rarr;
            </button>
          </div>

          {savedProductsList.length === 0 ? (
            <div className="p-10 text-center findora-glass rounded-2xl text-xs text-[#5C6355] space-y-3">
              <Bookmark className="w-8 h-8 text-[#5C6355]/50 mx-auto" />
              <p className="font-semibold text-[#31372B]">No saved products yet</p>
              <p className="text-[#5C6355] max-w-sm mx-auto">
                Save local products from the catalog to find them quickly later.
              </p>
              <button
                onClick={() => setActiveView('catalog')}
                className="min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Explore Catalog
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {savedProductsList.map((product) => {
                const parentStore = stores.find(s => s.id === product.storeId);
                return (
                  <div
                    key={product.id}
                    className="p-4 glass-card glass-card-hover rounded-2xl space-y-3 flex flex-col justify-between"
                  >
                    <div className="flex gap-3">
                      <img
                        src={product.images[0]?.url}
                        alt={product.title}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 object-cover rounded-xl bg-[#F6F4F1] shadow-sm shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold text-[#5C6355] block">
                          {product.brand} · {product.categoryId.replace('_', ' ')}
                        </span>
                        <h4
                          onClick={() => openProductDetail(product.id)}
                          className="font-bold text-xs text-[#31372B] truncate cursor-pointer hover:text-[#C93B2B]"
                        >
                          {product.title}
                        </h4>
                        <div className="text-[11px] text-[#5C6355] truncate">
                          {parentStore?.name}
                        </div>
                        <div className="mt-1 tabular-nums">
                          <PriceDisplay
                            amount={product.basePrice}
                            currency={product.currency}
                            size="xs"
                            layout="stacked"
                            storeName={parentStore?.name}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 text-xs">
                      <button
                        onClick={() => toggleSaveProduct(product.id)}
                        className="text-[#5C6355] hover:text-red-600 flex items-center gap-1 text-[11px] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openProductDetail(product.id)}
                          className="px-2.5 py-1 text-[#31372B] hover:text-[#C93B2B] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          View Details
                        </button>
                        <button
                          onClick={() => addToBasket(product, 1)}
                          className="min-h-[36px] px-3 py-1.5 findora-btn-coral rounded-xl font-semibold flex items-center gap-1 text-xs cursor-pointer whitespace-nowrap"
                        >
                          <ShoppingBag className="w-3 h-3" />
                          <span>Add</span>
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

      {/* TAB 3: ORDER HISTORY */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="p-8 text-center findora-glass rounded-2xl text-xs text-[#5C6355]">
              No orders placed yet.
            </div>
          ) : (
            orders.map(order => (
              <div key={order.id} className="p-5 glass-card rounded-2xl space-y-3 text-xs">
                <div className="flex items-center justify-between pb-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold font-mono text-[#31372B] tabular-nums">{order.id}</span>
                    <span className="text-[#31372B]/25">·</span>
                    <span className="text-[#5C6355]">{order.storeName}</span>
                  </div>
                  <div className="text-right tabular-nums">
                    <PriceDisplay
                      amount={order.totalAmount}
                      currency={order.currency}
                      size="xs"
                      layout="stacked"
                      storeName={order.storeName}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[#5C6355]">
                  <span>Placed on {order.placedAt}</span>
                  <button
                    onClick={() => {
                      setActiveOrderId(order.id);
                      setActiveView('order_tracking');
                    }}
                    className="text-[#C93B2B] hover:text-[#F95C4B] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <span>Track Order</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: ANALYZED VIDEOS */}
      {activeTab === 'videos' && (
        <div className="space-y-4">
          {videoJobs.map(job => (
            <div key={job.id} className="p-5 glass-card rounded-2xl space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#31372B]">{job.videoTitle}</span>
                <span className="font-mono text-[#5C6355] tabular-nums">{job.id}</span>
              </div>
              <div className="flex items-center justify-between text-[#5C6355]">
                <span className="tabular-nums">{job.detections.length} items detected</span>
                <button
                  type="button"
                  onClick={() => {
                    void confirmAction({
                      title: 'Delete video analysis?',
                      itemName: job.videoTitle || job.id,
                      itemMeta: `${job.detections.length} detected items`,
                      description: 'This removes the video analysis record and its detected items from your history.',
                      confirmLabel: 'Delete',
                      cancelLabel: 'Cancel',
                      tone: 'danger',
                      successTitle: 'Analysis Deleted',
                      successMessage: `"${job.videoTitle || 'Video analysis'}" was deleted.`,
                      onConfirm: async () => {
                        deleteVideoJob(job.id);
                      }
                    });
                  }}
                  className="text-[#5C6355] hover:text-red-600 cursor-pointer p-1 rounded-lg transition-colors"
                  aria-label={`Delete video analysis ${job.videoTitle || job.id}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 5: RIDE HISTORY */}
      {activeTab === 'rides' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 findora-glass p-4 rounded-2xl">
            <div>
              <h3 className="font-editorial font-semibold text-base text-[#31372B]">Sri Lanka Mobility &amp; Rides</h3>
              <p className="text-xs text-[#5C6355]">
                View your past journeys, receipts, and driver details across Tuk-Tuk, Motorbike, and Car rides.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('rides')}
              className="min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Car className="w-3.5 h-3.5" />
              <span>Book a New Ride</span>
            </button>
          </div>

          {isLoadingRides ? (
            <div className="p-8 text-center findora-glass rounded-2xl">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#F95C4B]" />
              <p className="text-xs text-[#5C6355] mt-2">Loading ride history...</p>
            </div>
          ) : ridesError ? (
            <div className="p-8 text-center glass-card bg-red-500/8 rounded-2xl space-y-2.5 shadow-[0_10px_28px_-12px_rgba(220,38,38,0.2)]">
              <p className="text-xs font-semibold text-red-700">{ridesError}</p>
              <button
                type="button"
                onClick={() => void loadPastRides()}
                className="min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl text-xs font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : pastRides.length === 0 ? (
            <div className="p-10 text-center findora-glass rounded-2xl space-y-3">
              <Car className="w-10 h-10 text-[#5C6355] mx-auto opacity-45" />
              <h4 className="font-editorial font-semibold text-base text-[#31372B]">No rides booked yet</h4>
              <p className="text-xs text-[#5C6355] max-w-sm mx-auto">
                Need to travel across Colombo, Kandy, Galle, or coastal routes? Book a Tuk-Tuk, car, or van with upfront transparent pricing.
              </p>
              <button
                type="button"
                onClick={() => setActiveView('rides')}
                className="min-h-[42px] px-5 py-2.5 findora-btn-coral rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Car className="w-4 h-4" />
                <span>Book a Ride Now</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {pastRides.map(ride => (
                <div
                  key={ride.id}
                  className="p-5 glass-card rounded-2xl space-y-3 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-[#C93B2B] tabular-nums">
                        #{ride.id.slice(-6).toUpperCase()}
                      </span>
                      <span className="text-[#31372B]/25" aria-hidden="true">·</span>
                      <span className="capitalize font-semibold text-[#31372B]">
                        {ride.vehicleCategory.replace('_', ' ')}
                      </span>
                      <span className="text-[#31372B]/25" aria-hidden="true">·</span>
                      <span className="text-[#5C6355]">
                        {new Date(ride.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className={`font-semibold text-[11px] capitalize ${
                        ride.status === 'completed'
                          ? 'text-emerald-700'
                          : ride.status === 'cancelled'
                          ? 'text-red-700'
                          : 'text-[#C93B2B]'
                      }`}>
                        {ride.status.replace(/_/g, ' ')}
                      </span>
                      <span className="text-sm font-bold text-[#31372B] font-mono tabular-nums">
                        LKR {(ride.actualFare || ride.estimatedFare || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#31372B]">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <span className="text-[11px] text-[#5C6355] block font-medium">Pickup</span>
                        <p className="font-semibold text-xs leading-snug">{ride.pickupAddress}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#F95C4B] shrink-0 mt-0.5" />
                      <div>
                        <span className="text-[11px] text-[#5C6355] block font-medium">Destination</span>
                        <p className="font-semibold text-xs leading-snug">{ride.dropoffAddress}</p>
                      </div>
                    </div>
                  </div>

                  <div className="px-3 py-2 rounded-xl bg-[#FAF7EE]/40 flex flex-wrap items-center justify-between text-[#5C6355] text-[11px]">
                    <span className="tabular-nums">
                      Est. Distance: {ride.estimatedDistanceKm} km · ~{ride.estimatedDurationMins} mins · Paid via {ride.paymentMethod}
                    </span>
                    {ride.cancellationReason && (
                      <span className="text-red-600 font-semibold">
                        Cancelled: {ride.cancellationReason}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: SERVICE REQUESTS & QUOTATIONS */}
      {activeTab === 'service_requests' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 findora-glass p-4 rounded-2xl">
            <div>
              <h3 className="font-editorial font-semibold text-base text-[#31372B]">Service Enquiries, Follow-ups &amp; Quotations</h3>
              <p className="text-xs text-[#5C6355]">
                Review itemized quotations, reply to provider questions, and accept or decline quotes before work begins.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadCustomerServiceRequests()}
              className="min-h-[40px] px-3.5 py-2 glass-btn-secondary rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#F95C4B]" />
              <span>Refresh</span>
            </button>
          </div>

          {isLoadingRequests ? (
            <div className="p-8 text-center findora-glass rounded-2xl">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#F95C4B]" />
              <p className="text-xs text-[#5C6355] mt-2">Loading service requests &amp; quotations...</p>
            </div>
          ) : requestsError ? (
            <div className="p-8 text-center glass-card bg-red-500/8 rounded-2xl space-y-2.5 shadow-[0_10px_28px_-12px_rgba(220,38,38,0.2)]">
              <p className="text-xs font-semibold text-red-700">{requestsError}</p>
              <button
                type="button"
                onClick={() => void loadCustomerServiceRequests()}
                className="min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl text-xs font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : serviceRequests.length === 0 ? (
            <div className="p-10 text-center findora-glass rounded-2xl space-y-3">
              <Hammer className="w-9 h-9 text-[#5C6355] mx-auto opacity-45" />
              <h4 className="font-editorial font-semibold text-base text-[#31372B]">No service requests or quotes yet</h4>
              <p className="text-xs text-[#5C6355] max-w-sm mx-auto">
                Request carpentry work, cabinetry, or local specialist quotes from any service page to track follow-up questions and itemized pricing here.
              </p>
              <button
                type="button"
                onClick={() => setActiveView('catalog')}
                className="min-h-[42px] px-5 py-2.5 findora-btn-coral rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Browse Local Services
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {serviceRequests.map((reqItem) => (
                <div
                  key={reqItem.id}
                  className="p-5 glass-card rounded-2xl space-y-4 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
                    <div>
                      <div className="font-editorial font-semibold text-base text-[#31372B]">
                        {reqItem.serviceTitle || 'Custom Service Request'}
                      </div>
                      <div className="text-[11px] text-[#5C6355] flex flex-wrap items-center gap-x-2">
                        <span>{reqItem.providerName || 'Service Specialist'}</span>
                        <span>·</span>
                        <span>{new Date(reqItem.createdAt).toLocaleDateString()}</span>
                        {reqItem.packageTitle && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-[#C93B2B]">Package: {reqItem.packageTitle}</span>
                          </>
                        )}
                        {reqItem.providerType === 'beauty_parlour' && reqItem.serviceMode && (
                          <>
                            <span>·</span>
                            <span className="capitalize">{reqItem.serviceMode.replace(/_/g, ' ')}</span>
                          </>
                        )}
                        {reqItem.staffMemberName && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-[#31372B]">Stylist: {reqItem.staffMemberName}</span>
                          </>
                        )}
                        {(reqItem.scheduledDate || reqItem.scheduledTime) && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              Appt:{' '}
                              {[
                                reqItem.scheduledDate ? reqItem.scheduledDate.slice(0, 10) : null,
                                reqItem.scheduledTime || null
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </>
                        )}
                        {reqItem.eventDate && (
                          <>
                            <span>·</span>
                            <span>Event: {reqItem.eventDate.slice(0, 10)}</span>
                          </>
                        )}
                        {reqItem.siteVisitDate && (
                          <>
                            <span>·</span>
                            <span>Site Visit: {reqItem.siteVisitDate.slice(0, 10)}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="text-[#C93B2B] font-semibold capitalize text-xs self-start sm:self-auto">
                      {reqItem.workflowStatus.replace(/_/g, ' ')}
                    </span>
                  </div>

                  {reqItem.architectProposal && (
                    <div className="p-4 glass-surface rounded-xl space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-[#31372B]">
                              {reqItem.architectProposal.proposalNumber}
                            </span>
                            <span className="text-[#31372B]/25">·</span>
                            <span
                              className={`text-[11px] font-bold ${
                                reqItem.architectProposal.isBindingContract
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {reqItem.architectProposal.isBindingContract
                                ? 'Accepted Scope Agreement'
                                : 'Non-Binding Fee Estimate & Proposal'}
                            </span>
                          </div>
                          <div className="font-bold text-[#31372B] mt-1">{reqItem.architectProposal.title}</div>
                          {reqItem.architectProposal.estimatedTimeline && (
                            <div className="text-[11px] text-[#5C6355] mt-0.5">
                              Estimated Timeline: {reqItem.architectProposal.estimatedTimeline}
                            </div>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] text-[#5C6355] font-medium">Estimated Fee</div>
                          <div className="text-base font-bold font-mono tabular-nums text-[#C93B2B]">
                            {reqItem.architectProposal.currency}{' '}
                            {reqItem.architectProposal.feeEstimate.toLocaleString(undefined, {
                              minimumFractionDigits: 2
                            })}
                          </div>
                          <div className="text-[11px] font-semibold capitalize text-[#31372B]">
                            Status: {reqItem.architectProposal.status}
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-[#31372B] whitespace-pre-line">
                        {reqItem.architectProposal.scopeOfWork}
                      </div>

                      {reqItem.architectProposal.deliverables?.length > 0 && (
                        <div className="pt-2">
                          <div className="text-[11px] font-semibold text-[#5C6355] mb-1">Deliverables</div>
                          <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#31372B]">
                            {reqItem.architectProposal.deliverables.map((d, i) => (
                              <li key={i}>{d}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {reqItem.architectProposal.feeBreakdown?.length > 0 && (
                        <div className="space-y-1.5 pt-2">
                          {reqItem.architectProposal.feeBreakdown.map((fb) => (
                            <div key={fb.id} className="px-2.5 py-2 rounded-xl bg-[#FAF7EE]/45 flex items-center justify-between gap-2 text-[11px]">
                              <div className="min-w-0">
                                <span className="font-semibold text-[#31372B]">{fb.phase}</span>
                                {fb.description && <span className="text-[#5C6355]"> · {fb.description}</span>}
                              </div>
                              <span className="font-mono font-bold tabular-nums shrink-0">
                                {reqItem.architectProposal!.currency}{' '}
                                {fb.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {reqItem.architectProposal.termsAndConditions && (
                        <p className="text-[11px] text-[#5C6355] pt-2">
                          {reqItem.architectProposal.termsAndConditions}
                        </p>
                      )}

                      {(reqItem.architectProposal.status === 'sent' ||
                        reqItem.architectProposal.status === 'revised') && (
                        <div className="pt-2 space-y-2.5">
                          <input
                            type="text"
                            value={quoteNotes[reqItem.architectProposal.id] || ''}
                            onChange={(e) =>
                              setQuoteNotes((prev) => ({
                                ...prev,
                                [reqItem.architectProposal!.id]: e.target.value
                              }))
                            }
                            placeholder="Optional note or revision request for the architect..."
                            className="w-full min-h-[40px] px-3 py-1.5 glass-input text-xs"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busyQuoteId === reqItem.architectProposal.id}
                              onClick={() =>
                                void handleCustomerProposalDecision(reqItem.architectProposal!.id, 'accept')
                              }
                              className="min-h-[40px] px-4 py-1.5 findora-btn-coral rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Accept Proposal</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyQuoteId === reqItem.architectProposal.id}
                              onClick={() =>
                                void handleCustomerProposalDecision(reqItem.architectProposal!.id, 'decline')
                              }
                              className="min-h-[40px] px-4 py-1.5 bg-red-500/12 hover:bg-red-500/20 text-red-700 rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Decline Proposal</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {reqItem.consultations && reqItem.consultations.length > 0 && (
                    <div className="p-3.5 glass-surface rounded-xl space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[#31372B] text-xs">
                        <CalendarClock className="w-3.5 h-3.5 text-[#F95C4B]" />
                        <span className="tabular-nums">Scheduled Consultations ({reqItem.consultations.length})</span>
                      </div>
                      <div className="space-y-1.5">
                        {reqItem.consultations.map((c) => (
                          <div
                            key={c.id}
                            className="px-2.5 py-2 rounded-xl bg-[#FAF7EE]/45 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          >
                            <div>
                              <span className="font-mono font-bold text-[#31372B] tabular-nums">
                                {c.scheduledDate} · {c.scheduledTime}
                              </span>
                              <span className="text-[#5C6355] capitalize">
                                {' '}
                                · {c.consultationMode.replace('_', ' ')}
                              </span>
                              {c.locationOrLink && (
                                <span className="text-[#5C6355]"> · {c.locationOrLink}</span>
                              )}
                            </div>
                            <span className="capitalize font-bold text-[#C93B2B]">{c.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {reqItem.milestones && reqItem.milestones.length > 0 && (
                    <div className="p-3.5 glass-surface rounded-xl space-y-2">
                      <div className="font-semibold text-[#31372B] text-xs tabular-nums">
                        Design Project Milestones ({reqItem.milestones.length})
                      </div>
                      <div className="space-y-1.5">
                        {reqItem.milestones.map((ms) => (
                          <div
                            key={ms.id}
                            className="px-2.5 py-2 rounded-xl bg-[#FAF7EE]/45 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          >
                            <div>
                              <span className="font-semibold text-[#31372B]">{ms.title}</span>
                              {ms.dueDate && (
                                <span className="text-[#5C6355] font-mono tabular-nums"> · Due {ms.dueDate.slice(0, 10)}</span>
                              )}
                            </div>
                            <span className="capitalize font-semibold text-[#C93B2B]">
                              {ms.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {reqItem.sharedDocuments && reqItem.sharedDocuments.length > 0 && (
                    <div className="p-3.5 glass-surface rounded-xl space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[#31372B] text-xs">
                        <FileText className="w-3.5 h-3.5 text-[#F95C4B]" />
                        <span className="tabular-nums">Shared Project Files ({reqItem.sharedDocuments.length})</span>
                      </div>
                      <div className="space-y-1.5">
                        {reqItem.sharedDocuments.map((doc) => (
                          <div
                            key={doc.id}
                            className="px-2.5 py-2 rounded-xl bg-[#FAF7EE]/45 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#31372B] truncate">{doc.title}</div>
                              <div className="text-[#5C6355]">
                                {doc.documentType.replace(/_/g, ' ')} · {doc.versionLabel || 'v1.0'}
                              </div>
                            </div>
                            <a
                              href={doc.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 glass-btn-secondary rounded-lg font-semibold inline-flex items-center gap-1 shrink-0"
                            >
                              <ExternalLink className="w-3 h-3 text-[#F95C4B]" />
                              <span>Open</span>
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {reqItem.beautyBridalWorkflow && (
                    <div className="p-3.5 glass-surface rounded-xl space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-semibold text-[#31372B] text-xs">
                          <Sparkles className="w-3.5 h-3.5 text-[#F95C4B]" />
                          <span>Bridal Preparation &amp; Trial Schedule</span>
                        </div>
                        <span className="text-[11px] font-bold capitalize text-[#C93B2B]">
                          {reqItem.beautyBridalWorkflow.workflowStatus.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px] pt-1">
                        <div>
                          <div className="text-[11px] text-[#5C6355] font-medium">Consultation</div>
                          <div className="font-semibold text-[#31372B] capitalize mt-0.5">
                            {reqItem.beautyBridalWorkflow.consultationStatus.replace(/_/g, ' ')}
                            {reqItem.beautyBridalWorkflow.consultationDate
                              ? ` · ${reqItem.beautyBridalWorkflow.consultationDate.slice(0, 10)}`
                              : ''}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[#5C6355] font-medium">Trial Session</div>
                          <div className="font-semibold text-[#31372B] capitalize mt-0.5">
                            {reqItem.beautyBridalWorkflow.trialStatus.replace(/_/g, ' ')}
                            {reqItem.beautyBridalWorkflow.trialDate
                              ? ` · ${reqItem.beautyBridalWorkflow.trialDate.slice(0, 10)}`
                              : ''}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[#5C6355] font-medium">Event / Venue</div>
                          <div className="font-semibold text-[#31372B] mt-0.5 truncate">
                            {reqItem.beautyBridalWorkflow.eventDate
                              ? reqItem.beautyBridalWorkflow.eventDate.slice(0, 10)
                              : 'Date TBD'}
                            {reqItem.beautyBridalWorkflow.eventVenue
                              ? ` · ${reqItem.beautyBridalWorkflow.eventVenue}`
                              : ''}
                          </div>
                        </div>
                      </div>
                      {reqItem.beautyBridalWorkflow.milestones && reqItem.beautyBridalWorkflow.milestones.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {reqItem.beautyBridalWorkflow.milestones.map((ms) => (
                            <div
                              key={ms.id}
                              className="px-2.5 py-1.5 rounded-xl bg-[#FAF7EE]/45 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="font-medium text-[#31372B]">{ms.title}</span>
                              <span className="capitalize font-semibold text-[#C93B2B]">
                                {ms.status.replace(/_/g, ' ')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {reqItem.beautyClientPreferences?.privacyConsentGiven && (
                    <div className="p-3 glass-surface rounded-xl space-y-1.5 text-[11px]">
                      <div className="flex items-center gap-1.5 font-semibold text-[#31372B]">
                        <Lock className="w-3.5 h-3.5 text-[#F95C4B]" />
                        <span>Consented Private Care &amp; Style Notes</span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[#5C6355]">
                        {reqItem.beautyClientPreferences.skinType && (
                          <span>Skin: <strong className="text-[#31372B]">{reqItem.beautyClientPreferences.skinType}</strong></span>
                        )}
                        {reqItem.beautyClientPreferences.allergiesOrSensitivities && (
                          <span>Allergies: <strong className="text-[#31372B]">{reqItem.beautyClientPreferences.allergiesOrSensitivities}</strong></span>
                        )}
                        {reqItem.beautyClientPreferences.styleOrShadePreferences && (
                          <span>Shade / Style: <strong className="text-[#31372B]">{reqItem.beautyClientPreferences.styleOrShadePreferences}</strong></span>
                        )}
                      </div>
                    </div>
                  )}

                  {reqItem.quote && (
                    <div className="p-4 glass-surface rounded-xl space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-[#31372B]">{reqItem.quote.quoteNumber}</span>
                            <span className="text-[#31372B]/25">·</span>
                            <span
                              className={`text-[11px] font-bold ${
                                reqItem.quote.isFinalPrice
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {reqItem.quote.isFinalPrice
                                ? 'Provider-Confirmed Final Price'
                                : 'Preliminary Estimate (Subject to Inspection)'}
                            </span>
                          </div>
                          <div className="font-bold text-[#31372B] mt-1">{reqItem.quote.title}</div>
                          {reqItem.quote.materialsSummary && (
                            <div className="text-[11px] text-[#5C6355] mt-0.5">
                              Scope / Materials: {reqItem.quote.materialsSummary}
                            </div>
                          )}
                          {reqItem.quote.validUntil && (
                            <div className="text-[11px] text-[#5C6355] font-mono mt-0.5 tabular-nums">
                              Valid until: {reqItem.quote.validUntil.slice(0, 10)}
                            </div>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] text-[#5C6355] font-medium">Quoted Total</div>
                          <div className="text-base font-bold font-mono tabular-nums text-[#C93B2B]">
                            {reqItem.quote.currency} {reqItem.quote.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                          <div className="text-[11px] font-semibold capitalize text-[#31372B]">
                            Status: {reqItem.quote.status}
                          </div>
                        </div>
                      </div>

                      {reqItem.quote.lineItems && reqItem.quote.lineItems.length > 0 && (
                        <div className="space-y-1.5 pt-2">
                          {reqItem.quote.lineItems.map((li) => (
                            <div key={li.id} className="px-2.5 py-2 rounded-xl bg-[#FAF7EE]/45 flex items-center justify-between gap-2 text-[11px]">
                              <div className="min-w-0">
                                <span className="font-semibold text-[#31372B]">{li.description}</span>
                                <span className="text-[#5C6355]">
                                  {' '}
                                  · {li.quantity} {li.unit || 'unit'} ({li.category})
                                </span>
                              </div>
                              <span className="font-mono font-bold tabular-nums shrink-0">
                                {reqItem.quote!.currency} {li.lineTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {reqItem.quote.status === 'expired' && (
                        <div className="p-2.5 bg-red-500/10 backdrop-blur-md rounded-xl text-[11px] text-red-700">
                          This quotation has expired. Send a message below to request an updated quote from the provider.
                        </div>
                      )}

                      {(reqItem.quote.status === 'sent' || reqItem.quote.status === 'revised') && (
                        <div className="pt-2 space-y-2.5">
                          <input
                            type="text"
                            value={quoteNotes[reqItem.quote.id] || ''}
                            onChange={(e) =>
                              setQuoteNotes((prev) => ({ ...prev, [reqItem.quote!.id]: e.target.value }))
                            }
                            placeholder="Optional note or scheduling comment for the provider..."
                            className="w-full min-h-[40px] px-3 py-1.5 glass-input text-xs"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busyQuoteId === reqItem.quote.id}
                              onClick={() => void handleCustomerQuoteDecision(reqItem.quote!.id, 'accept')}
                              className="min-h-[40px] px-4 py-1.5 findora-btn-coral rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Accept Quotation</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyQuoteId === reqItem.quote.id}
                              onClick={() => void handleCustomerQuoteDecision(reqItem.quote!.id, 'decline')}
                              className="min-h-[40px] px-4 py-1.5 bg-red-500/12 hover:bg-red-500/20 text-red-700 rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Decline Quote</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Follow-up Messages */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-1.5 font-semibold text-[#31372B]">
                      <MessageSquare className="w-3.5 h-3.5 text-[#F95C4B]" />
                      <span className="tabular-nums">Messages ({reqItem.messages?.length || 0})</span>
                    </div>
                    {reqItem.messages && reqItem.messages.length > 0 && (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto">
                        {reqItem.messages.map((m) => (
                          <div
                            key={m.id}
                            className={`p-2.5 rounded-xl text-[11px] ${
                              m.senderRole === 'customer'
                                ? 'bg-[#E8DEC8]/50 ml-4'
                                : 'glass-surface mr-4'
                            }`}
                          >
                            <div className="font-bold text-[#31372B] mb-0.5">{m.senderName}</div>
                            <div className="text-[#31372B]">{m.message}</div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={replyDrafts[reqItem.id] || ''}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [reqItem.id]: e.target.value }))}
                        placeholder="Reply with project details, questions, or visit availability..."
                        className="flex-1 min-h-[40px] px-3 py-1.5 glass-input text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyMessageBookingId === reqItem.id || !(replyDrafts[reqItem.id] || '').trim()}
                        onClick={() => void handleSendCustomerReply(reqItem.id)}
                        className="min-h-[40px] px-4 py-1.5 findora-btn-obsidian rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
