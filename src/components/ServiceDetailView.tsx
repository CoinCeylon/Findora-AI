import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  MapPin,
  Phone,
  Mail,
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Zap,
  Loader2,
  Star,
  Calendar,
  Image as ImageIcon,
  Hammer,
  Compass,
  Ruler,
  Sparkles,
  Scissors,
  Users,
  Briefcase,
  Lock,
  Wrench,
  Car
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MarketplaceService } from '../services/marketplaceService';
import {
  ArchitectPortfolioItem,
  ArchitectTradeProfile,
  BeautyParlourProfile,
  BeautyPortfolioItem,
  BeautyServiceMode,
  BeautyServicePackage,
  CarpenterPortfolioItem,
  CarpenterTradeProfile,
  MechanicProfile,
  OtherServicePortfolioItem,
  OtherServiceProfile,
  ReviewSummary,
  SalonPortfolioItem,
  SalonProfile,
  SalonServicePackage,
  SalonStaffMember,
  ServiceListing,
  ServiceProvider
} from '../types';
import { ListingReviewsSection, StarRatingRow } from './ListingReviewsSection';

export const ServiceDetailView: React.FC = () => {
  const {
    selectedDetailServiceId,
    selectedDetailService,
    detailReturnView,
    goBackFromDetail,
    serviceListings,
    serviceProviders,
    location,
    currentUser
  } = useApp();

  const contextService =
    selectedDetailService ||
    serviceListings.find((s) => s.id === selectedDetailServiceId) ||
    null;

  const [fetchedService, setFetchedService] = useState<ServiceListing | null>(null);
  const [fetchedProvider, setFetchedProvider] = useState<ServiceProvider | null>(null);
  const [fetchedPortfolio, setFetchedPortfolio] = useState<
    Array<CarpenterPortfolioItem | ArchitectPortfolioItem | BeautyPortfolioItem | SalonPortfolioItem | OtherServicePortfolioItem>
  >([]);
  const [fetchedBeautyPackages, setFetchedBeautyPackages] = useState<BeautyServicePackage[]>([]);
  const [fetchedSalonPackages, setFetchedSalonPackages] = useState<SalonServicePackage[]>([]);
  const [fetchedSalonStaff, setFetchedSalonStaff] = useState<
    Array<Pick<SalonStaffMember, 'id' | 'name' | 'roleTitle' | 'specialties' | 'isActive'>>
  >([]);
  const [fetchedTradeDetails, setFetchedTradeDetails] = useState<
    (Partial<CarpenterTradeProfile> &
      Partial<ArchitectTradeProfile> &
      Partial<BeautyParlourProfile> &
      Partial<OtherServiceProfile> &
      Partial<MechanicProfile> &
      Partial<Pick<SalonProfile, 'slotDurationMinutes' | 'bookingBufferMinutes' | 'walkInsAccepted' | 'advanceBookingDays' | 'appointmentCapacity'>>) | null
  >(null);
  const [isFetchingSingle, setIsFetchingSingle] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState(currentUser?.name || '');
  const [customerContact, setCustomerContact] = useState(currentUser?.phone || '');
  const [customerAddress, setCustomerAddress] = useState(location.city || '');
  const [projectDimensions, setProjectDimensions] = useState('');
  const [materialsPreference, setMaterialsPreference] = useState('');
  const [preferredVisitDate, setPreferredVisitDate] = useState('');
  const [estimatedBudget, setEstimatedBudget] = useState('');
  const [preferredConsultationSlot, setPreferredConsultationSlot] = useState('');
  const [vehicleMakeModel, setVehicleMakeModel] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [serviceMode, setServiceMode] = useState<BeautyServiceMode>('in_parlour');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [selectedStaffMemberId, setSelectedStaffMemberId] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventVenue, setEventVenue] = useState('');
  const [showBeautyPrefs, setShowBeautyPrefs] = useState(false);
  const [skinType, setSkinType] = useState('');
  const [allergiesOrSensitivities, setAllergiesOrSensitivities] = useState('');
  const [skinNotes, setSkinNotes] = useState('');
  const [styleOrShadePreferences, setStyleOrShadePreferences] = useState('');
  const [hairTypeOrNotes, setHairTypeOrNotes] = useState('');
  const [privacyConsentGiven, setPrivacyConsentGiven] = useState(false);
  const [customerMessage, setCustomerMessage] = useState('');
  const [inquirySent, setInquirySent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inquiryError, setInquiryError] = useState<string | null>(null);
  const [liveSummary, setLiveSummary] = useState<ReviewSummary | null>(null);
  const [coverImageError, setCoverImageError] = useState(false);

  const service = contextService || fetchedService;
  const provider =
    service?.provider ||
    fetchedProvider ||
    (service ? serviceProviders.find((p) => p.id === service.providerId) || null : null);
  const coverImage = service?.imageUrl || service?.image_url || service?.images?.[0]?.url || null;

  useEffect(() => {
    setInquirySent(false);
    setInquiryError(null);
    setCustomerMessage('');
    setProjectDimensions('');
    setMaterialsPreference('');
    setPreferredVisitDate('');
    setEstimatedBudget('');
    setPreferredConsultationSlot('');
    setVehicleMakeModel('');
    setVehiclePlate('');
    setServiceMode('in_parlour');
    setSelectedPackageId('');
    setSelectedStaffMemberId('');
    setEventDate('');
    setEventVenue('');
    setShowBeautyPrefs(false);
    setSkinType('');
    setAllergiesOrSensitivities('');
    setSkinNotes('');
    setStyleOrShadePreferences('');
    setHairTypeOrNotes('');
    setPrivacyConsentGiven(false);
    setFetchedService(null);
    setFetchedProvider(null);
    setFetchedPortfolio([]);
    setFetchedBeautyPackages([]);
    setFetchedSalonPackages([]);
    setFetchedSalonStaff([]);
    setFetchedTradeDetails(null);
    setFetchError(null);
    setLiveSummary(null);
    setCoverImageError(false);
  }, [selectedDetailServiceId]);

  useEffect(() => {
    setCoverImageError(false);
  }, [coverImage]);

  useEffect(() => {
    if (currentUser?.name && !customerName) setCustomerName(currentUser.name);
    if (currentUser?.phone && !customerContact) setCustomerContact(currentUser.phone);
  }, [currentUser, customerName, customerContact]);

  // Always fetch fresh service + provider details for deep links or enriched provider data
  useEffect(() => {
    if (!selectedDetailServiceId) return;
    let cancelled = false;
    if (!contextService) {
      setIsFetchingSingle(true);
    }
    setFetchError(null);

    MarketplaceService.fetchServiceById(selectedDetailServiceId, {
      lat: location.latitude,
      lng: location.longitude
    })
      .then((res) => {
        if (!cancelled) {
          setFetchedService(res.service);
          setFetchedProvider(res.provider);
          setFetchedPortfolio(Array.isArray(res.portfolio) ? res.portfolio : []);
          setFetchedBeautyPackages(Array.isArray(res.beautyPackages) ? res.beautyPackages : []);
          setFetchedSalonPackages(Array.isArray(res.salonPackages) ? res.salonPackages : []);
          setFetchedSalonStaff(Array.isArray(res.salonStaff) ? res.salonStaff : []);
          setFetchedTradeDetails(res.tradeDetails || null);
        }
      })
      .catch((err: any) => {
        if (!cancelled && !contextService) {
          setFetchError(err?.message || 'Service listing not found.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsFetchingSingle(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDetailServiceId, location.latitude, location.longitude, contextService]);

  const backLabel = detailReturnView === 'profile' ? 'Back to Profile' : 'Back to Results';

  if (!selectedDetailServiceId) {
    return (
      <div className="max-w-5xl mx-auto py-12 px-4 text-center space-y-4">
        <p className="text-sm text-[#5C6355]">No service selected.</p>
        <button
          type="button"
          onClick={goBackFromDetail}
          className="min-h-[40px] px-4 py-2 findora-btn-coral text-xs font-bold rounded-xl inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </button>
      </div>
    );
  }

  if (!service && isFetchingSingle) {
    return (
      <div className="max-w-6xl mx-auto py-16 px-4 text-center space-y-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#F95C4B] mx-auto" />
        <p className="text-xs font-medium text-[#5C6355]">Loading service details...</p>
      </div>
    );
  }

  if (!service) {
    return (
      <div className="max-w-3xl mx-auto my-8 findora-glass rounded-2xl p-8 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
        <h1 className="font-editorial text-xl font-bold text-[#31372B]">Service Not Available</h1>
        <p className="text-xs text-[#5C6355] max-w-md mx-auto">
          {fetchError || 'This service listing could not be found or is currently unavailable.'}
        </p>
        <button
          type="button"
          onClick={goBackFromDetail}
          className="min-h-[40px] px-5 py-2 findora-btn-coral text-xs font-bold rounded-xl inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </button>
      </div>
    );
  }

  const providerName = service.providerName || provider?.name || provider?.businessName || '';
  const providerPhone = provider?.contactPhone || provider?.phone || '';
  const providerEmail = provider?.contactEmail || '';
  const providerAddress =
    provider?.physicalAddress ||
    provider?.formattedAddress ||
    provider?.address ||
    provider?.city ||
    'Address available upon booking';
  const distanceKm = fetchedService?.distanceKm ?? service.distanceKm ?? provider?.distanceKm ?? null;
  const distanceText = distanceKm != null ? `${distanceKm.toFixed(1)} km away` : null;

  const categoryLabel = (service.category || 'service').replace(/_/g, ' ');
  const priceTypeLabel = {
    fixed: 'Fixed Rate',
    hourly: 'Hourly Rate',
    range: 'Price Range',
    quote: 'On Inquiry'
  }[service.priceType || 'fixed'];

  const formattedPrice =
    service.basePrice > 0
      ? `${service.currency || 'LKR'} ${service.basePrice.toLocaleString()}`
      : 'Custom Quote';

  const displayAverageRating = liveSummary ? liveSummary.averageRating : (service.averageRating ?? null);
  const displayReviewCount = liveSummary ? liveSummary.reviewCount : (service.reviewCount ?? 0);
  const isCarpentryListing =
    String(service.category || '').toLowerCase() === 'carpenter' ||
    String(provider?.providerType || '').toLowerCase() === 'carpenter';
  const isArchitectureListing =
    String(service.category || '').toLowerCase() === 'architect' ||
    String(provider?.providerType || '').toLowerCase() === 'architect';
  const isBeautyParlourListing =
    String(service.category || '').toLowerCase() === 'beauty_parlour' ||
    String(provider?.providerType || '').toLowerCase() === 'beauty_parlour';
  const isSalonListing =
    String(service.category || '').toLowerCase() === 'salon' ||
    String(provider?.providerType || '').toLowerCase() === 'salon';
  const isOtherServiceListing =
    String(service.category || '').toLowerCase() === 'other' ||
    String(provider?.providerType || '').toLowerCase() === 'other';
  const isMechanicListing =
    ['mechanic', 'auto_mechanic', 'auto_repair', 'vehicle_repair', 'motor_mechanic', 'garage'].includes(
      String(service.category || '').toLowerCase()
    ) ||
    ['mechanic', 'auto_mechanic', 'auto_repair', 'vehicle_repair', 'motor_mechanic', 'garage'].includes(
      String(provider?.providerType || '').toLowerCase()
    );
  const hasSensitiveBeautyInputs = Boolean(
    skinType.trim() ||
    skinNotes.trim() ||
    allergiesOrSensitivities.trim() ||
    styleOrShadePreferences.trim() ||
    hairTypeOrNotes.trim()
  );
  const selectedPackageObj = fetchedBeautyPackages.find((pkg) => pkg.id === selectedPackageId) || null;
  const selectedSalonPackageObj = fetchedSalonPackages.find((pkg) => pkg.id === selectedPackageId) || null;
  const selectedSalonStaffObj = fetchedSalonStaff.find((st) => st.id === selectedStaffMemberId) || null;
  const offersHomeVisits = Boolean(
    fetchedTradeDetails?.homeVisitAvailable ||
    service.homeServiceAvailable ||
    service.home_service_available ||
    selectedPackageObj?.homeServiceAvailable
  );

  const scrollToReviews = () => {
    const el = document.getElementById('reviews-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSendInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerContact.trim() || isSubmitting) return;
    const targetProviderId = service.providerId || service.provider_id || provider?.id;
    if (!targetProviderId) {
      setInquiryError('Provider contact record is missing for this service.');
      return;
    }

    if (isBeautyParlourListing && hasSensitiveBeautyInputs && !privacyConsentGiven) {
      setInquiryError(
        'Please check the privacy consent box before submitting optional skin, allergy, or style preference notes.'
      );
      return;
    }

    setIsSubmitting(true);
    setInquiryError(null);
    const budgetNumber =
      estimatedBudget.trim() !== '' && Number.isFinite(Number(estimatedBudget))
        ? Number(estimatedBudget)
        : undefined;
    const resolvedTotalAmount =
      isBeautyParlourListing && selectedPackageObj && selectedPackageObj.price > 0
        ? selectedPackageObj.price
        : isSalonListing && selectedSalonPackageObj && selectedSalonPackageObj.price > 0
          ? selectedSalonPackageObj.price
          : service.basePrice > 0
            ? service.basePrice
            : 0;
    const isBridalSelection = Boolean(
      eventDate ||
      serviceMode === 'event_venue' ||
      selectedPackageObj?.packageCategory === 'bridal' ||
      selectedPackageObj?.packageCategory === 'pre_bridal' ||
      String(service.subcategory || service.title || '').toLowerCase().includes('bridal')
    );

    const res = await MarketplaceService.createBooking({
      providerId: targetProviderId,
      serviceId: service.id,
      bookingType:
        isCarpentryListing || isArchitectureListing || service.priceType === 'quote'
          ? 'quote_request'
          : 'service_booking',
      customerName: customerName.trim() || customerContact.trim(),
      customerPhone: customerContact.trim(),
      customerEmail: currentUser?.email || undefined,
      address: customerAddress.trim() || providerAddress,
      scheduledDate: preferredVisitDate || undefined,
      scheduledTime: preferredConsultationSlot.trim() || undefined,
      siteVisitDate: preferredVisitDate || undefined,
      estimatedBudget: budgetNumber,
      totalAmount: resolvedTotalAmount,
      currency: service.currency || fetchedTradeDetails?.nativeCurrency || 'LKR',
      projectTitle: isArchitectureListing ? service.title : undefined,
      projectType: isArchitectureListing ? (service.subcategory || 'Architectural Design') : undefined,
      plotAreaOrSize: isArchitectureListing && projectDimensions.trim() ? projectDimensions.trim() : undefined,
      preferredConsultationTime:
        isArchitectureListing && (preferredConsultationSlot.trim() || preferredVisitDate)
          ? [preferredVisitDate, preferredConsultationSlot.trim()].filter(Boolean).join(' · ')
          : undefined,
      ...(isBeautyParlourListing
        ? {
            serviceMode,
            packageId: selectedPackageId || undefined,
            eventDate: eventDate || undefined,
            eventVenue: eventVenue.trim() || undefined,
            isBridalBooking: isBridalSelection,
            ...(hasSensitiveBeautyInputs
              ? {
                  skinType: skinType.trim() || undefined,
                  allergiesOrSensitivities: allergiesOrSensitivities.trim() || undefined,
                  skinNotes: skinNotes.trim() || undefined,
                  styleOrShadePreferences: styleOrShadePreferences.trim() || undefined,
                  hairTypeOrNotes: hairTypeOrNotes.trim() || undefined,
                  privacyConsentGiven: true
                }
              : {})
          }
        : {}),
      ...(isSalonListing
        ? {
            serviceMode: 'in_salon',
            packageId: selectedPackageId || undefined,
            staffMemberId: selectedStaffMemberId || undefined
          }
        : {}),
      ...(isMechanicListing
        ? {
            vehicleDetails: [vehicleMakeModel.trim(), vehiclePlate.trim()].filter(Boolean).join(' · ') || undefined,
            vehicleMake: vehicleMakeModel.trim() || undefined,
            vehiclePlate: vehiclePlate.trim() || undefined
          }
        : {}),
      categoryDetails: {
        serviceTitle: service.title,
        ...(isArchitectureListing ? { projectTitle: service.title, projectType: service.subcategory || null } : {}),
        ...(isBeautyParlourListing
          ? {
              serviceMode,
              ...(selectedPackageObj ? { packageTitle: selectedPackageObj.title, packageId: selectedPackageObj.id } : {}),
              ...(preferredConsultationSlot.trim() ? { preferredTime: preferredConsultationSlot.trim() } : {})
            }
          : {}),
        ...(isSalonListing
          ? {
              serviceMode: 'in_salon',
              ...(selectedSalonPackageObj ? { packageTitle: selectedSalonPackageObj.title, packageId: selectedSalonPackageObj.id } : {}),
              ...(selectedSalonStaffObj ? { staffMemberName: selectedSalonStaffObj.name, staffMemberId: selectedSalonStaffObj.id } : {}),
              ...(preferredConsultationSlot.trim() ? { preferredTime: preferredConsultationSlot.trim() } : {})
            }
          : {}),
        ...(isMechanicListing
          ? {
              ...(vehicleMakeModel.trim() ? { vehicleMake: vehicleMakeModel.trim(), vehicleDetails: [vehicleMakeModel.trim(), vehiclePlate.trim()].filter(Boolean).join(' · ') } : {}),
              ...(vehiclePlate.trim() ? { vehiclePlate: vehiclePlate.trim() } : {}),
              ...(preferredConsultationSlot.trim() ? { preferredTime: preferredConsultationSlot.trim() } : {})
            }
          : {}),
        ...(projectDimensions.trim() ? { dimensions: projectDimensions.trim() } : {}),
        ...(materialsPreference.trim() ? { materialsPreference: materialsPreference.trim() } : {}),
        ...(preferredVisitDate ? { siteVisitDate: preferredVisitDate } : {}),
        ...(preferredConsultationSlot.trim() ? { preferredConsultationTime: preferredConsultationSlot.trim() } : {}),
        ...(budgetNumber != null ? { estimatedBudget: budgetNumber } : {})
      },
      notes: customerMessage.trim() || `Service inquiry for ${service.title}`
    });
    setIsSubmitting(false);

    if (!res.success) {
      setInquiryError(res.error || 'Unable to submit service request. Please try again.');
      return;
    }
    setInquirySent(true);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 text-[#31372B]">
      {/* Top Bar */}
      <div className="findora-glass rounded-2xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={goBackFromDetail}
            className="min-h-[40px] px-3.5 py-2 glass-btn-secondary text-xs font-bold text-[#31372B] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#C93B2B]" />
            <span>{backLabel}</span>
          </button>

          <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs text-[#5C6355] min-w-0 truncate">
            <span>Marketplace</span>
            <span aria-hidden="true">·</span>
            <span>Services</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{categoryLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#31372B] truncate">{service.title}</span>
          </nav>
        </div>

        <button
          type="button"
          onClick={scrollToReviews}
          className="min-h-[40px] px-3 text-xs font-semibold text-[#C93B2B] hover:text-[#31372B] hover:underline cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          Customer Reviews ({displayReviewCount})
        </button>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Service Overview, Image & Provider Card */}
        <div className="lg:col-span-7 space-y-6">
          <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="font-semibold capitalize text-[#C93B2B]">
                  {categoryLabel}
                </span>
                {(service.emergency_service || service.emergencyService) && (
                  <>
                    <span className="text-[#5C6355]/50" aria-hidden="true">·</span>
                    <span className="text-red-700 font-bold inline-flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Emergency 24/7
                    </span>
                  </>
                )}
                {(service.instant_booking || service.instantBooking) && (
                  <>
                    <span className="text-[#5C6355]/50" aria-hidden="true">·</span>
                    <span className="text-[#31372B] font-semibold inline-flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-[#C93B2B]" />
                      Direct Booking
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#31372B] leading-tight text-balance">
                {service.title}
              </h1>

              {/* Rating Summary Link */}
              <button
                type="button"
                onClick={scrollToReviews}
                className="inline-flex items-center gap-2 text-xs text-[#31372B] hover:text-[#C93B2B] transition-colors cursor-pointer"
              >
                {displayReviewCount > 0 && displayAverageRating != null ? (
                  <>
                    <StarRatingRow rating={displayAverageRating} size="sm" />
                    <span className="font-bold font-mono tabular-nums">
                      {displayAverageRating.toFixed(1)}
                    </span>
                    <span className="text-[#5C6355]/50" aria-hidden="true">·</span>
                    <span className="text-[#5C6355] underline decoration-[#31372B]/20 underline-offset-2 tabular-nums">
                      {displayReviewCount} {displayReviewCount === 1 ? 'review' : 'reviews'}
                    </span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[#5C6355] hover:text-[#C93B2B]">
                    <Star className="w-3.5 h-3.5 text-[#5C6355]/60" />
                    <span>No reviews yet · Be the first to review</span>
                  </span>
                )}
              </button>
            </div>

            <div className="w-full aspect-16/9 rounded-2xl overflow-hidden bg-[#F6F4F1]/65 shadow-[0_8px_24px_-12px_rgba(49,55,43,0.12)]">
              {coverImage && !coverImageError ? (
                <img
                  src={coverImage}
                  alt={service.title}
                  referrerPolicy="no-referrer"
                  onError={() => setCoverImageError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-4 text-center bg-gradient-to-br from-[#FAF7EE] to-[#E8DEC8]/45 text-[#5C6355]">
                  <div className="w-11 h-11 rounded-xl glass-surface text-[#C93B2B] flex items-center justify-center">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-medium capitalize">{categoryLabel}</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h2 className="text-xs font-semibold text-[#5C6355]">
                Service Description
              </h2>
              <p className="text-sm text-[#31372B]/90 leading-relaxed whitespace-pre-line">
                {service.description?.trim() || 'Verified local service provider offering scheduled and on-demand appointments.'}
              </p>
            </div>

            {/* Key Service Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-[#FAF7EE]/45 text-xs">
              <div>
                <span className="text-xs font-medium text-[#5C6355] block">
                  Availability
                </span>
                <span className="font-bold text-[#31372B] mt-1 block capitalize">
                  {(service.availabilityStatus || 'available').replace(/_/g, ' ')}
                </span>
              </div>

              <div>
                <span className="text-xs font-medium text-[#5C6355] block">
                  Estimated Duration
                </span>
                <span className="font-bold text-[#31372B] mt-1 flex items-center gap-1.5 tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-[#C93B2B]" />
                  {service.durationMinutes ? `${service.durationMinutes} mins` : 'Varies by scope'}
                </span>
              </div>

              <div>
                <span className="text-xs font-medium text-[#5C6355] block">
                  Service Radius
                </span>
                <span className="font-bold text-[#31372B] mt-1 block tabular-nums">
                  {provider?.serviceRadiusKm ? `${provider.serviceRadiusKm} km` : 'Local coverage'}
                </span>
              </div>
            </div>

            {isMechanicListing && (service.repairCategory || (service.vehicleTypes && service.vehicleTypes.length > 0) || service.partsMaterialsNote || service.bookingRequirements) && (
              <div className="p-4 rounded-2xl bg-[#FAF7EE]/40 space-y-2.5 text-xs">
                {service.repairCategory && (
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Repair Category
                    </span>
                    <span className="font-semibold text-[#31372B] capitalize">
                      {String(service.repairCategory).replace(/_/g, ' ')}
                    </span>
                  </div>
                )}
                {service.vehicleTypes && service.vehicleTypes.length > 0 && (
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Supported Vehicle Types
                    </span>
                    <span className="text-[#31372B] font-medium capitalize">
                      {service.vehicleTypes.map((vt: string) => vt.replace(/_/g, ' ')).join(' · ')}
                    </span>
                  </div>
                )}
                {service.partsMaterialsNote && (
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Parts &amp; Materials Note
                    </span>
                    <span className="text-[#31372B]">{service.partsMaterialsNote}</span>
                  </div>
                )}
                {service.bookingRequirements && (
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Booking Requirements
                    </span>
                    <span className="text-[#5C6355]">{service.bookingRequirements}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Verified Provider Profile Card */}
          <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#C93B2B] shrink-0" />
                <div>
                  {providerName && <h2 className="font-editorial text-lg font-bold text-[#31372B]">{providerName}</h2>}
                  <p className="text-xs text-[#5C6355]">
                    Verified Local Service Provider
                  </p>
                </div>
              </div>
              {distanceText && (
                <span className="text-xs font-mono text-[#31372B] flex items-center gap-1 tabular-nums">
                  <MapPin className="w-3.5 h-3.5 text-[#C93B2B]" />
                  <span>{distanceText}</span>
                </span>
              )}
            </div>

            {provider?.description && (
              <p className="text-xs sm:text-sm text-[#5C6355] leading-relaxed">
                {provider.description}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs text-[#5C6355]">
              <div className="flex items-start gap-2">
                <Phone className="w-4 h-4 text-[#C93B2B] shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs font-medium block">Phone</span>
                  <span className="text-[#31372B] font-semibold">
                    {providerPhone || 'Available upon request'}
                  </span>
                </div>
              </div>

              {providerEmail && (
                <div className="flex items-start gap-2 min-w-0">
                  <Mail className="w-4 h-4 text-[#C93B2B] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="text-xs font-medium block">Email</span>
                    <span className="text-[#31372B] font-medium truncate block">{providerEmail}</span>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2 sm:col-span-2">
                <MapPin className="w-4 h-4 text-[#C93B2B] shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs font-medium block">Location &amp; Hours</span>
                  <span className="text-[#31372B] font-medium block">{providerAddress}</span>
                  {(fetchedTradeDetails?.workingHours || provider?.operatingHours) && (
                    <span className="text-xs text-[#5C6355] block mt-0.5">
                      Hours: {fetchedTradeDetails?.workingHours || provider?.operatingHours}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {isCarpentryListing && fetchedTradeDetails && (
              <div className="p-3.5 rounded-2xl bg-[#FAF7EE]/40 space-y-2.5 text-xs">
                {fetchedTradeDetails.woodSpecialties && (
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Timber &amp; Woodwork Specialties
                    </span>
                    <span className="text-[#31372B] font-medium">{fetchedTradeDetails.woodSpecialties}</span>
                  </div>
                )}
                {fetchedTradeDetails.skills && fetchedTradeDetails.skills.length > 0 && (
                  <div className="text-xs text-[#31372B]">
                    Specialties: {fetchedTradeDetails.skills.join(' · ')}
                  </div>
                )}
                {fetchedTradeDetails.warrantyOffered && (
                  <div className="text-xs text-[#5C6355]">
                    Warranty: <strong className="text-[#31372B]">{fetchedTradeDetails.warrantyOffered}</strong>
                  </div>
                )}
              </div>
            )}

            {isArchitectureListing && fetchedTradeDetails && (
              <div className="p-3.5 rounded-2xl bg-[#FAF7EE]/40 space-y-2.5 text-xs">
                {fetchedTradeDetails.professionalRegistrationNo && (
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Provider-Submitted Registration ID
                    </span>
                    <span className="font-mono font-semibold text-[#31372B]">
                      {fetchedTradeDetails.professionalRegistrationNo}
                    </span>
                    <span className="text-xs text-[#5C6355] block">
                      Self-reported practice ID; statutory licensure or charter status is not independently verified by Findora.
                    </span>
                  </div>
                )}
                {fetchedTradeDetails.designSpecialties && fetchedTradeDetails.designSpecialties.length > 0 && (
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Architectural Specialties
                    </span>
                    <span className="text-[#31372B] font-medium">
                      {fetchedTradeDetails.designSpecialties.join(' · ')}
                    </span>
                  </div>
                )}
                {fetchedTradeDetails.consultationModes && fetchedTradeDetails.consultationModes.length > 0 && (
                  <div className="text-xs text-[#5C6355]">
                    Consultations:{' '}
                    <strong className="text-[#31372B] capitalize">
                      {fetchedTradeDetails.consultationModes.map((m) => m.replace('_', ' ')).join(' · ')}
                    </strong>
                    {fetchedTradeDetails.consultationFee != null && fetchedTradeDetails.consultationFee > 0 && (
                      <span>
                        {' '}
                        · Initial Briefing: {fetchedTradeDetails.nativeCurrency || 'LKR'}{' '}
                        {fetchedTradeDetails.consultationFee.toLocaleString()}
                      </span>
                    )}
                  </div>
                )}
                {fetchedTradeDetails.permitAssistanceScope && (
                  <div className="pt-2 text-xs text-[#5C6355]">
                    <strong className="text-[#31372B] block">Permit Drawing Assistance Scope</strong>
                    <span>{fetchedTradeDetails.permitAssistanceScope}</span>
                    <span className="block mt-1 text-xs">
                      Note: Drawing preparation support does not guarantee municipal council approval or regulatory clearance.
                    </span>
                  </div>
                )}
              </div>
            )}

            {isBeautyParlourListing && fetchedTradeDetails && (
              <div className="p-3.5 rounded-2xl bg-[#FAF7EE]/40 space-y-2.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Clientele Focus
                    </span>
                    <span className="text-[#31372B] font-medium capitalize">
                      {(fetchedTradeDetails.genderFocus || 'women').replace('_', ' ')}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Bridal &amp; Home Visits
                    </span>
                    <span className="text-[#31372B] font-medium">
                      {fetchedTradeDetails.bridalPackagesAvailable ? 'Bridal Dressing Available' : 'Beauty Parlour Services'}
                      {fetchedTradeDetails.homeVisitAvailable
                        ? ` · Home Visits (${fetchedTradeDetails.homeServiceRadiusKm || 15} km)`
                        : ' · In-Studio Only'}
                    </span>
                  </div>
                </div>
                {fetchedTradeDetails.specialties && fetchedTradeDetails.specialties.length > 0 && (
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Studio Specialties
                    </span>
                    <span className="text-[#31372B] font-medium">
                      {fetchedTradeDetails.specialties.join(' · ')}
                    </span>
                  </div>
                )}
                {fetchedTradeDetails.homeVisitAvailable && fetchedTradeDetails.homeServiceAreas && fetchedTradeDetails.homeServiceAreas.trim().length > 0 && (
                  <div className="pt-2 text-xs text-[#5C6355]">
                    <strong className="text-[#31372B] block">Home &amp; Venue Visit Coverage</strong>
                    <span>{fetchedTradeDetails.homeServiceAreas}</span>
                    {fetchedTradeDetails.homeVisitTravelFee != null && fetchedTradeDetails.homeVisitTravelFee > 0 && (
                      <span className="block mt-1 font-mono text-[#31372B] tabular-nums">
                        Travel fee: {fetchedTradeDetails.nativeCurrency || 'LKR'}{' '}
                        {fetchedTradeDetails.homeVisitTravelFee.toLocaleString()}
                      </span>
                    )}
                    {fetchedTradeDetails.homeVisitNotes && (
                      <span className="block mt-1">{fetchedTradeDetails.homeVisitNotes}</span>
                    )}
                  </div>
                )}
              </div>
            )}

            {isSalonListing && (fetchedTradeDetails || fetchedSalonStaff.length > 0) && (
              <div className="p-3.5 rounded-2xl bg-[#FAF7EE]/40 space-y-2.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Clientele Focus
                    </span>
                    <span className="text-[#31372B] font-medium capitalize">
                      {(fetchedTradeDetails?.genderFocus || 'unisex').replace('_', ' ')} Salon
                    </span>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Walk-Ins &amp; Slot Duration
                    </span>
                    <span className="text-[#31372B] font-medium">
                      {fetchedTradeDetails?.walkInsAccepted ? 'Walk-ins welcome' : 'By appointment'}
                      {fetchedTradeDetails?.slotDurationMinutes
                        ? ` · ${fetchedTradeDetails.slotDurationMinutes} min slots`
                        : ''}
                    </span>
                  </div>
                </div>
                {fetchedTradeDetails?.specialties && fetchedTradeDetails.specialties.length > 0 && (
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Salon Specialties
                    </span>
                    <span className="text-[#31372B] font-medium">
                      {fetchedTradeDetails.specialties.join(' · ')}
                    </span>
                  </div>
                )}
                {fetchedSalonStaff.length > 0 && (
                  <div className="pt-2 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#5C6355]">
                      <Users className="w-3.5 h-3.5 text-[#C93B2B]" />
                      <span>Active Stylists &amp; Barbers</span>
                    </div>
                    <p className="text-xs font-medium text-[#31372B]">
                      {fetchedSalonStaff
                        .map((member) => `${member.name}${member.roleTitle ? ` (${member.roleTitle})` : ''}`)
                        .join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            )}

            {isOtherServiceListing && fetchedTradeDetails && (
              <div className="p-3.5 rounded-2xl bg-[#FAF7EE]/40 space-y-2.5 text-xs">
                {fetchedTradeDetails.professionTitle && (
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Profession &amp; Trade Focus
                    </span>
                    <span className="text-[#31372B] font-semibold">{fetchedTradeDetails.professionTitle}</span>
                  </div>
                )}
                {fetchedTradeDetails.skills && fetchedTradeDetails.skills.length > 0 && (
                  <div className="text-xs text-[#31372B]">
                    <span className="text-[#5C6355]">Skills: </span>
                    {fetchedTradeDetails.skills.join(' · ')}
                  </div>
                )}
                {fetchedTradeDetails.languagesSpoken && fetchedTradeDetails.languagesSpoken.length > 0 && (
                  <div className="text-xs text-[#31372B]">
                    <span className="text-[#5C6355]">Languages: </span>
                    {fetchedTradeDetails.languagesSpoken.join(' · ')}
                  </div>
                )}
                {(fetchedTradeDetails.qualificationsSummary || fetchedTradeDetails.credentialReference) && (
                  <div className="pt-2 text-xs text-[#5C6355] space-y-1">
                    <div className="font-semibold text-[#31372B]">
                      Qualifications &amp; Credentials
                      {fetchedTradeDetails.credentialsVerifiedByPlatform
                        ? ' (Platform Verified)'
                        : ' (Self-Reported)'}
                    </div>
                    {fetchedTradeDetails.qualificationsSummary && (
                      <div className="text-[#31372B]">{fetchedTradeDetails.qualificationsSummary}</div>
                    )}
                    {fetchedTradeDetails.credentialReference && (
                      <div className="font-mono text-[#31372B]">Ref: {fetchedTradeDetails.credentialReference}</div>
                    )}
                    {!fetchedTradeDetails.credentialsVerifiedByPlatform && (
                      <div className="text-xs text-[#5C6355]">
                        Provided by the specialist for reference; not independently verified by Findora.
                      </div>
                    )}
                  </div>
                )}
                <div className="text-xs text-[#5C6355] flex flex-wrap gap-x-3 gap-y-1">
                  {fetchedTradeDetails.serviceAreas && (
                    <span>Coverage: <strong className="text-[#31372B]">{fetchedTradeDetails.serviceAreas}</strong></span>
                  )}
                  {fetchedTradeDetails.siteVisitAvailable && <span>· Site visits available</span>}
                  {fetchedTradeDetails.remoteConsultationAvailable && <span>· Remote consultation available</span>}
                  {fetchedTradeDetails.availabilityNotes && <span>· {fetchedTradeDetails.availabilityNotes}</span>}
                </div>
              </div>
            )}

            {isMechanicListing && fetchedTradeDetails && (
              <div className="p-3.5 rounded-2xl bg-[#FAF7EE]/40 space-y-2.5 text-xs">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#5C6355]">
                  <Wrench className="w-3.5 h-3.5 text-[#C93B2B]" />
                  <span>Workshop Capabilities</span>
                </div>
                {fetchedTradeDetails.vehicleSpecialties && (
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Vehicle &amp; Brand Specialties
                    </span>
                    <span className="text-[#31372B] font-medium">{fetchedTradeDetails.vehicleSpecialties}</span>
                  </div>
                )}
                {fetchedTradeDetails.acceptedVehicleTypes && fetchedTradeDetails.acceptedVehicleTypes.length > 0 && (
                  <div className="text-xs text-[#31372B] capitalize">
                    <span className="text-[#5C6355]">Vehicles serviced: </span>
                    {fetchedTradeDetails.acceptedVehicleTypes.map((v: string) => v.replace(/_/g, ' ')).join(' · ')}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Service Bays &amp; Diagnostics
                    </span>
                    <span className="font-semibold text-[#31372B] tabular-nums">
                      {fetchedTradeDetails.workshopBays || 1} {(fetchedTradeDetails.workshopBays || 1) === 1 ? 'bay' : 'bays'}
                      {fetchedTradeDetails.diagnosticsSupported ? ' · OBD diagnostics available' : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-[#5C6355] block">
                      Mobile Roadside &amp; Recovery
                    </span>
                    <span className="font-semibold text-[#31372B]">
                      {fetchedTradeDetails.mobileRoadsideAssistance ? 'Roadside callouts available' : 'In-workshop service'}
                      {fetchedTradeDetails.towingAvailable ? ' · Towing available' : ''}
                    </span>
                  </div>
                </div>
                {fetchedTradeDetails.warrantyPolicy && (
                  <div className="text-xs text-[#5C6355]">
                    Workmanship Warranty: <strong className="text-[#31372B]">{fetchedTradeDetails.warrantyPolicy}</strong>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Public Salon Service Packages */}
          {isSalonListing && fetchedSalonPackages.length > 0 && (
            <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2">
                  <Scissors className="w-4 h-4 text-[#C93B2B]" />
                  <h2 className="font-editorial text-lg font-bold text-[#31372B]">
                    Salon Service Packages
                  </h2>
                </div>
                <span className="text-xs text-[#5C6355] font-mono tabular-nums">
                  {fetchedSalonPackages.length} {fetchedSalonPackages.length === 1 ? 'package' : 'packages'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fetchedSalonPackages.map((pkg) => {
                  const isPicked = selectedPackageId === pkg.id;
                  return (
                    <div
                      key={pkg.id}
                      className={`glass-card glass-card-hover rounded-2xl overflow-hidden flex flex-col justify-between transition-all ${
                        isPicked ? 'bg-[#FAF7EE]/85 shadow-[0_14px_32px_-12px_rgba(249,92,75,0.38),inset_0_1px_0_rgba(255,255,255,0.9)]' : ''
                      }`}
                    >
                      <div>
                        {pkg.imageUrl && (
                          <div className="aspect-16/9 bg-[#F6F4F1]/65">
                            <img src={pkg.imageUrl} alt={pkg.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="p-4 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-medium capitalize text-[#C93B2B]">
                                {pkg.packageCategory.replace(/_/g, ' ')}
                              </div>
                              <div className="font-bold text-[#31372B] text-sm">{pkg.title}</div>
                            </div>
                            <div className="text-right font-mono font-bold text-[#31372B] shrink-0 tabular-nums">
                              {pkg.pricingType === 'quote' || pkg.price <= 0
                                ? 'Quote Required'
                                : `${pkg.currency} ${pkg.price.toLocaleString()}`}
                            </div>
                          </div>
                          {pkg.description && (
                            <p className="text-xs text-[#5C6355]">{pkg.description}</p>
                          )}
                          {pkg.inclusions.length > 0 && (
                            <ul className="space-y-1 text-xs text-[#31372B] pt-2">
                              {pkg.inclusions.map((inc, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#C93B2B] shrink-0 mt-0.5" />
                                  <span>{inc}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {pkg.durationMinutes != null && pkg.durationMinutes > 0 && (
                            <div className="text-xs text-[#5C6355] tabular-nums">{pkg.durationMinutes} mins total</div>
                          )}
                        </div>
                      </div>
                      <div className="px-4 pb-4">
                        <button
                          type="button"
                          onClick={() => setSelectedPackageId(isPicked ? '' : pkg.id)}
                          className={`w-full min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                            isPicked
                              ? 'findora-btn-obsidian'
                              : 'glass-btn-secondary text-[#31372B]'
                          }`}
                        >
                          {isPicked ? 'Selected for Appointment' : 'Select Package for Request'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Public Beauty & Bridal Packages */}
          {isBeautyParlourListing && fetchedBeautyPackages.length > 0 && (
            <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C93B2B]" />
                  <h2 className="font-editorial text-lg font-bold text-[#31372B]">
                    Bridal &amp; Beauty Packages
                  </h2>
                </div>
                <span className="text-xs text-[#5C6355] font-mono tabular-nums">
                  {fetchedBeautyPackages.length} {fetchedBeautyPackages.length === 1 ? 'package' : 'packages'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fetchedBeautyPackages.map((pkg) => {
                  const isPicked = selectedPackageId === pkg.id;
                  return (
                    <div
                      key={pkg.id}
                      className={`glass-card glass-card-hover rounded-2xl overflow-hidden flex flex-col justify-between transition-all ${
                        isPicked ? 'bg-[#FAF7EE]/85 shadow-[0_14px_32px_-12px_rgba(249,92,75,0.38),inset_0_1px_0_rgba(255,255,255,0.9)]' : ''
                      }`}
                    >
                      <div>
                        {pkg.imageUrl && (
                          <div className="aspect-16/9 bg-[#F6F4F1]/65">
                            <img src={pkg.imageUrl} alt={pkg.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="p-4 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-medium capitalize text-[#C93B2B]">
                                {pkg.packageCategory.replace(/_/g, ' ')}
                              </div>
                              <div className="font-bold text-[#31372B] text-sm">{pkg.title}</div>
                            </div>
                            <div className="text-right font-mono font-bold text-[#31372B] shrink-0 tabular-nums">
                              {pkg.pricingType === 'quote' || pkg.price <= 0
                                ? 'Quote Required'
                                : `${pkg.currency} ${pkg.price.toLocaleString()}`}
                            </div>
                          </div>
                          {pkg.description && (
                            <p className="text-xs text-[#5C6355]">{pkg.description}</p>
                          )}
                          {pkg.inclusions.length > 0 && (
                            <ul className="space-y-1 text-xs text-[#31372B] pt-2">
                              {pkg.inclusions.map((inc, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#C93B2B] shrink-0 mt-0.5" />
                                  <span>{inc}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          <div className="text-xs text-[#5C6355] flex flex-wrap gap-x-2 tabular-nums">
                            {pkg.durationMinutes != null && pkg.durationMinutes > 0 && <span>{pkg.durationMinutes} mins</span>}
                            {pkg.homeServiceAvailable && <span>· Home / Venue Eligible</span>}
                          </div>
                        </div>
                      </div>
                      <div className="px-4 pb-4">
                        <button
                          type="button"
                          onClick={() => setSelectedPackageId(isPicked ? '' : pkg.id)}
                          className={`w-full min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                            isPicked
                              ? 'findora-btn-obsidian'
                              : 'glass-btn-secondary text-[#31372B]'
                          }`}
                        >
                          {isPicked ? 'Selected for Appointment' : 'Select Package for Request'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Published Portfolio Showcase (Architect, Beauty Parlour, OR Carpenter) */}
          {fetchedPortfolio.length > 0 && (
            <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2">
                  {isArchitectureListing ? (
                    <Compass className="w-4 h-4 text-[#C93B2B]" />
                  ) : isBeautyParlourListing ? (
                    <Sparkles className="w-4 h-4 text-[#C93B2B]" />
                  ) : isSalonListing ? (
                    <Scissors className="w-4 h-4 text-[#C93B2B]" />
                  ) : isOtherServiceListing ? (
                    <Briefcase className="w-4 h-4 text-[#C93B2B]" />
                  ) : (
                    <Hammer className="w-4 h-4 text-[#C93B2B]" />
                  )}
                  <h2 className="font-editorial text-lg font-bold text-[#31372B]">
                    {isArchitectureListing
                      ? 'Published Architectural Portfolio & Design Samples'
                      : isBeautyParlourListing
                        ? 'Published Bridal & Beauty Portfolio'
                        : isSalonListing
                          ? 'Salon Portfolio & Lookbook'
                          : isOtherServiceListing
                            ? 'Completed Work Portfolio'
                            : 'Completed Woodwork Portfolio'}
                  </h2>
                </div>
                <span className="text-xs text-[#5C6355] font-mono tabular-nums">
                  {fetchedPortfolio.length} {fetchedPortfolio.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fetchedPortfolio.map((item: any) => (
                  <div
                    key={item.id}
                    className="glass-card glass-card-hover rounded-2xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-4/3 bg-[#F6F4F1]/65">
                      <img src={item.imageUrl} alt={item.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    </div>
                    <div className="p-3.5 space-y-1 text-xs">
                      <div className="font-bold text-[#31372B]">{item.title}</div>
                      {item.description && <p className="text-xs text-[#5C6355] line-clamp-2">{item.description}</p>}
                      <div className="text-xs text-[#5C6355] flex flex-wrap gap-x-1.5">
                        {isArchitectureListing ? (
                          <>
                            {item.itemType && <span className="capitalize">{String(item.itemType).replace(/_/g, ' ')}</span>}
                            {item.projectCategory && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize">{item.projectCategory}</span>
                              </>
                            )}
                            {item.locationLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.locationLabel}</span>
                              </>
                            )}
                            {item.areaSqm != null && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{item.areaSqm} sqm</span>
                              </>
                            )}
                          </>
                        ) : (isBeautyParlourListing || isSalonListing || isOtherServiceListing) ? (
                          <>
                            {(item.category || item.categoryLabel) && (
                              <span className="capitalize">{String(item.category || item.categoryLabel).replace(/_/g, ' ')}</span>
                            )}
                            {item.completionDate && (
                              <>
                                {(item.category || item.categoryLabel) && <span aria-hidden="true">·</span>}
                                <span className="font-mono tabular-nums">{String(item.completionDate).slice(0, 10)}</span>
                              </>
                            )}
                            {item.locationLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.locationLabel}</span>
                              </>
                            )}
                            {Array.isArray(item.tags || item.styleTags) && (item.tags || item.styleTags).length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{(item.tags || item.styleTags).slice(0, 3).join(', ')}</span>
                              </>
                            )}
                          </>
                        ) : (
                          <>
                            {item.woodType && <span>{item.woodType}</span>}
                            {item.dimensions && (
                              <>
                                {item.woodType && <span aria-hidden="true">·</span>}
                                <span>{item.dimensions}</span>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Sticky Pricing & Booking Request Card */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 findora-glass-elevated rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between pb-2 gap-3">
            <div>
              <div className="text-xs text-[#5C6355] font-medium">
                {priceTypeLabel}
              </div>
              <div className="text-2xl font-bold text-[#31372B] font-mono tabular-nums mt-0.5">
                {formattedPrice}
              </div>
              {service.unit && (
                <div className="text-xs text-[#5C6355] mt-0.5">per {service.unit}</div>
              )}
              {(service.estimatedDurationText || service.serviceAreaText) && (
                <div className="text-xs text-[#5C6355] mt-1">
                  {[service.estimatedDurationText, service.serviceAreaText].filter(Boolean).join(' · ')}
                </div>
              )}
            </div>

            {providerPhone && (
              <a
                href={`tel:${providerPhone.replace(/\s+/g, '')}`}
                className="min-h-[40px] px-4 py-2 findora-btn-obsidian text-xs font-bold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Phone className="w-3.5 h-3.5 text-[#F95C4B]" />
                <span>Call Now</span>
              </a>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#31372B]">
              <Calendar className="w-4 h-4 text-[#C93B2B]" />
              <span>Request Appointment / Quote</span>
            </div>

            {inquirySent ? (
              <div className="p-5 bg-emerald-500/12 backdrop-blur-md rounded-2xl text-center space-y-2 shadow-[0_10px_28px_-12px_rgba(16,185,129,0.24)]">
                <CheckCircle2 className="w-7 h-7 text-emerald-700 mx-auto" />
                <div className="text-sm font-bold text-[#31372B]">Inquiry Sent</div>
                <p className="text-xs text-[#5C6355]">
                  {providerName || 'The provider'} has received your request and will contact you at {customerContact}.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setInquirySent(false);
                    setCustomerMessage('');
                  }}
                  className="mt-1 text-xs font-bold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  Send another inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendInquiry} className="space-y-3">
                <div>
                  <label htmlFor="srv-booking-name" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                    Your Name
                  </label>
                  <input
                    id="srv-booking-name"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full name"
                    className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                  />
                </div>

                <div>
                  <label htmlFor="srv-booking-phone" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                    Contact Phone / WhatsApp <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="srv-booking-phone"
                    type="text"
                    required
                    value={customerContact}
                    onChange={(e) => setCustomerContact(e.target.value)}
                    placeholder="e.g. +94 77 123 4567"
                    className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                  />
                </div>

                <div>
                  <label htmlFor="srv-booking-address" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                    Service Location / Address
                  </label>
                  <input
                    id="srv-booking-address"
                    type="text"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Neighborhood, city, or street address"
                    className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                  />
                </div>

                {isArchitectureListing ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="srv-arch-plot" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Plot Size / Estimated Floor Area
                      </label>
                      <input
                        id="srv-arch-plot"
                        type="text"
                        value={projectDimensions}
                        onChange={(e) => setProjectDimensions(e.target.value)}
                        placeholder="e.g. 12 perches / 2,600 sq.ft"
                        className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                      />
                    </div>
                    <div>
                      <label htmlFor="srv-arch-budget" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Target Budget ({service.currency || 'LKR'}, optional)
                      </label>
                      <input
                        id="srv-arch-budget"
                        type="number"
                        min={0}
                        value={estimatedBudget}
                        onChange={(e) => setEstimatedBudget(e.target.value)}
                        placeholder="e.g. 15000000"
                        className="w-full px-3.5 py-2.5 glass-input text-xs font-mono text-[#31372B] tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="srv-booking-visit" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Preferred Consultation Date
                      </label>
                      <input
                        id="srv-booking-visit"
                        type="date"
                        value={preferredVisitDate}
                        onChange={(e) => setPreferredVisitDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                      />
                    </div>
                    <div>
                      <label htmlFor="srv-arch-time" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Preferred Time &amp; Mode
                      </label>
                      <input
                        id="srv-arch-time"
                        type="text"
                        value={preferredConsultationSlot}
                        onChange={(e) => setPreferredConsultationSlot(e.target.value)}
                        placeholder="e.g. Weekday mornings via video"
                        className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                      />
                    </div>
                  </div>
                ) : isBeautyParlourListing ? (
                  <div className="space-y-3 pt-1">
                    <div>
                      <span className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Appointment Location Mode
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { value: 'in_parlour' as BeautyServiceMode, label: 'In Parlour', enabled: true },
                          { value: 'home_visit' as BeautyServiceMode, label: 'Home Visit', enabled: offersHomeVisits },
                          { value: 'event_venue' as BeautyServiceMode, label: 'Bridal / Venue', enabled: true }
                        ].map((modeOpt) => (
                          <button
                            key={modeOpt.value}
                            type="button"
                            disabled={!modeOpt.enabled}
                            onClick={() => setServiceMode(modeOpt.value)}
                            className={`min-h-[38px] px-2.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
                              serviceMode === modeOpt.value
                                ? 'findora-btn-obsidian'
                                : 'glass-btn-secondary text-[#31372B]'
                            }`}
                          >
                            {modeOpt.label}
                          </button>
                        ))}
                      </div>
                      {!offersHomeVisits && (
                        <p className="text-xs text-[#5C6355] mt-1.5">
                          This studio currently accepts home visits only if enabled on the selected service or package.
                        </p>
                      )}
                    </div>

                    {fetchedBeautyPackages.length > 0 && (
                      <div>
                        <label htmlFor="srv-beauty-pkg" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                          Package Selection (Optional)
                        </label>
                        <select
                          id="srv-beauty-pkg"
                          value={selectedPackageId}
                          onChange={(e) => setSelectedPackageId(e.target.value)}
                          className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                        >
                          <option value="">Book this single service ({service.title})</option>
                          {fetchedBeautyPackages.map((pkg) => (
                            <option key={pkg.id} value={pkg.id}>
                              {pkg.title} ·{' '}
                              {pkg.pricingType === 'quote' || pkg.price <= 0
                                ? 'Quote Required'
                                : `${pkg.currency} ${pkg.price.toLocaleString()}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="srv-booking-visit" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                          Preferred Date
                        </label>
                        <input
                          id="srv-booking-visit"
                          type="date"
                          value={preferredVisitDate}
                          onChange={(e) => setPreferredVisitDate(e.target.value)}
                          className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                        />
                      </div>
                      <div>
                        <label htmlFor="srv-beauty-time" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                          Preferred Time Window
                        </label>
                        <input
                          id="srv-beauty-time"
                          type="text"
                          value={preferredConsultationSlot}
                          onChange={(e) => setPreferredConsultationSlot(e.target.value)}
                          placeholder="e.g. 9:30 AM or morning"
                          className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                        />
                      </div>
                    </div>

                    {(serviceMode === 'event_venue' ||
                      selectedPackageObj?.packageCategory === 'bridal' ||
                      selectedPackageObj?.packageCategory === 'pre_bridal' ||
                      String(service.subcategory || service.title || '').toLowerCase().includes('bridal')) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                        <div>
                          <label htmlFor="srv-beauty-event-date" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                            Wedding / Event Date
                          </label>
                          <input
                            id="srv-beauty-event-date"
                            type="date"
                            value={eventDate}
                            onChange={(e) => setEventDate(e.target.value)}
                            className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                          />
                        </div>
                        <div>
                          <label htmlFor="srv-beauty-venue" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                            Ceremony / Dressing Venue
                          </label>
                          <input
                            id="srv-beauty-venue"
                            type="text"
                            value={eventVenue}
                            onChange={(e) => setEventVenue(e.target.value)}
                            placeholder="Hotel, hall, or residence"
                            className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                          />
                        </div>
                      </div>
                    )}

                    <div className="pt-2 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setShowBeautyPrefs((prev) => !prev)}
                        className="w-full flex items-center justify-between gap-2 text-left text-xs font-bold text-[#31372B] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-[#C93B2B]" />
                          <span>Optional Skin, Allergy &amp; Shade Notes</span>
                        </span>
                        <span className="text-xs font-semibold text-[#C93B2B]">
                          {showBeautyPrefs ? 'Hide' : 'Add'}
                        </span>
                      </button>

                      {showBeautyPrefs && (
                        <div className="space-y-2.5 pt-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label htmlFor="srv-beauty-skin" className="block text-xs font-semibold text-[#31372B] mb-1">
                                Skin Type (Optional)
                              </label>
                              <input
                                id="srv-beauty-skin"
                                type="text"
                                value={skinType}
                                onChange={(e) => setSkinType(e.target.value)}
                                placeholder="e.g. Dry, Combination, Sensitive"
                                className="w-full px-3 py-2 glass-input text-xs text-[#31372B]"
                              />
                            </div>
                            <div>
                              <label htmlFor="srv-beauty-allergies" className="block text-xs font-semibold text-[#31372B] mb-1">
                                Allergies / Sensitivities (Optional)
                              </label>
                              <input
                                id="srv-beauty-allergies"
                                type="text"
                                value={allergiesOrSensitivities}
                                onChange={(e) => setAllergiesOrSensitivities(e.target.value)}
                                placeholder="e.g. Fragrance, latex, henna sensitivity"
                                className="w-full px-3 py-2 glass-input text-xs text-[#31372B]"
                              />
                            </div>
                          </div>
                          <div>
                            <label htmlFor="srv-beauty-hair" className="block text-xs font-semibold text-[#31372B] mb-1">
                              Hair Type / Styling Notes (Optional)
                            </label>
                            <input
                              id="srv-beauty-hair"
                              type="text"
                              value={hairTypeOrNotes}
                              onChange={(e) => setHairTypeOrNotes(e.target.value)}
                              placeholder="e.g. Long wavy hair, traditional bun or floral extension"
                              className="w-full px-3 py-2 glass-input text-xs text-[#31372B]"
                            />
                          </div>
                          <div>
                            <label htmlFor="srv-beauty-shade" className="block text-xs font-semibold text-[#31372B] mb-1">
                              Makeup / Shade Preferences (Optional)
                            </label>
                            <input
                              id="srv-beauty-shade"
                              type="text"
                              value={styleOrShadePreferences}
                              onChange={(e) => setStyleOrShadePreferences(e.target.value)}
                              placeholder="e.g. Soft natural dewy finish, Kandyan bridal drape"
                              className="w-full px-3 py-2 glass-input text-xs text-[#31372B]"
                            />
                          </div>
                          <div>
                            <label htmlFor="srv-beauty-skin-notes" className="block text-xs font-semibold text-[#31372B] mb-1">
                              Additional Care Notes (Optional)
                            </label>
                            <textarea
                              id="srv-beauty-skin-notes"
                              rows={2}
                              value={skinNotes}
                              onChange={(e) => setSkinNotes(e.target.value)}
                              placeholder="Any patch test or skin prep notes you want kept private..."
                              className="w-full px-3 py-2 glass-input text-xs text-[#31372B]"
                            />
                          </div>

                          <label className="flex items-start gap-2 text-xs text-[#31372B] glass-surface rounded-xl p-3 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={privacyConsentGiven}
                              onChange={(e) => setPrivacyConsentGiven(e.target.checked)}
                              className="mt-0.5 rounded accent-[#F95C4B] focus:ring-[#F95C4B]"
                            />
                            <span>
                              I explicitly consent to Findora storing these optional skin, allergy, and style preference notes privately so {providerName || 'the beauty studio'} can prepare safely for my appointment.
                            </span>
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                ) : isSalonListing ? (
                  <div className="space-y-3 pt-1">
                    {fetchedSalonPackages.length > 0 && (
                      <div>
                        <label htmlFor="srv-salon-pkg" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                          Package Selection (Optional)
                        </label>
                        <select
                          id="srv-salon-pkg"
                          value={selectedPackageId}
                          onChange={(e) => setSelectedPackageId(e.target.value)}
                          className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                        >
                          <option value="">Book this single service ({service.title})</option>
                          {fetchedSalonPackages.map((pkg) => (
                            <option key={pkg.id} value={pkg.id}>
                              {pkg.title} ·{' '}
                              {pkg.pricingType === 'quote' || pkg.price <= 0
                                ? 'Quote Required'
                                : `${pkg.currency} ${pkg.price.toLocaleString()}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {fetchedSalonStaff.length > 0 && (
                      <div>
                        <label htmlFor="srv-salon-staff" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                          Preferred Stylist / Barber (Optional)
                        </label>
                        <select
                          id="srv-salon-staff"
                          value={selectedStaffMemberId}
                          onChange={(e) => setSelectedStaffMemberId(e.target.value)}
                          className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                        >
                          <option value="">Any available stylist</option>
                          {fetchedSalonStaff.map((member) => (
                            <option key={member.id} value={member.id}>
                              {member.name}
                              {member.roleTitle ? ` (${member.roleTitle})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="srv-salon-date" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                          Preferred Appointment Date
                        </label>
                        <input
                          id="srv-salon-date"
                          type="date"
                          value={preferredVisitDate}
                          onChange={(e) => setPreferredVisitDate(e.target.value)}
                          className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                        />
                      </div>
                      <div>
                        <label htmlFor="srv-salon-time" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                          Preferred Time Slot
                        </label>
                        <input
                          id="srv-salon-time"
                          type="text"
                          value={preferredConsultationSlot}
                          onChange={(e) => setPreferredConsultationSlot(e.target.value)}
                          placeholder="e.g. 10:30 AM or afternoon"
                          className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                        />
                      </div>
                    </div>
                  </div>
                ) : isMechanicListing ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label htmlFor="srv-mech-vehicle" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Vehicle Make &amp; Model
                      </label>
                      <div className="relative">
                        <Car className="w-3.5 h-3.5 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="srv-mech-vehicle"
                          type="text"
                          value={vehicleMakeModel}
                          onChange={(e) => setVehicleMakeModel(e.target.value)}
                          placeholder="e.g. Toyota Aqua 2018"
                          className="w-full pl-8 pr-3 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="srv-mech-plate" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Registration Plate (Optional)
                      </label>
                      <input
                        id="srv-mech-plate"
                        type="text"
                        value={vehiclePlate}
                        onChange={(e) => setVehiclePlate(e.target.value)}
                        placeholder="e.g. CAB-4821"
                        className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                      />
                    </div>
                    <div>
                      <label htmlFor="srv-mech-date" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Preferred Drop-off Date
                      </label>
                      <input
                        id="srv-mech-date"
                        type="date"
                        value={preferredVisitDate}
                        onChange={(e) => setPreferredVisitDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                      />
                    </div>
                    <div>
                      <label htmlFor="srv-mech-time" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Preferred Time Slot
                      </label>
                      <input
                        id="srv-mech-time"
                        type="text"
                        value={preferredConsultationSlot}
                        onChange={(e) => setPreferredConsultationSlot(e.target.value)}
                        placeholder="e.g. 9:00 AM morning"
                        className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                      />
                    </div>
                  </div>
                ) : (isCarpentryListing || service.priceType === 'quote') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="srv-booking-dimensions" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Dimensions / Size
                      </label>
                      <input
                        id="srv-booking-dimensions"
                        type="text"
                        value={projectDimensions}
                        onChange={(e) => setProjectDimensions(e.target.value)}
                        placeholder="e.g. 200 x 90 cm"
                        className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                      />
                    </div>
                    <div>
                      <label htmlFor="srv-booking-visit" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Preferred Site Visit
                      </label>
                      <input
                        id="srv-booking-visit"
                        type="date"
                        value={preferredVisitDate}
                        onChange={(e) => setPreferredVisitDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="srv-booking-materials" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                        Preferred Wood / Finish
                      </label>
                      <input
                        id="srv-booking-materials"
                        type="text"
                        value={materialsPreference}
                        onChange={(e) => setMaterialsPreference(e.target.value)}
                        placeholder="e.g. Solid Teak, Mahogany, Matte Natural Lacquer"
                        className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="srv-booking-notes" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                    Requirements / Preferred Timing
                  </label>
                  <textarea
                    id="srv-booking-notes"
                    rows={3}
                    value={customerMessage}
                    onChange={(e) => setCustomerMessage(e.target.value)}
                    placeholder="Describe your service need, preferred date/time, or questions..."
                    className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                  />
                </div>

                {inquiryError && (
                  <div className="p-3 bg-red-500/10 backdrop-blur-md rounded-xl text-xs text-red-700 flex items-start gap-2 shadow-[0_6px_18px_-8px_rgba(220,38,38,0.22)]" role="alert">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{inquiryError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[44px] py-2.5 px-4 findora-btn-coral disabled:opacity-60 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSubmitting ? 'Submitting Request...' : 'Send Request to Provider'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Full-Width User Ratings & Comments Section */}
      <ListingReviewsSection
        listingType="service"
        listingId={service.id}
        listingTitle={service.title}
        initialAverageRating={service.averageRating}
        initialReviewCount={service.reviewCount}
        onSummaryChange={setLiveSummary}
      />
    </div>
  );
};

export default ServiceDetailView;
