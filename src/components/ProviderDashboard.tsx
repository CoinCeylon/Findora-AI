import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { 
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
  CheckCircle2, 
  Clock, 
  MapPin, 
  Phone, 
  Mail, 
  Plus, 
  Edit, 
  Trash2, 
  Check, 
  X, 
  Upload, 
  AlertCircle, 
  DollarSign, 
  Calendar, 
  FileText, 
  Navigation, 
  ExternalLink,
  ShieldCheck,
  User,
  ArrowRight,
  Loader2,
  RefreshCw,
  Search,
  Eye,
  DraftingCompass,
  HardHat,
  Users,
  GraduationCap,
  BookOpen,
  Laptop,
  Store,
  Car,
  Image as ImageIcon
} from 'lucide-react';
import { ServiceProvider, ServiceListing, ServiceBooking } from '../types';
import { GoogleMapPinPicker } from './RealGoogleMapPinPicker';
import { MarketplaceService } from '../services/marketplaceService';
import { ImageKitService } from '../services/imageKitService';
import { ServiceImageUpload } from './ServiceImageUpload';
import { SectionLoadError } from './SectionLoadError';
import { getAccountTypeDisplayLabel } from '../data/accountTypes';
import {
  FRIENDLY_LISTINGS_ERROR,
  PortalSectionErrors,
  sanitizeSectionErrors,
  sanitizeUserErrorMessage
} from '../utils/safeErrorMessages';

const getCategoryIcon = (type?: string) => {
  switch (type) {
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
    case 'tutor':
    case 'education': return GraduationCap;
    case 'institute': return BookOpen;
    case 'tech': return Laptop;
    case 'retail':
    case 'store': return Store;
    case 'driver': return Car;
    default: return Briefcase;
  }
};

export const ProviderDashboard: React.FC = () => {
  const { 
    currentUser, 
    signOut, 
    setActiveView,
    fetchMyProviderProfile,
    saveProviderProfile,
    fetchProviderBookings,
    updateBookingStatus,
    createServiceListing,
    updateServiceListing,
    deleteServiceListing
  } = useApp();
  const { toast, confirmAction } = useFeedback();

  const [provider, setProvider] = useState<ServiceProvider | null>(null);
  const [listings, setListings] = useState<ServiceListing[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'tasks' | 'services' | 'profile'>('tasks');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'in_progress' | 'completed'>('all');
  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [isTogglingOnline, setIsTogglingOnline] = useState<boolean>(false);
  const [togglingListingId, setTogglingListingId] = useState<string | null>(null);

  // Notice & error states
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<PortalSectionErrors>({});

  // New / Edit Listing Modal
  const [isListingModalOpen, setIsListingModalOpen] = useState(false);
  const [editingListingId, setEditingListingId] = useState<string | null>(null);
  const [listingFormTitle, setListingFormTitle] = useState('');
  const [listingFormDescription, setListingFormDescription] = useState('');
  const [listingFormPrice, setListingFormPrice] = useState<number>(0);
  const [listingFormPricingType, setListingFormPricingType] = useState<'fixed' | 'hourly' | 'range' | 'quote'>('fixed');
  const [listingFormUnit, setListingFormUnit] = useState('');
  const [listingFormImageUrl, setListingFormImageUrl] = useState('');
  const [listingFormImageFileId, setListingFormImageFileId] = useState<string | null>(null);
  const [listingFormImageFilePath, setListingFormImageFilePath] = useState<string | null>(null);
  const [sessionUploadedImageFileId, setSessionUploadedImageFileId] = useState<string | null>(null);
  const [pendingRemovedImageFileId, setPendingRemovedImageFileId] = useState<string | null>(null);
  const [isUploadingListingImage, setIsUploadingListingImage] = useState(false);
  const [isSavingListing, setIsSavingListing] = useState(false);
  const [brokenListingImages, setBrokenListingImages] = useState<Record<string, boolean>>({});

  // Task Completion / Proof of Delivery Modal
  const [selectedBookingForAction, setSelectedBookingForAction] = useState<any | null>(null);
  const [proofNote, setProofNote] = useState('');
  const [providerResponseNote, setProviderResponseNote] = useState('');
  const [isActionBusy, setIsActionBusy] = useState(false);

  // Profile Edit State
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileHours, setProfileHours] = useState('');
  const [profileRadius, setProfileRadius] = useState<number>(15);
  const [profileDescription, setProfileDescription] = useState('');
  const [domainDetails, setDomainDetails] = useState<Record<string, any>>({});
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const [profileLat, setProfileLat] = useState<number | null>(null);
  const [profileLng, setProfileLng] = useState<number | null>(null);
  const [profileAddress, setProfileAddress] = useState('');

  const loadDashboardData = async () => {
    setIsRefreshing(true);
    setFeedbackError(null);
    setSectionErrors({});
    try {
      const res = await fetchMyProviderProfile();
      if (res.success && res.provider) {
        const nextSectionErrors = sanitizeSectionErrors(res.sectionErrors) || {};
        setProvider(res.provider);
        setListings(res.listings || []);
        setBookings(res.bookings || []);
        setIsOnline(Boolean(res.provider.isOnline ?? res.provider.is_online));

        setProfileName(res.provider.name || res.provider.business_name || '');
        setProfilePhone(res.provider.contactPhone || res.provider.phone || '');
        setProfileHours(res.provider.operatingHours || '');
        setProfileRadius(res.provider.serviceRadiusKm || 15);
        setProfileDescription(res.provider.description || '');
        setProfileLat(res.provider.latitude ?? null);
        setProfileLng(res.provider.longitude ?? null);
        setProfileAddress(res.provider.formattedAddress || res.provider.address || '');
        const rawDetails = res.provider.categoryDetails || res.provider.category_details || {};
        setDomainDetails(typeof rawDetails === 'object' && rawDetails ? rawDetails : {});

        // Fetch bookings when provider profile is confirmed
        try {
          const bks = await fetchProviderBookings({ providerId: res.provider.id || currentUser?.providerId });
          if (Array.isArray(bks)) {
            setBookings(bks);
          }
        } catch {
          if (!nextSectionErrors.tasks && (!res.bookings || res.bookings.length === 0)) {
            nextSectionErrors.tasks = FRIENDLY_LISTINGS_ERROR;
          }
        }
        setSectionErrors(nextSectionErrors);
      } else {
        setFeedbackError(sanitizeUserErrorMessage(res.error, FRIENDLY_LISTINGS_ERROR));
      }
    } catch (e: any) {
      setFeedbackError(sanitizeUserErrorMessage(e?.message, FRIENDLY_LISTINGS_ERROR));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const pType = (provider?.providerType || provider?.provider_type || currentUser?.providerType || 'other').toLowerCase();
  const isDriverAccount = Boolean(
    currentUser?.isDriver ||
    currentUser?.accountType === 'driver' ||
    pType === 'driver'
  );

  useEffect(() => {
    if (isDriverAccount) {
      setIsLoading(false);
      return;
    }
    void loadDashboardData();
  }, [currentUser?.id, isDriverAccount]);

  const CategoryIcon = getCategoryIcon(pType);

  const getProfessionSubtitle = () => {
    switch (pType) {
      case 'delivery': return 'Manage courier dispatch requests, fleet coverage radius, and delivery rate cards.';
      case 'mechanic': return 'Manage roadside diagnostics, repair job tickets, and workshop service rates.';
      case 'guide': return 'Manage tour itinerary bookings, passenger schedules, and excursion packages.';
      case 'ayurvedic': return 'Manage wellness consultation appointments and herbal remedy offerings.';
      case 'pharmacy': return 'Manage prescription fulfillment requests and pharmacy product offerings.';
      case 'hospitality': return 'Manage dining/stay reservations, guest inquiries, and hospitality packages.';
      case 'carpenter':
      case 'architect':
      case 'engineer':
      case 'labour': return 'Manage project site inquiries, estimates, and trade service rate cards.';
      case 'beauty_parlour':
      case 'salon': return 'Manage client salon appointments, treatment bookings, and service packages.';
      case 'tech': return 'Manage technical support tickets, diagnostics, and IT service offerings.';
      default: return 'Manage client inquiries, service rate cards, and verified station coordinates.';
    }
  };

  // Tab configurations tailored by role
  const getTasksTabLabel = () => {
    switch (pType) {
      case 'delivery': return 'Delivery Tasks & Dispatch';
      case 'mechanic': return 'Vehicle Job Requests & Diagnostics';
      case 'guide': return 'Tour Bookings & Passengers';
      case 'ayurvedic': return 'Consultation Appointments';
      case 'pharmacy': return 'Prescription & Medicine Orders';
      case 'hospitality': return 'Table & Dining Reservations';
      case 'beauty_parlour':
      case 'salon': return 'Client Appointments';
      case 'carpenter':
      case 'architect':
      case 'engineer':
      case 'labour': return 'Project & Trade Inquiries';
      default: return 'Client Inquiries & Job Requests';
    }
  };

  const getServicesTabLabel = () => {
    switch (pType) {
      case 'delivery': return 'Fleet Coverage & Rates';
      case 'mechanic': return 'Repair Menu & Rate Card';
      case 'guide': return 'Tours & Excursion Packages';
      case 'ayurvedic': return 'Herbal Wellness Remedies';
      case 'pharmacy': return 'Pharmacy Catalog & Stock';
      case 'hospitality': return 'Menu & Venue Services';
      case 'beauty_parlour':
      case 'salon': return 'Treatments & Service Menu';
      case 'carpenter':
      case 'architect':
      case 'engineer':
      case 'labour': return 'Trade Services & Estimates';
      default: return 'Services & Rate Card';
    }
  };


  const handleToggleDeliveryOnline = async () => {
    setIsTogglingOnline(true);
    setFeedbackError(null);
    try {
      const next = !isOnline;
      const res = await MarketplaceService.toggleDeliveryOnline(next);
      if (res.success) {
        const confirmed = res.isOnline ?? next;
        setIsOnline(confirmed);
        setProvider(prev => (prev ? { ...prev, isOnline: confirmed } : prev));
        setFeedbackNotice(
          confirmed
            ? 'Courier station is now ONLINE and ready to receive local delivery requests.'
            : 'Courier station switched to OFFLINE mode.'
        );
      } else {
        setFeedbackError(res.error || 'Could not update dispatch availability.');
      }
    } catch (e: any) {
      setFeedbackError(e?.message || 'Could not update dispatch availability.');
    } finally {
      setIsTogglingOnline(false);
    }
  };

  // Update status of booking
  const handleUpdateStatus = async (bookingId: string, nextStatus: string, proof?: string) => {
    setIsActionBusy(true);
    setFeedbackError(null);
    try {
      const noteValue = providerResponseNote.trim() || proofNote.trim() || undefined;
      const res = await updateBookingStatus(bookingId, nextStatus, {
        proofOfDelivery: proof || proofNote.trim() || undefined,
        notes: noteValue
      });
      if (res.success) {
        setBookings(prev =>
          prev.map(b =>
            b.id === bookingId
              ? {
                  ...b,
                  status: nextStatus,
                  proof_of_delivery: proof || proofNote || b.proof_of_delivery,
                  provider_notes: noteValue || b.provider_notes
                }
              : b
          )
        );
        setFeedbackNotice(`Task #${bookingId.slice(-6)} marked as ${nextStatus.replace('_', ' ')}.`);
        setSelectedBookingForAction(null);
        setProofNote('');
        setProviderResponseNote('');
      } else {
        setFeedbackError(res.error || 'Failed to update task status.');
      }
    } catch (e: any) {
      setFeedbackError(e.message || 'Failed to update task status.');
    } finally {
      setIsActionBusy(false);
    }
  };

  const effectiveProviderId =
    provider?.id || currentUser?.providerId || (currentUser?.id ? `sp_${currentUser.id}` : '');

  const handleOpenNewListing = () => {
    setEditingListingId(null);
    setListingFormTitle('');
    setListingFormDescription('');
    setListingFormPrice(0);
    setListingFormPricingType('fixed');
    setListingFormUnit('');
    setListingFormImageUrl('');
    setListingFormImageFileId(null);
    setListingFormImageFilePath(null);
    setSessionUploadedImageFileId(null);
    setPendingRemovedImageFileId(null);
    setIsUploadingListingImage(false);
    setFeedbackError(null);
    setIsListingModalOpen(true);
  };

  const handleOpenEditListing = (item: ServiceListing) => {
    const rawPricing = String(item.pricing_type || item.priceType || 'fixed');
    const normalizedPricing: 'fixed' | 'hourly' | 'range' | 'quote' =
      rawPricing === 'hourly' || rawPricing === 'range' || rawPricing === 'quote'
        ? rawPricing
        : 'fixed';
    const existingUrl =
      item.imageUrl ||
      item.image_url ||
      (Array.isArray(item.image_urls) ? item.image_urls[0] : '') ||
      '';
    const existingFileId = item.imagekitFileId || item.imagekit_file_id || null;
    const existingFilePath = item.imagekitFilePath || item.imagekit_file_path || null;

    setEditingListingId(item.id);
    setListingFormTitle(item.title || '');
    setListingFormDescription(item.description || '');
    setListingFormPrice(Number(item.price ?? item.basePrice ?? 0));
    setListingFormPricingType(normalizedPricing);
    setListingFormUnit(item.unit || (rawPricing === 'per_km' ? 'km' : ''));
    setListingFormImageUrl(existingUrl);
    setListingFormImageFileId(existingFileId);
    setListingFormImageFilePath(existingFilePath);
    setSessionUploadedImageFileId(null);
    setPendingRemovedImageFileId(null);
    setIsUploadingListingImage(false);
    setFeedbackError(null);
    setIsListingModalOpen(true);
  };

  const handleCloseListingModal = () => {
    if (isSavingListing || isUploadingListingImage) return;
    if (sessionUploadedImageFileId && effectiveProviderId) {
      void ImageKitService.deleteImage(sessionUploadedImageFileId, {
        providerId: effectiveProviderId
      }).catch((err) => {
        console.warn('Unsaved listing ImageKit cleanup warning:', err);
      });
    }
    setIsListingModalOpen(false);
    setEditingListingId(null);
    setListingFormImageUrl('');
    setListingFormImageFileId(null);
    setListingFormImageFilePath(null);
    setSessionUploadedImageFileId(null);
    setPendingRemovedImageFileId(null);
  };

  const handleToggleListingAvailability = async (item: ServiceListing) => {
    const nextAvailable = item.is_available === false;
    setTogglingListingId(item.id);
    setFeedbackError(null);
    try {
      const res = await updateServiceListing(item.id, { is_available: nextAvailable });
      if (res.success) {
        setListings(prev =>
          prev.map(l => (l.id === item.id ? { ...l, is_available: nextAvailable } : l))
        );
        setFeedbackNotice(
          nextAvailable
            ? `"${item.title}" is now active and visible in Findora discovery.`
            : `"${item.title}" has been paused from public discovery.`
        );
      } else {
        setFeedbackError(res.error || 'Could not update listing visibility.');
      }
    } catch (e: any) {
      setFeedbackError(e?.message || 'Error updating listing availability.');
    } finally {
      setTogglingListingId(null);
    }
  };

  // Save new or edited service listing with safe ImageKit rollback / deferred cleanup
  const handleSaveListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingListingImage) {
      setFeedbackError('Please wait for the image upload to finish before saving.');
      return;
    }
    if (!listingFormTitle.trim()) {
      setFeedbackError('Please enter a service or item title.');
      return;
    }

    setIsSavingListing(true);
    setFeedbackError(null);

    const trimmedUrl = listingFormImageUrl.trim();
    const sessionFileToRollbackOnFailure = sessionUploadedImageFileId;
    const oldFileToDeleteOnSuccess = pendingRemovedImageFileId;

    const rollbackUnsavedImage = async (): Promise<boolean> => {
      if (!sessionFileToRollbackOnFailure || !effectiveProviderId) return false;
      try {
        await ImageKitService.deleteImage(sessionFileToRollbackOnFailure, {
          providerId: effectiveProviderId
        });
        setSessionUploadedImageFileId(null);
        setListingFormImageUrl('');
        setListingFormImageFileId(null);
        setListingFormImageFilePath(null);
        return true;
      } catch (cleanupErr) {
        console.warn('Service offering ImageKit rollback failed:', cleanupErr);
        return false;
      }
    };

    try {
      if (editingListingId) {
        const res = await updateServiceListing(editingListingId, {
          title: listingFormTitle.trim(),
          description: listingFormDescription.trim(),
          price: Number(listingFormPrice),
          pricing_type: listingFormPricingType,
          unit: listingFormUnit.trim() || undefined,
          image_url: (trimmedUrl || null) as any,
          image_urls: trimmedUrl ? [trimmedUrl] : [],
          imagekit_file_id: trimmedUrl ? (listingFormImageFileId || null) : null,
          imagekit_file_path: trimmedUrl ? (listingFormImageFilePath || null) : null
        });
        if (res.success && res.listing) {
          if (
            oldFileToDeleteOnSuccess &&
            oldFileToDeleteOnSuccess !== listingFormImageFileId &&
            effectiveProviderId
          ) {
            void ImageKitService.deleteImage(oldFileToDeleteOnSuccess, {
              providerId: effectiveProviderId
            }).catch((err) => {
              console.warn('Deferred old listing image cleanup warning:', err);
            });
          }

          setBrokenListingImages(prev => {
            const copy = { ...prev };
            delete copy[editingListingId];
            return copy;
          });
          setListings(prev => prev.map(l => (l.id === editingListingId ? { ...l, ...res.listing! } : l)));
          setSessionUploadedImageFileId(null);
          setPendingRemovedImageFileId(null);
          setIsListingModalOpen(false);
          setEditingListingId(null);
          const msg = 'Service listing updated.';
          setFeedbackNotice(msg);
          toast.success(msg, { title: 'Listing Updated', dedupeKey: 'provider-listing-updated' });
        } else {
          const rolledBack = await rollbackUnsavedImage();
          const errMsg = `${res.error || 'Could not update listing.'}${rolledBack ? ' Newly uploaded image was rolled back.' : ''}`;
          setFeedbackError(errMsg);
          toast.error(errMsg, { title: 'Update Failed' });
        }
      } else {
        const res = await createServiceListing({
          provider_id: effectiveProviderId,
          title: listingFormTitle.trim(),
          description: listingFormDescription.trim(),
          category: pType as any,
          price: Number(listingFormPrice),
          pricing_type: listingFormPricingType,
          unit: listingFormUnit.trim() || undefined,
          image_url: trimmedUrl || undefined,
          image_urls: trimmedUrl ? [trimmedUrl] : [],
          imagekit_file_id: trimmedUrl ? (listingFormImageFileId || null) : null,
          imagekit_file_path: trimmedUrl ? (listingFormImageFilePath || null) : null,
          is_available: true
        });
        if (res.success && res.listing) {
          setListings(prev => [res.listing!, ...prev]);
          setSessionUploadedImageFileId(null);
          setPendingRemovedImageFileId(null);
          setIsListingModalOpen(false);
          setListingFormTitle('');
          setListingFormDescription('');
          setListingFormPrice(0);
          setListingFormUnit('');
          setListingFormImageUrl('');
          setListingFormImageFileId(null);
          setListingFormImageFilePath(null);
          const msg = 'Service listing added to public discovery!';
          setFeedbackNotice(msg);
          toast.success(msg, { title: 'Listing Published', dedupeKey: 'provider-listing-added' });
        } else {
          const rolledBack = await rollbackUnsavedImage();
          const errMsg = `${res.error || 'Could not save listing.'}${rolledBack ? ' Newly uploaded image was rolled back.' : ''}`;
          setFeedbackError(errMsg);
          toast.error(errMsg, { title: 'Could Not Save Listing' });
        }
      }
    } catch (e: any) {
      const rolledBack = await rollbackUnsavedImage();
      const errMsg = `${e.message || 'Error saving listing.'}${rolledBack ? ' Newly uploaded image was rolled back.' : ''}`;
      setFeedbackError(errMsg);
      toast.error(errMsg, { title: 'Could Not Save Listing' });
    } finally {
      setIsSavingListing(false);
    }
  };

  // Delete service listing via accessible in-app confirmation modal
  const handleDeleteListing = (item: ServiceListing) => {
    void confirmAction({
      title: 'Delete service listing?',
      itemName: item.title,
      itemMeta: `${item.pricing_type || 'fixed'}${item.price ? ` · ${item.price.toLocaleString()}` : ''}`,
      description: 'Deleting this service listing removes it from your active offerings and public customer discovery.',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      processingLabel: 'Deleting listing...',
      tone: 'danger',
      successTitle: 'Listing Deleted',
      successMessage: `"${item.title}" was deleted.`,
      onConfirm: async () => {
        const res = await deleteServiceListing(item.id);
        if (!res.success) {
          throw new Error(res.error || 'Could not delete service listing.');
        }
        setListings(prev => prev.filter(l => l.id !== item.id));
        setFeedbackNotice('Listing removed.');
      }
    });
  };

  // Save Provider Profile Changes & Domain Specifications
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    setFeedbackError(null);
    try {
      const payload: any = {
        id: provider?.id || `sp_${currentUser?.id}`,
        business_name: profileName.trim(),
        phone: profilePhone.trim(),
        operating_hours: profileHours.trim(),
        service_radius_km: Number(profileRadius),
        description: profileDescription.trim(),
        latitude: profileLat,
        longitude: profileLng,
        address: profileAddress,
        category_details: domainDetails
      };
      const [profileRes, domainRes] = await Promise.all([
        saveProviderProfile(payload),
        MarketplaceService.saveProviderDomainDetails(provider?.id, domainDetails)
      ]);
      if (profileRes.success && domainRes.success) {
        if (domainRes.provider) {
          setProvider(domainRes.provider);
        }
        setFeedbackNotice('Provider profile & operational specifications successfully updated!');
        toast.success('Your station profile and specialty details have been saved.', {
          title: 'Settings Saved',
          dedupeKey: 'provider-profile-saved'
        });
      } else {
        setFeedbackError(profileRes.error || domainRes.error || 'Failed to save profile.');
      }
    } catch (e: any) {
      setFeedbackError(e.message || 'Error updating profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const filteredBookings = bookings.filter(b => {
    if (statusFilter === 'all') return true;
    return b.status === statusFilter;
  });

  if (isDriverAccount) {
    const canOpenDriverMode = Boolean(
      !currentUser?.isMasterAdmin &&
      !currentUser?.isPlatformApprover &&
      currentUser?.approvalStatus === 'approved'
    );
    return (
      <div className="max-w-xl mx-auto my-12 findora-glass rounded-3xl p-8 text-center space-y-5 text-[#31372B]">
        <div className="w-14 h-14 rounded-2xl glass-surface flex items-center justify-center mx-auto text-[#C93B2B]">
          <Car className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <span className="text-xs font-semibold text-[#C93B2B]">Dedicated Mobility Console</span>
          <h1 className="font-editorial text-2xl font-semibold text-[#31372B]">
            {canOpenDriverMode ? 'Open Driver Mode' : 'Driver Verification Required'}
          </h1>
          <p className="text-xs text-[#5C6355] leading-relaxed max-w-md mx-auto">
            {canOpenDriverMode
              ? 'Driver accounts use the dedicated Findora Driver Console for live dispatch, vehicle details, and ride tracking.'
              : 'Your driver account is awaiting verification. Driver Mode will unlock once approved.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setActiveView(canOpenDriverMode ? 'driver' : 'pending_approval')}
            className="findora-btn-coral min-h-10 px-5 py-2 text-white rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            {canOpenDriverMode ? 'Go to Driver Mode' : 'View Application Status'}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="glass-btn-secondary min-h-10 px-4 py-2 text-[#31372B] rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Marketplace
          </button>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center p-8 text-center text-[#31372B]">
        <div className="space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#C93B2B]" />
          <p className="text-sm font-semibold text-[#5C6355]">Loading your provider dashboard…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto my-6 px-4 space-y-6 text-[#31372B]">
      {/* Top Header Card */}
      <div className="findora-glass rounded-3xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#31372B] text-[#FAF7EE] flex items-center justify-center shrink-0 shadow-xs">
              <CategoryIcon className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#31372B]">
                {provider?.name || provider?.business_name || currentUser?.requestedProviderName || 'Verified Provider'}
              </h1>
              <div className="flex items-center gap-2 text-xs text-[#5C6355] flex-wrap mt-1">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Verified Partner
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#31372B]">
                  {getAccountTypeDisplayLabel('service_provider', pType)}
                </span>
                {pType === 'delivery' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className={isOnline ? 'font-semibold text-emerald-700' : 'font-medium text-[#5C6355]'}>
                      {isOnline ? 'Dispatch Online' : 'Dispatch Offline'}
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-[#5C6355] mt-1">
                {getProfessionSubtitle()}
              </p>
              <p className="text-xs text-[#5C6355] mt-1.5 flex items-center gap-3 flex-wrap tabular-nums">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                  {profileAddress || 'Location not set'} ({profileRadius}km reach)
                </span>
                {profileHours && (
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                    {profileHours}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {pType === 'delivery' && (
              <button
                type="button"
                disabled={isTogglingOnline}
                onClick={handleToggleDeliveryOnline}
                className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0 ${
                  isOnline
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    : 'findora-btn-coral text-white'
                }`}
              >
                <Truck className="w-3.5 h-3.5" />
                <span>{isTogglingOnline ? 'Updating...' : isOnline ? 'Go Offline' : 'Go Online'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={loadDashboardData}
              disabled={isRefreshing}
              className="glass-btn-secondary min-h-10 p-2.5 rounded-xl text-[#31372B] text-xs font-semibold cursor-pointer disabled:opacity-50"
              title="Refresh Data"
              aria-label="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setActiveView('home')}
              className="glass-btn-secondary min-h-10 px-3.5 py-2 rounded-xl text-[#31372B] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              View Marketplace
            </button>
            <button
              type="button"
              onClick={signOut}
              className="min-h-10 px-3.5 py-2 rounded-xl bg-red-500/10 text-red-800 hover:bg-red-500/20 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="p-3.5 glass-surface rounded-2xl">
            <span className="text-[11px] font-medium text-[#5C6355] block">Active Tasks</span>
            <span className="text-xl font-semibold mt-1 block font-mono tabular-nums text-[#31372B]">
              {bookings.filter(b => b.status === 'pending' || b.status === 'in_progress').length}
            </span>
          </div>
          <div className="p-3.5 glass-surface rounded-2xl">
            <span className="text-[11px] font-medium text-[#5C6355] block">Completed Jobs</span>
            <span className="text-xl font-semibold mt-1 block font-mono tabular-nums text-emerald-700">
              {bookings.filter(b => b.status === 'completed').length}
            </span>
          </div>
          <div className="p-3.5 glass-surface rounded-2xl">
            <span className="text-[11px] font-medium text-[#5C6355] block">Published Offerings</span>
            <span className="text-xl font-semibold mt-1 block font-mono tabular-nums text-[#31372B]">
              {listings.length}
            </span>
          </div>
          <div className="p-3.5 glass-surface rounded-2xl">
            <span className="text-[11px] font-medium text-[#5C6355] block">Service Radius</span>
            <span className="text-xl font-semibold mt-1 block font-mono tabular-nums text-[#C93B2B]">
              {profileRadius} km
            </span>
          </div>
        </div>
      </div>

      {feedbackNotice && (
        <div className="p-3.5 bg-emerald-500/12 rounded-2xl text-xs text-emerald-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{feedbackNotice}</span>
          </div>
          <button type="button" onClick={() => setFeedbackNotice(null)} className="text-xs font-bold text-emerald-950 cursor-pointer">×</button>
        </div>
      )}

      {feedbackError && (provider || activeTab === 'profile') && (
        <div className="p-3.5 bg-red-500/10 rounded-2xl text-xs text-rose-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{feedbackError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadDashboardData}
              className="glass-btn-secondary px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              Retry
            </button>
            <button type="button" onClick={() => setFeedbackError(null)} className="text-xs font-bold text-rose-950 cursor-pointer">×</button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="inline-flex items-center gap-1.5 bg-[#F6F4F1]/45 backdrop-blur-xl rounded-2xl p-1.5 text-xs font-semibold overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'tasks'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm font-bold'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/40'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>{getTasksTabLabel()}</span>
          <span className="font-mono tabular-nums opacity-75">({bookings.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('services')}
          className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'services'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm font-bold'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/40'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>{getServicesTabLabel()}</span>
          <span className="font-mono tabular-nums opacity-75">({listings.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'profile'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm font-bold'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/40'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>Provider Station &amp; Settings</span>
        </button>
      </div>

      {/* ============================================================== */}
      {/* TAB 1: TASKS & DISPATCH QUEUE */}
      {/* ============================================================== */}
      {activeTab === 'tasks' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-[#5C6355]">Filter Status:</span>
              {(['all', 'pending', 'in_progress', 'completed'] as const).map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3.5 py-1.5 text-xs rounded-xl font-semibold transition-colors cursor-pointer capitalize whitespace-nowrap shrink-0 ${
                    statusFilter === st 
                      ? 'findora-btn-coral text-white' 
                      : 'glass-btn-secondary text-[#31372B]'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          {(sectionErrors.tasks || (!provider && feedbackError)) && filteredBookings.length === 0 ? (
            <SectionLoadError
              title="Unable to Load Task Requests"
              message={sectionErrors.tasks || feedbackError || FRIENDLY_LISTINGS_ERROR}
              onRetry={() => void loadDashboardData()}
              isRetrying={isRefreshing}
            />
          ) : filteredBookings.length === 0 ? (
            <div className="findora-glass rounded-2xl p-10 text-center space-y-3">
              <Clock className="w-8 h-8 mx-auto text-[#C93B2B]" />
              <h3 className="font-editorial font-semibold text-lg text-[#31372B]">No {statusFilter === 'all' ? '' : statusFilter.replace('_', ' ')} tasks currently in queue</h3>
              <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                Customer bookings, delivery dispatches, and appointment requests in your service area ({profileRadius}km) will appear here when received.
              </p>
            </div>
          ) : (
            <div className="grid gap-3">
              {filteredBookings.map((b: any) => {
                const isPending = b.status === 'pending';
                const isInProgress = b.status === 'in_progress';
                const isCompleted = b.status === 'completed';

                return (
                  <div 
                    key={b.id} 
                    className={`findora-glass rounded-2xl p-4 sm:p-5 transition-all ${
                      isPending ? 'bg-amber-500/10 shadow-[0_0_0_2px_rgba(245,158,11,0.35)]' : ''
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-2.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs text-[#5C6355] flex-wrap">
                          <span className={`font-semibold capitalize ${
                            isCompleted ? 'text-emerald-700' :
                            isInProgress ? 'text-[#C93B2B]' :
                            'text-amber-800'
                          }`}>
                            {b.status.replace('_', ' ')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums font-semibold text-[#31372B]">
                            #{b.id.slice(-6)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#31372B] capitalize">
                            {b.booking_type ? b.booking_type.replace('_', ' ') : 'Service Job'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {b.scheduled_date || b.scheduledDate} {b.scheduled_time || b.scheduledTime || ''}
                          </span>
                        </div>

                        {/* Customer & Address Details */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                          <div>
                            <span className="text-[11px] font-medium text-[#5C6355] block">Customer</span>
                            <span className="font-semibold text-[#31372B]">{b.customer_name || b.customerName}</span>
                            {(b.customer_phone || b.customerPhone) && (
                              <span className="text-[#5C6355] font-mono tabular-nums block mt-0.5">
                                {b.customer_phone || b.customerPhone}
                              </span>
                            )}
                          </div>

                          <div>
                            <span className="text-[11px] font-medium text-[#5C6355] block">Estimated Fee</span>
                            <span className="font-semibold text-sm font-mono tabular-nums text-[#31372B]">
                              Rs. {(b.total_amount || b.totalAmount || 0).toLocaleString()} {b.currency || 'LKR'}
                            </span>
                          </div>
                        </div>

                        {/* Locations (for couriers / mobile dispatch) */}
                        {(b.pickup_address || b.dropoff_address || b.pickupAddress || b.dropoffAddress) && (
                          <div className="p-3 glass-surface rounded-xl text-xs space-y-1.5">
                            {(b.pickup_address || b.pickupAddress) && (
                              <div className="flex items-start gap-1.5">
                                <span className="font-semibold text-emerald-700 shrink-0">Pickup:</span>
                                <span className="text-[#31372B]">{b.pickup_address || b.pickupAddress}</span>
                              </div>
                            )}
                            {(b.dropoff_address || b.dropoffAddress) && (
                              <div className="flex items-start gap-1.5">
                                <span className="font-semibold text-[#C93B2B] shrink-0">Dropoff:</span>
                                <span className="text-[#31372B]">{b.dropoff_address || b.dropoffAddress}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {b.notes && (
                          <p className="text-xs text-[#5C6355] italic glass-surface p-2.5 rounded-xl">
                            &ldquo;{b.notes}&rdquo;
                          </p>
                        )}

                        {b.provider_notes && (
                          <div className="p-2.5 glass-surface rounded-xl text-xs text-[#31372B]">
                            <span className="font-semibold">Provider Note:</span> {b.provider_notes}
                          </div>
                        )}

                        {/* Proof of Delivery / Signature note */}
                        {(b.proof_of_delivery || b.proofOfDelivery) && (
                          <div className="p-2.5 bg-emerald-500/12 rounded-xl text-xs text-emerald-900 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>Proof of Completion: <strong>{b.proof_of_delivery || b.proofOfDelivery}</strong></span>
                          </div>
                        )}
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-row md:flex-col gap-2 shrink-0 justify-end">
                        {isPending && (
                          <button
                            type="button"
                            disabled={isActionBusy}
                            onClick={() => handleUpdateStatus(b.id, 'in_progress')}
                            className="findora-btn-coral px-3.5 py-2 text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            Accept &amp; Start Task
                          </button>
                        )}

                        {isInProgress && (
                          <button
                            type="button"
                            disabled={isActionBusy}
                            onClick={() => setSelectedBookingForAction(b)}
                            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl cursor-pointer shadow-xs flex items-center gap-1.5 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Complete with Proof</span>
                          </button>
                        )}

                        {!isCompleted && (
                          <button
                            type="button"
                            disabled={isActionBusy}
                            onClick={() => handleUpdateStatus(b.id, 'cancelled')}
                            className="px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-50 rounded-xl cursor-pointer transition-colors whitespace-nowrap shrink-0"
                          >
                            Decline / Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: SERVICE LISTINGS & RATE CARD */}
      {/* ============================================================== */}
      {activeTab === 'services' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs text-[#5C6355]">
              Offerings and rates published under your profile appear in Findora&apos;s local discovery.
            </p>
            <button
              type="button"
              onClick={handleOpenNewListing}
              className="findora-btn-coral min-h-10 px-4 py-2 text-white text-xs font-semibold rounded-xl cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Offering / Rate</span>
            </button>
          </div>

          {(sectionErrors.services || (!provider && feedbackError)) && listings.length === 0 ? (
            <SectionLoadError
              title="Unable to Load Offerings & Rates"
              message={sectionErrors.services || feedbackError || FRIENDLY_LISTINGS_ERROR}
              onRetry={() => void loadDashboardData()}
              isRetrying={isRefreshing}
            />
          ) : listings.length === 0 ? (
            <div className="findora-glass rounded-2xl p-10 text-center space-y-3">
              <FileText className="w-8 h-8 mx-auto text-[#C93B2B]" />
              <h3 className="font-editorial font-semibold text-lg text-[#31372B]">No offerings listed yet</h3>
              <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                Add your packages, rate cards, or services so local customers can view prices and book directly.
              </p>
              <button
                type="button"
                onClick={handleOpenNewListing}
                className="findora-btn-coral min-h-10 px-4 py-2 text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                Create First Offering
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {listings.map((item) => {
                const isPaused = item.is_available === false;
                const cardImageUrl =
                  item.imageUrl ||
                  item.image_url ||
                  (Array.isArray(item.image_urls) ? item.image_urls[0] : '') ||
                  '';
                const showImage = Boolean(cardImageUrl) && !brokenListingImages[item.id];
                return (
                  <div
                    key={item.id}
                    className={`findora-glass rounded-2xl p-4 space-y-3 flex flex-col justify-between ${
                      isPaused ? 'bg-amber-500/10' : ''
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="relative aspect-4/3 w-full rounded-xl overflow-hidden bg-[#F6F4F1]">
                        {showImage ? (
                          <img
                            src={cardImageUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenListingImages(prev => ({ ...prev, [item.id]: true }))
                            }
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#5C6355] bg-gradient-to-br from-[#FAF7EE] to-[#E8DEC8]/45">
                            <div className="w-9 h-9 rounded-xl glass-surface text-[#C93B2B] flex items-center justify-center">
                              <CategoryIcon className="w-4 h-4" />
                            </div>
                            <span className="text-[10px] font-medium text-[#5C6355]">No offering photo</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-semibold text-sm text-[#31372B] line-clamp-1">{item.title}</h4>
                          {isPaused && (
                            <span className="block mt-0.5 text-[11px] font-semibold text-amber-800">
                              Paused from Discovery
                            </span>
                          )}
                        </div>
                        <span className="font-mono tabular-nums text-xs font-bold text-[#C93B2B] shrink-0">
                          {item.price ? `Rs. ${item.price.toLocaleString()}` : 'Quote'}
                        </span>
                      </div>
                      <p className="text-xs text-[#5C6355] line-clamp-2">
                        {item.description || 'Verified offering on Findora.'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 text-xs gap-2">
                      <span className="text-[11px] font-medium capitalize text-[#5C6355] truncate">
                        {item.pricing_type || 'fixed'} {item.unit ? `/${item.unit}` : ''}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={togglingListingId === item.id}
                          onClick={() => handleToggleListingAvailability(item)}
                          className="glass-btn-secondary px-2.5 py-1 text-[11px] font-semibold rounded-lg text-[#31372B] cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {togglingListingId === item.id ? '...' : isPaused ? 'Resume' : 'Pause'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditListing(item)}
                          className="text-[#C93B2B] hover:bg-[#F95C4B]/10 rounded-lg font-semibold p-1.5 cursor-pointer transition-colors"
                          title="Edit Listing"
                          aria-label={`Edit listing ${item.title}`}
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteListing(item)}
                          className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg font-semibold p-1.5 cursor-pointer transition-colors"
                          title="Delete Listing"
                          aria-label={`Delete listing ${item.title}`}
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

      {/* ============================================================== */}
      {/* TAB 3: PROVIDER STATION & PROFILE SETTINGS */}
      {/* ============================================================== */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="findora-glass rounded-2xl p-6 space-y-5">
          <div className="pb-2">
            <h3 className="font-editorial font-semibold text-lg text-[#31372B]">Station &amp; Operational Settings</h3>
            <p className="text-xs text-[#5C6355] mt-0.5">
              Keep your address, phone, radius, and hours accurate to match with nearby customers.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#31372B] mb-1">Business / Brand Name</label>
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                required
                className="glass-input w-full px-3 py-2 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#31372B] mb-1">Direct Contact Phone</label>
              <input
                type="tel"
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                required
                className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#31372B] mb-1">Operating Hours</label>
              <input
                type="text"
                value={profileHours}
                onChange={(e) => setProfileHours(e.target.value)}
                placeholder="Mon-Sat 8:00 AM - 6:00 PM"
                className="glass-input w-full px-3 py-2 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#31372B] mb-1">Service Radius ({profileRadius} km)</label>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="2"
                  max="80"
                  value={profileRadius}
                  onChange={(e) => setProfileRadius(Number(e.target.value))}
                  className="w-full accent-[#F95C4B]"
                />
                <span className="font-mono text-xs font-semibold w-12 text-right tabular-nums">{profileRadius}km</span>
              </div>
            </div>
          </div>

          {/* Map Location Setting */}
          <div className="p-4 glass-surface rounded-2xl space-y-2.5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <label className="block text-xs font-semibold text-[#31372B]">Base Station Coordinates</label>
                <p className="text-[11px] text-[#5C6355] mt-0.5 tabular-nums">
                  {profileAddress || (profileLat != null && profileLng != null ? `Coords: ${profileLat.toFixed(4)}, ${profileLng.toFixed(4)}` : 'No location pinned yet')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMapModalOpen(true)}
                className="findora-btn-coral px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Adjust on Map</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#31372B] mb-1">About Your Services &amp; Guarantees</label>
            <textarea
              rows={3}
              value={profileDescription}
              onChange={(e) => setProfileDescription(e.target.value)}
              placeholder="Describe your capabilities, response speed, and experience..."
              className="glass-input w-full px-3 py-2 rounded-xl text-xs"
            />
          </div>

          {/* Domain-Specific Operational Details by Provider Type */}
          <div className="p-4 sm:p-5 glass-surface rounded-2xl space-y-4">
            <div className="pb-2">
              <h4 className="font-editorial font-semibold text-base text-[#31372B]">
                {getAccountTypeDisplayLabel('service_provider', pType)} Specifications
              </h4>
              <p className="text-[11px] text-[#5C6355] mt-0.5">
                Configure capabilities and credentials specific to your service category.
              </p>
            </div>

            {pType === 'delivery' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Fleet Vehicle Types</label>
                  <input
                    type="text"
                    value={domainDetails.vehicle_types || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, vehicle_types: e.target.value }))}
                    placeholder="e.g. Motorbike, Three-Wheeler, Van, Box Truck"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Max Payload Capacity (kg)</label>
                  <input
                    type="number"
                    min="0"
                    value={domainDetails.max_payload_kg ?? ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, max_payload_kg: e.target.value }))}
                    placeholder="e.g. 50"
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Base Pickup Fee (LKR)</label>
                  <input
                    type="number"
                    min="0"
                    value={domainDetails.base_pickup_fee ?? ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, base_pickup_fee: e.target.value }))}
                    placeholder="e.g. 350"
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono tabular-nums"
                  />
                </div>
                <label className="flex items-center gap-2.5 p-3 glass-surface rounded-xl cursor-pointer self-end">
                  <input
                    type="checkbox"
                    checked={Boolean(domainDetails.express_dispatch)}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, express_dispatch: e.target.checked }))}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold text-[#31372B]">Same-Day Express Dispatch Available</span>
                </label>
              </div>
            )}

            {pType === 'mechanic' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Serviced Vehicle Categories</label>
                  <input
                    type="text"
                    value={domainDetails.vehicle_categories || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, vehicle_categories: e.target.value }))}
                    placeholder="e.g. Hybrid Cars, Motorcycles, Three-Wheelers, Vans"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Diagnostic &amp; Repair Specialties</label>
                  <input
                    type="text"
                    value={domainDetails.diagnostic_tools || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, diagnostic_tools: e.target.value }))}
                    placeholder="e.g. OBD-II Scanning, AC Gas, Brake & Clutch Overhaul"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <label className="flex items-center gap-2.5 p-3 glass-surface rounded-xl cursor-pointer sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={Boolean(domainDetails.mobile_roadside)}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, mobile_roadside: e.target.checked }))}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold text-[#31372B]">Emergency Mobile Roadside Recovery &amp; On-Site Jumpstart Supported</span>
                </label>
              </div>
            )}

            {pType === 'guide' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">SLTDA / Tourist Guide License No</label>
                  <input
                    type="text"
                    value={domainDetails.guide_license_no || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, guide_license_no: e.target.value }))}
                    placeholder="e.g. SLTDA-NTG-4812"
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Languages Spoken</label>
                  <input
                    type="text"
                    value={domainDetails.languages || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, languages: e.target.value }))}
                    placeholder="e.g. English, Sinhala, Tamil, German, French"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#31372B] mb-1">Tour Regions &amp; Specialties</label>
                  <input
                    type="text"
                    value={domainDetails.tour_specialties || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, tour_specialties: e.target.value }))}
                    placeholder="e.g. Cultural Triangle, Ella Hill Country, Yala Safari"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <label className="flex items-center gap-2.5 p-3 glass-surface rounded-xl cursor-pointer sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={Boolean(domainDetails.vehicle_provided)}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, vehicle_provided: e.target.checked }))}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold text-[#31372B]">Chauffeured Tourist Vehicle Included in Packages</span>
                </label>
              </div>
            )}

            {pType === 'ayurvedic' && (
              <div className="space-y-3 text-xs">
                <div className="p-3 bg-amber-500/12 rounded-xl text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Healthcare Compliance Notice:</strong> Listings and consultations are strictly for registered traditional wellness care. Emergency or acute symptoms must always be referred immediately to hospital emergency services.
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Ayurvedic Medical Council Reg No</label>
                    <input
                      type="text"
                      value={domainDetails.practitioner_reg_no || ''}
                      onChange={(e) => setDomainDetails(prev => ({ ...prev, practitioner_reg_no: e.target.value }))}
                      placeholder="e.g. AMC-SL-9921"
                      className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Treatment &amp; Remedy Specialties</label>
                    <input
                      type="text"
                      value={domainDetails.remedy_specialties || ''}
                      onChange={(e) => setDomainDetails(prev => ({ ...prev, remedy_specialties: e.target.value }))}
                      placeholder="e.g. Panchakarma, Herbal Oils, Joint &amp; Wellness Therapy"
                      className="glass-input w-full px-3 py-2 rounded-xl"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2.5 p-3 glass-surface rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(domainDetails.consultation_available ?? true)}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, consultation_available: e.target.checked }))}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold text-[#31372B]">In-Clinic Ayurvedic Consultations Available by Appointment</span>
                </label>
              </div>
            )}

            {pType === 'pharmacy' && (
              <div className="space-y-3 text-xs">
                <div className="p-3 bg-amber-500/12 rounded-xl text-amber-900 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Licensed Dispensing Compliance:</strong> Schedule / prescription medicines require verification of an authentic doctor&apos;s prescription before dispensing.
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">NMRA / Pharmacy License Number</label>
                    <input
                      type="text"
                      value={domainDetails.nmra_license_no || ''}
                      onChange={(e) => setDomainDetails(prev => ({ ...prev, nmra_license_no: e.target.value }))}
                      placeholder="e.g. NMRA-PH-1124"
                      className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Supervising Pharmacist Name</label>
                    <input
                      type="text"
                      value={domainDetails.pharmacist_name || ''}
                      onChange={(e) => setDomainDetails(prev => ({ ...prev, pharmacist_name: e.target.value }))}
                      placeholder="Registered Pharmacist Name"
                      className="glass-input w-full px-3 py-2 rounded-xl"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center gap-2.5 p-3 glass-surface rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(domainDetails.accepts_prescriptions ?? true)}
                      onChange={(e) => setDomainDetails(prev => ({ ...prev, accepts_prescriptions: e.target.checked }))}
                      className="accent-[#F95C4B]"
                    />
                    <span className="font-semibold text-[#31372B]">Prescription Pre-Check Accepted</span>
                  </label>
                  <label className="flex items-center gap-2.5 p-3 glass-surface rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(domainDetails.cold_chain_storage)}
                      onChange={(e) => setDomainDetails(prev => ({ ...prev, cold_chain_storage: e.target.checked }))}
                      className="accent-[#F95C4B]"
                    />
                    <span className="font-semibold text-[#31372B]">Cold-Chain / Insulin Storage</span>
                  </label>
                </div>
              </div>
            )}

            {pType === 'hospitality' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Venue / Establishment Type</label>
                  <select
                    value={domainDetails.venue_type || 'restaurant'}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, venue_type: e.target.value }))}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  >
                    <option value="restaurant">Restaurant &amp; Dining</option>
                    <option value="hotel">Hotel &amp; Resort</option>
                    <option value="guesthouse">Guesthouse / Boutique Villa</option>
                    <option value="cafe">Cafe &amp; Bakery</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Cuisine / Guest Amenities</label>
                  <input
                    type="text"
                    value={domainDetails.highlights || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, highlights: e.target.value }))}
                    placeholder="e.g. Sri Lankan &amp; Seafood, Halal options, A/C Rooms"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <label className="flex items-center gap-2.5 p-3 glass-surface rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(domainDetails.accepts_reservations ?? true)}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, accepts_reservations: e.target.checked }))}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold text-[#31372B]">Table / Room Reservations Enabled</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 glass-surface rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(domainDetails.takeaway_available ?? true)}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, takeaway_available: e.target.checked }))}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold text-[#31372B]">Takeaway &amp; Event Catering</span>
                </label>
              </div>
            )}

            {(pType === 'carpenter' || pType === 'architect' || pType === 'engineer' || pType === 'labour') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">
                    {pType === 'architect' || pType === 'engineer'
                      ? 'Charter / Council Registration No'
                      : 'Trade License / Guild ID'}
                  </label>
                  <input
                    type="text"
                    value={domainDetails.charter_or_trade_id || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, charter_or_trade_id: e.target.value }))}
                    placeholder={pType === 'architect' ? 'e.g. SLIA-C-1042' : pType === 'engineer' ? 'e.g. IESL-CE-3381' : 'Optional Trade ID'}
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Crew Size / Team Capacity</label>
                  <input
                    type="text"
                    value={domainDetails.team_size || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, team_size: e.target.value }))}
                    placeholder="e.g. 4 specialists / Individual consultant"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <label className="flex items-center gap-2.5 p-3 glass-surface rounded-xl cursor-pointer sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={Boolean(domainDetails.site_callout ?? true)}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, site_callout: e.target.checked }))}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold text-[#31372B]">On-Site Inspection &amp; Estimate Visits Available</span>
                </label>
              </div>
            )}

            {(pType === 'beauty_parlour' || pType === 'salon') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Clientele Focus</label>
                  <select
                    value={domainDetails.clientele || 'unisex'}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, clientele: e.target.value }))}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  >
                    <option value="unisex">Unisex / All Clients</option>
                    <option value="women">Ladies &amp; Bridal</option>
                    <option value="men">Gents &amp; Barbershop</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Signature Treatments</label>
                  <input
                    type="text"
                    value={domainDetails.specialties || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, specialties: e.target.value }))}
                    placeholder="e.g. Kandyan Bridal, Keratin, Beard Styling, Facials"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <label className="flex items-center gap-2.5 p-3 glass-surface rounded-xl cursor-pointer sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={Boolean(domainDetails.home_visit_or_bridal)}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, home_visit_or_bridal: e.target.checked }))}
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold text-[#31372B]">Home Visits &amp; Event / Bridal Venue Appointments Offered</span>
                </label>
              </div>
            )}

            {!['delivery', 'mechanic', 'guide', 'ayurvedic', 'pharmacy', 'hospitality', 'carpenter', 'architect', 'engineer', 'labour', 'beauty_parlour', 'salon'].includes(pType) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Primary Specialty</label>
                  <input
                    type="text"
                    value={domainDetails.specialty_summary || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, specialty_summary: e.target.value }))}
                    placeholder="e.g. Appliance Repair, Event Photography, Cleaning"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Certifications / Credentials</label>
                  <input
                    type="text"
                    value={domainDetails.certifications || ''}
                    onChange={(e) => setDomainDetails(prev => ({ ...prev, certifications: e.target.value }))}
                    placeholder="Relevant trade or professional certificates"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSavingProfile}
              className="findora-btn-coral min-h-[40px] px-5 py-2.5 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isSavingProfile ? 'Saving Changes...' : 'Save Profile & Settings'}
            </button>
          </div>
        </form>
      )}

      {/* Modal: Add / Edit Service / Rate */}
      {isListingModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={handleCloseListingModal}
        >
          <div
            className="findora-glass-elevated rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[92dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2">
              <h3 className="font-editorial font-semibold text-lg text-[#31372B]">
                {editingListingId ? 'Edit Service Offering' : 'Add New Offering / Rate Card'}
              </h3>
              <button
                type="button"
                disabled={isSavingListing || isUploadingListingImage}
                onClick={handleCloseListingModal}
                className="text-[#5C6355] hover:text-[#31372B] p-1.5 rounded-lg hover:bg-[#31372B]/6 cursor-pointer disabled:opacity-40 transition-colors"
                aria-label="Close offering dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveListing} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Title / Package Name *</label>
                <input
                  type="text"
                  value={listingFormTitle}
                  onChange={(e) => setListingFormTitle(e.target.value)}
                  placeholder="e.g. Standard City Delivery / Brake Service / Half-Day Tour"
                  required
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={listingFormDescription}
                  onChange={(e) => setListingFormDescription(e.target.value)}
                  placeholder="Details of what is included in this service..."
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Pricing Type</label>
                  <select
                    value={listingFormPricingType}
                    onChange={(e) => setListingFormPricingType(e.target.value as any)}
                    className="glass-input w-full px-2.5 py-2 rounded-xl"
                  >
                    <option value="fixed">Fixed Price</option>
                    <option value="hourly">Hourly Rate</option>
                    <option value="range">Price Range</option>
                    <option value="quote">Custom Quote</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Base Price (LKR)</label>
                  <input
                    type="number"
                    min="0"
                    value={listingFormPrice || ''}
                    onChange={(e) => setListingFormPrice(Number(e.target.value))}
                    placeholder="0"
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Rate Unit (Optional)</label>
                <input
                  type="text"
                  value={listingFormUnit}
                  onChange={(e) => setListingFormUnit(e.target.value)}
                  placeholder="e.g. visit, trip, km, hr, session"
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>

              <ServiceImageUpload
                uploadType="service"
                providerId={effectiveProviderId}
                disabled={isSavingListing}
                label="Service Photo (Optional)"
                value={
                  listingFormImageUrl
                    ? {
                        url: listingFormImageUrl,
                        fileId: listingFormImageFileId || undefined,
                        filePath: listingFormImageFilePath || undefined
                      }
                    : null
                }
                onUploadStart={() => {
                  setFeedbackError(null);
                  setIsUploadingListingImage(true);
                }}
                onUploadComplete={(asset) => {
                  setIsUploadingListingImage(false);
                  if (sessionUploadedImageFileId && sessionUploadedImageFileId !== asset.fileId && effectiveProviderId) {
                    void ImageKitService.deleteImage(sessionUploadedImageFileId, {
                      providerId: effectiveProviderId
                    }).catch(() => {});
                  } else if (
                    listingFormImageFileId &&
                    listingFormImageFileId !== sessionUploadedImageFileId &&
                    listingFormImageFileId !== asset.fileId
                  ) {
                    setPendingRemovedImageFileId(listingFormImageFileId);
                  }
                  setListingFormImageUrl(asset.url);
                  setListingFormImageFileId(asset.fileId || null);
                  setListingFormImageFilePath(asset.filePath || null);
                  setSessionUploadedImageFileId(asset.fileId || null);
                }}
                onRemove={() => {
                  if (
                    sessionUploadedImageFileId &&
                    sessionUploadedImageFileId === listingFormImageFileId &&
                    effectiveProviderId
                  ) {
                    void ImageKitService.deleteImage(sessionUploadedImageFileId, {
                      providerId: effectiveProviderId
                    }).catch(() => {});
                    setSessionUploadedImageFileId(null);
                  } else if (listingFormImageFileId) {
                    setPendingRemovedImageFileId(listingFormImageFileId);
                  }
                  setListingFormImageUrl('');
                  setListingFormImageFileId(null);
                  setListingFormImageFilePath(null);
                }}
              />

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  disabled={isSavingListing || isUploadingListingImage}
                  onClick={handleCloseListingModal}
                  className="glass-btn-secondary px-3.5 py-2 rounded-xl font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingListing || isUploadingListingImage}
                  className="findora-btn-coral px-4 py-2 font-semibold rounded-xl disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isUploadingListingImage
                    ? 'Uploading image...'
                    : isSavingListing
                    ? 'Saving...'
                    : editingListingId
                    ? 'Save Changes'
                    : 'Publish Offering'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Complete Task with Proof */}
      {selectedBookingForAction && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-2">
              <h3 className="font-editorial font-semibold text-lg text-[#31372B]">Complete Task &amp; Confirm Proof</h3>
              <button type="button" onClick={() => setSelectedBookingForAction(null)} className="text-[#5C6355] hover:text-[#31372B] p-1.5 rounded-lg hover:bg-[#31372B]/6 cursor-pointer transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-3">
              <p className="text-[#5C6355]">
                Task: <strong className="text-[#31372B] font-mono tabular-nums">#{selectedBookingForAction.id.slice(-6)}</strong> for <strong className="text-[#31372B]">{selectedBookingForAction.customer_name || selectedBookingForAction.customerName}</strong>
              </p>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Proof of Delivery / Completion Note *
                </label>
                <input
                  type="text"
                  value={proofNote}
                  onChange={(e) => setProofNote(e.target.value)}
                  placeholder="e.g. Received by customer / Signature verified / Invoice #8821"
                  required
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Provider Closing Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={providerResponseNote}
                  onChange={(e) => setProviderResponseNote(e.target.value)}
                  placeholder="Parts replaced, follow-up instructions, or recipient remarks..."
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 text-xs">
              <button
                type="button"
                onClick={() => setSelectedBookingForAction(null)}
                className="glass-btn-secondary px-3.5 py-2 rounded-xl font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isActionBusy || !proofNote.trim()}
                onClick={() => handleUpdateStatus(selectedBookingForAction.id, 'completed', proofNote)}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                {isActionBusy ? 'Updating...' : 'Mark Completed'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Google Map Pin Picker Modal */}
      {isMapModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm">
          <div className="w-full max-w-2xl findora-glass-elevated rounded-3xl overflow-hidden max-h-[90dvh] flex flex-col">
            <div className="p-4 sm:p-5 flex items-center justify-between">
              <h3 className="font-editorial font-semibold text-base text-[#31372B]">Set Base Station Coordinates</h3>
              <button
                type="button"
                onClick={() => setIsMapModalOpen(false)}
                className="text-[#5C6355] hover:text-[#31372B] p-1.5 rounded-lg hover:bg-[#31372B]/6 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 sm:p-4 overflow-y-auto">
              <GoogleMapPinPicker
                initialLat={profileLat ?? undefined}
                initialLng={profileLng ?? undefined}
                initialAddress={profileAddress}
                initialHasSelection={profileLat != null && profileLng != null}
                title="Base Station / Operating Location"
                description="Search or drag the pin to set where your service operates from."
                confirmButtonText="Confirm Location Pin"
                onConfirm={(coords) => {
                  setProfileLat(coords.lat);
                  setProfileLng(coords.lng);
                  if (coords.formattedAddress) setProfileAddress(coords.formattedAddress);
                  setIsMapModalOpen(false);
                }}
                onCancel={() => setIsMapModalOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
