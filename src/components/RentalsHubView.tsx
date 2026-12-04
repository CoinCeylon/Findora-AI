import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Car,
  Check,
  CheckCircle2,
  ChevronLeft,
  Compass,
  Download,
  ExternalLink,
  FileCheck2,
  Filter,
  GitCompare,
  Home,
  Layers,
  Loader2,
  Map as MapIcon,
  MapPin,
  Mic,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GEO_DISTRICTS } from '../data/sriLankaLocations';
import { ImageKitService } from '../services/imageKitService';
import {
  calculateHaversineKm,
  calculatePolygonAreaMetrics,
  calculateRentalSimulation,
  RentalService,
  type LatLngPoint,
  type ParsedRentalFilters,
  type RentalBillingUnit,
  type RentalBookingAgreement,
  type RentalCategory,
  type RentalListing,
} from '../services/rentalService';
import { PriceDisplay } from './PriceDisplay';
import { RealGoogleMapPinPicker, type GoogleMapPinPickerResult } from './RealGoogleMapPinPicker';
import { RentalsHubMap, type CommuteTargetState } from './RentalsHubMap';
import { UnifiedVoiceModal } from './UnifiedVoiceModal';

type HubWorkspaceTab = 'browse' | 'bookings' | 'wizard';

function formatIsoDateInput(daysFromNow: number): string {
  const d = new Date(Date.now() + daysFromNow * 86400000);
  return d.toISOString().slice(0, 10);
}

function getCategoryLabel(cat: RentalCategory): string {
  if (cat === 'home') return 'Home / Apartment';
  if (cat === 'land') return 'Land / Plot';
  return 'Vehicle';
}

function getBillingUnitLabel(unit: RentalBillingUnit): string {
  if (unit === 'hour') return 'hr';
  if (unit === 'day') return 'day';
  if (unit === 'month') return 'mo';
  return 'yr';
}

export const RentalsHubView: React.FC = () => {
  const { currentUser, setActiveView } = useApp();

  const [activeTab, setActiveTab] = useState<HubWorkspaceTab>('browse');
  const [listings, setListings] = useState<RentalListing[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [tablesReady, setTablesReady] = useState<boolean>(true);
  const [migrationFile, setMigrationFile] = useState<string>('supabase/migrations/20261206000000_smart_rental_hub.sql');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Search & Filter states
  const [searchInput, setSearchInput] = useState<string>('');
  const [isAiParsing, setIsAiParsing] = useState<boolean>(false);
  const [aiParseSummary, setAiParseSummary] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<RentalCategory | ''>('');
  const [districtFilter, setDistrictFilter] = useState<string>('');
  const [maxPriceFilter, setMaxPriceFilter] = useState<number | null>(null);
  const [minPriceFilter, setMinPriceFilter] = useState<number | null>(null);
  const [billingUnitFilter, setBillingUnitFilter] = useState<RentalBillingUnit | ''>('');
  const [bedroomsFilter, setBedroomsFilter] = useState<number | null>(null);
  const [zoningFilter, setZoningFilter] = useState<string>('');
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState<string>('');
  const [withDriverFilter, setWithDriverFilter] = useState<boolean | null>(null);
  const [furnishedFilter, setFurnishedFilter] = useState<boolean | null>(null);
  const [keywordFilter, setKeywordFilter] = useState<string>('');

  // Commute Radius Tool
  const [commuteMode, setCommuteMode] = useState<boolean>(false);
  const [commuteTarget, setCommuteTarget] = useState<CommuteTargetState | null>(null);

  // Voice modal
  const [isVoiceOpen, setIsVoiceOpen] = useState<boolean>(false);

  // Selection, Map & Mobile layout
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [hoveredListingId, setHoveredListingId] = useState<string | null>(null);
  const [mobileDisplayMode, setMobileDisplayMode] = useState<'list' | 'map'>('list');

  // Detail & Simulator Drawer state
  const [detailListing, setDetailListing] = useState<RentalListing | null>(null);
  const [simStartDate, setSimStartDate] = useState<string>(formatIsoDateInput(1));
  const [simEndDate, setSimEndDate] = useState<string>(formatIsoDateInput(4));
  const [simDurationUnits, setSimDurationUnits] = useState<number>(6);
  const [simWithDriver, setSimWithDriver] = useState<boolean>(false);
  const [simEstimatedKm, setSimEstimatedKm] = useState<number>(350);
  const [isBookingSubmitting, setIsBookingSubmitting] = useState<boolean>(false);
  const [bookingFeedback, setBookingFeedback] = useState<string | null>(null);

  // Compare state (max 3)
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState<boolean>(false);

  // Bookings & Digital Agreement Modal
  const [bookings, setBookings] = useState<RentalBookingAgreement[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState<boolean>(false);
  const [activeAgreementBooking, setActiveAgreementBooking] = useState<RentalBookingAgreement | null>(null);
  const [sealTxHashInput, setSealTxHashInput] = useState<string>('');
  const [isSealingBlockchain, setIsSealingBlockchain] = useState<boolean>(false);
  const [sealResult, setSealResult] = useState<any>(null);
  const [sealError, setSealError] = useState<string | null>(null);

  // Owner Listing Wizard (3 Steps)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [wizCategory, setWizCategory] = useState<RentalCategory>('home');
  const [wizTitle, setWizTitle] = useState<string>('');
  const [wizDescription, setWizDescription] = useState<string>('');
  const [wizImages, setWizImages] = useState<string[]>([]);
  const [wizImageUrlInput, setWizImageUrlInput] = useState<string>('');
  const [wizUploadingPhoto, setWizUploadingPhoto] = useState<boolean>(false);
  const [wizAiInspecting, setWizAiInspecting] = useState<boolean>(false);
  const [wizAiSpecs, setWizAiSpecs] = useState<Record<string, any>>({});
  const [wizVideoUrl, setWizVideoUrl] = useState<string>('');

  const [wizLocation, setWizLocation] = useState<{
    district: string;
    city: string;
    latitude: number;
    longitude: number;
    formattedAddress: string;
  }>({
    district: 'Colombo',
    city: 'Colombo',
    latitude: 6.9271,
    longitude: 79.8612,
    formattedAddress: 'Colombo, Sri Lanka',
  });
  const [showLocationPicker, setShowLocationPicker] = useState<boolean>(false);
  const [wizPolygon, setWizPolygon] = useState<LatLngPoint[]>([]);

  // Step 3 category specs & pricing
  const [wizPriceLkr, setWizPriceLkr] = useState<string>('45000');
  const [wizBillingUnit, setWizBillingUnit] = useState<RentalBillingUnit>('month');
  const [wizDepositLkr, setWizDepositLkr] = useState<string>('90000');
  const [wizMinDuration, setWizMinDuration] = useState<string>('1');

  // Home specs
  const [wizBedrooms, setWizBedrooms] = useState<number>(2);
  const [wizBathrooms, setWizBathrooms] = useState<number>(1);
  const [wizSqft, setWizSqft] = useState<number>(1100);
  const [wizFurnished, setWizFurnished] = useState<boolean>(true);
  const [wizParking, setWizParking] = useState<boolean>(true);
  const [wizAc, setWizAc] = useState<boolean>(false);
  const [wizUtilitiesInc, setWizUtilitiesInc] = useState<boolean>(false);

  // Land specs
  const [wizZoning, setWizZoning] = useState<'commercial' | 'agricultural' | 'residential' | 'mixed'>('residential');
  const [wizPerches, setWizPerches] = useState<number>(20);
  const [wizRoadAccessFt, setWizRoadAccessFt] = useState<number>(20);
  const [wizWaterPower, setWizWaterPower] = useState<boolean>(true);

  // Vehicle specs
  const [wizVehicleType, setWizVehicleType] = useState<'car' | 'suv' | 'van' | 'tuk_tuk' | 'motorbike' | 'truck' | 'bus'>('car');
  const [wizTransmission, setWizTransmission] = useState<'automatic' | 'manual'>('automatic');
  const [wizFuelType, setWizFuelType] = useState<'petrol' | 'diesel' | 'hybrid' | 'electric'>('hybrid');
  const [wizSeats, setWizSeats] = useState<number>(4);
  const [wizWithDriverAvail, setWizWithDriverAvail] = useState<boolean>(true);
  const [wizDriverDailyRate, setWizDriverDailyRate] = useState<number>(4500);
  const [wizDailyKmLimit, setWizDailyKmLimit] = useState<number>(120);
  const [wizExtraKmRate, setWizExtraKmRate] = useState<number>(95);

  const [wizSubmitting, setWizSubmitting] = useState<boolean>(false);
  const [wizError, setWizError] = useState<string | null>(null);
  const [wizSuccess, setWizSuccess] = useState<string | null>(null);

  const loadListings = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const result = await RentalService.fetchRentals({
        category: categoryFilter,
        district: districtFilter,
        minPrice: minPriceFilter,
        maxPrice: maxPriceFilter,
        billingUnit: billingUnitFilter,
        bedrooms: bedroomsFilter,
        zoning: zoningFilter,
        vehicleType: vehicleTypeFilter,
        withDriver: withDriverFilter,
        furnished: furnishedFilter,
        q: keywordFilter,
        commuteLat: commuteTarget?.lat,
        commuteLng: commuteTarget?.lng,
        commuteRadiusKm: commuteTarget?.radiusKm,
      });
      setTablesReady(result.tablesReady);
      if (result.migrationFile) setMigrationFile(result.migrationFile);
      setListings(result.listings || []);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Unable to load rentals right now.');
    } finally {
      setLoading(false);
    }
  }, [
    categoryFilter,
    districtFilter,
    minPriceFilter,
    maxPriceFilter,
    billingUnitFilter,
    bedroomsFilter,
    zoningFilter,
    vehicleTypeFilter,
    withDriverFilter,
    furnishedFilter,
    keywordFilter,
    commuteTarget,
  ]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  const loadMyBookings = useCallback(async () => {
    if (!currentUser) {
      setBookings([]);
      return;
    }
    setBookingsLoading(true);
    try {
      const resp = await RentalService.fetchMyRentalBookings();
      setTablesReady(resp.tablesReady);
      setBookings(resp.bookings || []);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Unable to load rental bookings.');
    } finally {
      setBookingsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (activeTab === 'bookings') {
      loadMyBookings();
    }
  }, [activeTab, loadMyBookings]);

  // Apply parsed AI query filters
  const applyParsedFilters = (parsed: ParsedRentalFilters) => {
    setCategoryFilter(parsed.category || '');
    setDistrictFilter(parsed.district || '');
    setMinPriceFilter(parsed.minPrice || null);
    setMaxPriceFilter(parsed.maxPrice || null);
    setBillingUnitFilter(parsed.billingUnit || '');
    setBedroomsFilter(parsed.bedrooms || null);
    setZoningFilter(parsed.zoning || '');
    setVehicleTypeFilter(parsed.vehicleType || '');
    setWithDriverFilter(parsed.withDriver);
    setFurnishedFilter(parsed.furnished);
    setKeywordFilter(
      !parsed.category && !parsed.district && !parsed.maxPrice && !parsed.commuteTarget
        ? (parsed.keywords || []).join(' ')
        : ''
    );
    if (parsed.commuteTarget) {
      setCommuteTarget(parsed.commuteTarget);
    }
    setAiParseSummary(parsed.summary || null);
  };

  const handleAiSearch = async (rawText?: string) => {
    const q = (rawText ?? searchInput).trim();
    if (!q) {
      setKeywordFilter('');
      setAiParseSummary(null);
      return;
    }
    setIsAiParsing(true);
    setErrorBanner(null);
    try {
      const { filters } = await RentalService.aiParseRentalQuery(q);
      applyParsedFilters(filters);
    } catch (err: any) {
      setKeywordFilter(q);
      setErrorBanner(err?.message || 'AI parser unavailable — using keyword search.');
    } finally {
      setIsAiParsing(false);
    }
  };

  const clearAllFilters = () => {
    setSearchInput('');
    setCategoryFilter('');
    setDistrictFilter('');
    setMinPriceFilter(null);
    setMaxPriceFilter(null);
    setBillingUnitFilter('');
    setBedroomsFilter(null);
    setZoningFilter('');
    setVehicleTypeFilter('');
    setWithDriverFilter(null);
    setFurnishedFilter(null);
    setKeywordFilter('');
    setCommuteTarget(null);
    setCommuteMode(false);
    setAiParseSummary(null);
  };

  const activeFilterPills = useMemo(() => {
    const pills: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (categoryFilter) {
      pills.push({ key: 'cat', label: `Category: ${getCategoryLabel(categoryFilter)}`, onRemove: () => setCategoryFilter('') });
    }
    if (districtFilter) {
      pills.push({ key: 'dist', label: `District: ${districtFilter}`, onRemove: () => setDistrictFilter('') });
    }
    if (maxPriceFilter) {
      pills.push({ key: 'maxp', label: `Max: LKR ${maxPriceFilter.toLocaleString()}`, onRemove: () => setMaxPriceFilter(null) });
    }
    if (minPriceFilter) {
      pills.push({ key: 'minp', label: `Min: LKR ${minPriceFilter.toLocaleString()}`, onRemove: () => setMinPriceFilter(null) });
    }
    if (billingUnitFilter) {
      pills.push({ key: 'unit', label: `Per ${billingUnitFilter}`, onRemove: () => setBillingUnitFilter('') });
    }
    if (bedroomsFilter) {
      pills.push({ key: 'beds', label: `${bedroomsFilter}+ Bedrooms`, onRemove: () => setBedroomsFilter(null) });
    }
    if (zoningFilter) {
      pills.push({ key: 'zone', label: `Zoning: ${zoningFilter}`, onRemove: () => setZoningFilter('') });
    }
    if (vehicleTypeFilter) {
      pills.push({ key: 'vtype', label: `Vehicle: ${vehicleTypeFilter.replace('_', ' ')}`, onRemove: () => setVehicleTypeFilter('') });
    }
    if (withDriverFilter === true) {
      pills.push({ key: 'drv', label: 'With Driver Available', onRemove: () => setWithDriverFilter(null) });
    }
    if (furnishedFilter === true) {
      pills.push({ key: 'furn', label: 'Furnished', onRemove: () => setFurnishedFilter(null) });
    }
    if (commuteTarget) {
      pills.push({
        key: 'commute',
        label: `Within ${commuteTarget.radiusKm}km of ${commuteTarget.label}`,
        onRemove: () => setCommuteTarget(null),
      });
    }
    if (keywordFilter) {
      pills.push({ key: 'kw', label: `Query: "${keywordFilter}"`, onRemove: () => setKeywordFilter('') });
    }
    return pills;
  }, [
    categoryFilter,
    districtFilter,
    maxPriceFilter,
    minPriceFilter,
    billingUnitFilter,
    bedroomsFilter,
    zoningFilter,
    vehicleTypeFilter,
    withDriverFilter,
    furnishedFilter,
    commuteTarget,
    keywordFilter,
  ]);

  const openListingSimulator = (listing: RentalListing) => {
    setSelectedListingId(listing.id);
    setDetailListing(listing);
    setBookingFeedback(null);
    setSimDurationUnits(Math.max(listing.minDuration || 1, listing.rentalCategory === 'vehicle' ? 3 : 6));
    setSimStartDate(formatIsoDateInput(1));
    setSimEndDate(
      formatIsoDateInput(
        listing.rentalCategory === 'vehicle'
          ? 4
          : listing.billingUnit === 'year'
            ? 366
            : listing.billingUnit === 'day'
              ? 4
              : 181
      )
    );
    setSimWithDriver(Boolean(listing.specifications?.with_driver_available));
    setSimEstimatedKm(Number(listing.specifications?.mileage_limit_km_per_day || 120) * 3);
  };

  // Sync non-vehicle end date automatically when lease slider changes
  const effectiveSimEndDate = useMemo(() => {
    if (!detailListing || detailListing.rentalCategory === 'vehicle') return simEndDate;
    const start = new Date(simStartDate);
    if (Number.isNaN(start.getTime())) return simEndDate;
    const addDays =
      detailListing.billingUnit === 'hour'
        ? 1
        : detailListing.billingUnit === 'day'
          ? simDurationUnits
          : detailListing.billingUnit === 'month'
            ? simDurationUnits * 30
            : simDurationUnits * 365;
    return new Date(start.getTime() + addDays * 86400000).toISOString().slice(0, 10);
  }, [detailListing, simStartDate, simEndDate, simDurationUnits]);

  const simulation = useMemo(() => {
    if (!detailListing) return null;
    return calculateRentalSimulation({
      listing: detailListing,
      startDateStr: simStartDate,
      endDateStr: effectiveSimEndDate,
      leaseDurationUnits: detailListing.rentalCategory === 'vehicle' ? undefined : simDurationUnits,
      withDriver: simWithDriver,
      estimatedKm: simEstimatedKm,
    });
  }, [detailListing, simStartDate, effectiveSimEndDate, simDurationUnits, simWithDriver, simEstimatedKm]);

  const handleBookAndSeal = async () => {
    if (!detailListing || !simulation) return;
    if (!currentUser) {
      setBookingFeedback('Please sign in first to reserve this rental and generate your digital agreement.');
      return;
    }
    if (simulation.hasDateConflict) {
      setBookingFeedback('Selected dates overlap an existing booking. Please adjust your dates.');
      return;
    }
    setIsBookingSubmitting(true);
    setBookingFeedback(null);
    try {
      const resp = await RentalService.bookAndSealRental(detailListing.id, {
        startDate: new Date(simStartDate).toISOString(),
        endDate: new Date(effectiveSimEndDate).toISOString(),
        withDriver: simWithDriver,
        estimatedKm: simEstimatedKm,
      });
      setDetailListing(null);
      setActiveAgreementBooking(resp.booking);
      setSealResult(null);
      setSealError(null);
      setSealTxHashInput(resp.booking.blockchainTxHash || '');
      loadListings();
    } catch (err: any) {
      setBookingFeedback(err?.message || 'Could not complete reservation.');
    } finally {
      setIsBookingSubmitting(false);
    }
  };

  const toggleCompare = (listingId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(listingId)) return prev.filter((id) => id !== listingId);
      if (prev.length >= 3) return [...prev.slice(1), listingId];
      return [...prev, listingId];
    });
  };

  const comparedListings = useMemo(
    () => listings.filter((l) => compareIds.includes(l.id)),
    [listings, compareIds]
  );

  // Land polygon metrics inside Wizard
  const wizPolygonMetrics = useMemo(() => calculatePolygonAreaMetrics(wizPolygon), [wizPolygon]);

  useEffect(() => {
    if (wizCategory === 'land' && wizPolygonMetrics.perches > 0) {
      setWizPerches(wizPolygonMetrics.perches);
    }
  }, [wizCategory, wizPolygonMetrics.perches]);

  const handleWizardPhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!currentUser) {
      setWizError('Sign in required before uploading rental photos.');
      return;
    }
    setWizUploadingPhoto(true);
    setWizError(null);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files).slice(0, 5)) {
        const res = await ImageKitService.uploadImage(file, {
          uploadType: 'rental_listing',
          folder: '/findora/rentals',
          tags: ['smart-rental', wizCategory],
        });
        if (res?.url) uploadedUrls.push(res.url);
      }
      setWizImages((prev) => [...prev, ...uploadedUrls].slice(0, 8));
    } catch (err: any) {
      setWizError(err?.message || 'Image upload failed.');
    } finally {
      setWizUploadingPhoto(false);
    }
  };

  const handleWizardAiInspect = async () => {
    if (wizImages.length === 0) {
      setWizError('Upload or attach at least one photo first to run AI Auto-Fill Specs.');
      return;
    }
    setWizAiInspecting(true);
    setWizError(null);
    try {
      const { inspection } = await RentalService.aiInspectRentalMedia({
        imageUrl: wizImages[0],
        categoryHint: wizCategory,
      });
      setWizCategory(inspection.rentalCategory);
      if (inspection.title) setWizTitle(inspection.title);
      if (inspection.description) setWizDescription(inspection.description);
      setWizAiSpecs(inspection.aiExtractedSpecs || {});

      const sp = inspection.specifications || {};
      if (inspection.rentalCategory === 'home') {
        if (sp.bedrooms > 0) setWizBedrooms(sp.bedrooms);
        if (sp.bathrooms > 0) setWizBathrooms(sp.bathrooms);
        if (sp.sqft > 0) setWizSqft(sp.sqft);
        setWizFurnished(Boolean(sp.furnished));
        setWizParking(Boolean(sp.parking));
        setWizAc(Boolean(sp.ac));
        setWizBillingUnit('month');
      } else if (inspection.rentalCategory === 'land') {
        if (sp.zoning) setWizZoning(sp.zoning);
        if (sp.road_access_ft > 0) setWizRoadAccessFt(sp.road_access_ft);
        setWizWaterPower(Boolean(sp.water_power_available));
        setWizBillingUnit('month');
      } else if (inspection.rentalCategory === 'vehicle') {
        if (sp.vehicle_type) setWizVehicleType(sp.vehicle_type);
        if (sp.transmission) setWizTransmission(sp.transmission);
        if (sp.fuel_type) setWizFuelType(sp.fuel_type);
        if (sp.seats > 0) setWizSeats(sp.seats);
        setWizBillingUnit('day');
      }
    } catch (err: any) {
      setWizError(err?.message || 'AI inspection failed.');
    } finally {
      setWizAiInspecting(false);
    }
  };

  const handlePublishWizardListing = async () => {
    if (!currentUser) {
      setWizError('Please sign in to publish a rental listing.');
      return;
    }
    if (wizTitle.trim().length < 3) {
      setWizError('Please enter a listing title (minimum 3 characters).');
      return;
    }
    const price = Number(wizPriceLkr);
    if (!Number.isFinite(price) || price <= 0) {
      setWizError('Please enter a valid positive base rental price.');
      return;
    }
    setWizSubmitting(true);
    setWizError(null);
    setWizSuccess(null);

    const specifications =
      wizCategory === 'home'
        ? {
            bedrooms: wizBedrooms,
            bathrooms: wizBathrooms,
            sqft: wizSqft,
            furnished: wizFurnished,
            parking: wizParking,
            ac: wizAc,
            water_electricity_included: wizUtilitiesInc,
          }
        : wizCategory === 'land'
          ? {
              size_perches: wizPolygonMetrics.perches > 0 ? wizPolygonMetrics.perches : wizPerches,
              size_acres:
                wizPolygonMetrics.acres > 0
                  ? wizPolygonMetrics.acres
                  : Number((wizPerches / 160).toFixed(3)),
              zoning: wizZoning,
              road_access_ft: wizRoadAccessFt,
              water_power_available: wizWaterPower,
            }
          : {
              vehicle_type: wizVehicleType,
              transmission: wizTransmission,
              fuel_type: wizFuelType,
              seats: wizSeats,
              with_driver_available: wizWithDriverAvail,
              driver_daily_rate_lkr: wizDriverDailyRate,
              mileage_limit_km_per_day: wizDailyKmLimit,
              extra_km_rate_lkr: wizExtraKmRate,
            };

    try {
      const { listing } = await RentalService.createRentalListing({
        rentalCategory: wizCategory,
        title: wizTitle.trim(),
        description: wizDescription.trim(),
        images: wizImages,
        videoTourUrl: wizVideoUrl.trim() || null,
        aiExtractedSpecs: wizAiSpecs,
        district: wizLocation.district || 'Colombo',
        city: wizLocation.city || wizLocation.district || 'Colombo',
        latitude: wizLocation.latitude,
        longitude: wizLocation.longitude,
        landBoundaryPolygon: wizCategory === 'land' ? wizPolygon : [],
        priceLkr: price,
        billingUnit: wizBillingUnit,
        securityDepositLkr: Math.max(0, Number(wizDepositLkr) || 0),
        minDuration: Math.max(1, Number(wizMinDuration) || 1),
        specifications,
      });

      setWizSuccess(`Published "${listing.title}" live to Smart Rental Hub!`);
      setWizardStep(1);
      setWizTitle('');
      setWizDescription('');
      setWizImages([]);
      setWizPolygon([]);
      await loadListings();
      setSelectedListingId(listing.id);
      setActiveTab('browse');
    } catch (err: any) {
      setWizError(err?.message || 'Failed to publish rental listing.');
    } finally {
      setWizSubmitting(false);
    }
  };

  const handleSealBlockchain = async () => {
    if (!activeAgreementBooking) return;
    setIsSealingBlockchain(true);
    setSealError(null);
    try {
      const resp = await RentalService.sealBookingOnBlockchain(activeAgreementBooking.id, {
        txHash: sealTxHashInput.trim() || undefined,
      });
      setSealResult(resp);
      if (resp.blockchainTxHash) {
        setActiveAgreementBooking((prev) =>
          prev ? { ...prev, blockchainTxHash: resp.blockchainTxHash } : prev
        );
      }
      await loadMyBookings();
    } catch (err: any) {
      setSealError(err?.message || 'Verification failed.');
    } finally {
      setIsSealingBlockchain(false);
    }
  };

  const handleDownloadAgreement = (booking: RentalBookingAgreement) => {
    const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${booking.agreementSummary.agreementCode} - Findora Smart Rental Agreement</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:760px;margin:32px auto;padding:24px;color:#31372B;background:#FAF7EE;border:1px solid #31372B;}h1{margin:0 0 8px;}code{background:#F6F4F1;padding:3px 6px;border-radius:4px;word-break:break-all;}table{width:100%;border-collapse:collapse;margin:16px 0;}td,th{border:1px solid #31372B40;padding:8px;text-align:left;font-size:14px;}</style>
</head><body>
<h1>Findora AI Smart Rental Agreement</h1>
<p><strong>Agreement Code:</strong> ${booking.agreementSummary.agreementCode} &nbsp;|&nbsp; <strong>Category:</strong> ${booking.agreementSummary.categoryLabel}</p>
<p><strong>Asset:</strong> ${booking.listing.title} (${booking.listing.city}, ${booking.listing.district})</p>
<table>
  <tr><th>Rental Period</th><td>${new Date(booking.startDate).toLocaleDateString()} to ${new Date(booking.endDate).toLocaleDateString()}</td></tr>
  <tr><th>Calculated Rental Total</th><td>LKR ${booking.calculatedTotalLkr.toLocaleString()}</td></tr>
  <tr><th>Refundable Deposit / Key Money</th><td>LKR ${booking.depositLkr.toLocaleString()}</td></tr>
  <tr><th>Status</th><td>${booking.status.toUpperCase()}</td></tr>
  <tr><th>SHA-256 Agreement Hash</th><td><code>${booking.digitalAgreementHash}</code></td></tr>
  <tr><th>Blockchain Tx Hash</th><td><code>${booking.blockchainTxHash || 'Not anchored on-chain yet'}</code></td></tr>
</table>
<h3>Bilingual Legal Summary</h3>
${booking.agreementSummary.clauses.map((c) => `<p><strong>EN:</strong> ${c.en}<br/><strong>SI:</strong> ${c.si}<br/><strong>TA:</strong> ${c.ta}</p>`).join('')}
</body></html>`;
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${booking.agreementSummary.agreementCode}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderListingSpecsSummary = (listing: RentalListing) => {
    const sp = listing.specifications || {};
    if (listing.rentalCategory === 'home') {
      return `${sp.bedrooms ?? 0} Beds · ${sp.bathrooms ?? 0} Baths${sp.sqft ? ` · ${Number(sp.sqft).toLocaleString()} sqft` : ''}${sp.furnished ? ' · Furnished' : ''}`;
    }
    if (listing.rentalCategory === 'land') {
      return `${sp.size_perches ?? 0} Perches · ${String(sp.zoning || 'mixed').toUpperCase()}${sp.road_access_ft ? ` · ${sp.road_access_ft}ft road` : ''}`;
    }
    return `${String(sp.vehicle_type || 'car').replace('_', ' ').toUpperCase()} · ${sp.transmission || 'auto'} · ${sp.fuel_type || 'petrol'} · ${sp.seats ?? 4} seats`;
  };

  return (
    <div className="min-h-[100dvh] text-[#31372B] pb-28">
      {/* Top Hub Header & Workspace Controls */}
      <div className="findora-glass">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button
              type="button"
              onClick={() => setActiveView('catalog')}
              className="glass-btn-secondary inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5 text-[#F95C4B]" />
              <span>Back to Shelves</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('home')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF7EE]/55 hover:bg-[#FAF7EE]/85 text-[#5C6355] hover:text-[#31372B] text-xs font-medium transition-colors shadow-[0_6px_16px_-8px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.65)] cursor-pointer"
            >
              <span>Home</span>
            </button>
          </div>

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-[#31372B]">
              Rentals
            </h1>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('browse')}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'browse'
                    ? 'findora-btn-obsidian'
                    : 'glass-btn-secondary'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>Explore</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('bookings')}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'bookings'
                    ? 'findora-btn-obsidian'
                    : 'glass-btn-secondary'
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Bookings</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setWizError(null);
                  setWizSuccess(null);
                  setActiveTab('wizard');
                }}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'wizard'
                    ? 'findora-btn-obsidian'
                    : 'findora-btn-coral'
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Missing Migration Setup Notice */}
        {!tablesReady && (
          <div className="rounded-2xl bg-amber-500/12 backdrop-blur-xl p-4 text-xs sm:text-sm text-amber-950 shadow-[0_10px_24px_-10px_rgba(217,119,6,0.2),inset_0_1px_0_rgba(255,255,255,0.7)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="font-bold">Supabase Smart Rental Hub tables are pending migration</p>
              <p className="mt-0.5 text-amber-900/90">
                Apply <code className="font-mono bg-amber-100/80 px-1.5 py-0.5 rounded-md">{migrationFile}</code> in your Supabase SQL editor to persist rental listings and digital agreements.
              </p>
            </div>
            <button
              type="button"
              onClick={loadListings}
              className="glass-btn-secondary min-h-[38px] px-3 py-1.5 rounded-xl font-semibold text-xs text-amber-950 flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Check</span>
            </button>
          </div>
        )}

        {errorBanner && (
          <div className="rounded-2xl bg-[#F95C4B]/12 backdrop-blur-xl px-4 py-3 text-xs sm:text-sm text-[#31372B] shadow-[0_10px_24px_-10px_rgba(249,92,75,0.25),inset_0_1px_0_rgba(255,255,255,0.65)] flex items-center justify-between gap-3">
            <span>{errorBanner}</span>
            <button type="button" onClick={() => setErrorBanner(null)} className="p-1 hover:bg-[#31372B]/10 rounded-lg cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ================================================================= */}
        {/* WORKSPACE 1: DISCOVER & INTERACTIVE SPLIT MAP                     */}
        {/* ================================================================= */}
        {activeTab === 'browse' && (
          <>
            {/* Conversational AI Search Bar + Category & District Filter Row */}
            <div className="findora-glass rounded-2xl p-4 sm:p-5 space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAiSearch();
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#5C6355] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder='Try: "2 bedroom house near Moratuwa under 50k" or "Commercial land in Kandy"'
                    className="glass-input w-full min-h-[44px] pl-10 pr-12 py-2 text-sm placeholder:text-[#5C6355]/60"
                  />
                  <button
                    type="button"
                    onClick={() => setIsVoiceOpen(true)}
                    title="Voice Search (Sinhala, Tamil, English)"
                    aria-label="Voice Search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-[#31372B]/8 hover:bg-[#F95C4B] hover:text-[#FAF7EE] text-[#31372B] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isAiParsing}
                  className="findora-btn-coral min-h-[44px] px-5 py-2 rounded-xl disabled:opacity-60 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer shrink-0"
                >
                  {isAiParsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>AI Search</span>
                </button>
              </form>

              {/* Category Tabs + District + Commute Radius Tool */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: '', label: 'All Rentals', icon: Layers },
                    { id: 'home', label: 'Homes', icon: Home },
                    { id: 'land', label: 'Lands', icon: MapPin },
                    { id: 'vehicle', label: 'Vehicles', icon: Car },
                  ].map((cat) => {
                    const Icon = cat.icon;
                    const active = categoryFilter === cat.id;
                    return (
                      <button
                        key={cat.id || 'all'}
                        type="button"
                        onClick={() => setCategoryFilter(cat.id as RentalCategory | '')}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'findora-btn-obsidian'
                            : 'glass-btn-secondary'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={districtFilter}
                    onChange={(e) => setDistrictFilter(e.target.value)}
                    aria-label="Filter by District"
                    className="glass-input min-h-[38px] px-3 py-1.5 text-xs font-medium"
                  >
                    <option value="">All 25 Districts</option>
                    {GEO_DISTRICTS.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setCommuteMode((v) => !v)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      commuteMode || commuteTarget
                        ? 'bg-[#F95C4B]/16 text-[#31372B] shadow-[0_8px_20px_-8px_rgba(249,92,75,0.3),inset_0_1px_0_rgba(255,255,255,0.75)]'
                        : 'glass-btn-secondary text-[#31372B]'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5 text-[#F95C4B]" />
                    <span>{commuteMode ? 'Click Map to Drop Pin' : 'Commute Radius'}</span>
                  </button>
                </div>
              </div>

              {/* Commute Radius Slider when active */}
              {commuteTarget && (
                <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
                  <span className="font-semibold text-[#31372B] flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-[#F95C4B]" />
                    <span>{commuteTarget.label}:</span>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={15}
                    step={1}
                    value={commuteTarget.radiusKm}
                    onChange={(e) =>
                      setCommuteTarget((prev) =>
                        prev ? { ...prev, radiusKm: Number(e.target.value) } : prev
                      )
                    }
                    className="w-36 accent-[#F95C4B]"
                  />
                  <span className="font-mono font-bold tabular-nums">{commuteTarget.radiusKm} km radius</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCommuteTarget(null);
                      setCommuteMode(false);
                    }}
                    className="text-[#F95C4B] font-semibold hover:underline cursor-pointer"
                  >
                    Remove Pin
                  </button>
                </div>
              )}

              {/* AI Interpreted Filters Strip */}
              {(aiParseSummary || activeFilterPills.length > 0) && (
                <div className="pt-2 flex flex-wrap items-center gap-2">
                  {aiParseSummary && (
                    <span className="text-xs font-medium text-[#31372B]/80 flex items-center gap-1 mr-1">
                      <Filter className="w-3 h-3 text-[#F95C4B]" />
                      <span>AI Interpreted:</span>
                    </span>
                  )}
                  {activeFilterPills.map((pill) => (
                    <span
                      key={pill.key}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF7EE]/70 shadow-[0_4px_12px_-6px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.7)] text-[11px] font-semibold text-[#31372B]"
                    >
                      <span>{pill.label}</span>
                      <button
                        type="button"
                        onClick={pill.onRemove}
                        aria-label={`Remove ${pill.label}`}
                        className="hover:text-[#F95C4B] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  {activeFilterPills.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="text-[11px] font-semibold text-[#F95C4B] hover:underline cursor-pointer ml-1"
                    >
                      Reset All
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Mobile List / Map View Toggle */}
            <div className="flex lg:hidden items-center justify-between gap-2">
              <span className="text-xs font-mono font-semibold text-[#31372B]/75">
                {listings.length} {listings.length === 1 ? 'listing' : 'listings'} found
              </span>
              <div className="inline-flex rounded-xl glass-surface p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setMobileDisplayMode('list')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    mobileDisplayMode === 'list' ? 'bg-[#31372B] text-[#FAF7EE]' : 'text-[#31372B]'
                  }`}
                >
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDisplayMode('map')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                    mobileDisplayMode === 'map' ? 'bg-[#31372B] text-[#FAF7EE]' : 'text-[#31372B]'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Map</span>
                </button>
              </div>
            </div>

            {/* Split Discovery Grid (Left Listings + Right Sticky Interactive Map) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Cards */}
              <div className={`lg:col-span-7 space-y-4 ${mobileDisplayMode === 'map' ? 'hidden lg:block' : 'block'}`}>
                {loading ? (
                  <div className="findora-glass rounded-2xl p-12 flex flex-col items-center justify-center text-sm text-[#5C6355] gap-2">
                    <Loader2 className="w-6 h-6 animate-spin text-[#F95C4B]" />
                    <span>Loading verified rental inventory...</span>
                  </div>
                ) : listings.length === 0 ? (
                  <div className="findora-glass rounded-2xl p-8 text-center space-y-3">
                    <Building2 className="w-9 h-9 mx-auto text-[#31372B]/40" />
                    <h2 className="font-editorial text-lg font-bold text-[#31372B]">No rental listings match these filters yet</h2>
                    <p className="text-xs sm:text-sm text-[#5C6355] max-w-md mx-auto">
                      Widen your district or price range, or be the first owner to publish a Home, Land, or Vehicle listing in this area.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {activeFilterPills.length > 0 && (
                        <button
                          type="button"
                          onClick={clearAllFilters}
                          className="glass-btn-secondary min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                        >
                          Clear Filters
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveTab('wizard')}
                        className="findora-btn-coral min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        List Property or Vehicle
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 items-stretch">
                    {listings.map((listing) => {
                      const isSelected = listing.id === selectedListingId;
                      const isCompared = compareIds.includes(listing.id);
                      const hasCover = listing.images.length > 0;
                      const commuteDist =
                        typeof listing.commuteDistanceKm === 'number'
                          ? listing.commuteDistanceKm
                          : commuteTarget
                            ? calculateHaversineKm(commuteTarget.lat, commuteTarget.lng, listing.latitude, listing.longitude)
                            : null;

                      return (
                        <article
                          key={listing.id}
                          onMouseEnter={() => setHoveredListingId(listing.id)}
                          onMouseLeave={() => setHoveredListingId(null)}
                          onClick={() => setSelectedListingId(listing.id)}
                          className={`glass-card glass-card-hover rounded-2xl overflow-hidden flex flex-col cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-[#F95C4B]/12 shadow-[0_14px_32px_-12px_rgba(249,92,75,0.32),inset_0_1px_0_rgba(255,255,255,0.75)]'
                              : ''
                          }`}
                        >
                          {/* Image / Clean Asset Thumbnail */}
                          <div className="relative aspect-[16/10] bg-[#FAF7EE]/40 overflow-hidden">
                            {hasCover ? (
                              <img
                                src={listing.images[0]}
                                alt={listing.title}
                                className="w-full h-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-[#31372B]/45 gap-1.5">
                                {listing.rentalCategory === 'home' ? (
                                  <Home className="w-8 h-8" />
                                ) : listing.rentalCategory === 'land' ? (
                                  <MapPin className="w-8 h-8" />
                                ) : (
                                  <Car className="w-8 h-8" />
                                )}
                                <span className="text-[11px] font-mono uppercase tracking-wider">
                                  {getCategoryLabel(listing.rentalCategory)}
                                </span>
                              </div>
                            )}
                            <div className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-lg bg-[#22261E]/85 backdrop-blur-md text-[#FAF7EE] text-[10px] font-mono uppercase tracking-wider">
                              {getCategoryLabel(listing.rentalCategory)}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleCompare(listing.id);
                              }}
                              className={`absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all cursor-pointer flex items-center gap-1 shadow-[0_6px_14px_-6px_rgba(49,55,43,0.22)] ${
                                isCompared
                                  ? 'bg-[#F95C4B] text-[#FAF7EE]'
                                  : 'bg-[#FAF7EE]/85 backdrop-blur-md text-[#31372B] hover:bg-[#FAF7EE]'
                              }`}
                            >
                              <GitCompare className="w-3 h-3" />
                              <span>{isCompared ? 'Pinned' : 'Compare'}</span>
                            </button>
                          </div>

                          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                            <div className="space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="font-bold text-sm text-[#31372B] line-clamp-2 leading-snug">
                                  {listing.title}
                                </h3>
                              </div>
                              <p className="text-xs text-[#5C6355] flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-[#F95C4B] shrink-0" />
                                <span className="truncate">
                                  {listing.city ? `${listing.city}, ` : ''}
                                  {listing.district}
                                </span>
                                {commuteDist !== null && (
                                  <span className="ml-auto font-mono text-[11px] font-semibold text-[#31372B] shrink-0">
                                    {commuteDist} km
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] font-mono text-[#5C6355] truncate">
                                {renderListingSpecsSummary(listing)}
                              </p>
                            </div>

                            <div className="pt-2.5 flex items-end justify-between gap-2">
                              <div>
                                <div className="flex items-baseline gap-1">
                                  <PriceDisplay
                                    amount={listing.priceLkr}
                                    currency="LKR"
                                    size="md"
                                    layout="inline"
                                    showOriginalAlways={false}
                                  />
                                  <span className="text-[11px] font-mono text-[#5C6355]">
                                    /{getBillingUnitLabel(listing.billingUnit)}
                                  </span>
                                </div>
                                <div className="text-[10px] font-mono text-[#5C6355] mt-0.5">
                                  Deposit: LKR {listing.securityDepositLkr.toLocaleString()}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openListingSimulator(listing);
                                }}
                                className="findora-btn-obsidian min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Simulate &amp; Book
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: Sticky Interactive Map */}
              <div className={`lg:col-span-5 lg:sticky lg:top-20 ${mobileDisplayMode === 'list' ? 'hidden lg:block' : 'block'}`}>
                <RentalsHubMap
                  listings={listings}
                  selectedListingId={selectedListingId}
                  hoveredListingId={hoveredListingId}
                  onSelectListing={(listing) => {
                    setSelectedListingId(listing.id);
                    openListingSimulator(listing);
                  }}
                  commuteMode={commuteMode}
                  commuteTarget={commuteTarget}
                  onSetCommutePin={(pt) => {
                    setCommuteTarget({
                      label: 'Pinned Work / Campus',
                      lat: pt.lat,
                      lng: pt.lng,
                      radiusKm: commuteTarget?.radiusKm || 8,
                    });
                    setCommuteMode(false);
                  }}
                />
              </div>
            </div>
          </>
        )}

        {/* ================================================================= */}
        {/* WORKSPACE 2: MY BOOKINGS & AGREEMENTS                             */}
        {/* ================================================================= */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl font-bold text-[#31372B]">My Rental Bookings &amp; Digital Agreements</h2>
              <button
                type="button"
                onClick={loadMyBookings}
                className="glass-btn-secondary min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>

            {!currentUser ? (
              <div className="findora-glass rounded-2xl p-8 text-center space-y-3">
                <ShieldCheck className="w-8 h-8 mx-auto text-[#F95C4B]" />
                <p className="text-sm font-semibold">Sign in to view your bookings and SHA-256 rental agreements.</p>
                <button
                  type="button"
                  onClick={() => setActiveView('sign_in')}
                  className="findora-btn-coral min-h-[40px] px-5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ) : bookingsLoading ? (
              <div className="findora-glass rounded-2xl p-10 flex items-center justify-center gap-2 text-sm text-[#5C6355]">
                <Loader2 className="w-5 h-5 animate-spin text-[#F95C4B]" />
                <span>Loading agreements...</span>
              </div>
            ) : bookings.length === 0 ? (
              <div className="findora-glass rounded-2xl p-8 text-center space-y-2">
                <p className="text-sm font-semibold">No rental bookings yet.</p>
                <p className="text-xs text-[#5C6355]">Simulate and reserve a Home, Land, or Vehicle listing to generate your sealed agreement.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {bookings.map((b) => (
                  <div
                    key={b.id}
                    className="findora-glass rounded-2xl p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#C93B2B] font-bold">
                          {b.agreementSummary.agreementCode} · {b.role === 'owner' ? 'Incoming Request' : 'Your Reservation'}
                        </span>
                        <h3 className="text-sm font-bold text-[#31372B] mt-0.5">{b.listing.title}</h3>
                        <p className="text-xs text-[#5C6355]">
                          {new Date(b.startDate).toLocaleDateString()} → {new Date(b.endDate).toLocaleDateString()}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#FAF7EE]/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] text-[10px] font-mono uppercase font-bold">
                        {b.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs glass-surface rounded-xl p-2.5">
                      <div>
                        <span className="text-[#5C6355] block text-[10px] font-mono uppercase">Rental Total</span>
                        <PriceDisplay amount={b.calculatedTotalLkr} currency="LKR" size="sm" layout="inline" showOriginalAlways={false} />
                      </div>
                      <div>
                        <span className="text-[#5C6355] block text-[10px] font-mono uppercase">Security Deposit</span>
                        <PriceDisplay amount={b.depositLkr} currency="LKR" size="sm" layout="inline" showOriginalAlways={false} />
                      </div>
                    </div>

                    <div className="text-[11px] font-mono text-[#5C6355] truncate">
                      SHA-256: {b.digitalAgreementHash}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveAgreementBooking(b);
                          setSealTxHashInput(b.blockchainTxHash || '');
                          setSealResult(null);
                          setSealError(null);
                        }}
                        className="findora-btn-obsidian min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Agreement &amp; Blockchain Proof</span>
                      </button>

                      {b.role === 'owner' && b.status === 'pending' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await RentalService.updateBookingStatus(b.id, 'approved');
                            loadMyBookings();
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          Approve
                        </button>
                      )}
                      {b.status === 'pending' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await RentalService.updateBookingStatus(b.id, 'cancelled');
                            loadMyBookings();
                          }}
                          className="glass-btn-secondary min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* WORKSPACE 3: OWNER LISTING WIZARD (3 STEPS)                       */}
        {/* ================================================================= */}
        {activeTab === 'wizard' && (
          <div className="max-w-4xl mx-auto findora-glass rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2">
              <div>
                <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[#31372B]">Publish a Rental Listing</h2>
                <p className="text-xs text-[#5C6355] mt-0.5">
                  Step {wizardStep} of 3 — {wizardStep === 1 ? 'Asset & AI Media Inspection' : wizardStep === 2 ? 'Location & Parcel Boundary' : 'Specifications, Pricing & Publish'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-xs">
                {[1, 2, 3].map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setWizardStep(step as 1 | 2 | 3)}
                    className={`w-8 h-8 rounded-xl font-bold cursor-pointer transition-colors ${
                      wizardStep === step
                        ? 'findora-btn-coral text-[#FAF7EE]'
                        : 'glass-btn-secondary'
                    }`}
                  >
                    {step}
                  </button>
                ))}
              </div>
            </div>

            {!currentUser && (
              <div className="rounded-xl bg-amber-500/12 backdrop-blur-xl p-3.5 text-xs text-amber-950 shadow-[0_8px_20px_-8px_rgba(217,119,6,0.2),inset_0_1px_0_rgba(255,255,255,0.7)] flex items-center justify-between gap-3">
                <span>Please sign in to upload rental photos and publish your listing live.</span>
                <button
                  type="button"
                  onClick={() => setActiveView('sign_in')}
                  className="findora-btn-obsidian px-3.5 py-1.5 rounded-xl font-semibold cursor-pointer shrink-0"
                >
                  Sign In
                </button>
              </div>
            )}

            {wizError && (
              <div className="rounded-xl bg-[#F95C4B]/12 backdrop-blur-xl p-3 text-xs text-[#31372B] shadow-[0_8px_20px_-8px_rgba(249,92,75,0.22),inset_0_1px_0_rgba(255,255,255,0.65)]">
                {wizError}
              </div>
            )}
            {wizSuccess && (
              <div className="rounded-xl bg-emerald-500/12 backdrop-blur-xl p-3 text-xs text-emerald-900 shadow-[0_8px_20px_-8px_rgba(16,185,129,0.22),inset_0_1px_0_rgba(255,255,255,0.7)]">
                {wizSuccess}
              </div>
            )}

            {/* STEP 1: Category, Media Upload & Gemini AI Auto-Fill */}
            {wizardStep === 1 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#31372B]/75 mb-2">
                    1. Select Rental Asset Category
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { id: 'home', label: 'Home / Apt', icon: Home },
                      { id: 'land', label: 'Land / Plot', icon: MapPin },
                      { id: 'vehicle', label: 'Vehicle', icon: Car },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const active = wizCategory === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setWizCategory(opt.id as RentalCategory);
                            setWizBillingUnit(opt.id === 'vehicle' ? 'day' : 'month');
                          }}
                          className={`min-h-[56px] p-3 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-2 text-xs font-bold cursor-pointer transition-all ${
                            active
                              ? 'findora-btn-obsidian text-[#FAF7EE]'
                              : 'glass-card glass-card-hover text-[#31372B]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-[#31372B]/75">
                      2. Photos &amp; AI Auto-Fill Specs
                    </label>
                    <button
                      type="button"
                      disabled={wizAiInspecting || wizImages.length === 0}
                      onClick={handleWizardAiInspect}
                      className="findora-btn-coral min-h-[38px] px-3.5 py-1.5 rounded-xl disabled:opacity-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {wizAiInspecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>AI Auto-Fill Specs</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <label className="glass-btn-secondary min-h-[44px] px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0">
                      {wizUploadingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                      <span>{wizUploadingPhoto ? 'Uploading to ImageKit...' : 'Upload Photos'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => handleWizardPhotoUpload(e.target.files)}
                        className="hidden"
                      />
                    </label>

                    <div className="flex flex-1 gap-2">
                      <input
                        type="url"
                        value={wizImageUrlInput}
                        onChange={(e) => setWizImageUrlInput(e.target.value)}
                        placeholder="Or paste HTTPS image URL..."
                        className="glass-input flex-1 min-h-[44px] px-3.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const clean = wizImageUrlInput.trim();
                          if (clean.startsWith('https://')) {
                            setWizImages((prev) => [...prev, clean].slice(0, 8));
                            setWizImageUrlInput('');
                          } else {
                            setWizError('Only valid https:// image URLs can be attached.');
                          }
                        }}
                        className="glass-btn-secondary min-h-[44px] px-3.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Add URL
                      </button>
                    </div>
                  </div>

                  {wizImages.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-1">
                      {wizImages.map((imgUrl, idx) => (
                        <div key={`${imgUrl}-${idx}`} className="relative aspect-square rounded-xl overflow-hidden shadow-[0_8px_20px_-8px_rgba(49,55,43,0.18)]">
                          <img src={imgUrl} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setWizImages((prev) => prev.filter((_, i) => i !== idx))}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#31372B]/85 text-[#FAF7EE] flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Listing Title *</label>
                    <input
                      type="text"
                      value={wizTitle}
                      onChange={(e) => setWizTitle(e.target.value)}
                      placeholder={
                        wizCategory === 'home'
                          ? 'e.g. Modern 2BR Annex near Moratuwa University'
                          : wizCategory === 'land'
                            ? 'e.g. 25-Perch Commercial Corner Plot on Galle Road'
                            : 'e.g. Toyota Aqua Hybrid — Self-Drive or With Driver'
                      }
                      className="glass-input w-full min-h-[42px] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Description</label>
                    <textarea
                      rows={3}
                      value={wizDescription}
                      onChange={(e) => setWizDescription(e.target.value)}
                      placeholder="Describe amenities, access roads, neighborhood landmarks, or terms..."
                      className="glass-input w-full p-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Optional Video Tour URL (HTTPS)</label>
                    <input
                      type="url"
                      value={wizVideoUrl}
                      onChange={(e) => setWizVideoUrl(e.target.value)}
                      placeholder="https://..."
                      className="glass-input w-full min-h-[40px] px-3.5 text-xs"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(2)}
                    className="findora-btn-obsidian min-h-[42px] px-5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Next: Location &amp; Boundary
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Map Pin Picker & Land Boundary Corner Pinning */}
            {wizardStep === 2 && (
              <div className="space-y-4">
                <div className="glass-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-[#C93B2B]">Confirmed GPS Pin</div>
                    <div className="text-sm font-bold text-[#31372B] mt-0.5">
                      {wizLocation.city}, {wizLocation.district}
                    </div>
                    <div className="text-xs font-mono text-[#31372B]/70 tabular-nums">
                      {wizLocation.latitude.toFixed(5)}, {wizLocation.longitude.toFixed(5)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLocationPicker(true)}
                    className="findora-btn-obsidian min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Pick Location on Map</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">District *</label>
                    <select
                      value={wizLocation.district}
                      onChange={(e) => setWizLocation((prev) => ({ ...prev, district: e.target.value }))}
                      className="glass-input w-full min-h-[40px] px-3.5 text-sm"
                    >
                      {GEO_DISTRICTS.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">City / Town</label>
                    <input
                      type="text"
                      value={wizLocation.city}
                      onChange={(e) => setWizLocation((prev) => ({ ...prev, city: e.target.value }))}
                      className="glass-input w-full min-h-[40px] px-3.5 text-sm"
                    />
                  </div>
                </div>

                {wizCategory === 'land' && (
                  <div className="space-y-2.5 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[#31372B]">
                          Land Boundary Corner-Pinning Tool
                        </label>
                        <p className="text-[11px] text-[#31372B]/70">
                          Click 3 or more parcel corners directly on the map to trace the land polygon and auto-calculate Perches &amp; Acres.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setWizPolygon((prev) => prev.slice(0, -1))}
                          disabled={wizPolygon.length === 0}
                          className="glass-btn-secondary min-h-[34px] px-2.5 py-1 text-xs font-semibold disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Undo Corner</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWizPolygon([])}
                          disabled={wizPolygon.length === 0}
                          className="glass-btn-secondary min-h-[34px] px-2.5 py-1 text-xs font-semibold disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      </div>
                    </div>

                    <RentalsHubMap
                      listings={[]}
                      selectedListingId={null}
                      onSelectListing={() => {}}
                      polygonDrawMode={true}
                      draftPolygon={wizPolygon}
                      onAddPolygonPoint={(pt) => setWizPolygon((prev) => [...prev, pt])}
                      focusCenter={{ lat: wizLocation.latitude, lng: wizLocation.longitude }}
                      heightClassName="h-[340px]"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(1)}
                    className="glass-btn-secondary min-h-[42px] px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setWizardStep(3)}
                    className="findora-btn-obsidian min-h-[42px] px-5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Next: Specs &amp; Pricing
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Category Specs & Pricing */}
            {wizardStep === 3 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Price (LKR) *</label>
                    <input
                      type="number"
                      min={1}
                      value={wizPriceLkr}
                      onChange={(e) => setWizPriceLkr(e.target.value)}
                      className="glass-input w-full min-h-[40px] px-3.5 font-mono tabular-nums text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Billing Unit</label>
                    <select
                      value={wizBillingUnit}
                      onChange={(e) => setWizBillingUnit(e.target.value as RentalBillingUnit)}
                      className="glass-input w-full min-h-[40px] px-3.5 text-sm"
                    >
                      <option value="hour">Per Hour</option>
                      <option value="day">Per Day</option>
                      <option value="month">Per Month</option>
                      <option value="year">Per Year</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Security Deposit (LKR)</label>
                    <input
                      type="number"
                      min={0}
                      value={wizDepositLkr}
                      onChange={(e) => setWizDepositLkr(e.target.value)}
                      className="glass-input w-full min-h-[40px] px-3.5 font-mono tabular-nums text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Min Duration ({wizBillingUnit}s)</label>
                    <input
                      type="number"
                      min={1}
                      value={wizMinDuration}
                      onChange={(e) => setWizMinDuration(e.target.value)}
                      className="glass-input w-full min-h-[40px] px-3.5 font-mono tabular-nums text-sm"
                    />
                  </div>
                </div>

                {wizCategory === 'home' && (
                  <div className="glass-surface rounded-2xl p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#31372B]">Home &amp; Apartment Specifications</h3>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">Bedrooms</label>
                        <input type="number" min={0} value={wizBedrooms} onChange={(e) => setWizBedrooms(Number(e.target.value))} className="glass-input w-full min-h-[38px] px-3 font-mono tabular-nums text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Bathrooms</label>
                        <input type="number" min={0} value={wizBathrooms} onChange={(e) => setWizBathrooms(Number(e.target.value))} className="glass-input w-full min-h-[38px] px-3 font-mono tabular-nums text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Floor Area (sqft)</label>
                        <input type="number" min={0} value={wizSqft} onChange={(e) => setWizSqft(Number(e.target.value))} className="glass-input w-full min-h-[38px] px-3 font-mono tabular-nums text-sm" />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-4 pt-1 text-xs font-medium">
                      <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={wizFurnished} onChange={(e) => setWizFurnished(e.target.checked)} className="accent-[#F95C4B]" /> Furnished</label>
                      <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={wizParking} onChange={(e) => setWizParking(e.target.checked)} className="accent-[#F95C4B]" /> Parking</label>
                      <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={wizAc} onChange={(e) => setWizAc(e.target.checked)} className="accent-[#F95C4B]" /> A/C</label>
                      <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={wizUtilitiesInc} onChange={(e) => setWizUtilitiesInc(e.target.checked)} className="accent-[#F95C4B]" /> Water &amp; Electricity Included</label>
                    </div>
                  </div>
                )}

                {wizCategory === 'land' && (
                  <div className="glass-surface rounded-2xl p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#31372B]">Land &amp; Commercial Plot Specifications</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">Size (Perches)</label>
                        <input type="number" min={0} step="0.1" value={wizPerches} onChange={(e) => setWizPerches(Number(e.target.value))} className="glass-input w-full min-h-[38px] px-3 font-mono tabular-nums text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Zoning</label>
                        <select value={wizZoning} onChange={(e) => setWizZoning(e.target.value as any)} className="glass-input w-full min-h-[38px] px-3 text-sm">
                          <option value="residential">Residential</option>
                          <option value="commercial">Commercial</option>
                          <option value="agricultural">Agricultural</option>
                          <option value="mixed">Mixed</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Road Access Width (ft)</label>
                        <input type="number" min={0} value={wizRoadAccessFt} onChange={(e) => setWizRoadAccessFt(Number(e.target.value))} className="glass-input w-full min-h-[38px] px-3 font-mono tabular-nums text-sm" />
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input type="checkbox" checked={wizWaterPower} onChange={(e) => setWizWaterPower(e.target.checked)} className="accent-[#F95C4B]" />
                      <span>3-Phase Power &amp; Piped Water Available</span>
                    </label>
                  </div>
                )}

                {wizCategory === 'vehicle' && (
                  <div className="glass-surface rounded-2xl p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#31372B]">Vehicle &amp; Fleet Specifications</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">Vehicle Type</label>
                        <select value={wizVehicleType} onChange={(e) => setWizVehicleType(e.target.value as any)} className="glass-input w-full min-h-[38px] px-2.5 text-xs">
                          <option value="car">Car</option>
                          <option value="suv">SUV</option>
                          <option value="van">Van</option>
                          <option value="tuk_tuk">Tuk-Tuk</option>
                          <option value="motorbike">Motorbike</option>
                          <option value="truck">Truck / Lorry</option>
                          <option value="bus">Bus</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Transmission</label>
                        <select value={wizTransmission} onChange={(e) => setWizTransmission(e.target.value as any)} className="glass-input w-full min-h-[38px] px-2.5 text-xs">
                          <option value="automatic">Automatic</option>
                          <option value="manual">Manual</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Fuel Type</label>
                        <select value={wizFuelType} onChange={(e) => setWizFuelType(e.target.value as any)} className="glass-input w-full min-h-[38px] px-2.5 text-xs">
                          <option value="hybrid">Hybrid</option>
                          <option value="petrol">Petrol</option>
                          <option value="diesel">Diesel</option>
                          <option value="electric">Electric</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Seats</label>
                        <input type="number" min={1} value={wizSeats} onChange={(e) => setWizSeats(Number(e.target.value))} className="glass-input w-full min-h-[38px] px-3 font-mono tabular-nums text-xs" />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-semibold mb-1">Daily KM Allowance</label>
                        <input type="number" min={0} value={wizDailyKmLimit} onChange={(e) => setWizDailyKmLimit(Number(e.target.value))} className="glass-input w-full min-h-[38px] px-3 font-mono tabular-nums text-xs" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Extra KM Rate (LKR)</label>
                        <input type="number" min={0} value={wizExtraKmRate} onChange={(e) => setWizExtraKmRate(Number(e.target.value))} className="glass-input w-full min-h-[38px] px-3 font-mono tabular-nums text-xs" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Driver Daily Fee (LKR)</label>
                        <input type="number" min={0} value={wizDriverDailyRate} onChange={(e) => setWizDriverDailyRate(Number(e.target.value))} className="glass-input w-full min-h-[38px] px-3 font-mono tabular-nums text-xs" />
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input type="checkbox" checked={wizWithDriverAvail} onChange={(e) => setWizWithDriverAvail(e.target.checked)} className="accent-[#F95C4B]" />
                      <span>With-Driver Option Available</span>
                    </label>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(2)}
                    className="glass-btn-secondary min-h-[42px] px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={wizSubmitting}
                    onClick={handlePublishWizardListing}
                    className="findora-btn-coral min-h-[44px] px-6 py-2 rounded-xl disabled:opacity-60 text-sm font-bold flex items-center gap-2 cursor-pointer"
                  >
                    {wizSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>Publish Rental Live</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* FLOATING COMPARE TRAY (MAX 3 LISTINGS)                              */}
      {/* =================================================================== */}
      {compareIds.length > 0 && activeTab === 'browse' && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-2xl rounded-2xl findora-glass-dark text-[#FAF7EE] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <GitCompare className="w-4 h-4 text-[#F95C4B] shrink-0" />
            <span className="font-semibold">
              {compareIds.length} of 3 rentals pinned for side-by-side comparison
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="px-2.5 py-1.5 rounded-lg text-xs text-[#FAF7EE]/80 hover:text-white cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setIsCompareOpen(true)}
              className="findora-btn-coral px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Compare Now
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* LISTING DETAIL & DYNAMIC COST / AVAILABILITY SIMULATOR MODAL        */}
      {/* =================================================================== */}
      {detailListing && simulation && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-3xl max-h-[90dvh] overflow-y-auto">
            <div className="sticky top-0 z-10 bg-[#FAF7EE]/75 backdrop-blur-2xl px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#C93B2B] font-bold">
                  {getCategoryLabel(detailListing.rentalCategory)} · {detailListing.city}, {detailListing.district}
                </span>
                <h2 className="font-editorial text-lg sm:text-xl font-bold text-[#31372B] leading-tight">{detailListing.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailListing(null)}
                className="w-9 h-9 rounded-xl glass-btn-secondary flex items-center justify-center cursor-pointer"
                aria-label="Close rental simulator"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Photos */}
              {detailListing.images.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <img
                    src={detailListing.images[0]}
                    alt={detailListing.title}
                    className="sm:col-span-2 w-full h-48 sm:h-56 object-cover rounded-2xl shadow-[0_8px_20px_-8px_rgba(49,55,43,0.16)]"
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-1 gap-2">
                    {detailListing.images.slice(1, 3).map((u, idx) => (
                      <img key={idx} src={u} alt="" className="w-full h-24 sm:h-[108px] object-cover rounded-2xl shadow-[0_8px_20px_-8px_rgba(49,55,43,0.16)]" />
                    ))}
                  </div>
                </div>
              )}

              {/* Description & AI Highlights */}
              <div className="space-y-2">
                {detailListing.description && (
                  <p className="text-xs sm:text-sm text-[#31372B]/85 leading-relaxed">{detailListing.description}</p>
                )}
                <div className="flex flex-wrap gap-2 text-xs font-mono text-[#31372B]">
                  <span className="px-2.5 py-1 rounded-lg glass-surface">
                    {renderListingSpecsSummary(detailListing)}
                  </span>
                  {Array.isArray(detailListing.aiExtractedSpecs?.highlights) &&
                    detailListing.aiExtractedSpecs.highlights.map((tag: string, i: number) => (
                      <span key={i} className="px-2.5 py-1 rounded-lg glass-surface">
                        {tag}
                      </span>
                    ))}
                </div>
              </div>

              {/* Dynamic Cost & Availability Simulator */}
              <div className="rounded-2xl glass-surface p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#31372B]">Dynamic Cost &amp; Availability Simulator</h3>
                  <span className="text-[11px] font-mono text-[#5C6355]">
                    Min {detailListing.minDuration} {detailListing.billingUnit}(s)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Start Date</label>
                    <input
                      type="date"
                      value={simStartDate}
                      min={formatIsoDateInput(0)}
                      onChange={(e) => setSimStartDate(e.target.value)}
                      className="glass-input w-full min-h-[40px] px-3 font-mono text-xs"
                    />
                  </div>
                  {detailListing.rentalCategory === 'vehicle' ? (
                    <div>
                      <label className="block text-xs font-semibold mb-1">Return Date</label>
                      <input
                        type="date"
                        value={simEndDate}
                        min={simStartDate}
                        onChange={(e) => setSimEndDate(e.target.value)}
                        className="glass-input w-full min-h-[40px] px-3 font-mono text-xs"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Lease Duration: <span className="font-mono font-bold">{simDurationUnits} {detailListing.billingUnit}(s)</span>
                      </label>
                      <input
                        type="range"
                        min={Math.max(1, detailListing.minDuration)}
                        max={detailListing.billingUnit === 'year' ? 10 : detailListing.billingUnit === 'month' ? 36 : 30}
                        value={simDurationUnits}
                        onChange={(e) => setSimDurationUnits(Number(e.target.value))}
                        className="w-full accent-[#F95C4B] mt-2"
                      />
                    </div>
                  )}
                </div>

                {detailListing.rentalCategory === 'vehicle' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {detailListing.specifications?.with_driver_available && (
                      <div className="flex items-center justify-between rounded-xl glass-card px-3 py-2">
                        <span className="text-xs font-semibold">
                          Drive Mode ({simWithDriver ? 'With Driver' : 'Self-Drive'})
                        </span>
                        <button
                          type="button"
                          onClick={() => setSimWithDriver((v) => !v)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            simWithDriver ? 'findora-btn-coral' : 'findora-btn-obsidian'
                          }`}
                        >
                          {simWithDriver ? 'With Driver' : 'Self-Drive'}
                        </button>
                      </div>
                    )}
                    <div className="rounded-xl glass-card px-3 py-2">
                      <div className="flex justify-between text-xs font-semibold mb-1">
                        <span>Estimated Trip Distance</span>
                        <span className="font-mono">{simEstimatedKm} km</span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={2500}
                        step={25}
                        value={simEstimatedKm}
                        onChange={(e) => setSimEstimatedKm(Number(e.target.value))}
                        className="w-full accent-[#F95C4B]"
                      />
                    </div>
                  </div>
                )}

                {detailListing.bookedRanges.length > 0 && (
                  <div className="text-[11px] text-[#5C6355] glass-card rounded-xl p-2.5">
                    <span className="font-semibold text-[#31372B]">Reserved Dates: </span>
                    {detailListing.bookedRanges
                      .map((r) => `${new Date(r.startDate).toLocaleDateString()}–${new Date(r.endDate).toLocaleDateString()}`)
                      .join(', ')}
                  </div>
                )}

                {simulation.hasDateConflict && (
                  <div className="text-xs font-semibold text-[#C93B2B]">
                    Selected dates overlap an existing booking on this asset.
                  </div>
                )}

                {/* Itemized Price Breakdown */}
                <div className="rounded-xl bg-[#FAF7EE]/75 backdrop-blur-xl p-3.5 space-y-2 text-xs shadow-[0_8px_20px_-8px_rgba(49,55,43,0.12),inset_0_1px_0_rgba(255,255,255,0.7)]">
                  <div className="flex items-center justify-between">
                    <span>Base Rent ({simulation.billableUnits} {simulation.billingUnit}(s))</span>
                    <PriceDisplay amount={simulation.baseRentTotalLkr} currency="LKR" size="sm" layout="inline" showOriginalAlways={false} />
                  </div>
                  {simulation.driverFeeLkr > 0 && (
                    <div className="flex items-center justify-between">
                      <span>Driver Allowance ({simulation.durationDays} day(s))</span>
                      <PriceDisplay amount={simulation.driverFeeLkr} currency="LKR" size="sm" layout="inline" showOriginalAlways={false} />
                    </div>
                  )}
                  {simulation.extraKmFeeLkr > 0 && (
                    <div className="flex items-center justify-between">
                      <span>Extra Mileage ({simulation.extraKm} km above {simulation.includedKmTotal} km)</span>
                      <PriceDisplay amount={simulation.extraKmFeeLkr} currency="LKR" size="sm" layout="inline" showOriginalAlways={false} />
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1.5 font-semibold">
                    <span>Calculated Rental Fee</span>
                    <PriceDisplay amount={simulation.subtotalRentalLkr} currency="LKR" size="md" layout="inline" showOriginalAlways={false} />
                  </div>
                  <div className="flex items-center justify-between text-[#5C6355]">
                    <span>Refundable Security Deposit / Key Money</span>
                    <PriceDisplay amount={simulation.depositLkr} currency="LKR" size="sm" layout="inline" showOriginalAlways={false} />
                  </div>
                  <div className="flex items-center justify-between pt-2 font-bold text-sm">
                    <span>Total Upfront Commitment</span>
                    <PriceDisplay amount={simulation.totalUpfrontLkr} currency="LKR" size="lg" layout="inline" showOriginalAlways={false} />
                  </div>
                </div>

                {bookingFeedback && (
                  <div className="text-xs font-medium text-[#C93B2B]">{bookingFeedback}</div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {!currentUser && (
                    <button
                      type="button"
                      onClick={() => setActiveView('sign_in')}
                      className="glass-btn-secondary min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Sign In to Book
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBookingSubmitting || simulation.hasDateConflict || currentUser?.id === detailListing.ownerId}
                    onClick={handleBookAndSeal}
                    className="findora-btn-coral min-h-[44px] px-5 py-2 rounded-xl disabled:opacity-50 text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer"
                  >
                    {isBookingSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>
                      {currentUser?.id === detailListing.ownerId
                        ? 'Your Own Listing'
                        : 'Book & Seal Digital Agreement'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SIDE-BY-SIDE COMPARE DRAWER (MAX 3)                                 */}
      {/* =================================================================== */}
      {isCompareOpen && comparedListings.length > 0 && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-4xl max-h-[88dvh] overflow-y-auto">
            <div className="bg-[#FAF7EE]/75 backdrop-blur-xl px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-[#F95C4B]" />
                <h2 className="font-editorial text-lg font-bold">Side-by-Side Rental Comparison</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsCompareOpen(false)}
                className="w-8 h-8 rounded-xl glass-btn-secondary flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FAF7EE]/45">
                    <th className="py-2.5 px-3 font-mono uppercase text-[#5C6355] rounded-l-xl">Metric</th>
                    {comparedListings.map((l) => (
                      <th key={l.id} className="py-2.5 px-3 font-bold text-sm text-[#31372B] min-w-[180px] last:rounded-r-xl">
                        {l.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="odd:bg-[#FAF7EE]/25">
                    <td className="py-3 px-3 font-semibold rounded-l-xl">Category &amp; Location</td>
                    {comparedListings.map((l) => (
                      <td key={l.id} className="py-3 px-3 last:rounded-r-xl">
                        {getCategoryLabel(l.rentalCategory)} · {l.city}, {l.district}
                      </td>
                    ))}
                  </tr>
                  <tr className="odd:bg-[#FAF7EE]/25">
                    <td className="py-3 px-3 font-semibold rounded-l-xl">Base Price</td>
                    {comparedListings.map((l) => (
                      <td key={l.id} className="py-3 px-3 last:rounded-r-xl">
                        <PriceDisplay amount={l.priceLkr} currency="LKR" size="sm" layout="inline" showOriginalAlways={false} /> /{getBillingUnitLabel(l.billingUnit)}
                      </td>
                    ))}
                  </tr>
                  <tr className="odd:bg-[#FAF7EE]/25">
                    <td className="py-3 px-3 font-semibold rounded-l-xl">Deposit / Key Money</td>
                    {comparedListings.map((l) => (
                      <td key={l.id} className="py-3 px-3 font-mono last:rounded-r-xl">
                        LKR {l.securityDepositLkr.toLocaleString()}
                      </td>
                    ))}
                  </tr>
                  <tr className="odd:bg-[#FAF7EE]/25">
                    <td className="py-3 px-3 font-semibold rounded-l-xl">Key Specifications</td>
                    {comparedListings.map((l) => (
                      <td key={l.id} className="py-3 px-3 font-mono last:rounded-r-xl">
                        {renderListingSpecsSummary(l)}
                      </td>
                    ))}
                  </tr>
                  {commuteTarget && (
                    <tr className="odd:bg-[#FAF7EE]/25">
                      <td className="py-3 px-3 font-semibold rounded-l-xl">Distance to {commuteTarget.label}</td>
                      {comparedListings.map((l) => (
                        <td key={l.id} className="py-3 px-3 font-mono font-bold last:rounded-r-xl">
                          {calculateHaversineKm(commuteTarget.lat, commuteTarget.lng, l.latitude, l.longitude)} km
                        </td>
                      ))}
                    </tr>
                  )}
                </tbody>
              </table>

              <div className="mt-4 rounded-2xl glass-surface p-3.5 text-xs space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-[#31372B]">
                  <Sparkles className="w-3.5 h-3.5 text-[#F95C4B]" />
                  <span>Deterministic Value Breakdown</span>
                </div>
                {(() => {
                  const lowestPrice = [...comparedListings].sort((a, b) => a.priceLkr - b.priceLkr)[0];
                  const lowestDep = [...comparedListings].sort((a, b) => a.securityDepositLkr - b.securityDepositLkr)[0];
                  return (
                    <p className="text-[#5C6355]">
                      Lowest rate: <strong>{lowestPrice.title}</strong> (LKR {lowestPrice.priceLkr.toLocaleString()}/{getBillingUnitLabel(lowestPrice.billingUnit)}). Lowest upfront deposit: <strong>{lowestDep.title}</strong> (LKR {lowestDep.securityDepositLkr.toLocaleString()}).
                    </p>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* DIGITAL AGREEMENT & BLOCKCHAIN PROOF MODAL                          */}
      {/* =================================================================== */}
      {activeAgreementBooking && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto">
            <div className="bg-[#FAF7EE]/75 backdrop-blur-xl px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-[#F95C4B]" />
                <div>
                  <h2 className="font-editorial text-base sm:text-lg font-bold">Findora Smart Rental Agreement</h2>
                  <p className="text-[11px] font-mono text-[#5C6355]">
                    {activeAgreementBooking.agreementSummary.agreementCode}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveAgreementBooking(null)}
                className="w-8 h-8 rounded-xl glass-btn-secondary flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="rounded-2xl glass-surface p-4 space-y-2">
                <div className="font-bold text-sm text-[#31372B]">{activeAgreementBooking.listing.title}</div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <span className="text-[#5C6355] block">Period</span>
                    <span className="font-mono font-semibold">
                      {new Date(activeAgreementBooking.startDate).toLocaleDateString()} → {new Date(activeAgreementBooking.endDate).toLocaleDateString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#5C6355] block">Rental Total + Deposit</span>
                    <span className="font-mono font-semibold">
                      LKR {activeAgreementBooking.calculatedTotalLkr.toLocaleString()} + LKR {activeAgreementBooking.depositLkr.toLocaleString()}
                    </span>
                  </div>
                </div>
                <div className="pt-2">
                  <span className="text-[#5C6355] block mb-0.5">SHA-256 Digital Commitment (Non-PII)</span>
                  <code className="block font-mono text-[11px] bg-[#FAF7EE]/75 p-2.5 rounded-xl break-all shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                    {activeAgreementBooking.digitalAgreementHash}
                  </code>
                </div>
              </div>

              {/* Bilingual Legal Summary */}
              <div className="space-y-2">
                <h3 className="font-bold uppercase tracking-wider text-[11px] text-[#5C6355]">
                  Bilingual Key Clauses (EN / SI / TA)
                </h3>
                {activeAgreementBooking.agreementSummary.clauses.map((c, idx) => (
                  <div key={idx} className="rounded-xl glass-surface p-3 space-y-1">
                    <p className="font-semibold text-[#31372B]">{c.en}</p>
                    <p className="text-[#5C6355]">{c.si}</p>
                    <p className="text-[#5C6355]">{c.ta}</p>
                  </div>
                ))}
              </div>

              {/* Blockchain Verification Section */}
              <div className="rounded-2xl glass-surface p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#F95C4B]" />
                    <span>Cryptographic Integrity &amp; Cardano Testnet Proof</span>
                  </span>
                  {activeAgreementBooking.agreementSummary.integrityVerified && (
                    <span className="text-[11px] font-mono font-bold text-emerald-700 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      Hash Verified
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={sealTxHashInput}
                    onChange={(e) => setSealTxHashInput(e.target.value)}
                    placeholder="Optional 64-hex Cardano Preprod/Preview txHash..."
                    className="glass-input flex-1 min-h-[38px] px-3 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={isSealingBlockchain}
                    onClick={handleSealBlockchain}
                    className="findora-btn-obsidian min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {isSealingBlockchain ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                    <span>Verify &amp; Seal on Blockchain</span>
                  </button>
                </div>

                {sealError && <div className="text-[11px] text-[#C93B2B] font-medium">{sealError}</div>}

                {sealResult && (
                  <div className="rounded-xl glass-card p-3 space-y-1.5 text-[11px]">
                    <div>
                      <strong>PostgreSQL Hash Integrity:</strong>{' '}
                      {sealResult.integrityVerified ? 'MATCHED (Tamper-free)' : 'MISMATCH'}
                    </div>
                    {sealResult.chainVerification?.explorerUrl && (
                      <a
                        href={sealResult.chainVerification.explorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#C93B2B] font-semibold hover:underline"
                      >
                        <span>View on Cardano Explorer ({sealResult.chainVerification.status})</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <div className="text-[#5C6355]">{sealResult.cip20Instruction}</div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="glass-btn-secondary min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadAgreement(activeAgreementBooking)}
                    className="glass-btn-secondary min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Agreement</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveAgreementBooking(null)}
                  className="findora-btn-obsidian min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VOICE SEARCH MODAL (UnifiedVoiceModal)                              */}
      {/* =================================================================== */}
      <UnifiedVoiceModal
        isOpen={isVoiceOpen}
        onClose={() => setIsVoiceOpen(false)}
        title="Voice Rental Search"
        subtitle="Speak naturally in Sinhala, Tamil, or English (e.g., '2 bedroom house in Colombo under 60k')"
        purposeBadge="Findora Smart Rental AI"
        actionButtonLabel="Search Rentals"
        onConfirm={async (confirmedTranscript) => {
          setIsVoiceOpen(false);
          setSearchInput(confirmedTranscript);
          await handleAiSearch(confirmedTranscript);
        }}
      />

      {/* =================================================================== */}
      {/* GOOGLE MAP LOCATION PICKER MODAL FOR WIZARD STEP 2                  */}
      {/* =================================================================== */}
      {showLocationPicker && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          <div className="findora-glass-elevated rounded-3xl w-full max-w-3xl max-h-[90dvh] overflow-y-auto">
            <RealGoogleMapPinPicker
              initialLat={wizLocation.latitude}
              initialLng={wizLocation.longitude}
              initialAddress={wizLocation.formattedAddress}
              title="Pin Rental Asset Location"
              subtitle="Confirm the exact property, land parcel, or vehicle pickup point"
              confirmButtonText="Use This Location"
              onCancel={() => setShowLocationPicker(false)}
              onConfirm={(result: GoogleMapPinPickerResult) => {
                setWizLocation({
                  district: result.district || wizLocation.district || 'Colombo',
                  city: result.city || result.district || wizLocation.city || 'Colombo',
                  latitude: result.latitude ?? result.lat,
                  longitude: result.longitude ?? result.lng,
                  formattedAddress: result.formattedAddress || `${result.city || ''}, ${result.district || 'Sri Lanka'}`,
                });
                setShowLocationPicker(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
